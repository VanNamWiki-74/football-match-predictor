from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..config import settings
from ..db import utcnow
from ..models import FINISHED, LIVE, SCHEDULED, League, Match, MatchEvent, MLModel, Prediction, Team, TopScorer
from ..serializers import event_dict, iso, league_dict, match_summary, prediction_full, team_dict
from . import stats
from .match_extras import stats_payload

STATUS_FILTER = {"live": [LIVE], "scheduled": [SCHEDULED], "finished": [FINISHED]}


def _load():
    return (
        selectinload(Match.home_team), selectinload(Match.away_team), selectinload(Match.league),
        selectinload(Match.predictions),
    )


def local_day_range(day: str | None) -> tuple[datetime, datetime, str]:
    tz = settings.tz
    d = datetime.fromisoformat(day).date() if day else datetime.now(tz).date()
    start = datetime(d.year, d.month, d.day, tzinfo=tz).astimezone(timezone.utc).replace(tzinfo=None)
    return start, start + timedelta(days=1), d.isoformat()


def matches_by_day(db: Session, day: str | None, status: str | None, league_id: int | None) -> dict:
    start, end, d = local_day_range(day)
    q = select(Match).options(*_load()).where(Match.match_date >= start, Match.match_date < end)
    if league_id:
        q = q.where(Match.league_id == league_id)
    ms = list(db.scalars(q.order_by(Match.match_date)))
    counts = {"all": len(ms), **{k: sum(m.status in v for m in ms) for k, v in STATUS_FILTER.items()}}
    if status in STATUS_FILTER:
        ms = [m for m in ms if m.status in STATUS_FILTER[status]]
    groups: dict[int, dict] = {}
    for m in sorted(ms, key=lambda m: (m.league.sort_order, m.match_date)):
        g = groups.setdefault(m.league_id, {"league": league_dict(m.league), "matches": []})
        g["matches"].append(match_summary(m))
    return {"date": d, "counts": counts, "groups": list(groups.values())}


def leagues_list(db: Session) -> list[dict]:
    out = []
    for lg in db.scalars(select(League).order_by(League.sort_order)):
        live = db.query(Match).filter(Match.league_id == lg.id, Match.status == LIVE).count()
        out.append({**league_dict(lg), "live_count": live})
    return out


def featured_predictions(db: Session, limit: int = 3) -> list[dict]:
    now = utcnow()
    ms = list(db.scalars(select(Match).options(*_load()).where(
        Match.status == SCHEDULED, Match.match_date >= now, Match.match_date <= now + timedelta(days=2))))
    scored = []
    for m in ms:
        p = m.latest_prediction
        if p:
            best = max((p.p_home, "home"), (p.p_away, "away"))
            scored.append((best[0], best[1], m))
    scored.sort(key=lambda x: -x[0])
    return [{"match": match_summary(m), "pick": side, "probability": round(prob, 4)} for prob, side, m in scored[:limit]]


def _rank_map(db: Session, m: Match) -> dict[int, int]:
    table = stats.standings(db, m.league_id, m.season, code=m.league.code)
    return {r["team"]["id"]: r["rank"] for r in table}


def compare_teams(db: Session, a: Team, b: Team, before: datetime, season: int, league_code: str,
                  a_venue: str = "all", b_venue: str = "all") -> list[dict]:
    fa, fb = stats.record(stats.form(db, a.id, before, 5)), stats.record(stats.form(db, b.id, before, 5))
    va, vb = stats.venue_record(db, a.id, a_venue, season, before), stats.venue_record(db, b.id, b_venue, season, before)
    table = {r["team"]["id"]: r for r in stats.standings(db, a.league_id, season, code=league_code)} if a.league_id == b.league_id else {}
    ra, rb = stats.rest_days(db, a.id, before), stats.rest_days(db, b.id, before)

    def row(key, label, x, y, fmt="{:.0f}", higher_better=True, suffix=""):
        return {"key": key, "label": label, "home": None if x is None else fmt.format(x) + suffix,
                "away": None if y is None else fmt.format(y) + suffix, "home_value": x, "away_value": y,
                "higher_is_better": higher_better}

    venue_label = {"home": "sân nhà", "away": "sân khách", "all": "mùa này"}
    rows = [
        row("elo", "Điểm Elo", stats.current_elo(db, a.id, before), stats.current_elo(db, b.id, before)),
        row("gf5", "Bàn thắng TB (5 trận)", fa["gf_avg"], fb["gf_avg"], "{:.1f}"),
        row("ga5", "Bàn thua TB (5 trận)", fa["ga_avg"], fb["ga_avg"], "{:.1f}", higher_better=False),
        row("win_rate", f"Tỉ lệ thắng {venue_label[a_venue]} / {venue_label[b_venue]}" if a_venue != b_venue else f"Tỉ lệ thắng {venue_label[a_venue]}",
            None if va["win_rate"] is None else va["win_rate"] * 100, None if vb["win_rate"] is None else vb["win_rate"] * 100, suffix="%"),
    ]
    if table:
        rows.append(row("rank", "Thứ hạng hiện tại", table.get(a.id, {}).get("rank"), table.get(b.id, {}).get("rank"), higher_better=False))
        rows.append(row("points", "Điểm số", table.get(a.id, {}).get("points"), table.get(b.id, {}).get("points")))
    rows.append(row("rest", "Số ngày nghỉ", ra, rb))
    return rows


