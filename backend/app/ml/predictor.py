from __future__ import annotations

import difflib
import json
import logging
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb

from ..config import settings
from .data import load_all
from .features import FEATURE_LABELS, FeatureBuilder
from .poisson import outcome_probs, score_matrix, top_scores

log = logging.getLogger(__name__)
ARTIFACT = settings.artifacts_dir / "model.joblib"
ALIASES = json.loads((Path(__file__).parent / "team_aliases.json").read_text(encoding="utf-8"))


class Predictor:
    def __init__(self) -> None:
        self.bundle = joblib.load(ARTIFACT)
        self.mtime = ARTIFACT.stat().st_mtime
        self.builder = FeatureBuilder()
        for r in load_all().itertuples(index=False):
            self.builder.update(r.home, r.away, r.date, r.season, r.hg, r.ag)
        self.known = list(self.builder.teams)

    @property
    def version(self) -> str:
        return self.bundle["version"]

    @property
    def kind(self) -> str:
        return self.bundle["kind"]

    def resolve(self, name: str) -> str | None:
        if name in self.builder.teams:
            return name
        alias = ALIASES.get(name)
        if alias in self.builder.teams:
            return alias
        match = difflib.get_close_matches(name, self.known, n=1, cutoff=0.6)
        return match[0] if match else None

    def _contributions(self, X: pd.DataFrame) -> np.ndarray:
        clf, kind = self.bundle["clf"], self.kind
        nf = X.shape[1]
        if kind == "xgboost":
            c = clf.get_booster().predict(xgb.DMatrix(X), pred_contribs=True)
            return np.asarray(c)[0][:, :nf]
        if kind == "lightgbm":
            c = np.asarray(clf.predict(X, pred_contrib=True)).reshape(3, nf + 1)
            return c[:, :nf]
        imputer, scaler, lr = clf[0], clf[1], clf[2]
        z = scaler.transform(imputer.transform(X))[0]
        return lr.coef_ * z

    def predict(self, home: str, away: str, when: datetime, season: int) -> dict | None:
        h, a = self.resolve(home), self.resolve(away)
        if not h or not a:
            log.warning("Cannot map teams to history: %s -> %s, %s -> %s", home, h, away, a)
            return None
        return self._predict_features(self.builder.features(h, a, when, season))

    def predict_as_of(self, targets: list[tuple[object, str, str, datetime, int]]) -> dict[object, dict]:
        resolved = []
        for key, home, away, when, season in targets:
            h, a = self.resolve(home), self.resolve(away)
            if h and a:
                resolved.append((when, key, h, a, season))
        resolved.sort(key=lambda x: x[0])
        builder = FeatureBuilder()
        rows = list(load_all().itertuples(index=False))
        i, out = 0, {}
        for when, key, h, a, season in resolved:
            day = when.date()
            while i < len(rows) and rows[i].date.date() < day:
                r = rows[i]
                builder.update(r.home, r.away, r.date, r.season, r.hg, r.ag)
                i += 1
            if h in builder.teams and a in builder.teams:
                out[key] = self._predict_features(builder.features(h, a, when, season))
        return out

    def _predict_features(self, feats: dict) -> dict:
        cols = self.bundle["features"]
        X = pd.DataFrame([[feats[c] for c in cols]], columns=cols)

        proba = self.bundle["clf"].predict_proba(X)[0]
        lam_h = float(self.bundle["poisson_home"].predict(X)[0])
        lam_a = float(self.bundle["poisson_away"].predict(X)[0])
        m = score_matrix(lam_h, lam_a, self.bundle["rho"])

        contrib = self._contributions(X)
        tilt = contrib[0] - contrib[2]
        order = np.argsort(np.abs(tilt))[::-1][:5]
        top = float(np.abs(tilt[order[0]])) or 1.0
        factors = [
            {
                "feature": cols[i],
                "label": FEATURE_LABELS.get(cols[i], cols[i]),
                "impact": round(float(abs(tilt[i]) / top), 3),
                "favours": "home" if tilt[i] > 0.02 * top else ("away" if tilt[i] < -0.02 * top else "neutral"),
            }
            for i in order
        ]
        weights = np.asarray(self.bundle.get("weights", (1.0, 1.0, 1.0)))
        pick = ("home", "draw", "away")[int(np.argmax(proba * weights))]
        return {
            "pick": pick,
            "p_home": float(proba[0]), "p_draw": float(proba[1]), "p_away": float(proba[2]),
            "lam_home": lam_h, "lam_away": lam_a,
            "top_scores": top_scores(m, 3),
            "factors": factors,
            "model_name": {"xgboost": "XGBoost", "lightgbm": "LightGBM", "logreg": "Logistic Regression"}[self.kind],
            "version": self.version,
            "score_outcomes": outcome_probs(m),
        }


_instance: Predictor | None = None


def get_predictor() -> Predictor | None:
    global _instance
    if not ARTIFACT.exists():
        return None
    try:
        if _instance is None or ARTIFACT.stat().st_mtime != _instance.mtime:
            _instance = Predictor()
    except FileNotFoundError as e:
        log.warning("Predictor unavailable: %s", e)
        return None
    return _instance
