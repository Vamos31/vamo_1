"""招待リンク (仕様書 10.2 節)。"""
import secrets
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import settings
from app.errors import AppError
from app.models.team import Invitation, Team, TeamMember
from app.models.user import User
from app.services import member_service


def status_of(invitation: Invitation, now: datetime) -> str:
    """状態は保存せず、その都度計算する。無効化を期限切れより優先する。"""
    if invitation.revoked_at is not None:
        return "revoked"
    if invitation.expires_at <= now:
        return "expired"
    return "active"


def create_invitation(db: Session, team_id: int, user_id: int) -> Invitation:
    now = clock.now()
    invitation = Invitation(
        team_id=team_id,
        token=secrets.token_urlsafe(32),
        created_by=user_id,
        created_at=now,
        expires_at=now + timedelta(days=settings.invitation_ttl_days),
    )
    db.add(invitation)
    db.commit()
    return invitation


def list_invitations(db: Session, team_id: int) -> list:
    """(Invitation, 作成者の User) の組を新しい順で返す。"""
    stmt = (
        select(Invitation, User)
        .join(User, User.id == Invitation.created_by)
        .where(Invitation.team_id == team_id)
        .order_by(Invitation.created_at.desc(), Invitation.id.desc())
    )
    return db.execute(stmt).all()


def revoke_invitation(db: Session, team_id: int, invitation_id: int) -> None:
    # team_id も条件にして、別のチームの招待は操作できないようにする
    invitation = db.scalar(
        select(Invitation).where(Invitation.id == invitation_id, Invitation.team_id == team_id)
    )
    if invitation is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")
    if invitation.revoked_at is None:
        invitation.revoked_at = clock.now()
        db.commit()


def _find_valid(db: Session, token: str) -> Invitation:
    invitation = db.scalar(select(Invitation).where(Invitation.token == token))
    if invitation is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")
    status = status_of(invitation, clock.now())
    if status == "revoked":
        raise AppError(410, "INVITATION_REVOKED", "この招待リンクは無効になっています")
    if status == "expired":
        raise AppError(410, "INVITATION_EXPIRED", "招待リンクの有効期限が切れています")
    return invitation


def preview_invitation(db: Session, user_id: int, token: str) -> tuple[Invitation, Team, bool]:
    invitation = _find_valid(db, token)
    team = db.get(Team, invitation.team_id)
    already_member = member_service.active_membership(db, team.id, user_id) is not None
    return invitation, team, already_member


def accept_invitation(db: Session, user_id: int, token: str) -> tuple[int, bool]:
    """参加する。戻り値は (team_id, 再参加かどうか)。"""
    team_id = _find_valid(db, token).team_id
    already = AppError(409, "ALREADY_MEMBER", "このチームにはすでに参加しています")

    # 退会済みの行も対象にするので、active_membership ではなく主キーで取得する
    member = db.get(TeamMember, {"user_id": user_id, "team_id": team_id}, with_for_update=True)
    if member is not None and member.left_at is None:
        raise already

    rejoined = member is not None
    if member is None:
        db.add(TeamMember(user_id=user_id, team_id=team_id, role="member"))
    else:
        # 再参加は同じ行を使う。以前が幹事でも選手に戻す
        member.left_at = None
        member.role = "member"
        member.joined_at = clock.now()

    try:
        db.commit()
    except IntegrityError:
        # 連打などで同時に 2 回登録しようとした場合
        db.rollback()
        raise already
    return team_id, rejoined
