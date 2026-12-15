from __future__ import annotations

import logging
from datetime import date, datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import utcnow
from ..models import FINISHED, LIVE, SCHEDULED, ApiCache, League, Match, MatchEvent, MatchExtra, Team, TopScorer
from ..serializers import event_dict, match_summary
from . import stats
from .football_api import ApiFootballClient, QuotaExceeded, can_request, parse_fixture
from .match_extras import api_injuries, api_lineups, api_stats
from .prediction import generate_predictions

log = logging.getLogger(__name__)

LEAGUE_CODES = {39: "ENG", 140: "ESP", 61: "FRA", 135: "ITA", 78: "GER"}
PRIORITY = [2, 3, 848, 1, 4, 5, 15, 340, 341, 45, 48, 143, 137, 81, 66, 40, 88, 94, 144, 203, 179, 253, 307, 71, 128,
            13, 11, 17, 98, 292, 169, 10, 667]
COUNTRY_VI = {
    "England": "Anh", "Spain": "Tây Ban Nha", "France": "Pháp", "Italy": "Ý", "Germany": "Đức", "World": "Thế giới",
    "Vietnam": "Việt Nam", "Netherlands": "Hà Lan", "Portugal": "Bồ Đào Nha", "Belgium": "Bỉ", "Scotland": "Scotland",
    "Turkey": "Thổ Nhĩ Kỳ", "USA": "Mỹ", "Brazil": "Brazil", "Argentina": "Argentina", "Saudi-Arabia": "Ả Rập Xê Út",
    "Japan": "Nhật Bản", "South-Korea": "Hàn Quốc", "China": "Trung Quốc", "Thailand": "Thái Lan", "Australia": "Úc",
    "Mexico": "Mexico", "Russia": "Nga", "Greece": "Hy Lạp", "Switzerland": "Thuỵ Sĩ", "Austria": "Áo",
    "Denmark": "Đan Mạch", "Sweden": "Thuỵ Điển", "Norway": "Na Uy", "Poland": "Ba Lan", "Indonesia": "Indonesia",
    "Malaysia": "Malaysia", "Singapore": "Singapore", "Egypt": "Ai Cập", "Morocco": "Maroc", "Ukraine": "Ukraina",
    "Croatia": "Croatia", "Czech-Republic": "Séc", "Ireland": "Ireland", "Wales": "Xứ Wales", "India": "Ấn Độ",
}


def _short(name: str) -> str:
    words = [w for w in name.replace(".", " ").split() if w[0].isalpha()]
    if len(words) >= 2:
        return "".join(w[0] for w in words[:3]).upper()
    return name[:3].upper()


def league_sort(api_id: int) -> int:
    if api_id in settings.tracked_leagues:
        return settings.tracked_leagues.index(api_id)
    if api_id in PRIORITY:
        return 10 + PRIORITY.index(api_id)
    return 1000


def cache_fresh(db: Session, key: str, ttl: timedelta) -> bool:
    row = db.get(ApiCache, key)
    return row is not None and row.fetched_at > utcnow() - ttl


def cache_get(db: Session, key: str):
    row = db.get(ApiCache, key)
    return row.payload if row else None


def cache_mark(db: Session, key: str, payload=None) -> None:
    row = db.get(ApiCache, key)
    if row is None:
        db.add(ApiCache(key=key, fetched_at=utcnow(), payload=payload))
    else:
        row.fetched_at, row.payload = utcnow(), payload
    db.commit()


def upsert_league(db: Session, info: dict) -> League:
    lg = db.scalars(select(League).where(League.api_league_id == info["api_id"])).first()
    if lg is None:
        lg = League(api_league_id=info["api_id"], name=info["name"], code=LEAGUE_CODES.get(info["api_id"], "INT"),
                    country=COUNTRY_VI.get(info.get("country"), info.get("country") or ""),
                    season=info.get("season") or settings.season, sort_order=league_sort(info["api_id"]))
        db.add(lg)
        db.flush()
    lg.logo_url = info.get("logo") or lg.logo_url
    lg.sort_order = league_sort(info["api_id"])
    if info["api_id"] in LEAGUE_CODES:
        lg.code = LEAGUE_CODES[info["api_id"]]
    lg.country_flag = info.get("flag") or lg.country_flag
    lg.type = info.get("type") or lg.type
    if info.get("current_season"):
        lg.season = info["current_season"]
    elif info.get("season") and info["season"] > (lg.season or 0):
        lg.season = info["season"]
    return lg


