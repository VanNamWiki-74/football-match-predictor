"""API-Football client + adapter.

* Every request goes through the quota guard (api_usage_log); when the day's
  budget minus a safety margin is used up, requests are refused instead of
  hitting HTTP 429 during a demo.
* parse_* functions turn API-Football JSON into our internal format, so if the
  API changes only this file needs to change.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy.orm import Session

from ..config import settings
from ..db import utcnow
from ..models import FINISHED, LIVE, POSTPONED, SCHEDULED, ApiUsageLog

log = logging.getLogger(__name__)

DIRECT_URL = "https://v3.football.api-sports.io"
RAPID_URL = "https://api-football-v1.p.rapidapi.com/v3"
RAPID_HOST = "api-football-v1.p.rapidapi.com"

LIVE_CODES = {"1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT", "SUSP"}
FINISHED_CODES = {"FT", "AET", "PEN"}
POSTPONED_CODES = {"PST", "CANC", "ABD", "AWD", "WO"}


class QuotaExceeded(RuntimeError):
    pass


# ---------------------------------------------------------------------------
# Quota
# ---------------------------------------------------------------------------
def usage_today(db: Session) -> ApiUsageLog:
    today = utcnow().date()
    row = db.query(ApiUsageLog).filter(ApiUsageLog.date == today).first()
    if row is None:
        row = ApiUsageLog(date=today, requests_used=0, requests_limit=settings.api_daily_limit, last_reset_at=utcnow())
        db.add(row)
        db.commit()
    return row


def remaining(db: Session) -> int:
    row = usage_today(db)
    return row.requests_limit - row.requests_used


def can_request(db: Session, n: int = 1) -> bool:
    return remaining(db) - n >= settings.api_safety_margin


# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------
class ApiFootballClient:
    def __init__(self, db: Session) -> None:
        self.db = db
        if settings.api_football_via_rapidapi:
            self.base = RAPID_URL
            self.headers = {"X-RapidAPI-Key": settings.api_football_key, "X-RapidAPI-Host": RAPID_HOST}
        else:
            self.base = DIRECT_URL
            self.headers = {"x-apisports-key": settings.api_football_key}

    def get(self, path: str, params: dict | None = None) -> list[dict]:
        if not settings.api_football_key:
            raise RuntimeError("API_FOOTBALL_KEY is not set (demo mode)")
        if not can_request(self.db):
            raise QuotaExceeded(f"API quota guard: only {remaining(self.db)} requests left today")
        row = usage_today(self.db)
        resp = httpx.get(f"{self.base}{path}", params=params, headers=self.headers, timeout=20)
        row.requests_used += 1
        # Trust the server's counter when it sends one
        left = resp.headers.get("x-ratelimit-requests-remaining")
        limit = resp.headers.get("x-ratelimit-requests-limit")
        if limit and limit.isdigit():
            row.requests_limit = int(limit)
        if left and left.isdigit():
            row.requests_used = max(row.requests_used, row.requests_limit - int(left))
        self.db.commit()
        resp.raise_for_status()
        data = resp.json()
        if data.get("errors"):
            raise RuntimeError(f"API-Football error: {data['errors']}")
        return data.get("response", [])


# ---------------------------------------------------------------------------
# Adapter
# ---------------------------------------------------------------------------
def map_status(short: str) -> str:
    if short in LIVE_CODES:
        return LIVE
    if short in FINISHED_CODES:
        return FINISHED
    if short in POSTPONED_CODES:
        return POSTPONED
    return SCHEDULED


def parse_fixture(raw: dict) -> dict:
    fx, lg, teams, goals = raw["fixture"], raw["league"], raw["teams"], raw["goals"]
    ht = (raw.get("score") or {}).get("halftime") or {}
    short = fx["status"]["short"]
    date = datetime.fromisoformat(fx["date"].replace("Z", "+00:00"))
    return {
        "api_fixture_id": fx["id"],
        "match_date": date.astimezone(timezone.utc).replace(tzinfo=None) if date.tzinfo else date,
        "venue": (fx.get("venue") or {}).get("name"),
        "status": map_status(short),
        "status_short": short,
        "minute": fx["status"].get("elapsed"),
        "league": {"api_id": lg["id"], "name": lg["name"], "country": lg.get("country"), "logo": lg.get("logo"),
                   "season": lg.get("season"), "round": lg.get("round")},
        "home": {"api_id": teams["home"]["id"], "name": teams["home"]["name"], "logo": teams["home"].get("logo")},
        "away": {"api_id": teams["away"]["id"], "name": teams["away"]["name"], "logo": teams["away"].get("logo")},
        "goals_home": goals.get("home"),
        "goals_away": goals.get("away"),
        "ht_home": ht.get("home"),
        "ht_away": ht.get("away"),
        "events": [parse_event(e) for e in raw.get("events") or []],
    }


def parse_event(e: dict) -> dict | None:
    typ, detail = (e.get("type") or "").lower(), e.get("detail") or ""
    if typ == "goal":
        if detail == "Missed Penalty":
            return None
        kind = "goal"
        extra = {"Own Goal": "Phản lưới nhà", "Penalty": "Phạt đền"}.get(detail)
        note = extra or (f"Kiến tạo: {e['assist']['name']}" if (e.get("assist") or {}).get("name") else None)
    elif typ == "card":
        kind = "red_card" if "Red" in detail else "yellow_card"
        note = e.get("comments")
    elif typ == "subst":
        kind = "substitution"
        # API-Football: player = player OUT, assist = player IN
        player_in = (e.get("assist") or {}).get("name")
        out = (e.get("player") or {}).get("name")
        return {
            "minute": e["time"]["elapsed"], "extra": e["time"].get("extra"), "type": kind,
            "team_api_id": (e.get("team") or {}).get("id"), "player": player_in or out,
            "detail": f"Ra: {out}" if out else None,
        }
    else:
        return None  # VAR etc. are not shown
    return {
        "minute": e["time"]["elapsed"], "extra": e["time"].get("extra"), "type": kind,
        "team_api_id": (e.get("team") or {}).get("id"), "player": (e.get("player") or {}).get("name"), "detail": note,
    }
