"""メンバー API のテスト"""
import threading
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.errors import AppError
from app.models.event import Attendance, Event
from app.models.team import TeamMember
from app.services import member_service
from tests.helpers import add_member, create_team, login, signup, team_with_member


def membership(db, user_id, team_id):
    db.expire_all()
    return db.get(TeamMember, {"user_id": user_id, "team_id": team_id})


# ---- 一覧 ----


def test_admin_sees_email_and_admins_come_first(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)

    items = client.get(f"/teams/{team_id}/members").json()["items"]

    assert [i["user_id"] for i in items] == [admin_id, member_id]
    assert [i["email"] for i in items] == ["admin@example.com", "member@example.com"]


def test_member_does_not_see_email(client, db):
    team_id, _, _ = team_with_member(client, db)
    login(client, "member@example.com")

    items = client.get(f"/teams/{team_id}/members").json()["items"]

    assert [i["email"] for i in items] == [None, None]


def test_include_left_is_admin_only(client, db):
    team_id, _, _ = team_with_member(client, db)
    add_member(db, signup(client, "left@example.com"), team_id, left=True)

    login(client)
    assert len(client.get(f"/teams/{team_id}/members").json()["items"]) == 2
    assert len(client.get(f"/teams/{team_id}/members?include_left=true").json()["items"]) == 3
    login(client, "member@example.com")
    assert client.get(f"/teams/{team_id}/members?include_left=true").status_code == 403


# ---- 役割変更 ----


def test_promote_and_demote(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)

    res = client.patch(f"/teams/{team_id}/members/{member_id}", json={"role": "admin"})
    assert res.json() == {"user_id": member_id, "role": "admin"}
    # 他に幹事がいれば、自分も降格できる
    res = client.patch(f"/teams/{team_id}/members/{admin_id}", json={"role": "member"})
    assert res.status_code == 200
    assert membership(db, admin_id, team_id).role == "member"


def test_last_admin_cannot_be_demoted_or_removed(client, db):
    team_id, admin_id, _ = team_with_member(client, db)

    demote = client.patch(f"/teams/{team_id}/members/{admin_id}", json={"role": "member"})
    leave = client.delete(f"/teams/{team_id}/members/{admin_id}")

    assert demote.status_code == leave.status_code == 409
    assert demote.json()["error"]["code"] == leave.json()["error"]["code"] == "LAST_ADMIN"
    assert membership(db, admin_id, team_id).left_at is None


def test_same_role_is_noop(client, db):
    team_id, admin_id, _ = team_with_member(client, db)

    res = client.patch(f"/teams/{team_id}/members/{admin_id}", json={"role": "admin"})

    assert res.status_code == 200


def test_member_cannot_change_roles_or_remove_others(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    login(client, "member@example.com")

    assert client.patch(f"/teams/{team_id}/members/{member_id}", json={"role": "admin"}).status_code == 403
    assert client.delete(f"/teams/{team_id}/members/{admin_id}").status_code == 403


def test_target_outside_team_is_404(client, db):
    team_id, _, _ = team_with_member(client, db)
    outsider = signup(client, "outsider@example.com")
    login(client)

    assert client.patch(f"/teams/{team_id}/members/{outsider}", json={"role": "admin"}).status_code == 404
    assert client.delete(f"/teams/{team_id}/members/{outsider}").status_code == 404


def test_other_team_gets_404(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    signup(client, "outsider@example.com")
    create_team(client, "別のチーム")

    assert client.get(f"/teams/{team_id}/members").status_code == 404
    assert client.patch(f"/teams/{team_id}/members/{admin_id}", json={"role": "member"}).status_code == 404
    assert client.delete(f"/teams/{team_id}/members/{admin_id}").status_code == 404


# ---- 退会 ----


def test_member_can_leave_and_loses_access(client, db):
    team_id, _, member_id = team_with_member(client, db)
    login(client, "member@example.com")

    assert client.delete(f"/teams/{team_id}/members/{member_id}").status_code == 204

    assert membership(db, member_id, team_id).left_at is not None
    assert client.get(f"/teams/{team_id}").status_code == 404
    assert client.get("/teams").json()["items"] == []


def test_leaving_deletes_only_upcoming_attendances(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    now = datetime.now(timezone.utc)
    events = [
        Event(team_id=team_id, type="practice", title=title, starts_at=starts_at, created_by=admin_id)
        for title, starts_at in [("過去", now - timedelta(days=1)), ("今後", now + timedelta(days=1))]
    ]
    db.add_all(events)
    db.commit()
    for event in events:
        db.add(Attendance(event_id=event.id, user_id=member_id, status="attending", updated_by=member_id))
    db.commit()
    past_id = events[0].id

    client.delete(f"/teams/{team_id}/members/{member_id}")

    assert [a.event_id for a in db.scalars(select(Attendance))] == [past_id]


# ---- 同時実行 ----


@pytest.mark.parametrize("operation", ["remove", "demote"])
def test_two_admins_cannot_remove_each_other_at_once(client, db, session_factory, operation):
    team_id, admin_id, member_id = team_with_member(client, db)
    client.patch(f"/teams/{team_id}/members/{member_id}", json={"role": "admin"})
    barrier = threading.Barrier(2)
    results = []

    def run(actor_id, target_id):
        with session_factory() as session:
            barrier.wait()
            try:
                if operation == "remove":
                    member_service.remove_member(session, team_id, actor_id, True, target_id)
                else:
                    member_service.change_role(session, team_id, actor_id, target_id, "member")
                results.append("ok")
            except AppError as error:
                results.append(error.code)

    threads = [
        threading.Thread(target=run, args=pair)
        for pair in [(admin_id, member_id), (member_id, admin_id)]
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=10)

    assert sorted(results) == ["LAST_ADMIN", "ok"]
    db.expire_all()
    admins = db.scalars(
        select(TeamMember).where(TeamMember.role == "admin", TeamMember.left_at.is_(None))
    ).all()
    assert len(admins) == 1
