from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import TeamContext, get_team_context
from app.schemas.match import PlayerStatsResponse, TeamStats
from app.schemas.event import CompetitionId
from app.services import competition_service, stats_service

router = APIRouter(prefix="/teams/{team_id}/stats", tags=["stats"])

# 省略すると全期間。日本時間の暦年で、日程の開始日時が基準
Year = Query(None, ge=2000, le=2100)


def _check_competition(db: Session, team_id: int, competition_id: int | None) -> None:
    """存在しない (または別チームの) 大会を指定したら 404。0 件の集計と見分けがつくように。"""
    if competition_id is not None:
        competition_service.require_competition(db, team_id, competition_id)


@router.get("/team", response_model=TeamStats)
def team_stats(
    year: int | None = Year,
    competition_id: CompetitionId | None = Query(None),
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    _check_competition(db, ctx.membership.team_id, competition_id)
    return stats_service.team_stats(db, ctx.membership.team_id, year, competition_id)


@router.get("/players", response_model=PlayerStatsResponse)
def player_stats(
    year: int | None = Year,
    competition_id: CompetitionId | None = Query(None),
    ctx: TeamContext = Depends(get_team_context),
    db: Session = Depends(get_db),
):
    _check_competition(db, ctx.membership.team_id, competition_id)
    return {"items": stats_service.player_stats(db, ctx.membership.team_id, year, competition_id)}
