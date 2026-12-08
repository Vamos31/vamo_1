"""認証 API のテスト"""
"""docker compose exec backend python -m pytest -q"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.core.security import hash_token
from app.models.user import Session as LoginSession, User

USER = {"name": "田中", "email": "tanaka@example.com", "password": "password123"}


def signup(client, **override):
    return client.post("/auth/signup", json={**USER, **override})


def login(client, email=USER["email"], password=USER["password"]):
    return client.post("/auth/login", json={"email": email, "password": password})


# ---- 登録 ----


def test_signup_creates_user_and_logs_in(client):
    res = signup(client)

    assert res.status_code == 201
    assert res.json()["name"] == "田中"
    assert res.json()["email"] == "tanaka@example.com"
    assert "password" not in res.text  # password も password_hash も返さない
    assert client.get("/me").status_code == 200  # 登録と同時にログインしている


def test_session_cookie_is_protected(client):
    cookie = signup(client).headers["set-cookie"].lower()

    assert "session_id=" in cookie
    assert "httponly" in cookie
    assert "samesite=lax" in cookie


def test_password_and_token_are_not_stored_as_is(client, db):
    signup(client)
    token = client.cookies["session_id"]

    assert db.scalar(select(User)).password_hash != USER["password"]
    assert db.scalar(select(LoginSession)).token_hash == hash_token(token)


def test_signup_normalizes_name_and_email(client):
    res = signup(client, name="  田中  ", email="  Tanaka@Example.COM ")

    assert res.json()["name"] == "田中"
    assert res.json()["email"] == "tanaka@example.com"


def test_signup_with_registered_email_is_rejected(client):
    signup(client)
    res = signup(client, email="TANAKA@example.com")  # 大文字違いも同じメール扱い

    assert res.status_code == 409
    assert res.json()["error"]["code"] == "EMAIL_ALREADY_REGISTERED"


# parametrize: 同じテストを、値を変えて何回も実行する
@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("name", ""),
        ("name", "   "),
        ("name", "あ" * 51),
        ("email", "not-an-email"),
        ("email", 123),
        ("password", "a" * 7),
        ("password", "a" * 129),
    ],
)
def test_signup_rejects_invalid_input(client, field, value):
    res = signup(client, **{field: value})

    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"
    assert res.json()["error"]["details"][0]["field"] == field


# ---- ログイン ----


def test_login(client):
    signup(client)
    client.cookies.clear()

    res = login(client, email=" Tanaka@Example.com ")

    assert res.status_code == 200
    assert client.get("/me").json()["email"] == USER["email"]


def test_login_issues_new_token_every_time(client):
    signup(client)
    first = client.cookies["session_id"]
    login(client)

    assert client.cookies["session_id"] != first


@pytest.mark.parametrize(
    ("email", "password"),
    [
        (USER["email"], "wrong-password"),  # パスワード違い
        ("nobody@example.com", USER["password"]),  # 未登録のメール
    ],
)
def test_login_failure_does_not_reveal_which_is_wrong(client, email, password):
    signup(client)
    client.cookies.clear()

    res = login(client, email, password)

    assert res.status_code == 401
    assert res.json()["error"] == {
        "code": "INVALID_CREDENTIALS",
        "message": "メールかパスワードが違います",
        "details": None,
    }
    assert "set-cookie" not in res.headers


# ---- ログイン中の確認 (/me) ----


@pytest.mark.parametrize("token", [None, "invalid-token"])
def test_me_requires_valid_session(client, token):
    if token:
        client.cookies.set("session_id", token)

    res = client.get("/me")

    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHENTICATED"


def test_expired_session_is_rejected(client, db):
    signup(client)
    db.scalar(select(LoginSession)).expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()

    assert client.get("/me").status_code == 401


def test_using_session_extends_expiry(client, db):
    signup(client)
    session = db.scalar(select(LoginSession))
    session.expires_at = datetime.now(timezone.utc) + timedelta(days=1)
    db.commit()

    client.get("/me")

    db.refresh(session)  # DB の最新の値を読み直す
    assert session.expires_at > datetime.now(timezone.utc) + timedelta(days=13)


# ---- ログアウト ----


def test_logout_removes_cookie_and_session(client, db):
    signup(client)
    token = client.cookies["session_id"]

    res = client.post("/auth/logout")

    assert res.status_code == 204
    assert "max-age=0" in res.headers["set-cookie"].lower()
    assert db.scalar(select(LoginSession)) is None
    # 控えておいた古いトークンを送り直しても使えない
    client.cookies.set("session_id", token)
    assert client.get("/me").status_code == 401


def test_logout_keeps_other_sessions(client):
    signup(client)
    other_device_token = client.cookies["session_id"]
    login(client)

    client.post("/auth/logout")

    client.cookies.set("session_id", other_device_token)
    assert client.get("/me").status_code == 200


def test_logout_without_session_succeeds(client):
    assert client.post("/auth/logout").status_code == 204
