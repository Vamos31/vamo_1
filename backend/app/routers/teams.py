from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, TeamContext, get_team_context
from app.models.team import Team
from app.models.user import User
from app.schemas.team import TeamCreateRequest, TeamListItem, TeamListResponse, TeamResponse, TeamDetailResponse
from app.services import team_service

router = APIRouter(prefix="/teams", tags=["teams"])

@router.post("", response_model=TeamResponse, status_code=201)
def create_team(
    body: TeamCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """チームを作成する。作成者は幹事になる。"""
    team, member = team_service.create_team(db, user, body.name)
    return TeamResponse(
        id=team.id,
        name=team.name,
        created_at=team.created_at,
        role=member.role
    )

@router.get("", response_model=TeamListResponse)
def list_teams(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """自分が所属しているチームの一覧を返す。"""
    rows = team_service.list_my_teams(db, user)
    items = [
        TeamListItem(
            id=team.id,
            name=team.name,
            joined_at=member.joined_at,
            role=member.role
        )
        for team, member in rows
    ]
    return TeamListResponse(items=items)

@router.get("/{team_id}", response_model=TeamDetailResponse)
def get_team(
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    """チームの詳細を返す。メンバーでなければ 404。"""
    member_count = team_service.count_members(db, ctx.membership.team_id)
    team = db.get(Team, ctx.membership.team_id)
    return TeamDetailResponse(
        id=team.id,
        name=team.name,
        created_at=team.created_at,
        role=ctx.membership.role,
        member_count=member_count
    )