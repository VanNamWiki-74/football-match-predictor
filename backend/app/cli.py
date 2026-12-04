"""Admin commands.

    python -m app.cli init-db
    python -m app.cli sync            # Job 1 once (needs API_FOOTBALL_KEY)
    python -m app.cli backfill 2025   # import a past season from API-Football (1 request / league)
    python -m app.cli predict [--force]
    python -m app.cli quota
"""

import argparse

from .db import SessionLocal, init_db


def main() -> None:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init-db")
    sub.add_parser("sync")
    b = sub.add_parser("backfill")
    b.add_argument("season", type=int)
    pr = sub.add_parser("predict")
    pr.add_argument("--force", action="store_true")
    sub.add_parser("quota")
    a = p.parse_args()

    init_db()
    with SessionLocal() as db:
        if a.cmd == "sync":
            from .services.sync import sync_fixtures

            print(f"Synced {sync_fixtures(db)} fixtures")
        elif a.cmd == "backfill":
            from .services.sync import sync_fixtures

            print(f"Imported {sync_fixtures(db, season=a.season)} fixtures of season {a.season}")
        elif a.cmd == "predict":
            from .services.prediction import generate_predictions

            print(f"Generated {generate_predictions(db, force=a.force)} predictions")
        elif a.cmd == "quota":
            from .services.football_api import usage_today

            u = usage_today(db)
            print(f"{u.date}: {u.requests_used}/{u.requests_limit} requests used")
        else:
            print("Database ready")


if __name__ == "__main__":
    main()
