"""メンバーの一覧・役割変更・退会 (仕様書 10.1 節)。"""
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core import clock
from app.errors import AppError
from app.models.event import Attendance, Event
from app.models.team import TeamMember
from app.models.user import User


def active_membership(
    db: Session, team_id: int, user_id: int, *, lock: str | None = None
) -> TeamMember | None:
    """在籍中の所属を返す。所属の判定は必ずこの関数を通す (left_at の付け忘れを防ぐ)。

    lock="update" は変更するとき、lock="share" は「処理中に退会されないようにする」とき。
    """
    stmt = (
        select(TeamMember)
        .where(
            TeamMember.team_id == team_id,
            TeamMember.user_id == user_id,
            TeamMember.left_at.is_(None),
        )
        # 同じリクエスト内で読み込み済みでも、DB の最新の値で上書きする
        .execution_options(populate_existing=True)
    )
    if lock:
        stmt = stmt.with_for_update(read=lock == "share")
    return db.scalar(stmt)


def list_members(db: Session, team_id: int, include_left: bool) -> list:
    """(TeamMember, User) の組を、在籍が先 → 幹事が先 → 参加日の順で返す。"""
    stmt = (
        select(TeamMember, User)
        .join(User, User.id == TeamMember.user_id)
        .where(TeamMember.team_id == team_id)
        .order_by(
            TeamMember.left_at.is_not(None),
            TeamMember.role != "admin",
            TeamMember.joined_at,
            TeamMember.user_id,
        )
    )
    if not include_left:
        stmt = stmt.where(TeamMember.left_at.is_(None))
    return db.execute(stmt).all()


def _lock_active_admins(db: Session, team_id: int) -> set[int]:
    """在籍中の幹事の行をロックして、そのユーザー ID を返す。

    同時に 2 つの降格・退会が走っても、後の処理は先の処理の完了を待ってから数え直すので、
    幹事が 0 人にならない。ロックの順番をそろえて、行き詰まり (デッドロック) も防ぐ。
    """
    stmt = (
        select(TeamMember.user_id)
        .where(
            TeamMember.team_id == team_id,
            TeamMember.role == "admin",
            TeamMember.left_at.is_(None),
        )
        .order_by(TeamMember.user_id)
        .with_for_update()
    )
    return set(db.scalars(stmt))


def _ensure_still_admin(db: Session, team_id: int, actor_id: int, admin_ids: set[int]) -> None:
    """待っている間に、操作した本人が降格・退会させられていないかを確かめる。"""
    if actor_id in admin_ids:
        return
    if active_membership(db, team_id, actor_id) is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")
    raise AppError(403, "FORBIDDEN", "この操作は幹事のみ可能です")


def _last_admin_error() -> AppError:
    return AppError(409, "LAST_ADMIN", "最後の幹事は降格・退会できません")


def change_role(db: Session, team_id: int, actor_id: int, user_id: int, role: str) -> TeamMember:
    admin_ids = _lock_active_admins(db, team_id)
    target = active_membership(db, team_id, user_id, lock="update")
    if target is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")

    if target.role == "admin" and role == "member" and len(admin_ids) <= 1:
        raise _last_admin_error()
    _ensure_still_admin(db, team_id, actor_id, admin_ids)

    target.role = role
    db.commit()
    return target


def remove_member(db: Session, team_id: int, actor_id: int, actor_is_admin: bool, user_id: int) -> None:
    """退会させる (自分の脱退を含む)。行は消さず left_at に日時を入れる。"""
    is_self = actor_id == user_id
    if not actor_is_admin and not is_self:
        raise AppError(403, "FORBIDDEN", "この操作は幹事のみ可能です")

    admin_ids = _lock_active_admins(db, team_id)
    target = active_membership(db, team_id, user_id, lock="update")
    if target is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")

    if target.role == "admin" and len(admin_ids) <= 1:
        raise _last_admin_error()
    if not is_self:
        _ensure_still_admin(db, team_id, actor_id, admin_ids)

    now = clock.now()
    target.left_at = now

    # これからの日程の出欠は消す (人数の集計に残らないように)。過去の出欠は残す
    upcoming = select(Event.id).where(Event.team_id == team_id, Event.starts_at > now)
    db.execute(
        delete(Attendance).where(Attendance.user_id == user_id, Attendance.event_id.in_(upcoming))
    )
    db.commit()
