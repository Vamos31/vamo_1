"""テストで共通して使う準備用の関数。"""
from datetime import datetime, timedelta, timezone

from app.models.team import TeamMember

PASSWORD = "password123"


def signup(client, email="admin@example.com", name="幹事"):
    """ユーザーを登録する。client はこのユーザーでログインした状態になる。"""
    res = client.post("/auth/signup", json={"name": name, "email": email, "password": PASSWORD})
    assert res.status_code == 201, res.text
    return res.json()["id"]


def login(client, email="admin@example.com"):
    """ログインし直して、操作するユーザーを切り替える。"""
    res = client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert res.status_code == 200, res.text


def create_team(client, name="FC テスト"):
    res = client.post("/teams", json={"name": name})
    assert res.status_code == 201, res.text
    return res.json()["id"]


def add_member(db, user_id, team_id, role="member", left=False):
    """メンバーを DB に直接追加する。"""
    now = datetime.now(timezone.utc)
    db.add(
        TeamMember(
            user_id=user_id,
            team_id=team_id,
            role=role,
            joined_at=now - timedelta(days=1),
            left_at=now if left else None,
        )
    )
    db.commit()


def team_with_member(client, db):
    """幹事 admin@ と選手 member@ のいるチームを作る。client は幹事でログインした状態にする。

    戻り値は (team_id, 幹事の ID, 選手の ID)。
    """
    member_id = signup(client, "member@example.com", "選手")
    admin_id = signup(client, "admin@example.com", "幹事")
    team_id = create_team(client)
    add_member(db, member_id, team_id)
    return team_id, admin_id, member_id
