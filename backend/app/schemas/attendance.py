from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, Field

from app.schemas.event import EventOut, _blank_to_none
from app.schemas.match import MatchSummary
from app.schemas.member import UserRef

AttendanceStatus = Literal["attending", "undecided", "not_attending"]
Comment = Annotated[Annotated[str, Field(max_length=200)] | None, BeforeValidator(_blank_to_none)]


class AttendanceRequest(BaseModel):
    status: AttendanceStatus
    comment: Comment = None


class AttendanceOut(BaseModel):
    user_id: int
    status: AttendanceStatus
    comment: str | None
    updated_by: UserRef
    updated_at: datetime


class AttendanceEntry(AttendanceOut):
    name: str
    is_former_member: bool


class Counts(BaseModel):
    attending: int
    undecided: int
    not_attending: int
    unanswered: int


class MyAttendance(BaseModel):
    status: AttendanceStatus
    comment: str | None


class EventListItem(EventOut):
    my_status: AttendanceStatus | None
    my_comment: str | None
    is_past: bool  # 昨日以前 (JST) の日程
    is_deadline_passed: bool
    is_deadline_soon: bool
    counts: Counts
    match: MatchSummary | None  # 試合結果が登録されていれば


class EventListResponse(BaseModel):
    items: list[EventListItem]
    total: int


class EventDetail(EventOut):
    my_attendance: MyAttendance | None
    can_answer: bool
    is_deadline_passed: bool
    summary: Counts
    match: MatchSummary | None  # 試合結果が登録されていれば
    attendances: list[AttendanceEntry]
    unanswered: list[UserRef]
