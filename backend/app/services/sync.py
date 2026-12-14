from __future__ import annotations

import logging
from datetime import timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import utcnow
from ..models import FINISHED, LIVE, SCHEDULED, League, Match, MatchEvent, Team, TopScorer
from ..serializers import event_dict, match_summary
from . import stats
from .football_api import ApiFootballClient, QuotaExceeded, can_request, parse_fixture
from .prediction import generate_predictions

log = logging.getLogger(__name__)

LEAGUE_CODES = {39: "ENG", 140: "ESP", 61: "FRA", 135: "ITA", 78: "GER"}
COUNTRY_VI = {"England": "Anh", "Spain": "Tây Ban Nha", "France": "Pháp", "Italy": "Ý", "Germany": "Đức"}


def _short(name: str) -> str:
    words = [w for w in name.replace(".", " ").split() if w[0].isalpha()]
    if len(words) >= 2:
        return "".join(w[0] for w in words[:3]).upper()
    return name[:3].upper()


def upsert_league(db: Session, info: dict) -> League:
    lg = db.scalars(select(League).where(League.api_league_id == info["api_id"])).first()
    if lg is None:
        lg = League(api_league_id=info["api_id"], name=info["name"], code=LEAGUE_CODES.get(info["api_id"], "INT"),
                    country=COUNTRY_VI.get(info.get("country"), info.get("country") or ""), season=info.get("season") or settings.season,
                    sort_order=settings.tracked_leagues.index(info["api_id"]) if info["api_id"] in settings.tracked_leagues else 99)
        db.add(lg)
        db.flush()
    lg.logo_url = info.get("logo") or lg.logo_url
    if info.get("season"):
        lg.season = info["season"]
    return lg


def upsert_team(db: Session, info: dict, league: League) -> Team:
    t = db.scalars(select(Team).where(Team.api_team_id == info["api_id"])).first()
    if t is None:
        t = Team(api_team_id=info["api_id"], name=info["name"], short_name=_short(info["name"]), league_id=league.id)
        db.add(t)
        db.flush()
    t.logo_url = info.get("logo") or t.logo_url
    return t


def upsert_fixture(db: Session, raw: dict) -> tuple[Match, bool, list[MatchEvent]]:
    p = parse_fixture(raw)
    lg = upsert_league(db, p["league"])
    home, away = upsert_team(db, p["home"], lg), upsert_team(db, p["away"], lg)
    m = db.scalars(select(Match).where(Match.api_fixture_id == p["api_fixture_id"])).first()
    if m is None:
        m = Match(api_fixture_id=p["api_fixture_id"], league_id=lg.id, home_team_id=home.id, away_team_id=away.id,
                  season=p["league"]["season"] or settings.season, match_date=p["match_date"])
        db.add(m)
        db.flush()
    before = (m.status, m.status_short, m.current_minute, m.home_score_live, m.away_score_live, m.match_date)
    m.match_date, m.round, m.venue = p["match_date"], p["league"]["round"], p["venue"]
    m.status, m.status_short, m.current_minute = p["status"], p["status_short"], p["minute"]
    m.ht_home, m.ht_away = p["ht_home"], p["ht_away"]
    if m.status in (LIVE, FINISHED):
        m.home_score_live, m.away_score_live = p["goals_home"], p["goals_away"]
    if m.status == FINISHED:
        m.home_goals, m.away_goals = p["goals_home"], p["goals_away"]
    changed = before != (m.status, m.status_short, m.current_minute, m.home_score_live, m.away_score_live, m.match_date)

    new_events: list[MatchEvent] = []
    if p["events"]:
        existing = {e.event_key for e in m.events}
        team_by_api = {home.api_team_id: home.id, away.api_team_id: away.id}
        for ev in p["events"]:
            if ev is None:
                continue
            key = f"{ev['minute']}|{ev['extra']}|{ev['type']}|{ev['team_api_id']}|{ev['player']}"
            if key in existing:
                continue
            e = MatchEvent(match_id=m.id, minute=ev["minute"] or 0, extra_minute=ev["extra"], event_type=ev["type"],
                           team_id=team_by_api.get(ev["team_api_id"]), player_name=ev["player"], detail=ev["detail"], event_key=key)
            db.add(e)
            m.events.append(e)
            existing.add(key)
            new_events.append(e)
    return m, changed or bool(new_events), new_events


