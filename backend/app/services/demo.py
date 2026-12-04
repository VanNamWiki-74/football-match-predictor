"""Demo mode: simulate live matches when there is no API key
(or no real match is live during the defence). 1 tick = 1 match minute."""

from __future__ import annotations

import random

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import utcnow
from ..models import FINISHED, LIVE, SCHEDULED, Match, MatchEvent
from ..serializers import event_dict, match_summary
from . import stats

SQUADS = {
    "Manchester City": ["E. Haaland", "P. Foden", "Rodri", "B. Silva", "J. Doku", "R. Dias", "O. Marmoush"],
    "Tottenham": ["D. Solanke", "J. Maddison", "C. Romero", "B. Johnson", "M. van de Ven", "P. Sarr"],
    "Arsenal": ["B. Saka", "M. Ødegaard", "D. Rice", "K. Havertz", "V. Gyökeres", "G. Martinelli"],
    "Chelsea": ["C. Palmer", "E. Fernández", "M. Caicedo", "J. Pedro", "L. Delap", "R. James"],
    "Liverpool": ["M. Salah", "F. Wirtz", "A. Mac Allister", "V. van Dijk", "C. Gakpo", "H. Ekitike"],
    "Real Madrid": ["K. Mbappé", "Vinícius Jr", "J. Bellingham", "F. Valverde", "A. Tchouaméni", "Rodrygo"],
    "Barcelona": ["R. Lewandowski", "Lamine Yamal", "Raphinha", "Pedri", "F. de Jong", "F. Torres"],
    "Paris SG": ["O. Dembélé", "Vitinha", "K. Kvaratskhelia", "A. Hakimi", "J. Neves", "D. Doué"],
    "Marseille": ["M. Greenwood", "A. Rabiot", "P. Højbjerg", "A. Gouiri", "M. Balerdi"],
}


def squad(team_name: str) -> list[str]:
    return SQUADS.get(team_name) or [f"Cầu thủ số {n}" for n in (7, 8, 9, 10, 11, 14, 17, 19, 20)]


def _event(m: Match, side: str, kind: str, rng: random.Random, detail: str | None = None) -> MatchEvent:
    team = m.home_team if side == "home" else m.away_team
    player = rng.choice(squad(team.name))
    minute = m.current_minute or 0
    e = MatchEvent(match_id=m.id, minute=minute, event_type=kind, team_id=team.id, player_name=player,
                   detail=detail, event_key=f"demo|{minute}|{kind}|{team.id}|{player}|{rng.random():.6f}")
    m.events.append(e)
    return e


def demo_tick(db: Session, rng: random.Random | None = None) -> list[dict]:
    rng = rng or random.Random()
    now = utcnow()
    payloads: list[dict] = []

    # Kick off scheduled matches whose time has come
    for m in db.scalars(select(Match).where(Match.status == SCHEDULED, Match.match_date <= now)):
        m.status, m.status_short, m.current_minute = LIVE, "1H", 1
        m.home_score_live = m.away_score_live = 0
        payloads.append({"match": None, "_m": m, "events": []})

    for m in db.scalars(select(Match).where(Match.status == LIVE)):
        new: list[MatchEvent] = []
        if m.status_short == "HT":
            m.status_short, m.current_minute = "2H", 46
        else:
            m.current_minute = (m.current_minute or 0) + 1
            if m.status_short == "1H" and m.current_minute > 45:
                m.status_short, m.current_minute = "HT", 45
                m.ht_home, m.ht_away = m.home_score_live, m.away_score_live
            elif m.current_minute > 90:
                m.status, m.status_short, m.current_minute = FINISHED, "FT", 90
                m.home_goals, m.away_goals = m.home_score_live or 0, m.away_score_live or 0
            else:
                pred = m.latest_prediction
                p_home = (pred.p_home + 0.5 * pred.p_draw) if pred else 0.55
                if rng.random() < 0.028:  # ~2.5 goals per match
                    side = "home" if rng.random() < p_home else "away"
                    scorer_team = m.home_team if side == "home" else m.away_team
                    assist = rng.choice(squad(scorer_team.name))
                    e = _event(m, side, "goal", rng, f"Kiến tạo: {assist}")
                    if e.player_name == assist:
                        e.detail = None
                    if side == "home":
                        m.home_score_live = (m.home_score_live or 0) + 1
                    else:
                        m.away_score_live = (m.away_score_live or 0) + 1
                    new.append(e)
                if rng.random() < 0.035:
                    new.append(_event(m, rng.choice(["home", "away"]), "yellow_card", rng, "Phạm lỗi"))
                if rng.random() < 0.002:
                    new.append(_event(m, rng.choice(["home", "away"]), "red_card", rng, "Phạm lỗi nghiêm trọng"))
                if m.current_minute >= 55 and rng.random() < 0.06:
                    side = rng.choice(["home", "away"])
                    team = m.home_team if side == "home" else m.away_team
                    new.append(_event(m, side, "substitution", rng, f"Ra: {rng.choice(squad(team.name))}"))
        payloads.append({"match": None, "_m": m, "events": new})

    db.commit()
    finished_leagues = {p["_m"].league_id for p in payloads if p["_m"].status == FINISHED}
    for lid in finished_leagues:
        stats.recompute_team_statistics(db, lid)
    out = []
    for p in payloads:
        m = p["_m"]
        out.append({"match": match_summary(m), "events": [event_dict(e, m) for e in p["events"]]})
    return out
