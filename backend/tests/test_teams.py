"""チーム API のテスト"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.deps import TeamContext, require_admin
from app.errors import AppError
from app.models.team import Team, TeamMember

PASSWORD = "password123"


# ---- 準備用の関数 ----


def signup(client, email="admin@example.com"):
    """ユーザーを登録する。client はこのユーザーでログインした状態になる。"""
    res = client.post("/auth/signup", json={"name": "テスト", "email": email, "password": PASSWORD})
    return res.json()["id"]


def login(client, email="admin@example.com"):
    """ログインし直して、操作するユーザーを切り替える。"""
    client.post("/auth/login", json={"email": email, "password": PASSWORD})


def create_team(client, name="FC テスト"):
    return client.post("/teams", json={"name": name})


def add_member(db, user_id, team_id, left=False):
    """選手を DB に直接追加する (招待の API はまだないため)。"""
    now = datetime.now(timezone.utc)
    db.add(
        TeamMember(
            user_id=user_id,
            team_id=team_id,
            role="member",
            joined_at=now - timedelta(days=1),
            left_at=now if left else None,
        )
    )
    db.commit()


# ---- 作成 ----


def test_create_team_makes_creator_admin(client, db):
    user_id = signup(client)

    res = create_team(client)

    assert res.status_code == 201
    assert res.json()["name"] == "FC テスト"
    assert res.json()["role"] == "admin"
    member = db.scalar(select(TeamMember))
    assert (member.user_id, member.team_id, member.role) == (user_id, res.json()["id"], "admin")
    assert member.left_at is None


def test_create_team_strips_name(client):
    signup(client)

    assert create_team(client, "  FC テスト  ").json()["name"] == "FC テスト"


def test_create_team_rejects_when_limit_reached(client):
    signup(client)
    for i in range(10):
        assert create_team(client, f"FC {i}").status_code == 201

    res = create_team(client, "FC 11個目")

    assert res.status_code == 409
    assert res.json()["error"]["code"] == "TEAM_LIMIT_REACHED"


def test_left_team_does_not_count_toward_limit(client, db):
    signup(client)
    for i in range(10):
        create_team(client, f"FC {i}")
    member = db.scalars(select(TeamMember)).first()
    member.left_at = datetime.now(timezone.utc)
    db.commit()

    assert create_team(client, "FC 空いた枠").status_code == 201


@pytest.mark.parametrize("name", ["", "   ", "あ" * 51, 123])
def test_create_team_rejects_invalid_name(client, db, name):
    signup(client)

    res = create_team(client, name)

    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"
    assert res.json()["error"]["details"][0]["field"] == "name"
    assert db.scalar(select(Team)) is None


# ---- 一覧 ----


def test_list_is_empty_without_team(client):
    signup(client)

    res = client.get("/teams")

    assert res.status_code == 200
    assert res.json() == {"items": []}


def test_list_returns_my_teams_ordered_by_name(client):
    signup(client)
    create_team(client, "Charlie")
    create_team(client, "Alpha")

    items = client.get("/teams").json()["items"]

    assert [item["name"] for item in items] == ["Alpha", "Charlie"]
    assert [item["role"] for item in items] == ["admin", "admin"]
    assert all(item["joined_at"] for item in items)


def test_list_excludes_other_and_left_teams(client, db):
    signup(client)
    joined = create_team(client, "参加中").json()["id"]
    left = create_team(client, "退会済み").json()["id"]
    create_team(client, "無関係")
    user_id = signup(client, "member@example.com")
    add_member(db, user_id, joined)
    add_member(db, user_id, left, left=True)

    items = client.get("/teams").json()["items"]

    assert [(item["name"], item["role"]) for item in items] == [("参加中", "member")]


# ---- 詳細 ----


def test_get_team(client):
    signup(client)
    team_id = create_team(client).json()["id"]

    res = client.get(f"/teams/{team_id}")

    assert res.status_code == 200
    assert res.json()["id"] == team_id
    assert res.json()["name"] == "FC テスト"
    assert res.json()["role"] == "admin"
    assert res.json()["member_count"] == 1


def test_member_count_excludes_left_members(client, db):
    signup(client)
    team_id = create_team(client).json()["id"]
    add_member(db, signup(client, "member@example.com"), team_id)
    add_member(db, signup(client, "left@example.com"), team_id, left=True)
    login(client, "member@example.com")

    res = client.get(f"/teams/{team_id}")

    assert res.json()["role"] == "member"
    assert res.json()["member_count"] == 2


def test_outsider_gets_404(client):
    signup(client)
    team_id = create_team(client).json()["id"]
    signup(client, "outsider@example.com")

    res = client.get(f"/teams/{team_id}")

    assert res.status_code == 404  # 403 ではない (チームの存在を知らせない)
    assert res.json()["error"]["code"] == "NOT_FOUND"
    # 存在しないチームと、まったく同じ応答になる
    assert client.get("/teams/999999").json() == res.json()


def test_left_member_gets_404(client, db):
    signup(client)
    team_id = create_team(client).json()["id"]
    add_member(db, signup(client, "left@example.com"), team_id, left=True)

    assert client.get(f"/teams/{team_id}").status_code == 404


# ---- 認証・認可 ----


@pytest.mark.parametrize(
    ("method", "path"),
    [("GET", "/teams"), ("POST", "/teams"), ("GET", "/teams/1")],
)
def test_team_apis_require_login(client, method, path):
    res = client.request(method, path, json={"name": "FC"} if method == "POST" else None)

    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHENTICATED"


# require_admin を使う API はまだないので、関数を直接呼んで確認する


def test_require_admin_allows_admin():
    ctx = TeamContext(user=None, membership=TeamMember(role="admin"))

    assert require_admin(ctx) is ctx


def test_require_admin_rejects_member():
    ctx = TeamContext(user=None, membership=TeamMember(role="member"))

    with pytest.raises(AppError) as error:
        require_admin(ctx)

    assert (error.value.status_code, error.value.code) == (403, "FORBIDDEN")
