from __future__ import annotations

from datetime import datetime

from .models import League, Match, MatchEvent, Prediction, Team


def iso(dt: datetime | None) -> str | None:
    return dt.isoformat() + "Z" if dt else None


def team_dict(t: Team) -> dict:
    return {"id": t.id, "name": t.name, "short": t.short_name, "color": t.color, "logo": t.logo_url, "venue": t.venue}


def league_dict(lg: League) -> dict:
    return {"id": lg.id, "name": lg.name, "country": lg.country, "code": lg.code, "season": lg.season, "logo": lg.logo_url,
            "flag": lg.country_flag, "type": lg.type}


def prediction_brief(p: Prediction | None) -> dict | None:
    if p is None:
        return None
    return {"p_home": p.p_home, "p_draw": p.p_draw, "p_away": p.p_away}


def prediction_full(p: Prediction | None, weights: list[float] | None = None) -> dict | None:
    if p is None:
        return None
    w = weights or [1.0, 1.0, 1.0]
    scores = [p.p_home * w[0], p.p_draw * w[1], p.p_away * w[2]]
    return {
        "pick": ("home", "draw", "away")[scores.index(max(scores))],
        "p_home": p.p_home, "p_draw": p.p_draw, "p_away": p.p_away,
        "expected_home_goals": p.expected_home_goals, "expected_away_goals": p.expected_away_goals,
        "top_scores": p.top_scores, "factors": p.factors or [], "preview_text": p.preview_text,
        "model": p.model_name, "created_at": iso(p.created_at), "retro": bool(p.retro),
    }


def match_summary(m: Match) -> dict:
    hs, as_ = m.score
    return {
        "id": m.id, "status": m.status, "status_short": m.status_short, "minute": m.current_minute,
        "kickoff": iso(m.match_date), "round": m.round, "venue": m.venue, "season": m.season,
        "league": league_dict(m.league), "home": team_dict(m.home_team), "away": team_dict(m.away_team),
        "score": {"home": hs, "away": as_},
        "ht": {"home": m.ht_home, "away": m.ht_away} if m.ht_home is not None else None,
        "prediction": prediction_brief(m.latest_prediction),
    }


def event_dict(e: MatchEvent, m: Match) -> dict:
    side = "home" if e.team_id == m.home_team_id else "away" if e.team_id == m.away_team_id else None
    return {
        "id": e.id, "minute": e.minute, "extra": e.extra_minute, "type": e.event_type, "side": side,
        "player": e.player_name, "detail": e.detail,
    }
