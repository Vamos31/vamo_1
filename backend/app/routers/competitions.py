from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import TeamContext, get_team_context, require_admin
from app.schemas.competition import (
    CompetitionCreateRequest,
    CompetitionListResponse,
    CompetitionOut,
    CompetitionUpdateRequest,
)
from app.services import competition_service

router = APIRouter(prefix="/teams/{team_id}/competitions", tags=["competitions"])

CompetitionId = Annotated[int, Path(ge=1, le=2**63 - 1)]


@router.get("", response_model=CompetitionListResponse)
def list_competitions(ctx: TeamContext = Depends(get_team_context), db: Session = Depends(get_db)):
    return {"items": competition_service.list_competitions(db, ctx.membership.team_id)}


@router.post("", response_model=CompetitionOut, status_code=201)
def create_competition(
    body: CompetitionCreateRequest,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return competition_service.create_competition(db, ctx.membership.team_id, ctx.user.id, body.model_dump())


@router.get("/{competition_id}", response_model=CompetitionOut)
def get_competition(
    competition_id: CompetitionId,
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    return competition_service.get_competition(db, ctx.membership.team_id, competition_id)


@router.patch("/{competition_id}", response_model=CompetitionOut)
def update_competition(
    competition_id: CompetitionId,
    body: CompetitionUpdateRequest,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return competition_service.update_competition(
        db, ctx.membership.team_id, competition_id, body.model_dump(exclude_unset=True)
    )


@router.delete("/{competition_id}", status_code=204)
def delete_competition(
    competition_id: CompetitionId,
    ctx: TeamContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    competition_service.delete_competition(db, ctx.membership.team_id, competition_id)
