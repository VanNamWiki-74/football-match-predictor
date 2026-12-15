from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from .config import settings
from .db import SessionLocal
from .hub import hub

log = logging.getLogger(__name__)
scheduler = AsyncIOScheduler()


def _run(fn):
    with SessionLocal() as db:
        return fn(db)


async def job_demo_tick() -> None:
    from .services.demo import demo_tick

    payloads = await asyncio.to_thread(_run, demo_tick)
    await hub.publish_updates(payloads)


async def job_sync_fixtures() -> None:
    from .services.sync import sync_fixtures

    try:
        await asyncio.to_thread(_run, sync_fixtures)
    except Exception:
        log.exception("Job 1 (sync fixtures) failed")


async def job_poll_live() -> None:
    from .services.sync import poll_live

    try:
        payloads = await asyncio.to_thread(_run, poll_live)
        await hub.publish_updates(payloads)
    except Exception:
        log.exception("Job 2 (live polling) failed")


async def job_sync_window() -> None:
    from .services.sync import sync_window

    try:
        await asyncio.to_thread(_run, sync_window)
    except Exception:
        log.exception("Day window sync failed")


def _refresh_history(db) -> int:
    from .ml import predictor
    from .ml.data import download
    from .services.prediction import generate_retro

    download(settings.season, settings.season, force=True)
    predictor._instance = None
    return generate_retro(db, limit=300)


async def job_history() -> None:
    try:
        n = await asyncio.to_thread(_run, _refresh_history)
        log.info("History refreshed, %d retro previews", n)
    except Exception:
        log.exception("History refresh failed")


async def job_predictions() -> None:
    from .services.prediction import generate_predictions

    try:
        n = await asyncio.to_thread(_run, generate_predictions)
        if n:
            log.info("Generated %d predictions", n)
    except Exception:
        log.exception("Prediction job failed")


def start() -> None:
    if settings.demo_mode:
        log.info("DEMO MODE: no API_FOOTBALL_KEY, simulating live matches every %ss", settings.demo_tick_seconds)
        scheduler.add_job(job_demo_tick, "interval", seconds=settings.demo_tick_seconds, id="demo_tick", max_instances=1)
    else:
        scheduler.add_job(job_sync_fixtures, "interval", hours=settings.sync_interval_hours, id="sync_fixtures",
                          next_run_time=datetime.now(timezone.utc) + timedelta(seconds=5), max_instances=1)
        scheduler.add_job(job_poll_live, "interval", seconds=settings.live_poll_seconds, id="poll_live", max_instances=1)
        scheduler.add_job(job_sync_window, "interval", hours=1, id="sync_window", max_instances=1,
                          next_run_time=datetime.now(timezone.utc) + timedelta(minutes=2))
        scheduler.add_job(job_history, "cron", hour=5, minute=30, timezone=settings.timezone, id="history", max_instances=1)
    scheduler.add_job(job_predictions, "interval", hours=1, id="predictions", max_instances=1)
    scheduler.start()


def stop() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
