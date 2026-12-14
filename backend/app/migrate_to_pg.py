from __future__ import annotations

import argparse

from sqlalchemy import create_engine, func, inspect, select, text
from sqlalchemy.engine import make_url

from .db import Base
from . import models

BATCH = 2000


def ensure_database(target: str) -> None:
    url = make_url(target)
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        if not c.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database}):
            c.execute(text(f'CREATE DATABASE "{url.database}"'))
            print(f"Created database {url.database}")
    admin.dispose()


def migrate(source: str, target: str) -> None:
    ensure_database(target)
    src, dst = create_engine(source), create_engine(target)
    present = set(inspect(src).get_table_names())
    Base.metadata.create_all(dst)
    tables = [t for t in Base.metadata.sorted_tables if t.name in present]

    with dst.begin() as out:
        out.execute(text("TRUNCATE " + ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables) + " RESTART IDENTITY CASCADE"))
        with src.connect() as inp:
            src_cols = {t.name: {c["name"] for c in inspect(src).get_columns(t.name)} for t in tables}
            for t in tables:
                cols = [c for c in t.columns if c.name in src_cols[t.name]]
                rows = inp.execute(select(*cols)).mappings()
                n = 0
                while chunk := rows.fetchmany(BATCH):
                    out.execute(t.insert(), [dict(r) for r in chunk])
                    n += len(chunk)
                print(f"  {t.name:18s} {n:>6} rows")
        for t in tables:
            pk = list(t.primary_key.columns)
            if len(pk) == 1 and pk[0].autoincrement in (True, "auto") and pk[0].type.python_type is int and not pk[0].foreign_keys:
                top = out.scalar(select(func.max(pk[0])))
                if top:
                    out.execute(text("SELECT setval(pg_get_serial_sequence(:t, :c), :v)"), {"t": t.name, "c": pk[0].name, "v": top})
    print(f"Done: {make_url(source).database} -> {make_url(target).render_as_string(hide_password=True)}")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--source", required=True, help="SQLite URL, e.g. sqlite:///./football_demo.db")
    p.add_argument("--target", required=True, help="PostgreSQL URL, e.g. postgresql+psycopg://football:football@localhost:5432/football")
    a = p.parse_args()
    migrate(a.source, a.target)
