"""出欠の回答と集計 (仕様書 10.3 節)。"""
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, aliased

from app.core import clock
from app.errors import AppError
from app.models.event import Attendance, Event
from app.models.team import TeamMember
from app.models.user import User
from app.services import event_service, member_service

# 締切まで この時間を切ったら「締切間近」
DEADLINE_SOON = timedelta(hours=48)


def is_deadline_passed(event: Event, now: datetime) -> bool:
    """締切ちょうどの時刻は「締切済み」。"""
    return event.attendance_deadline is not None and now >= event.attendance_deadline


def is_deadline_soon(event: Event, now: datetime) -> bool:
    if event.attendance_deadline is None or is_deadline_passed(event, now):
        return False
    return event.attendance_deadline - now <= DEADLINE_SOON


def counts_by_event(db: Session, team_id: int, event_ids: list[int]) -> dict[int, dict]:
    """日程ごとの ○ △ × と未回答の人数。日程の件数が増えてもクエリは 2 回 (N+1 にしない)。"""
    active_count = db.scalar(
        select(func.count())
        .select_from(TeamMember)
        .where(TeamMember.team_id == team_id, TeamMember.left_at.is_(None))
    )
    counts = {
        event_id: {"attending": 0, "undecided": 0, "not_attending": 0, "unanswered": active_count}
        for event_id in event_ids
    }
    if not event_ids:
        return counts

    # 退会者の回答は ○ △ × には数えるが、未回答の計算 (在籍者が対象) からは除く
    rows = db.execute(
        select(
            Attendance.event_id,
            Attendance.status,
            func.count(),
            func.count(TeamMember.user_id),  # 在籍者の回答だけ数える
        )
        .outerjoin(
            TeamMember,
            (TeamMember.user_id == Attendance.user_id)
            & (TeamMember.team_id == team_id)
            & TeamMember.left_at.is_(None),
        )
        .where(Attendance.event_id.in_(event_ids))
        .group_by(Attendance.event_id, Attendance.status)
    )
    for event_id, status, total, active in rows:
        counts[event_id][status] = total
        counts[event_id]["unanswered"] -= active
    return counts


def my_attendances(db: Session, user_id: int, event_ids: list[int]) -> dict[int, Attendance]:
    if not event_ids:
        return {}
    rows = db.scalars(
        select(Attendance).where(Attendance.user_id == user_id, Attendance.event_id.in_(event_ids))
    )
    return {row.event_id: row for row in rows}


def attendances_of(db: Session, team_id: int, event_id: int) -> list:
    """(Attendance, 回答者, 入力した人, 回答者の退会日時) を名前順で返す。"""
    editor = aliased(User)
    return db.execute(
        select(Attendance, User, editor, TeamMember.left_at)
        .join(User, User.id == Attendance.user_id)
        .join(editor, editor.id == Attendance.updated_by)
        .join(
            TeamMember,
            (TeamMember.user_id == Attendance.user_id) & (TeamMember.team_id == team_id),
        )
        .where(Attendance.event_id == event_id)
        .order_by(User.name, User.id)
    ).all()


def unanswered_members(db: Session, team_id: int, event_id: int) -> list[User]:
    answered = select(Attendance.user_id).where(Attendance.event_id == event_id)
    return list(
        db.scalars(
            select(User)
            .join(TeamMember, TeamMember.user_id == User.id)
            .where(
                TeamMember.team_id == team_id,
                TeamMember.left_at.is_(None),
                User.id.not_in(answered),
            )
            .order_by(User.name, User.id)
        )
    )


def answer(
    db: Session,
    *,
    team_id: int,
    event_id: int,
    actor_id: int,
    actor_is_admin: bool,
    user_id: int,
    status: str,
    comment: str | None,
) -> Attendance:
    """回答する (初回も変更も同じ)。幹事は代理入力と締切後の変更ができる。"""
    event = event_service.get_event(db, team_id, event_id)
    # 処理中に退会されて、出欠だけが残ることがないようにロックする
    if member_service.active_membership(db, team_id, user_id, lock="share") is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")

    now = clock.now()
    if not actor_is_admin:
        if user_id != actor_id:
            raise AppError(403, "FORBIDDEN", "他の人の出欠は入力できません")
        if is_deadline_passed(event, now):
            raise AppError(403, "DEADLINE_PASSED", "回答の締切を過ぎています。変更は幹事に依頼してください")

    values = {"status": status, "comment": comment, "updated_by": actor_id, "updated_at": now}
    attendance = db.scalar(
        insert(Attendance)
        .values(event_id=event_id, user_id=user_id, **values)
        .on_conflict_do_update(index_elements=["event_id", "user_id"], set_=values)
        .returning(Attendance),
        execution_options={"populate_existing": True},
    )
    db.commit()
    return attendance
