from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, AwareDatetime, BaseModel, BeforeValidator, Field, StringConstraints

from app.schemas.member import UserRef

EventType = Literal["match", "practice", "other"]
# DB の bigint に収まらない値は、検索の途中でエラー (500) になるので入口ではじく
CompetitionId = Annotated[int, Field(ge=1, le=2**63 - 1)]


class CompetitionRef(BaseModel):
    """日程が属する大会の、名前だけの表示用。"""

    id: int
    name: str


def _blank_to_none(value):
    """任意の文字列は、前後の空白を除いて空になったら「未入力」にする。"""
    if isinstance(value, str):
        return value.strip() or None
    return value


def _check_year(value: datetime) -> datetime:
    """打ち間違い (西暦 20226 年など) や、扱えない値をはじく。"""
    if not 2000 <= value.year <= 2100:
        raise ValueError("2000 年から 2100 年の範囲で指定してください")
    return value


Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Location = Annotated[Annotated[str, Field(max_length=200)] | None, BeforeValidator(_blank_to_none)]
Note = Annotated[Annotated[str, Field(max_length=2000)] | None, BeforeValidator(_blank_to_none)]
DateTime = Annotated[AwareDatetime, AfterValidator(_check_year)]  # タイムゾーン必須


class EventCreateRequest(BaseModel):
    type: EventType
    title: Title
    starts_at: DateTime
    ends_at: DateTime | None = None
    location: Location = None
    note: Note = None
    attendance_deadline: DateTime | None = None
    competition_id: CompetitionId | None = None  # 試合のときだけ指定できる


class EventUpdateRequest(BaseModel):
    """部分更新。送られた項目だけを変える (model_dump(exclude_unset=True) で取り出す)。

    type / title / starts_at は省略できるが、null は受け付けない (既定値の None は検証されないため)。
    """

    type: EventType = None
    title: Title = None
    starts_at: DateTime = None
    ends_at: DateTime | None = None
    location: Location = None
    note: Note = None
    attendance_deadline: DateTime | None = None
    competition_id: CompetitionId | None = None  # null を送ると「大会なし」に戻る


class EventOut(BaseModel):
    id: int
    team_id: int
    type: EventType
    title: str
    starts_at: datetime
    ends_at: datetime | None
    location: str | None
    note: str | None
    attendance_deadline: datetime | None
    competition: CompetitionRef | None
    created_by: UserRef
    created_at: datetime
    updated_at: datetime