def _payload(m: Match, events: list[MatchEvent]) -> dict:
    return {"match": match_summary(m), "events": [event_dict(e, m) for e in events]}


def sync_fixtures(db: Session, season: int | None = None) -> int:
    client = ApiFootballClient(db)
    season = season or settings.season
    n = 0
    touched_leagues = set()
    for api_league in settings.tracked_leagues:
        try:
            rows = client.get("/fixtures", {"league": api_league, "season": season})
        except QuotaExceeded as e:
            log.warning("Job 1 stopped: %s", e)
            break
        for raw in rows:
            m, _, _ = upsert_fixture(db, raw)
            touched_leagues.add(m.league_id)
            n += 1
        db.commit()
        _sync_top_scorers(db, client, api_league, season)
    for lid in touched_leagues:
        stats.recompute_team_statistics(db, lid)
    generate_predictions(db)
    log.info("Job 1: synced %d fixtures", n)
    return n


def _sync_top_scorers(db: Session, client: ApiFootballClient, api_league: int, season: int) -> None:
    lg = db.scalars(select(League).where(League.api_league_id == api_league)).first()
    if lg is None:
        return
    try:
        rows = client.get("/players/topscorers", {"league": api_league, "season": season})
    except Exception as e:
        log.warning("Top scorers for league %s skipped: %s", api_league, e)
        return
    db.query(TopScorer).filter(TopScorer.league_id == lg.id, TopScorer.season == season).delete()
    for rank, row in enumerate(rows[:20], start=1):
        player, st = row.get("player") or {}, (row.get("statistics") or [{}])[0]
        team_info = st.get("team") or {}
        team = upsert_team(db, {"api_id": team_info["id"], "name": team_info.get("name"), "logo": team_info.get("logo")}, lg) if team_info.get("id") else None
        db.add(TopScorer(league_id=lg.id, season=season, rank=rank, player_name=player.get("name") or "?",
                         player_photo=player.get("photo"), team_id=team.id if team else None,
                         goals=(st.get("goals") or {}).get("total") or 0))
    db.commit()


def _live_candidates(db: Session) -> list[Match]:
    now = utcnow()
    live_league_ids = [lg.id for lg in db.scalars(select(League).where(League.api_league_id.in_(settings.live_leagues)))]
    return list(db.scalars(select(Match).where(
        Match.league_id.in_(live_league_ids),
        or_(Match.status == LIVE,
            (Match.status == SCHEDULED) & (Match.match_date <= now + timedelta(minutes=5)) & (Match.match_date >= now - timedelta(hours=3))),
    )))


def poll_live(db: Session) -> list[dict]:
    candidates = _live_candidates(db)
    if not candidates:
        return []
    if not can_request(db):
        log.warning("Job 2 skipped: quota guard")
        return []
    client = ApiFootballClient(db)
    payloads, seen = [], set()
    try:
        rows = client.get("/fixtures", {"live": "-".join(map(str, settings.live_leagues))})
        for raw in rows:
            m, changed, new = upsert_fixture(db, raw)
            seen.add(m.id)
            if changed:
                payloads.append(_payload(m, new))
        db.commit()
        ended = [m for m in candidates if m.status == LIVE and m.id not in seen and m.api_fixture_id]
        if ended and can_request(db):
            ids = "-".join(str(m.api_fixture_id) for m in ended[:20])
            for raw in client.get("/fixtures", {"ids": ids}):
                m, changed, new = upsert_fixture(db, raw)
                if changed:
                    payloads.append(_payload(m, new))
            db.commit()
            for lid in {m.league_id for m in ended if m.status == FINISHED}:
                stats.recompute_team_statistics(db, lid)
    except QuotaExceeded as e:
        log.warning("Job 2 stopped: %s", e)
    return payloads