def upsert_team(db: Session, info: dict, league: League, season: int | None = None) -> Team:
    t = db.scalars(select(Team).where(Team.api_team_id == info["api_id"])).first()
    if t is None:
        t = Team(api_team_id=info["api_id"], name=info["name"], short_name=_short(info["name"]), league_id=league.id)
        db.add(t)
        db.flush()
    t.logo_url = info.get("logo") or t.logo_url
    if t.league_id != league.id and league.type == "League" and season is not None:
        cur = t.league
        if cur is None or cur.type != "League" or season > cur.season or (season == cur.season and not db.scalars(
                select(Match.id).where(Match.league_id == cur.id, Match.season == season,
                                       or_(Match.home_team_id == t.id, Match.away_team_id == t.id)).limit(1)).first()):
            t.league_id = league.id
    return t


def upsert_fixture(db: Session, raw: dict) -> tuple[Match, bool, list[MatchEvent]]:
    p = parse_fixture(raw)
    lg = upsert_league(db, p["league"])
    season = p["league"]["season"] or settings.season
    home, away = upsert_team(db, p["home"], lg, season), upsert_team(db, p["away"], lg, season)
    m = db.scalars(select(Match).where(Match.api_fixture_id == p["api_fixture_id"])).first()
    if m is None:
        m = Match(api_fixture_id=p["api_fixture_id"], league_id=lg.id, home_team_id=home.id, away_team_id=away.id,
                  season=season, match_date=p["match_date"])
        db.add(m)
        db.flush()
    before = (m.status, m.status_short, m.current_minute, m.home_score_live, m.away_score_live, m.match_date)
    m.match_date, m.round, m.venue = p["match_date"], p["league"]["round"], p["venue"]
    m.status, m.status_short, m.current_minute = p["status"], p["status_short"], p["minute"]
    m.ht_home, m.ht_away = p["ht_home"], p["ht_away"]
    if m.status in (LIVE, FINISHED):
        m.home_score_live, m.away_score_live = p["goals_home"], p["goals_away"]
    if m.status == FINISHED:
        m.home_goals, m.away_goals = p["goals_home"] or 0, p["goals_away"] or 0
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
    if p.get("referee"):
        ex = m.extra or MatchExtra(match_id=m.id)
        ex.referee = p["referee"]
        m.extra = ex
    return m, changed or bool(new_events), new_events


def upsert_many(db: Session, rows: list[dict]) -> list[Match]:
    out = [upsert_fixture(db, raw)[0] for raw in rows]
    db.commit()
    return out


def _payload(m: Match, events: list[MatchEvent]) -> dict:
    return {"match": match_summary(m), "events": [event_dict(e, m) for e in events]}


