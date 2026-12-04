"""Leakage-free feature engineering.

Matches are replayed in date order. For each match the features are read from
the teams' state BEFORE the match, then the state is updated with the result.
This is the same guarantee as `groupby(team).shift(1).rolling(n)`: a match never
sees its own result or anything later.
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass, field
from datetime import datetime

import numpy as np
import pandas as pd

ELO_START = 1500.0
ELO_PROMOTED = 1440.0  # a team first seen after the first season is (usually) promoted
ELO_K = 20.0
ELO_HOME_ADV = 60.0
ELO_SEASON_REGRESSION = 0.2  # pull 20% back toward 1500 between seasons

FEATURES = [
    "elo_home", "elo_away", "elo_diff",
    "h_ppg5", "h_gf5", "h_ga5", "a_ppg5", "a_gf5", "a_ga5",
    "h_ppg10", "a_ppg10",
    "h_home_ppg5", "h_home_gf5", "h_home_ga5",
    "a_away_ppg5", "a_away_gf5", "a_away_ga5",
    "h2h_n", "h2h_home_ppg", "h2h_home_gd",
    "h_rest", "a_rest", "rest_diff",
    "h_season_n", "a_season_n",
]

# Vietnamese labels shown on the website (feature importance, "key factors")
FEATURE_LABELS = {
    "elo_home": "Điểm Elo đội chủ nhà",
    "elo_away": "Điểm Elo đội khách",
    "elo_diff": "Chênh lệch Elo",
    "h_ppg5": "Phong độ 5 trận (chủ)",
    "h_gf5": "Bàn thắng TB 5 trận (chủ)",
    "h_ga5": "Bàn thua TB 5 trận (chủ)",
    "a_ppg5": "Phong độ 5 trận (khách)",
    "a_gf5": "Bàn thắng TB 5 trận (khách)",
    "a_ga5": "Bàn thua TB 5 trận (khách)",
    "h_ppg10": "Phong độ 10 trận (chủ)",
    "a_ppg10": "Phong độ 10 trận (khách)",
    "h_home_ppg5": "Phong độ sân nhà (chủ)",
    "h_home_gf5": "Bàn thắng TB sân nhà (chủ)",
    "h_home_ga5": "Bàn thua TB sân nhà (chủ)",
    "a_away_ppg5": "Phong độ sân khách (khách)",
    "a_away_gf5": "Bàn thắng TB sân khách (khách)",
    "a_away_ga5": "Bàn thua TB sân khách (khách)",
    "h2h_n": "Số trận đối đầu",
    "h2h_home_ppg": "Thành tích đối đầu",
    "h2h_home_gd": "Hiệu số đối đầu",
    "h_rest": "Số ngày nghỉ (chủ)",
    "a_rest": "Số ngày nghỉ (khách)",
    "rest_diff": "Chênh lệch ngày nghỉ",
    "h_season_n": "Số trận đã đá mùa này (chủ)",
    "a_season_n": "Số trận đã đá mùa này (khách)",
}

RESULT_TO_CLASS = {"H": 0, "D": 1, "A": 2}


@dataclass
class _Game:
    gf: int
    ga: int

    @property
    def pts(self) -> int:
        return 3 if self.gf > self.ga else (1 if self.gf == self.ga else 0)


@dataclass
class _TeamState:
    elo: float = ELO_START
    season: int | None = None
    season_n: int = 0
    last_date: datetime | None = None
    all10: deque = field(default_factory=lambda: deque(maxlen=10))
    home5: deque = field(default_factory=lambda: deque(maxlen=5))
    away5: deque = field(default_factory=lambda: deque(maxlen=5))


def _avg(games, attr: str, n: int | None = None) -> float:
    g = list(games)[-n:] if n else list(games)
    if not g:
        return np.nan
    return float(np.mean([getattr(x, attr) for x in g]))


class FeatureBuilder:
    def __init__(self) -> None:
        self.teams: dict[str, _TeamState] = {}
        self.h2h: dict[tuple[str, str], deque] = defaultdict(lambda: deque(maxlen=5))
        self.first_season: int | None = None

    # ---- state -------------------------------------------------------------
    def _team(self, name: str, season: int) -> _TeamState:
        if self.first_season is None:
            self.first_season = season
        st = self.teams.get(name)
        if st is None:
            st = _TeamState(elo=ELO_START if season == self.first_season else ELO_PROMOTED, season=season)
            self.teams[name] = st
        if st.season != season:  # new season: regress Elo toward the mean
            st.elo = st.elo * (1 - ELO_SEASON_REGRESSION) + ELO_START * ELO_SEASON_REGRESSION
            st.season = season
            st.season_n = 0
        return st

    # ---- features ----------------------------------------------------------
    def features(self, home: str, away: str, date: datetime, season: int) -> dict[str, float]:
        h = self._team(home, season)
        a = self._team(away, season)
        key = tuple(sorted((home, away)))
        h2h_games = [(g if first == home else _Game(g.ga, g.gf)) for first, g in self.h2h[key]]

        def rest(st: _TeamState) -> float:
            if st.last_date is None:
                return np.nan
            return float(min((date - st.last_date).days, 14))

        f = {
            "elo_home": h.elo,
            "elo_away": a.elo,
            "elo_diff": h.elo + ELO_HOME_ADV - a.elo,
            "h_ppg5": _avg(h.all10, "pts", 5),
            "h_gf5": _avg(h.all10, "gf", 5),
            "h_ga5": _avg(h.all10, "ga", 5),
            "a_ppg5": _avg(a.all10, "pts", 5),
            "a_gf5": _avg(a.all10, "gf", 5),
            "a_ga5": _avg(a.all10, "ga", 5),
            "h_ppg10": _avg(h.all10, "pts"),
            "a_ppg10": _avg(a.all10, "pts"),
            "h_home_ppg5": _avg(h.home5, "pts"),
            "h_home_gf5": _avg(h.home5, "gf"),
            "h_home_ga5": _avg(h.home5, "ga"),
            "a_away_ppg5": _avg(a.away5, "pts"),
            "a_away_gf5": _avg(a.away5, "gf"),
            "a_away_ga5": _avg(a.away5, "ga"),
            "h2h_n": float(len(h2h_games)),
            "h2h_home_ppg": _avg(h2h_games, "pts"),
            "h2h_home_gd": float(np.mean([g.gf - g.ga for g in h2h_games])) if h2h_games else np.nan,
            "h_rest": rest(h),
            "a_rest": rest(a),
            "h_season_n": float(h.season_n),
            "a_season_n": float(a.season_n),
        }
        f["rest_diff"] = f["h_rest"] - f["a_rest"] if not np.isnan(f["h_rest"]) and not np.isnan(f["a_rest"]) else np.nan
        return f

    def update(self, home: str, away: str, date: datetime, season: int, hg: int, ag: int) -> None:
        h = self._team(home, season)
        a = self._team(away, season)

        # Elo with goal-difference multiplier
        expected_h = 1 / (1 + 10 ** ((a.elo - (h.elo + ELO_HOME_ADV)) / 400))
        actual_h = 1.0 if hg > ag else (0.5 if hg == ag else 0.0)
        mult = np.log(abs(hg - ag) + 1) + 1
        delta = ELO_K * mult * (actual_h - expected_h)
        h.elo += delta
        a.elo -= delta

        h.all10.append(_Game(hg, ag))
        a.all10.append(_Game(ag, hg))
        h.home5.append(_Game(hg, ag))
        a.away5.append(_Game(ag, hg))
        for st in (h, a):
            st.season_n += 1
            st.last_date = date
        key = tuple(sorted((home, away)))
        self.h2h[key].append((home, _Game(hg, ag)))


def build_dataset(df: pd.DataFrame) -> tuple[pd.DataFrame, FeatureBuilder]:
    """Replay every match. Returns one row per match: meta columns + FEATURES + target."""
    fb = FeatureBuilder()
    rows = []
    for r in df.itertuples(index=False):
        feats = fb.features(r.home, r.away, r.date, r.season)
        rows.append(
            {
                "date": r.date, "season": r.season, "div": r.div, "home": r.home, "away": r.away,
                "hg": r.hg, "ag": r.ag, "y": RESULT_TO_CLASS.get(r.result, np.nan), **feats,
            }
        )
        fb.update(r.home, r.away, r.date, r.season, r.hg, r.ag)
    data = pd.DataFrame(rows).dropna(subset=["y"])
    data["y"] = data["y"].astype(int)
    return data, fb
