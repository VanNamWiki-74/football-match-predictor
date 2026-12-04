"""Score distribution: independent Poisson + Dixon-Coles low-score correction.

P(home=i, away=j) = Poisson(i; λ_home) × Poisson(j; λ_away) × τ(i, j)

τ only changes 0-0, 1-0, 0-1 and 1-1: plain Poisson under-estimates how often
tight, low-scoring results happen (Dixon & Coles, 1997).
"""

from __future__ import annotations

import numpy as np
from scipy.optimize import minimize_scalar
from scipy.stats import poisson

MAX_GOALS = 10


def tau(i: int, j: int, lam_h: float, lam_a: float, rho: float) -> float:
    if i == 0 and j == 0:
        return 1 - lam_h * lam_a * rho
    if i == 0 and j == 1:
        return 1 + lam_h * rho
    if i == 1 and j == 0:
        return 1 + lam_a * rho
    if i == 1 and j == 1:
        return 1 - rho
    return 1.0


def score_matrix(lam_h: float, lam_a: float, rho: float = 0.0, max_goals: int = MAX_GOALS) -> np.ndarray:
    goals = np.arange(max_goals + 1)
    m = np.outer(poisson.pmf(goals, lam_h), poisson.pmf(goals, lam_a))
    for i in (0, 1):
        for j in (0, 1):
            m[i, j] *= max(tau(i, j, lam_h, lam_a, rho), 1e-6)
    return m / m.sum()


def outcome_probs(m: np.ndarray) -> tuple[float, float, float]:
    """(home win, draw, away win) from a score matrix (rows = home goals)."""
    home = float(np.tril(m, -1).sum())
    draw = float(np.trace(m))
    away = float(np.triu(m, 1).sum())
    return home, draw, away


def top_scores(m: np.ndarray, k: int = 3) -> list[dict]:
    flat = np.argsort(m, axis=None)[::-1][:k]
    out = []
    for idx in flat:
        i, j = np.unravel_index(idx, m.shape)
        out.append({"home": int(i), "away": int(j), "p": round(float(m[i, j]), 4)})
    return out


def fit_rho(lam_h: np.ndarray, lam_a: np.ndarray, hg: np.ndarray, ag: np.ndarray) -> float:
    """Maximum-likelihood rho given already-fitted λs (only τ depends on rho)."""
    lam_h, lam_a, hg, ag = map(np.asarray, (lam_h, lam_a, hg, ag))

    def nll(rho: float) -> float:
        t = np.ones_like(lam_h, dtype=float)
        t = np.where((hg == 0) & (ag == 0), 1 - lam_h * lam_a * rho, t)
        t = np.where((hg == 0) & (ag == 1), 1 + lam_h * rho, t)
        t = np.where((hg == 1) & (ag == 0), 1 + lam_a * rho, t)
        t = np.where((hg == 1) & (ag == 1), 1 - rho, t)
        if np.any(t <= 0):
            return 1e12
        return -float(np.log(t).sum())

    res = minimize_scalar(nll, bounds=(-0.25, 0.25), method="bounded")
    return float(res.x)