def _safe(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except QuotaExceeded as e:
        log.warning("%s skipped: %s", fn.__name__, e)
    except Exception:
        log.exception("%s failed", fn.__name__)
    return None


def sync_leagues(db: Session, force: bool = False) -> int:
    if not force and cache_fresh(db, "leagues:current", timedelta(hours=24)):
        return 0
    rows = ApiFootballClient(db).get("/leagues", {"current": "true"})
    for row in rows:
        lg, country = row.get("league") or {}, row.get("country") or {}
        current = next((s["year"] for s in row.get("seasons") or [] if s.get("current")), None)
        if not lg.get("id"):
            continue
        upsert_league(db, {"api_id": lg["id"], "name": lg["name"], "type": lg.get("type"), "logo": lg.get("logo"),
                           "country": country.get("name"), "flag": country.get("flag"), "current_season": current})
    db.commit()
    cache_mark(db, "leagues:current")
    return len(rows)


def sync_league_season(db: Session, api_league: int, season: int, ttl: timedelta | None = None) -> int:
    key = f"league:{api_league}:{season}"
    if ttl is not None and cache_fresh(db, key, ttl):
        return 0
    rows = ApiFootballClient(db).get("/fixtures", {"league": api_league, "season": season})
    ms = upsert_many(db, rows)
    cache_mark(db, key)
    for lid in {m.league_id for m in ms}:
        if any(m.status == FINISHED for m in ms):
            stats.recompute_team_statistics(db, lid)
    return len(rows)


def _day_ttl(day: date) -> timedelta:
    today = datetime.now(settings.tz).date()
    if day < today - timedelta(days=1):
        return timedelta(days=3)
    if day <= today + timedelta(days=1):
        return timedelta(minutes=15)
    return timedelta(hours=3)


def sync_day(db: Session, day: date, force: bool = False) -> int:
    key = f"day:{day.isoformat()}"
    if not force and cache_fresh(db, key, _day_ttl(day)):
        return 0
    rows = ApiFootballClient(db).get("/fixtures", {"date": day.isoformat(), "timezone": settings.timezone})
    upsert_many(db, rows)
    cache_mark(db, key)
    return len(rows)


def ensure_day(db: Session, day: date) -> None:
    if settings.demo_mode:
        return
    _safe(sync_day, db, day)


def sync_window(db: Session) -> int:
    today = datetime.now(settings.tz).date()
    n = 0
    for d in range(-settings.sync_days_back, settings.sync_days_ahead + 1):
        n += sync_day(db, today + timedelta(days=d)) or 0
    return n


def sync_fixtures(db: Session, season: int | None = None) -> int:
    client = ApiFootballClient(db)
    season = season or settings.season
    n = 0
    _safe(sync_leagues, db)
    for api_league in settings.tracked_leagues:
        lg = db.scalars(select(League).where(League.api_league_id == api_league)).first()
        s = season if lg is None else (lg.season or season)
        got = _safe(sync_league_season, db, api_league, s)
        if got is None:
            break
        n += got
        _sync_top_scorers(db, client, api_league, s)
    n += _safe(sync_window, db) or 0
    generate_predictions(db)
    log.info("Job 1: synced %d fixtures", n)
    return n


def backfill(db: Session, seasons: list[int] | None = None) -> int:
    n = 0
    for season in seasons or settings.history:
        for api_league in settings.tracked_leagues:
            n += _safe(sync_league_season, db, api_league, season, timedelta(days=30)) or 0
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


def ensure_team(db: Session, team: Team) -> None:
    if settings.demo_mode or not team.api_team_id:
        return

    def run():
        season = team.league.season if team.league else settings.season
        key = f"team:{team.api_team_id}:{season}"
        if cache_fresh(db, key, timedelta(hours=6)):
            return
        client = ApiFootballClient(db)
        upsert_many(db, client.get("/fixtures", {"team": team.api_team_id, "season": season}))
        if len(stats.finished_for_team(db, team.id, limit=10)) < 10:
            upsert_many(db, client.get("/fixtures", {"team": team.api_team_id, "last": 10}))
        cache_mark(db, key)

    _safe(run)


def ensure_h2h(db: Session, m: Match) -> None:
    a, b = m.home_team.api_team_id, m.away_team.api_team_id
    if settings.demo_mode or not a or not b:
        return

    def run():
        key = f"h2h:{min(a, b)}-{max(a, b)}"
        if cache_fresh(db, key, timedelta(hours=24)):
            return
        upsert_many(db, ApiFootballClient(db).get("/fixtures/headtohead", {"h2h": f"{a}-{b}", "last": 20}))
        cache_mark(db, key)

    _safe(run)


def _detail_ttl(m: Match) -> timedelta | None:
    if m.status == FINISHED:
        return timedelta(days=365) if (m.extra and m.extra.stats_source == "api") else timedelta(minutes=5)
    if m.status == LIVE:
        return timedelta(seconds=55)
    if m.match_date - utcnow() < timedelta(hours=2):
        return timedelta(minutes=10)
    return timedelta(hours=6)


def ensure_fixture_detail(db: Session, m: Match) -> None:
    if settings.demo_mode or not m.api_fixture_id:
        return

    def run():
        key = f"fixture:{m.api_fixture_id}"
        if cache_fresh(db, key, _detail_ttl(m)):
            return
        client = ApiFootballClient(db)
        rows = client.get("/fixtures", {"id": m.api_fixture_id})
        if not rows:
            cache_mark(db, key)
            return
        raw = rows[0]
        upsert_fixture(db, raw)
        ex = m.extra or MatchExtra(match_id=m.id)
        home_api = m.home_team.api_team_id
        st = api_stats(raw.get("statistics") or [], home_api)
        if st:
            ex.stats, ex.stats_source = st, "api"
        lu = api_lineups(raw, home_api)
        missing = ex.lineups.get("_missing") if ex.lineups else None
        if m.status != FINISHED and cache_get(db, key) is None:
            inj = _safe(client.get, "/injuries", {"fixture": m.api_fixture_id})
            if inj is not None:
                missing = api_injuries(inj, home_api)
        if lu:
            if missing:
                lu["home"]["missing"], lu["away"]["missing"] = missing["home"], missing["away"]
            ex.lineups, ex.lineups_source = lu, "api"
        elif missing and (missing["home"] or missing["away"]):
            ex.lineups = {"_missing": missing}
        m.extra = ex
        db.commit()
        cache_mark(db, key, {"ok": True})

    _safe(run)


def ensure_league(db: Session, lg: League) -> dict | None:
    if settings.demo_mode or not lg.api_league_id:
        return None
    _safe(sync_league_season, db, lg.api_league_id, lg.season, timedelta(hours=6))
    if lg.api_league_id in settings.tracked_leagues:
        return None
    key = f"standings:{lg.api_league_id}:{lg.season}"
    if not cache_fresh(db, key, timedelta(hours=6)):
        rows = _safe(ApiFootballClient(db).get, "/standings", {"league": lg.api_league_id, "season": lg.season})
        if rows is not None:
            groups = ((rows[0].get("league") or {}).get("standings") or []) if rows else []
            cache_mark(db, key, groups)
    return {"groups": cache_get(db, key) or []}


def _live_candidates(db: Session) -> list[Match]:
    now = utcnow()
    q = select(Match).where(or_(
        Match.status == LIVE,
        (Match.status == SCHEDULED) & (Match.match_date <= now + timedelta(minutes=5)) & (Match.match_date >= now - timedelta(hours=3)),
    ))
    if not settings.live_all:
        ids = [lg.id for lg in db.scalars(select(League).where(League.api_league_id.in_(settings.live_leagues)))]
        q = q.where(Match.league_id.in_(ids))
    return list(db.scalars(q))


def poll_live(db: Session) -> list[dict]:
    candidates = _live_candidates(db)
    if not candidates:
        return []
    if not can_request(db):
        log.warning("Job 2 skipped: quota guard")
        return []
    client = ApiFootballClient(db)
    payloads, seen = [], set()
    live_param = "all" if settings.live_all else "-".join(map(str, settings.live_leagues))
    try:
        rows = client.get("/fixtures", {"live": live_param})
        for raw in rows:
            m, changed, new = upsert_fixture(db, raw)
            seen.add(m.id)
            if changed:
                payloads.append(_payload(m, new))
        db.commit()
        ended = [m for m in candidates if m.status in (LIVE, SCHEDULED) and m.id not in seen and m.api_fixture_id
                 and m.match_date <= utcnow()]
        for i in range(0, min(len(ended), 60), 20):
            if not can_request(db):
                break
            ids = "-".join(str(m.api_fixture_id) for m in ended[i:i + 20])
            for raw in client.get("/fixtures", {"ids": ids}):
                m, changed, new = upsert_fixture(db, raw)
                if changed:
                    payloads.append(_payload(m, new))
            db.commit()
        tracked = {lg.id for lg in db.scalars(select(League).where(League.api_league_id.in_(settings.tracked_leagues)))}
        for lid in {m.league_id for m in ended if m.status == FINISHED} & tracked:
            stats.recompute_team_statistics(db, lid)
    except QuotaExceeded as e:
        log.warning("Job 2 stopped: %s", e)
    return payloads
