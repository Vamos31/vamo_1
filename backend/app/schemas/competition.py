from datetime import date, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, StringConstraints

from app.schemas.event import _blank_to_none

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Note = Annotated[Annotated[str, Field(max_length=500)] | None, BeforeValidator(_blank_to_none)]


def _check_year(value: date) -> date:
    if not 2000 <= value.year <= 2100:
        raise ValueError("2000 年から 2100 年の範囲で指定してください")
    return value


Day = Annotated[date, AfterValidator(_check_year)]


class CompetitionCreateRequest(BaseModel):
    name: Name
    starts_on: Day | None = None
    ends_on: Day | None = None
    note: Note = None


class CompetitionUpdateRequest(BaseModel):
    """部分更新。送られた項目だけを変える。name は省略できるが、null は受け付けない。"""

    name: Name = None
    starts_on: Day | None = None
    ends_on: Day | None = None
    note: Note = None


class CompetitionOut(BaseModel):
    id: int
    team_id: int
    name: str
    starts_on: date | None
    ends_on: date | None
    note: str | None
    created_at: datetime
    updated_at: datetime
    # 大会に入っている試合の日程数と、そのうち結果が登録された試合の戦績
    event_count: int
    played: int
    wins: int
    draws: int
    losses: int
    goals_for: int
    goals_against: int


class CompetitionListResponse(BaseModel):
    items: list[CompetitionOut]