def _decision_weights(db: Session, model_id: int | None) -> list[float] | None:
    if model_id is None:
        return None
    model = db.get(MLModel, model_id)
    return ((model.details or {}).get("decision") or {}).get("weights") if model else None


def match_detail(db: Session, match_id: int) -> dict | None:
    m = db.get(Match, match_id)
    if m is None:
        return None
    before = m.match_date
    h2h = stats.h2h(db, m.home_team_id, m.away_team_id, before, 10)
    others = list(db.scalars(select(Match).options(*_load()).where(Match.status == LIVE, Match.id != m.id).limit(5)))
    recent = {"home": stats.form(db, m.home_team_id, before, 10), "away": stats.form(db, m.away_team_id, before, 10)}
    ex = m.extra
    pred = m.latest_prediction
    return {
        "match": match_summary(m),
        "events": [event_dict(e, m) for e in sorted(m.events, key=lambda e: (e.minute, e.extra_minute or 0, e.id))],
        "prediction": prediction_full(pred, _decision_weights(db, pred.model_id if pred else None)),
        "form": {"home": recent["home"][:5], "away": recent["away"][:5]},
        "recent": recent,
        "referee": ex.referee if ex else None,
        "stats": stats_payload(ex.stats, ex.stats_source) if ex else None,
        "lineups": ({**ex.lineups, "source": ex.lineups_source} if ex and ex.lineups else None),
        "h2h": h2h,
        "compare": compare_teams(db, m.home_team, m.away_team, before, m.season, m.league.code, "home", "away"),
        "other_live": [match_summary(x) for x in others],
    }


def league_standings(db: Session, league_id: int, venue: str) -> dict | None:
    lg = db.get(League, league_id)
    if lg is None:
        return None
    table = stats.standings(db, lg.id, lg.season, venue, lg.code)
    now = utcnow()
    upcoming = list(db.scalars(select(Match).options(*_load()).where(
        Match.league_id == lg.id, Match.status == SCHEDULED, Match.match_date >= now).order_by(Match.match_date).limit(6)))
    finished = list(db.scalars(select(Match).where(Match.league_id == lg.id, Match.season == lg.season, Match.status == FINISHED)))
    n = len(finished)
    season_stats = None
    if n:
        season_stats = {
            "matches": n,
            "goals_per_match": round(sum(m.home_goals + m.away_goals for m in finished) / n, 2),
            "home_win": round(sum(m.home_goals > m.away_goals for m in finished) / n, 3),
            "draw": round(sum(m.home_goals == m.away_goals for m in finished) / n, 3),
            "away_win": round(sum(m.home_goals < m.away_goals for m in finished) / n, 3),
        }
    played = max((r["played"] for r in table), default=0) if venue == "all" else None
    return {"league": league_dict(lg), "venue": venue, "round": played, "table": table,
            "upcoming": [match_summary(m) for m in upcoming], "season_stats": season_stats}


def team_detail(db: Session, team_id: int) -> dict | None:
    t = db.get(Team, team_id)
    if t is None:
        return None
    lg = t.league
    now = utcnow()
    table = stats.standings(db, lg.id, lg.season, code=lg.code)
    row = next((r for r in table if r["team"]["id"] == t.id), None)
    season_games = [m for m in stats.finished_for_team(db, t.id) if m.season == lg.season]
    season_start = min((m.match_date for m in season_games), default=None)
    rec = stats.record([stats.team_view(m, t.id) for m in season_games])
    clean = sum((m.away_goals if m.home_team_id == t.id else m.home_goals) == 0 for m in season_games)
    elo_hist = stats.elo_history(db, t.id, season_start)
    elo_now = stats.current_elo(db, t.id)
    elo_5_ago = elo_hist[-6]["elo"] if len(elo_hist) >= 6 else (elo_hist[0]["elo"] if elo_hist else elo_now)
    upcoming = list(db.scalars(select(Match).options(*_load()).where(
        (Match.home_team_id == t.id) | (Match.away_team_id == t.id), Match.status == SCHEDULED, Match.match_date >= now
    ).order_by(Match.match_date).limit(3)))
    opponents = [r["team"] for r in table if r["team"]["id"] != t.id]
    return {
        "team": team_dict(t), "league": league_dict(lg),
        "rank": row["rank"] if row else None, "points": row["points"] if row else None, "played": rec["n"],
        "elo": elo_now, "elo_change_5": round(elo_now - elo_5_ago, 1),
        "gf_avg": rec["gf_avg"], "ga_avg": rec["ga_avg"], "goals_for": rec["gf"], "goals_against": rec["ga"],
        "clean_sheets": clean, "form": stats.form(db, t.id, None, 5),
        "elo_history": elo_hist,
        "venues": {"home": stats.venue_record(db, t.id, "home", lg.season), "away": stats.venue_record(db, t.id, "away", lg.season)},
        "upcoming": [{**match_summary(m), "is_home": m.home_team_id == t.id} for m in upcoming],
        "opponents": opponents,
    }


