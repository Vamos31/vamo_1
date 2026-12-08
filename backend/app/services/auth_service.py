from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session          # DB 接続の型 (型ヒント用)

from app.core.config import settings
from app.core.security import generate_token, hash_password, hash_token, verify_password
from app.errors import AppError
from app.models.user import Session as LoginSession, User   # 名前の衝突を避けるため別名にする

# ユーザーがいないときもパスワード照合を行い、応答時間から登録の有無を推測されないようにする
_DUMMY_HASH = hash_password("dummy-password")

def create_session(db: Session, user: User, user_agent: str | None) -> str:
    """ユーザーのセッションを作成し、トークンを返す。DB にはその SHA-256 ハッシュだけを保存する。"""
    token = generate_token()
    LoginSession_ = LoginSession(
    user_id = user.id,
    token_hash = hash_token(token),
    expires_at = datetime.now(timezone.utc) + timedelta ( days = settings.session_ttl_days ),
    user_agent = user_agent
    )
    db.add(LoginSession_)
    db.commit()
    return token

def signup(db: Session, name: str, email: str, password: str, user_agent: str | None) -> tuple[User, str]:
    """ユーザーを作成し、セッションを作成してトークンを返す。"""
    existing_user = db.scalar(select(User).where(User.email == email))
    if existing_user:
        raise AppError(409, "EMAIL_ALREADY_REGISTERED", "このメールアドレスはすでに登録されています。")

    user = User(
        name = name,
        email = email,
        password_hash = hash_password(password)
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "EMAIL_ALREADY_REGISTERED", "このメールアドレスはすでに登録されています。")
    token = create_session(db, user, user_agent)

    return user, token

def login(db: Session, email: str, password: str, user_agent: str | None) -> tuple[User, str]:
    """ユーザーを認証し、セッションを作成してトークンを返す。"""
    user = db.scalar(select(User).where(User.email == email))
    hashed = user.password_hash if user else _DUMMY_HASH
    password_ok = verify_password(password, hashed)
    if not user or not password_ok:
        raise AppError(401, "INVALID_CREDENTIALS", "メールかパスワードが違います")

    token = create_session(db, user, user_agent)
    return user, token

def logout(db: Session, token: str) -> None:
    """セッションを削除する"""
    token_hash = hash_token(token)
    session = db.scalar(select(LoginSession).where(LoginSession.token_hash == token_hash))
    if session:
        db.delete(session)
        db.commit()

def get_user_by_session(db: Session, token: str) -> User | None:
    """セッションからユーザーを取得する。セッションが存在し、有効期限内であればユーザーを返す。"""
    now = datetime.now(timezone.utc)
    token_hash = hash_token(token)
    session = db.scalar(select(LoginSession).where(LoginSession.token_hash == token_hash))
    if not session or session.expires_at < now:
        return None
    session.expires_at = now + timedelta(days=settings.session_ttl_days)
    session.last_used_at = now
    db.commit()  # 更新を保存する

    return db.get(User, session.user_id) 