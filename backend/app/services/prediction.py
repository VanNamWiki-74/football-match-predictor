from __future__ import annotations

import logging
import math
from datetime import timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import utcnow
from ..ml.poisson import outcome_probs, score_matrix, top_scores
from ..ml.predictor import get_predictor
from ..models import FINISHED, SCHEDULED, League, Match, MLModel, Prediction
from . import stats
from .preview_text import build_preview

log = logging.getLogger(__name__)
BASELINE_NAME = "Elo + Poisson (baseline)"


def _league_goal_avgs(db: Session, m: Match) -> tuple[float, float]:
    ms = list(db.scalars(select(Match).where(Match.league_id == m.league_id, Match.status == FINISHED).limit(2000)))
    if len(ms) < 20:
        return 1.5, 1.2
    return sum(x.home_goals for x in ms) / len(ms), sum(x.away_goals for x in ms) / len(ms)


def baseline_predict(db: Session, m: Match) -> dict:
    h, a = m.home_team_id, m.away_team_id
    elo_h, elo_a = stats.current_elo(db, h, m.match_date), stats.current_elo(db, a, m.match_date)
    hf = stats.record(stats.form(db, h, m.match_date, 5))
    af = stats.record(stats.form(db, a, m.match_date, 5))
    avg_h, avg_a = _league_goal_avgs(db, m)
    g = (avg_h + avg_a) / 2

    def ratio(x):
        return math.sqrt((x if x is not None else g) / g) if g else 1.0

    elo_term = (elo_h + 60 - elo_a) / 800
    lam_h = max(0.2, avg_h * ratio(hf["gf_avg"]) * ratio(af["ga_avg"]) * 10 ** elo_term)
    lam_a = max(0.2, avg_a * ratio(af["gf_avg"]) * ratio(hf["ga_avg"]) * 10 ** -elo_term)
    mat = score_matrix(lam_h, lam_a, rho=-0.08)
    p_h, p_d, p_a = outcome_probs(mat)

    raw = {
        "elo_diff": (elo_h + 60 - elo_a) / 100,
        "h_ppg5": ((hf["points"] / hf["n"]) if hf["n"] else 1.4) - ((af["points"] / af["n"]) if af["n"] else 1.4),
        "h_gf5": (hf["gf_avg"] or g) - (af["gf_avg"] or g),
        "a_ga5": (af["ga_avg"] or g) - (hf["ga_avg"] or g),
    }
    labels = {"elo_diff": "Chênh lệch Elo", "h_ppg5": "Phong độ 5 trận", "h_gf5": "Hiệu quả ghi bàn", "a_ga5": "Hàng thủ"}
    top = max(abs(v) for v in raw.values()) or 1
    factors = sorted(
        (
            {"feature": k, "label": labels[k], "impact": round(abs(v) / top, 3),
             "favours": "home" if v > 0.05 * top else "away" if v < -0.05 * top else "neutral"}
            for k, v in raw.items()
        ),
        key=lambda f: -f["impact"],
    )
    return {
        "p_home": p_h, "p_draw": p_d, "p_away": p_a, "lam_home": lam_h, "lam_away": lam_a,
        "top_scores": top_scores(mat, 3), "factors": factors, "model_name": BASELINE_NAME, "version": "baseline",
    }


def predict_match(db: Session, m: Match, result: dict | None = None, retro: bool = False) -> Prediction:
    predictor = get_predictor() if result is None else None
    if predictor is not None:
        try:
            result = predictor.predict(m.home_team.name, m.away_team.name, m.match_date, m.season)
        except Exception:
            log.exception("Model prediction failed for match %s", m.id)
    model_id = None
    if result is None:
        result = baseline_predict(db, m)
    elif result.get("model_name") != BASELINE_NAME:
        active = db.scalars(select(MLModel).where(MLModel.is_active.is_(True))).first()
        model_id = active.id if active else None

    kickoff_local = m.match_date.replace(tzinfo=timezone.utc).astimezone(settings.tz)
    ctx = {
        "home": m.home_team.name, "away": m.away_team.name, "league": m.league.name, "round": m.round,
        "venue": m.venue, "kickoff_local": kickoff_local,
        "home_form": stats.record(stats.form(db, m.home_team_id, m.match_date, 5)),
        "away_form": stats.record(stats.form(db, m.away_team_id, m.match_date, 5)),
        "h2h": stats.h2h(db, m.home_team_id, m.away_team_id, m.match_date)["summary"],
        "home_home": stats.venue_record(db, m.home_team_id, "home", m.season, m.match_date),
        "away_away": stats.venue_record(db, m.away_team_id, "away", m.season, m.match_date),
        "pred": result,
    }
    p = Prediction(
        match_id=m.id, model_id=model_id, model_name=f"{result['model_name']} {result['version']}".strip(),
        p_home=round(result["p_home"], 4), p_draw=round(result["p_draw"], 4), p_away=round(result["p_away"], 4),
        expected_home_goals=round(result["lam_home"], 3), expected_away_goals=round(result["lam_away"], 3),
        top_scores=result["top_scores"], factors=result["factors"], preview_text=build_preview(ctx), retro=retro,
    )
    db.add(p)
    return p


def predicted_league_ids(db: Session) -> list[int]:
    if settings.demo_mode:
        return [lg.id for lg in db.scalars(select(League))]
    return [lg.id for lg in db.scalars(select(League).where(League.api_league_id.in_(settings.tracked_leagues)))]


def generate_predictions(db: Session, days_ahead: int = 8, force: bool = False) -> int:
    now = utcnow()
    ms = list(db.scalars(
        select(Match).where(Match.status == SCHEDULED, Match.match_date >= now - timedelta(hours=3),
                            Match.match_date <= now + timedelta(days=days_ahead),
                            Match.league_id.in_(predicted_league_ids(db)))
    ))
    n = 0
    for m in ms:
        latest = m.latest_prediction
        if latest and not force and latest.created_at > now - timedelta(hours=12):
            continue
        for old in list(m.predictions):
            db.delete(old)
        db.flush()
        predict_match(db, m)
        n += 1
    db.commit()
    return n


def generate_retro(db: Session, season: int | None = None, limit: int | None = None) -> int:
    predictor = get_predictor()
    if predictor is None:
        return 0
    q = (select(Match).where(Match.status == FINISHED, Match.league_id.in_(predicted_league_ids(db)), ~Match.predictions.any())
         .order_by(Match.match_date.desc()))
    if season:
        q = q.where(Match.season == season)
    if limit:
        q = q.limit(limit)
    ms = list(db.scalars(q))
    if not ms:
        return 0
    results = predictor.predict_as_of([(m.id, m.home_team.name, m.away_team.name, m.match_date, m.season) for m in ms])
    n = 0
    for m in ms:
        r = results.get(m.id)
        if r is None:
            continue
        predict_match(db, m, r, retro=True)
        n += 1
        if n % 100 == 0:
            db.commit()
    db.commit()
    return n