def team_compare(db: Session, team_id: int, other_id: int) -> dict | None:
    a, b = db.get(Team, team_id), db.get(Team, other_id)
    if a is None or b is None:
        return None
    lg = a.league
    return {"team": team_dict(a), "other": team_dict(b), "rows": compare_teams(db, a, b, utcnow(), lg.season, lg.code)}


def model_info(db: Session) -> dict:
    m = db.scalars(select(MLModel).where(MLModel.is_active.is_(True))).first()
    if m is None:
        return {"available": False}
    return {
        "available": True, "id": m.id, "name": m.name, "version": m.version, "algorithm": m.algorithm,
        "trained_at": iso(m.trained_at), "accuracy": m.accuracy, "f1_score": m.f1_score,
        "log_loss": m.log_loss, "brier_score": m.brier_score, "details": m.details,
    }


def search(db: Session, q: str, limit: int = 8) -> dict:
    like = f"%{q.strip()}%"
    leagues = db.scalars(select(League).where(League.name.ilike(like)).order_by(League.sort_order).limit(5)).all()
    teams = db.scalars(select(Team).where(Team.name.ilike(like)).order_by(Team.name).limit(limit)).all()
    return {"leagues": [league_dict(lg) for lg in leagues], "teams": [team_dict(t) for t in teams]}


def upcoming_matches(db: Session, limit: int = 6) -> list[dict]:
    ms = db.scalars(select(Match).options(*_load()).where(Match.status == SCHEDULED, Match.match_date >= utcnow())
                    .order_by(Match.match_date).limit(limit))
    return [match_summary(m) for m in ms]


def top_scorers(db: Session, limit: int = 5) -> dict:
    leagues = {lg.id: lg for lg in db.scalars(select(League))}
    api_rows = [r for r in db.scalars(select(TopScorer).order_by(TopScorer.goals.desc(), TopScorer.rank))
                if r.league_id in leagues and r.season == leagues[r.league_id].season]
    teams = {t.id: t for t in db.scalars(select(Team))}
    if api_rows:
        rows = [{"player": r.player_name, "photo": r.player_photo, "goals": r.goals,
                 "team": team_dict(teams[r.team_id]) if r.team_id in teams else None,
                 "league": league_dict(leagues[r.league_id])} for r in api_rows[:limit]]
        return {"source": "api", "rows": rows}
    q = (select(MatchEvent.player_name, MatchEvent.team_id, func.count().label("goals"))
         .where(MatchEvent.event_type == "goal", MatchEvent.player_name.is_not(None),
                (MatchEvent.detail.is_(None)) | (MatchEvent.detail != "Phản lưới nhà"))
         .group_by(MatchEvent.player_name, MatchEvent.team_id).order_by(func.count().desc(), MatchEvent.player_name).limit(limit))
    rows = []
    for name, team_id, goals in db.execute(q):
        t = teams.get(team_id)
        rows.append({"player": name, "photo": None, "goals": goals, "team": team_dict(t) if t else None,
                     "league": league_dict(leagues[t.league_id]) if t and t.league_id in leagues else None})
    return {"source": "events", "rows": rows}


def _excerpt(text: str, n: int = 150) -> str:
    parts = [p for p in text.split("\n\n") if p.strip()]
    body = parts[0].split("\n", 1)[-1] if parts else ""
    return body if len(body) <= n else body[: n - 1].rsplit(" ", 1)[0] + "…"


def latest_previews(db: Session, limit: int = 4) -> list[dict]:
    preds = db.scalars(select(Prediction).options(selectinload(Prediction.match).options(*_load()))
                       .where(Prediction.preview_text.is_not(None)).order_by(Prediction.created_at.desc()).limit(limit * 5))
    out, seen = [], set()
    for p in preds:
        if p.match_id in seen:
            continue
        seen.add(p.match_id)
        m = p.match
        out.append({"id": p.id, "match": match_summary(m), "title": f"Nhận định {m.home_team.name} vs {m.away_team.name}",
                    "excerpt": _excerpt(p.preview_text or ""), "created_at": iso(p.created_at)})
        if len(out) == limit:
            break
    return out
