import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import scheduler
from .config import settings
from .db import get_db, init_db
from .hub import hub
from .services import football_api, views

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    if settings.enable_scheduler:
        scheduler.start()
    yield
    scheduler.stop()


app = FastAPI(title="Football Prediction API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _404(obj, what: str):
    if obj is None:
        raise HTTPException(404, f"{what} not found")
    return obj


@app.get("/api/system/status")
def system_status(db: Session = Depends(get_db)):
    usage = football_api.usage_today(db)
    return {
        "demo_mode": settings.demo_mode,
        "timezone": settings.timezone,
        "quota": {"date": usage.date.isoformat(), "used": usage.requests_used, "limit": usage.requests_limit,
                  "safety_margin": settings.api_safety_margin},
    }


@app.get("/api/leagues")
def leagues(db: Session = Depends(get_db)):
    return views.leagues_list(db)


@app.get("/api/leagues/all")
def leagues_all(q: str | None = Query(None, max_length=50), db: Session = Depends(get_db)):
    return views.leagues_all(db, q)


@app.get("/api/leagues/{league_id}/standings")
def standings(league_id: int, venue: str = Query("all", pattern="^(all|home|away)$"), db: Session = Depends(get_db)):
    return _404(views.league_standings(db, league_id, venue), "League")


@app.get("/api/matches")
def matches(
    date: str | None = Query(None, description="YYYY-MM-DD, local timezone; default today"),
    status: str | None = Query(None, pattern="^(live|scheduled|finished)$"),
    league_id: int | None = None,
    db: Session = Depends(get_db),
):
    return views.matches_by_day(db, date, status, league_id)


@app.get("/api/matches/{match_id}")
def match(match_id: int, db: Session = Depends(get_db)):
    return _404(views.match_detail(db, match_id), "Match")


@app.get("/api/predictions/featured")
def featured(db: Session = Depends(get_db)):
    return views.featured_predictions(db)


@app.get("/api/teams/{team_id}")
def team(team_id: int, db: Session = Depends(get_db)):
    return _404(views.team_detail(db, team_id), "Team")


@app.get("/api/teams/{team_id}/compare/{other_id}")
def team_compare(team_id: int, other_id: int, db: Session = Depends(get_db)):
    return _404(views.team_compare(db, team_id, other_id), "Team")


@app.get("/api/home/upcoming")
def home_upcoming(limit: int = Query(6, ge=1, le=20), db: Session = Depends(get_db)):
    return views.upcoming_matches(db, limit)


@app.get("/api/home/scorers")
def home_scorers(limit: int = Query(5, ge=1, le=20), db: Session = Depends(get_db)):
    return views.top_scorers(db, limit)


@app.get("/api/news")
def news(limit: int = Query(4, ge=1, le=60), status: str | None = Query(None, pattern="^(upcoming|finished)$"),
         league_id: int | None = None, offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    return views.latest_previews(db, limit, status, league_id, offset)


@app.get("/api/news/leagues")
def news_leagues(db: Session = Depends(get_db)):
    return views.preview_leagues(db)


@app.get("/api/search")
def search(q: str = Query(..., min_length=1, max_length=50), db: Session = Depends(get_db)):
    return views.search(db, q)


@app.get("/api/model")
def model(db: Session = Depends(get_db)):
    return views.model_info(db)


async def _ws(ws: WebSocket, channel: str):
    await hub.connect(ws, channel)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(ws, channel)


@app.websocket("/ws/live")
async def ws_live(ws: WebSocket):
    await _ws(ws, "live")


@app.websocket("/ws/matches/{match_id}")
async def ws_match(ws: WebSocket, match_id: int):
    await _ws(ws, f"match:{match_id}")
