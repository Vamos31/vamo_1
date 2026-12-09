from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import TeamContext, get_team_context, require_admin
from app.errors import AppError
from app.schemas.member import MemberItem, MemberListResponse, RoleResponse, RoleUpdateRequest
from app.services import member_service

router = APIRouter(prefix="/teams/{team_id}/members", tags=["members"])


@router.get("", response_model=MemberListResponse)
def list_members(
    include_left: bool = False,
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    """メンバー一覧。メールアドレスと退会済みの表示は幹事だけ。"""
    if include_left and not ctx.is_admin():
        raise AppError(403, "FORBIDDEN", "この操作は幹事のみ可能です")

    rows = member_service.list_members(db, ctx.membership.team_id, include_left)
    return MemberListResponse(
        items=[
            MemberItem(
                user_id=user.id,
                name=user.name,
                email=user.email if ctx.is_admin() else None,
                role=member.role,
                joined_at=member.joined_at,
                left_at=member.left_at,
            )
            for member, user in rows
        ]
    )


@router.patch("/{user_id}", response_model=RoleResponse)
def change_role(
    user_id: int,
    body: RoleUpdateRequest,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    member = member_service.change_role(
        db, ctx.membership.team_id, ctx.user.id, user_id, body.role
    )
    return RoleResponse(user_id=member.user_id, role=member.role)


@router.delete("/{user_id}", status_code=204)
def remove_member(
    user_id: int,
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    """退会させる。幹事は誰でも、選手は自分だけ。"""
    member_service.remove_member(
        db, ctx.membership.team_id, ctx.user.id, ctx.is_admin(), user_id
    )
