"""Statistics computed from the matches stored in the database
(form, head-to-head, home/away records, standings, Elo history)."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from ..db import utcnow
from ..ml.features import ELO_HOME_ADV, ELO_K, ELO_START
from ..models import FINISHED, Match, Team, TeamStatistic

import math

# Table zones per league code: (champions league, europa league, relegation-from rank)
ZONES = {
    "ENG": (4, 5, 18), "ESP": (4, 5, 18), "ITA": (4, 5, 18), "GER": (4, 5, 17), "FRA": (3, 4, 17),
}


def _result(gf: int, ga: int) -> str:
    return "W" if gf > ga else ("D" if gf == ga else "L")


def finished_for_team(db: Session, team_id: int, before: datetime | None = None, limit: int | None = None,
                      venue: str = "all") -> list[Match]:
    cond = [Match.status == FINISHED]
    if venue == "home":
        cond.append(Match.home_team_id == team_id)
    elif venue == "away":
        cond.append(Match.away_team_id == team_id)
    else:
        cond.append(or_(Match.home_team_id == team_id, Match.away_team_id == team_id))
    if before is not None:
        cond.append(Match.match_date < before)
    q = select(Match).where(and_(*cond)).order_by(Match.match_date.desc())
    if limit:
        q = q.limit(limit)
    return list(db.scalars(q))


def team_view(m: Match, team_id: int) -> dict:
    """A finished match from one team's point of view."""
    home = m.home_team_id == team_id
    gf, ga = (m.home_goals, m.away_goals) if home else (m.away_goals, m.home_goals)
    opp = m.away_team if home else m.home_team
    return {
        "match_id": m.id, "date": m.match_date.isoformat() + "Z", "home": home, "result": _result(gf, ga),
        "gf": gf, "ga": ga, "opponent": {"id": opp.id, "name": opp.name, "short": opp.short_name},
        "score": f"{m.home_goals}–{m.away_goals}", "home_team": m.home_team.name, "away_team": m.away_team.name,
    }


def form(db: Session, team_id: int, before: datetime | None = None, n: int = 5) -> list[dict]:
    return [team_view(m, team_id) for m in finished_for_team(db, team_id, before, n)]


def record(games: list[dict]) -> dict:
    w = sum(g["result"] == "W" for g in games)
    d = sum(g["result"] == "D" for g in games)
    l = sum(g["result"] == "L" for g in games)
    n = len(games)
    gf, ga = sum(g["gf"] for g in games), sum(g["ga"] for g in games)
    return {
        "n": n, "w": w, "d": d, "l": l, "gf": gf, "ga": ga,
        "gf_avg": round(gf / n, 2) if n else None, "ga_avg": round(ga / n, 2) if n else None,
        "win_rate": round(w / n, 3) if n else None, "points": 3 * w + d,
    }


def venue_record(db: Session, team_id: int, venue: str, season: int | None = None, before: datetime | None = None) -> dict:
    games = finished_for_team(db, team_id, before, venue=venue)
    if season is not None:
        games = [m for m in games if m.season == season]
    return record([team_view(m, team_id) for m in games])


def h2h(db: Session, home_id: int, away_id: int, before: datetime | None = None, n: int = 5) -> dict:
    cond = [
        Match.status == FINISHED,
        or_(
            and_(Match.home_team_id == home_id, Match.away_team_id == away_id),
            and_(Match.home_team_id == away_id, Match.away_team_id == home_id),
        ),
    ]
    if before is not None:
        cond.append(Match.match_date < before)
    ms = list(db.scalars(select(Match).where(and_(*cond)).order_by(Match.match_date.desc()).limit(n)))
    games = [team_view(m, home_id) for m in ms]
    return {"summary": record(games), "matches": games}


def last_played(db: Session, team_id: int, before: datetime) -> datetime | None:
    ms = finished_for_team(db, team_id, before, 1)
    return ms[0].match_date if ms else None


