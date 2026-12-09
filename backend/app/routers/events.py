from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core import clock
from app.db import get_db
from app.deps import TeamContext, get_team_context, require_admin
from app.models.competition import Competition
from app.models.event import Event
from app.models.user import User
from app.schemas.attendance import (
    AttendanceEntry,
    EventDetail,
    EventListItem,
    EventListResponse,
    MyAttendance,
)
from app.schemas.event import CompetitionId, CompetitionRef, EventCreateRequest, EventOut, EventUpdateRequest
from app.schemas.member import UserRef
from app.services import attendance_service, competition_service, event_service, match_service

router = APIRouter(prefix="/teams/{team_id}/events", tags=["events"])


def _event_out(event: Event, creator: User, competition: Competition | None) -> dict:
    return {
        **{
            name: getattr(event, name)
            for name in EventOut.model_fields
            if name not in ("created_by", "competition")
        },
        "created_by": UserRef(user_id=creator.id, name=creator.name),
        "competition": CompetitionRef(id=competition.id, name=competition.name) if competition else None,
    }


@router.get("", response_model=EventListResponse)
def list_events(
    period: Literal["upcoming", "past"] | None = None,
    start: str | None = Query(None, alias="from"),
    end: str | None = Query(None, alias="to"),
    order: Literal["asc", "desc"] | None = None,
    has_result: bool = False,
    competition_id: CompetitionId | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0, le=1_000_000),
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    if competition_id is not None:
        competition_service.require_competition(db, ctx.membership.team_id, competition_id)
    rows, total = event_service.list_events(
        db,
        ctx.membership.team_id,
        period=period,
        start=event_service.parse_boundary(start, "from"),
        end=event_service.parse_boundary(end, "to"),
        order=order,
        has_result=has_result,
        competition_id=competition_id,
        limit=limit,
        offset=offset,
    )
    # 出欠の集計と自分の回答は、一覧の日程分をまとめて取得する
    event_ids = [row[0].id for row in rows]
    counts = attendance_service.counts_by_event(db, ctx.membership.team_id, event_ids)
    mine = attendance_service.my_attendances(db, ctx.user.id, event_ids)
    matches = match_service.summaries_by_event(db, event_ids)
    now = clock.now()
    today = clock.today_start()

    items = []
    for event, creator, competition in rows:
        answered = mine.get(event.id)
        items.append(
            EventListItem(
                **_event_out(event, creator, competition),
                my_status=answered.status if answered else None,
                my_comment=answered.comment if answered else None,
                is_past=event.starts_at < today,
                is_deadline_passed=attendance_service.is_deadline_passed(event, now),
                is_deadline_soon=attendance_service.is_deadline_soon(event, now),
                counts=counts[event.id],
                match=matches.get(event.id),
            )
        )
    return EventListResponse(items=items, total=total)


@router.post("", response_model=EventOut, status_code=201)
def create_event(
    body: EventCreateRequest,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    event = event_service.create_event(db, ctx.membership.team_id, ctx.user.id, body.model_dump())
    return _event_out(event, ctx.user, event_service.competition_of(db, event))


@router.get("/{event_id}", response_model=EventDetail)
def get_event(
    event_id: int,
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    """日程の詳細と、出欠の集計・一覧。"""
    team_id = ctx.membership.team_id
    event = event_service.get_event(db, team_id, event_id)
    entries = [
        AttendanceEntry(
            user_id=user.id,
            name=user.name,
            status=attendance.status,
            comment=attendance.comment,
            updated_by=UserRef(user_id=editor.id, name=editor.name),
            updated_at=attendance.updated_at,
            is_former_member=left_at is not None,
        )
        for attendance, user, editor, left_at in attendance_service.attendances_of(db, team_id, event_id)
    ]
    mine = next((e for e in entries if e.user_id == ctx.user.id), None)
    passed = attendance_service.is_deadline_passed(event, clock.now())

    return EventDetail(
        **_event_out(event, db.get(User, event.created_by), event_service.competition_of(db, event)),
        my_attendance=MyAttendance(status=mine.status, comment=mine.comment) if mine else None,
        can_answer=ctx.is_admin() or not passed,
        is_deadline_passed=passed,
        summary=attendance_service.counts_by_event(db, team_id, [event_id])[event_id],
        match=match_service.summaries_by_event(db, [event_id]).get(event_id),
        attendances=entries,
        unanswered=[
            UserRef(user_id=user.id, name=user.name)
            for user in attendance_service.unanswered_members(db, team_id, event_id)
        ],
    )


@router.patch("/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    body: EventUpdateRequest,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    event = event_service.update_event(
        db, ctx.membership.team_id, event_id, body.model_dump(exclude_unset=True)
    )
    return _event_out(event, db.get(User, event.created_by), event_service.competition_of(db, event))


@router.delete("/{event_id}", status_code=204)
def delete_event(
    event_id: int,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    event_service.delete_event(db, ctx.membership.team_id, event_id)
