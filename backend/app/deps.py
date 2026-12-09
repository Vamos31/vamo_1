from dataclasses import dataclass

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError
from app.models.team import TeamMember
from app.models.user import User
from app.services import auth_service


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """ログイン中のユーザーを返す。未ログインなら 401。"""
    token = request.cookies.get("session_id")
    if not token:
        raise AppError(401, "UNAUTHENTICATED", "ログインが必要です")
    user = auth_service.get_user_by_session(db, token)
    if not user:
        raise AppError(401, "UNAUTHENTICATED", "ログインが必要です")
    return user


@dataclass
class TeamContext:
    """チームの一員だと確認できた人の情報。"""

    user: User
    membership: TeamMember

    def is_admin(self) -> bool:
        return self.membership.role == "admin"


def get_team_context(
    team_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TeamContext:
    """チームの一員であることを確認する。違えば 404。"""
    membership = db.get(TeamMember, {"user_id": user.id, "team_id": team_id})
    if membership is None or membership.left_at is not None:
        # 403 ではなく 404。部外者にチームの存在を知らせない
        raise AppError(404, "NOT_FOUND", "見つかりません")
    return TeamContext(user=user, membership=membership)


def require_admin(ctx: TeamContext = Depends(get_team_context)) -> TeamContext:
    """幹事であることを確認する。選手なら 403。"""
    if not ctx.is_admin():
        raise AppError(403, "FORBIDDEN", "この操作は幹事のみ可能です")
    return ctx