# ---------------------------------------------------------------------------
# Standings
# ---------------------------------------------------------------------------
def standings(db: Session, league_id: int, season: int, venue: str = "all", code: str = "ENG") -> list[dict]:
    teams = list(db.scalars(select(Team).where(Team.league_id == league_id)))
    in_season = {tid for pair in db.execute(
        select(Match.home_team_id, Match.away_team_id).where(Match.league_id == league_id, Match.season == season)
    ) for tid in pair}
    if in_season:  # drop teams relegated / promoted out of this league
        teams = [t for t in teams if t.id in in_season]
    ms = list(db.scalars(
        select(Match).where(Match.league_id == league_id, Match.season == season, Match.status == FINISHED)
        .order_by(Match.match_date)
    ))
    rows = {t.id: {"team": t, "played": 0, "win": 0, "draw": 0, "lose": 0, "gf": 0, "ga": 0, "results": []} for t in teams}
    for m in ms:
        for tid, gf, ga, is_home in ((m.home_team_id, m.home_goals, m.away_goals, True), (m.away_team_id, m.away_goals, m.home_goals, False)):
            if tid not in rows or (venue == "home" and not is_home) or (venue == "away" and is_home):
                continue
            r = rows[tid]
            r["played"] += 1
            r["gf"] += gf
            r["ga"] += ga
            res = _result(gf, ga)
            r["win" if res == "W" else "draw" if res == "D" else "lose"] += 1
            r["results"].append(res)
    out = []
    for r in rows.values():
        r["points"] = 3 * r["win"] + r["draw"]
        r["gd"] = r["gf"] - r["ga"]
        out.append(r)
    out.sort(key=lambda r: (-r["points"], -r["gd"], -r["gf"], r["team"].name))
    cl, el, rel = ZONES.get(code, (4, 5, 18))
    result = []
    for i, r in enumerate(out, start=1):
        t = r["team"]
        zone = "cl" if i <= cl else "el" if i == el else "relegation" if i >= rel else None
        result.append({
            "rank": i, "team": {"id": t.id, "name": t.name, "short": t.short_name, "color": t.color, "logo": t.logo_url},
            "played": r["played"], "win": r["win"], "draw": r["draw"], "lose": r["lose"],
            "gf": r["gf"], "ga": r["ga"], "gd": r["gd"], "points": r["points"],
            "form": r["results"][-5:][::-1], "zone": zone,
        })
    return result


# ---------------------------------------------------------------------------
# Elo + rolling stats -> team_statistics table
# ---------------------------------------------------------------------------
def recompute_team_statistics(db: Session, league_id: int) -> None:
    """Replay the league's finished matches and rewrite team_statistics (Elo, rolling goals)."""
    ms = list(db.scalars(
        select(Match).where(Match.league_id == league_id, Match.status == FINISHED).order_by(Match.match_date)
    ))
    team_ids = {t for m in ms for t in (m.home_team_id, m.away_team_id)}
    if team_ids:
        db.query(TeamStatistic).filter(TeamStatistic.team_id.in_(team_ids)).delete(synchronize_session=False)
    elo: dict[int, float] = defaultdict(lambda: ELO_START)
    recent: dict[int, list[tuple[int, int]]] = defaultdict(list)
    for m in ms:
        h, a = m.home_team_id, m.away_team_id
        exp_h = 1 / (1 + 10 ** ((elo[a] - (elo[h] + ELO_HOME_ADV)) / 400))
        act_h = 1.0 if m.home_goals > m.away_goals else 0.5 if m.home_goals == m.away_goals else 0.0
        delta = ELO_K * (math.log(abs(m.home_goals - m.away_goals) + 1) + 1) * (act_h - exp_h)
        elo[h] += delta
        elo[a] -= delta
        recent[h].append((m.home_goals, m.away_goals))
        recent[a].append((m.away_goals, m.home_goals))
        for tid in (h, a):
            last5 = recent[tid][-5:]
            db.add(TeamStatistic(
                team_id=tid, match_id=m.id, match_date=m.match_date, elo_rating=round(elo[tid], 1),
                rolling_avg_goals_scored=round(sum(g[0] for g in last5) / len(last5), 3),
                rolling_avg_goals_conceded=round(sum(g[1] for g in last5) / len(last5), 3),
            ))
    db.commit()


def elo_history(db: Session, team_id: int, season_start: datetime | None = None) -> list[dict]:
    q = select(TeamStatistic).where(TeamStatistic.team_id == team_id).order_by(TeamStatistic.match_date)
    if season_start is not None:
        q = q.where(TeamStatistic.match_date >= season_start)
    return [{"date": s.match_date.isoformat() + "Z", "elo": s.elo_rating} for s in db.scalars(q)]


def current_elo(db: Session, team_id: int, before: datetime | None = None) -> float:
    q = select(TeamStatistic).where(TeamStatistic.team_id == team_id)
    if before is not None:
        q = q.where(TeamStatistic.match_date < before)
    s = db.scalars(q.order_by(TeamStatistic.match_date.desc()).limit(1)).first()
    return s.elo_rating if s else ELO_START


def rest_days(db: Session, team_id: int, when: datetime | None = None) -> int | None:
    when = when or utcnow()
    last = last_played(db, team_id, when)
    return (when - last).days if last else None
