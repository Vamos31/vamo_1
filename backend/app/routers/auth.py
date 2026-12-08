from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db import get_db
from app.schemas.auth import SignupRequest, UserResponse, LoginRequest
from app.services import auth_service
from app.deps import get_current_user
from app.models.user import User

router = APIRouter(tags=["auth"])


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        "session_id",
        token,
        httponly=True,                  # JavaScript から読めないようにする
        samesite="lax",                 # 他サイトからの送信を制限する
        secure=settings.cookie_secure,  # 本番では HTTPS のみ
        max_age=settings.session_ttl_days * 24 * 60 * 60,
        path="/",
    )


@router.post("/auth/signup", response_model=UserResponse, status_code=201)
def signup(body: SignupRequest, request: Request, response: Response,
           db: Session = Depends(get_db)):
    """ユーザーを作成し、セッションを作成してトークンを返す。"""
    user, token = auth_service.signup(db, body.name, body.email, body.password, request.headers.get("user-agent"))
    _set_session_cookie(response, token)
    return user

@router.post("/auth/login", response_model=UserResponse)
def login(body: LoginRequest, request: Request, response: Response,
          db: Session = Depends(get_db)):
    """ユーザーを認証し、セッションを作成してトークンを返す。"""
    user, token = auth_service.login(db, body.email, body.password, request.headers.get("user-agent"))
    _set_session_cookie(response, token)
    return user

@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    """セッションを削除する"""
    token = request.cookies.get("session_id")
    if token:
        auth_service.logout(db, token)
        response.delete_cookie("session_id", path="/")

@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    """ログイン中のユーザーを返す。未ログインなら 401。"""
    return user