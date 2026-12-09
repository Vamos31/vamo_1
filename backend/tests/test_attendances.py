"""出欠 API と集計のテスト"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import event as sa_event
from sqlalchemy import select

from app.core import clock
from app.models.event import Attendance
from tests.helpers import add_member, create_team, login, signup, team_with_member

# 参加日 (実際の現在時刻で入る) より後になるよう、未来の日時を使う
STARTS_AT = datetime(2090, 11, 21, 0, 0, tzinfo=timezone.utc)
DEADLINE = datetime(2090, 11, 19, 15, 0, tzinfo=timezone.utc)


def set_now(monkeypatch, now):
    monkeypatch.setattr(clock, "now", lambda: now)


@pytest.fixture(autouse=True)
def before_deadline(monkeypatch):
    set_now(monkeypatch, DEADLINE - timedelta(days=5))


def create_event(client, team_id, title="練習", starts_at=STARTS_AT, deadline=DEADLINE):
    res = client.post(
        f"/teams/{team_id}/events",
        json={
            "type": "practice",
            "title": title,
            "starts_at": starts_at.isoformat(),
            "attendance_deadline": deadline.isoformat() if deadline else None,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["id"]


def put(client, team_id, event_id, user_id, status="attending", comment=None):
    return client.put(
        f"/teams/{team_id}/events/{event_id}/attendances/{user_id}",
        json={"status": status, "comment": comment},
    )


def test_answer_and_change_keeps_one_row(client, db):
    team_id, _, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)
    login(client, "member@example.com")

    put(client, team_id, event_id, member_id, "attending", "  遅れます ")
    res = put(client, team_id, event_id, member_id, "not_attending", "   ")

    assert res.status_code == 200
    assert (res.json()["status"], res.json()["comment"]) == ("not_attending", None)
    assert res.json()["updated_by"] == {"user_id": member_id, "name": "選手"}
    assert len(db.scalars(select(Attendance)).all()) == 1


@pytest.mark.parametrize(
    ("offset", "expected"),
    [(timedelta(seconds=-1), 200), (timedelta(0), 403), (timedelta(seconds=1), 403)],
)
def test_deadline_boundary_for_member(client, db, monkeypatch, offset, expected):
    team_id, _, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)
    login(client, "member@example.com")
    set_now(monkeypatch, DEADLINE + offset)

    res = put(client, team_id, event_id, member_id)
    detail = client.get(f"/teams/{team_id}/events/{event_id}").json()

    assert res.status_code == expected
    assert detail["can_answer"] is (expected == 200)
    if expected == 403:
        assert res.json()["error"]["code"] == "DEADLINE_PASSED"


def test_admin_can_answer_for_others_after_deadline(client, db, monkeypatch):
    team_id, admin_id, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)
    set_now(monkeypatch, DEADLINE + timedelta(days=1))

    res = put(client, team_id, event_id, member_id, "undecided")

    assert res.status_code == 200
    assert res.json()["updated_by"]["user_id"] == admin_id
    assert client.get(f"/teams/{team_id}/events/{event_id}").json()["can_answer"] is True


def test_no_deadline_can_always_answer(client, db, monkeypatch):
    team_id, _, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id, deadline=None)
    login(client, "member@example.com")
    set_now(monkeypatch, STARTS_AT + timedelta(days=30))

    assert put(client, team_id, event_id, member_id).status_code == 200


def test_permissions(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)

    login(client, "member@example.com")
    res = put(client, team_id, event_id, admin_id)
    assert (res.status_code, res.json()["error"]["code"]) == (403, "FORBIDDEN")

    outsider = signup(client, "outsider@example.com")
    assert put(client, team_id, event_id, outsider).status_code == 404
    own = create_team(client, "別のチーム")
    assert put(client, own, event_id, outsider).status_code == 404  # 別チームの日程

    login(client)
    assert put(client, team_id, event_id, outsider).status_code == 404  # 対象が在籍していない


@pytest.mark.parametrize("body", [{"status": "yes"}, {"status": "attending", "comment": "a" * 201}, {}])
def test_rejects_invalid_input(client, db, body):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)

    res = client.put(f"/teams/{team_id}/events/{event_id}/attendances/{admin_id}", json=body)

    assert res.status_code == 422


def test_summary_with_former_member(client, db, monkeypatch):
    team_id, admin_id, member_id = team_with_member(client, db)
    third = signup(client, "third@example.com", "三人目")
    add_member(db, third, team_id)
    login(client)
    past = create_event(client, team_id, "過去", deadline=None)
    future = create_event(client, team_id, "今後", STARTS_AT + timedelta(days=30), None)
    for event_id in (past, future):
        put(client, team_id, event_id, admin_id, "attending")
        put(client, team_id, event_id, member_id, "not_attending", "帰省中")

    set_now(monkeypatch, STARTS_AT + timedelta(days=1))
    client.delete(f"/teams/{team_id}/members/{member_id}")

    items = client.get(f"/teams/{team_id}/events?from=2090-01-01").json()["items"]
    counts = {item["title"]: item["counts"] for item in items}
    # 過去の日程: 退会者の × は残る。未回答は在籍者 (三人目) だけ
    assert counts["過去"] == {"attending": 1, "undecided": 0, "not_attending": 1, "unanswered": 1}
    # 今後の日程: 退会者の回答は消える
    assert counts["今後"] == {"attending": 1, "undecided": 0, "not_attending": 0, "unanswered": 1}
    assert [item["my_status"] for item in items] == ["attending", "attending"]

    detail = client.get(f"/teams/{team_id}/events/{past}").json()
    assert detail["summary"] == counts["過去"]
    assert [(a["name"], a["is_former_member"], a["comment"]) for a in detail["attendances"]] == [
        ("幹事", False, None),
        ("選手", True, "帰省中"),
    ]
    assert detail["unanswered"] == [{"user_id": third, "name": "三人目"}]
    assert detail["my_attendance"] == {"status": "attending", "comment": None}


def test_list_deadline_flags(client, db, monkeypatch):
    team_id, _, _ = team_with_member(client, db)
    create_event(client, team_id)

    def flags(now):
        set_now(monkeypatch, now)
        item = client.get(f"/teams/{team_id}/events").json()["items"][0]
        return item["is_deadline_soon"], item["is_deadline_passed"]

    assert flags(DEADLINE - timedelta(hours=49)) == (False, False)
    assert flags(DEADLINE - timedelta(hours=47)) == (True, False)
    assert flags(DEADLINE) == (False, True)


def test_list_query_count_does_not_grow_with_events(client, db, engine):
    team_id, admin_id, _ = team_with_member(client, db)

    def count_queries():
        statements = []

        def record(*args):
            statements.append(args[2])

        sa_event.listen(engine, "before_cursor_execute", record)
        try:
            assert client.get(f"/teams/{team_id}/events").status_code == 200
        finally:
            sa_event.remove(engine, "before_cursor_execute", record)
        return len(statements)

    put(client, team_id, create_event(client, team_id), admin_id)
    one = count_queries()
    for number in range(5):
        put(client, team_id, create_event(client, team_id, f"追加{number}"), admin_id)

    assert count_queries() == one


def test_deleting_event_removes_attendances(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)
    put(client, team_id, event_id, admin_id)

    client.delete(f"/teams/{team_id}/events/{event_id}")

    assert db.scalars(select(Attendance)).all() == []
