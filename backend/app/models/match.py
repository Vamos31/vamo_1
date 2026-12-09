from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, Integer, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Match(Base):
    """試合結果。日程 (種別 = 試合) と 1 対 1。"""

    __tablename__ = "matches"
    __table_args__ = (
        CheckConstraint("our_score >= 0", name="our_score_not_negative"),
        CheckConstraint("opponent_score >= 0", name="opponent_score_not_negative"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # 1 日程に 1 件 (unique)。RESTRICT: 結果を持つ日程をうっかり消せないようにする
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="RESTRICT"), unique=True)
    opponent: Mapped[str] = mapped_column(Text)
    our_score: Mapped[int] = mapped_column(Integer)
    opponent_score: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class MatchParticipant(Base):
    """実際に出場した人。出欠の ○ とは別に記録する。"""

    __tablename__ = "match_participants"
    __table_args__ = (
        UniqueConstraint("match_id", "user_id"),
        # 選手ごとの出場回数を数える
        Index("ix_match_participants_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))


class MatchGoal(Base):
    """得点者とアシスト者。1 得点 = 1 行。"""

    __tablename__ = "match_goals"
    __table_args__ = (
        CheckConstraint(
            "assist_user_id IS NULL OR assist_user_id <> scorer_user_id",
            name="assist_not_scorer",
        ),
        CheckConstraint("minute IS NULL OR (minute BETWEEN 1 AND 150)", name="minute_range"),
        Index("ix_match_goals_match_id", "match_id"),
        Index("ix_match_goals_scorer_user_id", "scorer_user_id"),
        Index("ix_match_goals_assist_user_id", "assist_user_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    scorer_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    assist_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    minute: Mapped[int | None] = mapped_column(Integer)
