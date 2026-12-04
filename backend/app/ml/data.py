"""Historical results from football-data.co.uk (free CSV, one file per league-season).

    python -m app.ml.data                    # download 2018/19 -> current season
    python -m app.ml.data --from 2019 --to 2026
"""

from __future__ import annotations

import argparse
from io import StringIO
from pathlib import Path

import httpx
import pandas as pd

from ..config import settings

BASE_URL = "https://football-data.co.uk/mmz4281/{code}/{div}.csv"

# football-data division code -> (league name, API-Football league id)
DIVISIONS = {
    "E0": ("Premier League", 39),
    "SP1": ("La Liga", 140),
    "F1": ("Ligue 1", 61),
    "I1": ("Serie A", 135),
    "D1": ("Bundesliga", 78),
}

RAW_DIR = settings.data_dir / "raw"


def season_code(start_year: int) -> str:
    """2018 -> '1819'."""
    return f"{start_year % 100:02d}{(start_year + 1) % 100:02d}"


def download(start: int, end: int, divisions: list[str] | None = None, force: bool = False) -> list[Path]:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    divisions = divisions or list(DIVISIONS)
    saved: list[Path] = []
    with httpx.Client(timeout=30, follow_redirects=True) as client:
        for year in range(start, end + 1):
            for div in divisions:
                path = RAW_DIR / f"{div}_{season_code(year)}.csv"
                is_current = year >= end  # the running season changes every week
                if path.exists() and not force and not is_current:
                    saved.append(path)
                    continue
                url = BASE_URL.format(code=season_code(year), div=div)
                resp = client.get(url)
                if resp.status_code != 200 or len(resp.content) < 200:
                    print(f"  skip {url} ({resp.status_code})")
                    continue
                path.write_bytes(resp.content)
                saved.append(path)
                print(f"  ok   {path.name}")
    return saved


def _read_csv(path: Path) -> pd.DataFrame:
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    return pd.read_csv(StringIO(text), on_bad_lines="skip")


def load_all(raw_dir: Path = RAW_DIR) -> pd.DataFrame:
    """All downloaded matches, sorted by date.

    Columns: date, season, div, league, home, away, hg, ag, result ('H'/'D'/'A').
    """
    frames = []
    for path in sorted(raw_dir.glob("*.csv")):
        div, code = path.stem.split("_")
        df = _read_csv(path)
        need = {"Date", "HomeTeam", "AwayTeam", "FTHG", "FTAG", "FTR"}
        if not need.issubset(df.columns):
            continue
        df = df.dropna(subset=list(need))
        out = pd.DataFrame(
            {
                "date": pd.to_datetime(df["Date"], dayfirst=True, errors="coerce"),
                "season": 2000 + int(code[:2]),
                "div": div,
                "league": DIVISIONS.get(div, (div, None))[0],
                "home": df["HomeTeam"].str.strip(),
                "away": df["AwayTeam"].str.strip(),
                "hg": df["FTHG"].astype(int),
                "ag": df["FTAG"].astype(int),
                "result": df["FTR"].str.strip(),
            }
        )
        frames.append(out.dropna(subset=["date"]))
    if not frames:
        raise FileNotFoundError(f"No CSV in {raw_dir}. Run: python -m app.ml.data")
    all_df = pd.concat(frames, ignore_index=True)
    return all_df.sort_values(["date", "div", "home"], kind="stable").reset_index(drop=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--from", dest="start", type=int, default=2018)
    p.add_argument("--to", dest="end", type=int, default=settings.season)
    p.add_argument("--force", action="store_true")
    a = p.parse_args()
    print(f"Downloading seasons {a.start}/{a.start + 1} -> {a.end}/{a.end + 1} into {RAW_DIR}")
    files = download(a.start, a.end, force=a.force)
    print(f"{len(files)} files ready.")
