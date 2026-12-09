"""大会・リーグ戦。試合の日程をまとめる単位。"""
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models.competition import Competition
from app.models.event import Event
from app.models.match import Match
from app.services.event_service import invalid

_NAME_TAKEN = {"field": "name", "message": "同じ名前の大会がすでにあります"}


def _not_found() -> AppError:
    return AppError(404, "NOT_FOUND", "見つかりません")


def _summary_stmt(team_id: int):
    """大会と、その戦績を 1 回のクエリで取る (大会の数にクエリが比例しないように)。"""
    return (
        select(
            Competition,
            func.count(Event.id.distinct()).label("event_count"),
            func.count(Match.id).label("played"),
            func.count(Match.id).filter(Match.our_score > Match.opponent_score).label("wins"),
            func.count(Match.id).filter(Match.our_score == Match.opponent_score).label("draws"),
            func.count(Match.id).filter(Match.our_score < Match.opponent_score).label("losses"),
            func.coalesce(func.sum(Match.our_score), 0).label("goals_for"),
            func.coalesce(func.sum(Match.opponent_score), 0).label("goals_against"),
        )
        .outerjoin(Event, Event.competition_id == Competition.id)
        .outerjoin(Match, Match.event_id == Event.id)
        .where(Competition.team_id == team_id)
        .group_by(Competition.id)
    )


def _as_dict(row) -> dict:
    competition = row.Competition
    return {
        **{c.name: getattr(competition, c.name) for c in Competition.__table__.columns},
        **{key: value for key, value in row._mapping.items() if key != "Competition"},
    }


def list_competitions(db: Session, team_id: int) -> list[dict]:
    """新しい大会から順に。開始日のない大会は後ろ。"""
    stmt = _summary_stmt(team_id).order_by(Competition.starts_on.desc().nulls_last(), Competition.id.desc())
    return [_as_dict(row) for row in db.execute(stmt)]


def get_competition(db: Session, team_id: int, competition_id: int) -> dict:
    row = db.execute(_summary_stmt(team_id).where(Competition.id == competition_id)).first()
    if row is None:
        raise _not_found()
    return _as_dict(row)


def require_competition(db: Session, team_id: int, competition_id: int) -> Competition:
    """team_id も条件にして取得する (別チームの大会は 404)。"""
    competition = db.scalar(
        select(Competition).where(Competition.id == competition_id, Competition.team_id == team_id)
    )
    if competition is None:
        raise _not_found()
    return competition


def _check(db: Session, competition: Competition) -> None:
    details = []
    if (
        competition.starts_on is not None
        and competition.ends_on is not None
        and competition.ends_on < competition.starts_on
    ):
        details.append({"field": "ends_on", "message": "終了日は開始日以降にしてください"})
    taken = db.scalar(
        select(Competition.id).where(
            Competition.team_id == competition.team_id,
            Competition.name == competition.name,
            Competition.id != (competition.id or 0),
        )
    )
    if taken is not None:
        details.append(_NAME_TAKEN)
    if details:
        raise invalid(details)


def create_competition(db: Session, team_id: int, user_id: int, values: dict) -> dict:
    competition = Competition(team_id=team_id, created_by=user_id, **values)
    _check(db, competition)
    db.add(competition)
    try:
        db.commit()
    except IntegrityError:
        # 同じ名前の大会を同時に作った場合
        db.rollback()
        raise invalid([_NAME_TAKEN])
    return get_competition(db, team_id, competition.id)


def update_competition(db: Session, team_id: int, competition_id: int, changes: dict) -> dict:
    competition = db.scalar(
        select(Competition)
        .where(Competition.id == competition_id, Competition.team_id == team_id)
        .with_for_update()
    )
    if competition is None:
        raise _not_found()
    for field, value in changes.items():
        setattr(competition, field, value)
    _check(db, competition)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise invalid([_NAME_TAKEN])
    return get_competition(db, team_id, competition_id)


def delete_competition(db: Session, team_id: int, competition_id: int) -> None:
    """大会を消す。入っていた日程は消さず、「大会なし」に戻る (DB の SET NULL)。"""
    require_competition(db, team_id, competition_id)
    # 日程 → 大会の順にロックする (日程の更新も同じ順)。逆順だと、同時の更新と行き詰まる
    db.execute(
        select(Event.id)
        .where(Event.competition_id == competition_id)
        .order_by(Event.id)
        .with_for_update(key_share=True)
    ).all()
    competition = db.scalar(
        select(Competition).where(Competition.id == competition_id).with_for_update()
    )
    if competition is None:  # 待っている間に、別の人が消した
        raise _not_found()
    db.delete(competition)
    db.commit()
