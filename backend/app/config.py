from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    database_url: str = f"sqlite:///{(BACKEND_DIR / 'football.db').as_posix()}"

    demo: bool = False
    api_football_key: str = ""
    api_football_via_rapidapi: bool = False
    api_daily_limit: int = 100
    api_safety_margin: int = 10

    season: int = 2026
    tracked_league_ids: str = "39,140,61"
    live_league_ids: str = "39"

    enable_scheduler: bool = True
    sync_interval_hours: int = 6
    live_poll_seconds: int = 180
    demo_tick_seconds: int = 10

    timezone: str = "Asia/Ho_Chi_Minh"
    cors_origins: str = "http://localhost:5173"

    data_dir: Path = BACKEND_DIR / "data"
    artifacts_dir: Path = BACKEND_DIR / "artifacts"

    @property
    def demo_mode(self) -> bool:
        return self.demo or not self.api_football_key.strip()

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)

    @property
    def tracked_leagues(self) -> list[int]:
        return [int(x) for x in self.tracked_league_ids.split(",") if x.strip()]

    @property
    def live_leagues(self) -> list[int]:
        return [int(x) for x in self.live_league_ids.split(",") if x.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
