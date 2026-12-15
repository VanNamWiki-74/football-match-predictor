import argparse

from .db import SessionLocal, init_db


def main() -> None:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init-db")
    sub.add_parser("sync")
    b = sub.add_parser("backfill")
    b.add_argument("season", type=int, nargs="*")
    sub.add_parser("leagues")
    sub.add_parser("window")
    r = sub.add_parser("retro")
    r.add_argument("--season", type=int)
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
            from .services.sync import backfill

            print(f"Imported {backfill(db, a.season or None)} fixtures")
        elif a.cmd == "leagues":
            from .services.sync import sync_leagues

            print(f"Synced {sync_leagues(db, force=True)} leagues")
        elif a.cmd == "window":
            from .services.sync import sync_window

            print(f"Synced {sync_window(db)} fixtures by day")
        elif a.cmd == "retro":
            from .services.prediction import generate_retro

            print(f"Generated {generate_retro(db, a.season)} retro previews")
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
