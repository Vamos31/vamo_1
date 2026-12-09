from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import TeamContext, get_team_context, require_admin
from app.schemas.match import MatchDetail, MatchRequest
from app.services import match_service

router = APIRouter(prefix="/teams/{team_id}/events/{event_id}/match", tags=["matches"])


@router.get("", response_model=MatchDetail)
def get_match(
    event_id: int,
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    return match_service.get_match(db, ctx.membership.team_id, event_id)


@router.put("", response_model=MatchDetail)
def save_match(
    event_id: int,
    body: MatchRequest,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """登録も更新も同じ。出場者と得点は、送った内容で全件入れ替わる。"""
    return match_service.save_match(
        db, team_id=ctx.membership.team_id, event_id=event_id, actor_id=ctx.user.id, data=body
    )


@router.delete("", status_code=204)
def delete_match(
    event_id: int,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    match_service.delete_match(db, ctx.membership.team_id, event_id)
