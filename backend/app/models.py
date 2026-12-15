from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, utcnow

SCHEDULED = "scheduled"
LIVE = "live"
FINISHED = "finished"
POSTPONED = "postponed"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="user")


class League(Base):
    __tablename__ = "leagues"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    country: Mapped[str] = mapped_column(String(100))
    code: Mapped[str] = mapped_column(String(8))
    api_league_id: Mapped[int | None] = mapped_column(Integer, unique=True)
    season: Mapped[int] = mapped_column(Integer)
    logo_url: Mapped[str | None] = mapped_column(String(500))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    type: Mapped[str | None] = mapped_column(String(20))
    country_flag: Mapped[str | None] = mapped_column(String(500))

    teams: Mapped[list["Team"]] = relationship(back_populates="league")


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    short_name: Mapped[str] = mapped_column(String(8))
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"))
    logo_url: Mapped[str | None] = mapped_column(String(500))
    api_team_id: Mapped[int | None] = mapped_column(Integer, unique=True)
    color: Mapped[str | None] = mapped_column(String(9))
    venue: Mapped[str | None] = mapped_column(String(150))

    league: Mapped[League] = relationship(back_populates="teams")


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    api_fixture_id: Mapped[int | None] = mapped_column(Integer, unique=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    season: Mapped[int] = mapped_column(Integer)
    round: Mapped[str | None] = mapped_column(String(50))
    home_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    away_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    match_date: Mapped[datetime] = mapped_column(DateTime, index=True)
    venue: Mapped[str | None] = mapped_column(String(150))

    status: Mapped[str] = mapped_column(String(16), default=SCHEDULED, index=True)
    status_short: Mapped[str] = mapped_column(String(8), default="NS")
    current_minute: Mapped[int | None] = mapped_column(Integer)

    home_goals: Mapped[int | None] = mapped_column(Integer)
    away_goals: Mapped[int | None] = mapped_column(Integer)
    home_score_live: Mapped[int | None] = mapped_column(Integer)
    away_score_live: Mapped[int | None] = mapped_column(Integer)
    ht_home: Mapped[int | None] = mapped_column(Integer)
    ht_away: Mapped[int | None] = mapped_column(Integer)

    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    league: Mapped[League] = relationship()
    home_team: Mapped[Team] = relationship(foreign_keys=[home_team_id])
    away_team: Mapped[Team] = relationship(foreign_keys=[away_team_id])
    events: Mapped[list["MatchEvent"]] = relationship(
        back_populates="match",
        order_by=lambda: [MatchEvent.minute, MatchEvent.id],
        cascade="all, delete-orphan",
    )
    predictions: Mapped[list["Prediction"]] = relationship(
        back_populates="match", order_by="Prediction.created_at.desc()", cascade="all, delete-orphan"
    )
    extra: Mapped["MatchExtra | None"] = relationship(uselist=False, cascade="all, delete-orphan")

    @property
    def score(self) -> tuple[int | None, int | None]:
        if self.status == FINISHED:
            return self.home_goals, self.away_goals
        if self.status == LIVE:
            return self.home_score_live or 0, self.away_score_live or 0
        return None, None

    @property
    def latest_prediction(self) -> "Prediction | None":
        return self.predictions[0] if self.predictions else None


class MatchEvent(Base):
    __tablename__ = "match_events"
    __table_args__ = (UniqueConstraint("match_id", "event_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"), index=True)
    minute: Mapped[int] = mapped_column(Integer)
    extra_minute: Mapped[int | None] = mapped_column(Integer)
    event_type: Mapped[str] = mapped_column(String(20))
    team_id: Mapped[int | None] = mapped_column(ForeignKey("teams.id"))
    player_name: Mapped[str | None] = mapped_column(String(100))
    detail: Mapped[str | None] = mapped_column(String(150))
    event_key: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    match: Mapped[Match] = relationship(back_populates="events")


class TeamStatistic(Base):
    __tablename__ = "team_statistics"
    __table_args__ = (UniqueConstraint("team_id", "match_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"))
    match_date: Mapped[datetime] = mapped_column(DateTime)
    rolling_avg_goals_scored: Mapped[float] = mapped_column(Float)
    rolling_avg_goals_conceded: Mapped[float] = mapped_column(Float)
    elo_rating: Mapped[float] = mapped_column(Float)


class MLModel(Base):
    __tablename__ = "models"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    version: Mapped[str] = mapped_column(String(50))
    algorithm: Mapped[str] = mapped_column(String(50))
    accuracy: Mapped[float | None] = mapped_column(Float)
    f1_score: Mapped[float | None] = mapped_column(Float)
    log_loss: Mapped[float | None] = mapped_column(Float)
    brier_score: Mapped[float | None] = mapped_column(Float)
    trained_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    details: Mapped[dict | None] = mapped_column(JSON)


class TrainingRun(Base):
    __tablename__ = "training_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    model_id: Mapped[int] = mapped_column(ForeignKey("models.id"))
    started_at: Mapped[datetime] = mapped_column(DateTime)
    finished_at: Mapped[datetime] = mapped_column(DateTime)
    dataset_range: Mapped[str] = mapped_column(String(100))
    hyperparameters: Mapped[dict | None] = mapped_column(JSON)


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"), index=True)
    model_id: Mapped[int | None] = mapped_column(ForeignKey("models.id"))
    model_name: Mapped[str] = mapped_column(String(100))
    p_home: Mapped[float] = mapped_column(Float)
    p_draw: Mapped[float] = mapped_column(Float)
    p_away: Mapped[float] = mapped_column(Float)
    expected_home_goals: Mapped[float] = mapped_column(Float)
    expected_away_goals: Mapped[float] = mapped_column(Float)
    top_scores: Mapped[list] = mapped_column(JSON)
    factors: Mapped[list | None] = mapped_column(JSON)
    preview_text: Mapped[str | None] = mapped_column(Text)
    retro: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    match: Mapped[Match] = relationship(back_populates="predictions")


class TopScorer(Base):
    __tablename__ = "top_scorers"

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    season: Mapped[int] = mapped_column(Integer)
    rank: Mapped[int] = mapped_column(Integer)
    player_name: Mapped[str] = mapped_column(String(100))
    player_photo: Mapped[str | None] = mapped_column(String(300))
    team_id: Mapped[int | None] = mapped_column(ForeignKey("teams.id"))
    goals: Mapped[int] = mapped_column(Integer)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class MatchExtra(Base):
    __tablename__ = "match_extras"

    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"), primary_key=True)
    referee: Mapped[str | None] = mapped_column(String(100))
    stats: Mapped[dict | None] = mapped_column(JSON)
    stats_source: Mapped[str | None] = mapped_column(String(50))
    lineups: Mapped[dict | None] = mapped_column(JSON)
    lineups_source: Mapped[str | None] = mapped_column(String(50))
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class ApiUsageLog(Base):
    __tablename__ = "api_usage_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[date] = mapped_column(Date, unique=True)
    requests_used: Mapped[int] = mapped_column(Integer, default=0)
    requests_limit: Mapped[int] = mapped_column(Integer)
    last_reset_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ApiCache(Base):
    __tablename__ = "api_cache"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    payload: Mapped[dict | list | None] = mapped_column(JSON)
