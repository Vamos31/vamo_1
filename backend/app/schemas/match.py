from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, Field, StringConstraints

from app.schemas.event import _blank_to_none
from app.schemas.member import UserRef

MatchResult = Literal["win", "draw", "lose"]

# DB の bigint に収まらない値は、検索の途中でエラー (500) になるので入口ではじく
UserId = Annotated[int, Field(ge=1, le=2**63 - 1)]
Opponent = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Score = Annotated[int, Field(ge=0, le=99)]
MatchNote = Annotated[Annotated[str, Field(max_length=1000)] | None, BeforeValidator(_blank_to_none)]


class GoalIn(BaseModel):
    scorer_user_id: UserId
    assist_user_id: UserId | None = None
    minute: Annotated[int, Field(ge=1, le=150)] | None = None


class MatchRequest(BaseModel):
    """結果の登録・更新。出場者と得点は、送った内容で全件入れ替わる。"""

    opponent: Opponent
    our_score: Score
    opponent_score: Score
    note: MatchNote = None
    participant_user_ids: list[UserId] = Field(max_length=100)
    goals: list[GoalIn] = Field(default_factory=list, max_length=99)


class MatchSummary(BaseModel):
    """日程の一覧・詳細に付ける、結果の要約。"""

    opponent: str
    our_score: int
    opponent_score: int
    result: MatchResult


class Participant(UserRef):
    is_former_member: bool


class GoalOut(BaseModel):
    scorer: UserRef
    assist: UserRef | None
    minute: int | None


class MatchDetail(MatchSummary):
    note: str | None
    participants: list[Participant]
    goals: list[GoalOut]
    updated_at: datetime


class TeamStats(BaseModel):
    played: int
    wins: int
    draws: int
    losses: int
    goals_for: int
    goals_against: int


class PlayerStat(UserRef):
    is_former_member: bool
    appearances: int
    goals: int
    assists: int
    goal_rank: int


class PlayerStatsResponse(BaseModel):
    items: list[PlayerStat]
