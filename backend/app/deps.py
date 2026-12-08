from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError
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