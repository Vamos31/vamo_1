"""招待 API のテスト"""
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import clock
from app.core.logging import redact
from app.models.team import Invitation, TeamMember
from tests.helpers import create_team, login, signup, team_with_member


def invite(client, team_id):
    res = client.post(f"/teams/{team_id}/invitations")
    assert res.status_code == 201, res.text
    return res.json()


def test_create_and_list(client, db):
    team_id, admin_id, _ = team_with_member(client, db)

    first = invite(client, team_id)
    second = invite(client, team_id)
    items = client.get(f"/teams/{team_id}/invitations").json()["items"]

    assert len(first["token"]) == 43
    assert first["invite_path"] == f"/invite/{first['token']}"
    assert [i["id"] for i in items] == [second["id"], first["id"]]
    assert items[0]["status"] == "active"
    assert items[0]["created_by"] == {"user_id": admin_id, "name": "幹事"}
    expires = db.get(Invitation, first["id"])
    assert expires.expires_at - expires.created_at == timedelta(days=7)


def test_member_and_outsider_cannot_manage(client, db):
    team_id, _, _ = team_with_member(client, db)
    invitation = invite(client, team_id)
    url = f"/teams/{team_id}/invitations"

    login(client, "member@example.com")
    assert client.post(url).status_code == 403
    assert client.get(url).status_code == 403
    assert client.delete(f"{url}/{invitation['id']}").status_code == 403

    signup(client, "outsider@example.com")
    assert client.post(url).status_code == 404
    assert client.get(url).status_code == 404


def test_join_with_invitation(client, db):
    team_id, _, _ = team_with_member(client, db)
    token = invite(client, team_id)["token"]

    # 同じリンクで何人でも参加できる
    for email in ["a@example.com", "b@example.com"]:
        signup(client, email)
        preview = client.get(f"/invitations/{token}").json()
        assert (preview["team_name"], preview["already_member"], preview["team_id"]) == ("FC テスト", False, None)

        res = client.post(f"/invitations/{token}/accept")
        assert res.json() == {"team_id": team_id, "role": "member", "rejoined": False}
        assert client.get(f"/teams/{team_id}").json()["role"] == "member"


def test_already_member(client, db):
    team_id, _, _ = team_with_member(client, db)
    token = invite(client, team_id)["token"]

    preview = client.get(f"/invitations/{token}").json()
    res = client.post(f"/invitations/{token}/accept")

    assert (preview["already_member"], preview["team_id"]) == (True, team_id)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "ALREADY_MEMBER"


def test_rejoin_becomes_member(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    client.patch(f"/teams/{team_id}/members/{member_id}", json={"role": "admin"})
    client.delete(f"/teams/{team_id}/members/{member_id}")
    token = invite(client, team_id)["token"]
    login(client, "member@example.com")

    res = client.post(f"/invitations/{token}/accept")

    assert res.json() == {"team_id": team_id, "role": "member", "rejoined": True}
    db.expire_all()
    rows = db.scalars(select(TeamMember).where(TeamMember.user_id == member_id)).all()
    assert [(r.role, r.left_at) for r in rows] == [("member", None)]


@pytest.mark.parametrize("action", ["expire", "revoke"])
def test_expired_or_revoked_cannot_be_used(client, db, monkeypatch, action):
    team_id, _, _ = team_with_member(client, db)
    invitation = invite(client, team_id)
    if action == "revoke":
        url = f"/teams/{team_id}/invitations/{invitation['id']}"
        assert client.delete(url).status_code == 204
        assert client.delete(url).status_code == 204  # 2 回目も成功扱い
    else:
        later = clock.now() + timedelta(days=7, seconds=1)
        monkeypatch.setattr(clock, "now", lambda: later)
    expected = "INVITATION_REVOKED" if action == "revoke" else "INVITATION_EXPIRED"

    status = client.get(f"/teams/{team_id}/invitations").json()["items"][0]["status"]
    signup(client, "new@example.com")
    preview = client.get(f"/invitations/{invitation['token']}")
    accept = client.post(f"/invitations/{invitation['token']}/accept")

    assert status == ("revoked" if action == "revoke" else "expired")
    assert preview.status_code == accept.status_code == 410
    assert preview.json()["error"]["code"] == accept.json()["error"]["code"] == expected
    assert client.get(f"/teams/{team_id}").status_code == 404


def test_unknown_token_and_login_required(client, db):
    signup(client)
    assert client.get("/invitations/unknown").status_code == 404
    assert client.post("/invitations/unknown/accept").status_code == 404

    client.cookies.clear()
    assert client.get("/invitations/unknown").status_code == 401
    assert client.post("/invitations/unknown/accept").status_code == 401


def test_cannot_revoke_other_teams_invitation(client, db):
    team_id, _, _ = team_with_member(client, db)
    invitation = invite(client, team_id)
    signup(client, "other@example.com")
    other_team = create_team(client, "別のチーム")

    res = client.delete(f"/teams/{other_team}/invitations/{invitation['id']}")

    assert res.status_code == 404


def test_token_is_hidden_in_logs():
    assert redact("/invitations/abc_DEF-123") == "/invitations/***"
    assert redact("/invitations/abc/accept") == "/invitations/***/accept"
    assert redact("/teams/1/invitations/12") == "/teams/1/invitations/12"
    assert redact("/teams/1/invitations") == "/teams/1/invitations"
