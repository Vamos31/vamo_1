from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import TeamContext, get_team_context
from app.models.user import User
from app.schemas.attendance import AttendanceOut, AttendanceRequest
from app.schemas.member import UserRef
from app.services import attendance_service

router = APIRouter(
    prefix="/teams/{team_id}/events/{event_id}/attendances", tags=["attendances"]
)


@router.put("/{user_id}", response_model=AttendanceOut)
def answer(
    event_id: int,
    user_id: int,
    body: AttendanceRequest,
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    """出欠の回答・変更。本人は締切前まで、幹事はいつでも (代理入力)。"""
    actor_id, actor_name = ctx.user.id, ctx.user.name
    attendance = attendance_service.answer(
        db,
        team_id=ctx.membership.team_id,
        event_id=event_id,
        actor_id=actor_id,
        actor_is_admin=ctx.is_admin(),
        user_id=user_id,
        status=body.status,
        comment=body.comment,
    )
    return AttendanceOut(
        user_id=attendance.user_id,
        status=attendance.status,
        comment=attendance.comment,
        updated_by=UserRef(user_id=actor_id, name=actor_name),
        updated_at=attendance.updated_at,
    )
