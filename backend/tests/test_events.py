"""日程 API のテスト"""
from datetime import datetime, timedelta, timezone

import pytest

from app.core import clock
from tests.helpers import create_team, login, signup, team_with_member

# 現在時刻を固定する: 2026-11-10 12:00 JST
NOW = datetime(2026, 11, 10, 3, 0, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def fixed_now(monkeypatch):
    monkeypatch.setattr(clock, "now", lambda: NOW)


def payload(**override):
    return {"type": "match", "title": "リーグ第5節", "starts_at": "2026-11-21T00:00:00Z", **override}


def create(client, team_id, **override):
    res = client.post(f"/teams/{team_id}/events", json=payload(**override))
    assert res.status_code == 201, res.text
    return res.json()


def titles(client, url):
    return [item["title"] for item in client.get(url).json()["items"]]


def test_create_and_get(client, db):
    team_id, admin_id, _ = team_with_member(client, db)

    event = create(
        client,
        team_id,
        title="  練習試合  ",
        ends_at="2026-11-21T02:00:00Z",
        location="  第1グラウンド ",
        note="   ",
        attendance_deadline="2026-11-19T23:59:00+09:00",
    )

    assert event["title"] == "練習試合"
    assert event["location"] == "第1グラウンド"
    assert event["note"] is None
    assert event["attendance_deadline"] == "2026-11-19T14:59:00Z"
    assert event["created_by"] == {"user_id": admin_id, "name": "幹事"}
    assert client.get(f"/teams/{team_id}/events/{event['id']}").json()["title"] == "練習試合"


@pytest.mark.parametrize(
    ("override", "field"),
    [
        ({"type": "party"}, "type"),
        ({"title": "  "}, "title"),
        ({"title": "あ" * 101}, "title"),
        ({"starts_at": "2026-11-21T09:00:00"}, "starts_at"),  # タイムゾーンなし
        ({"starts_at": "0001-01-01T00:00:00Z"}, "starts_at"),
        ({"ends_at": "2026-11-21T00:00:00Z"}, "ends_at"),  # 開始と同じ
        ({"attendance_deadline": "2026-11-21T00:00:01Z"}, "attendance_deadline"),
        ({"location": "a" * 201}, "location"),
        ({"note": "a" * 2001}, "note"),
    ],
)
def test_create_rejects_invalid_input(client, db, override, field):
    team_id, _, _ = team_with_member(client, db)

    res = client.post(f"/teams/{team_id}/events", json=payload(**override))

    assert res.status_code == 422
    assert res.json()["error"]["details"][0]["field"] == field


def test_partial_update_revalidates_order(client, db):
    team_id, _, _ = team_with_member(client, db)
    event = create(client, team_id, location="A", attendance_deadline="2026-11-20T00:00:00Z")
    url = f"/teams/{team_id}/events/{event['id']}"

    res = client.patch(url, json={"title": "変更後"})
    assert (res.json()["title"], res.json()["location"]) == ("変更後", "A")

    # 開始だけを締切より前にすると、組み合わせが矛盾するので拒否する
    res = client.patch(url, json={"starts_at": "2026-11-19T00:00:00Z"})
    assert res.status_code == 422
    assert res.json()["error"]["details"][0]["field"] == "attendance_deadline"
    assert client.get(url).json()["starts_at"] == "2026-11-21T00:00:00Z"

    res = client.patch(url, json={"location": None, "attendance_deadline": None})
    assert (res.json()["location"], res.json()["attendance_deadline"]) == (None, None)
    assert client.patch(url, json={"title": None}).status_code == 422


def test_delete(client, db):
    team_id, _, _ = team_with_member(client, db)
    url = f"/teams/{team_id}/events/{create(client, team_id)['id']}"

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404


def test_permissions(client, db):
    team_id, _, _ = team_with_member(client, db)
    event_id = create(client, team_id)["id"]
    base = f"/teams/{team_id}/events"

    login(client, "member@example.com")
    assert client.get(base).status_code == 200
    assert client.post(base, json=payload()).status_code == 403
    assert client.patch(f"{base}/{event_id}", json={"title": "x"}).status_code == 403
    assert client.delete(f"{base}/{event_id}").status_code == 403

    signup(client, "outsider@example.com")
    assert client.get(base).status_code == 404
    assert client.get(f"{base}/{event_id}").status_code == 404

    # 自分のチームの URL に、別チームの日程 ID を入れても見えない
    own = create_team(client, "別のチーム")
    assert client.get(f"/teams/{own}/events/{event_id}").status_code == 404
    assert client.patch(f"/teams/{own}/events/{event_id}", json={"title": "x"}).status_code == 404
    assert client.delete(f"/teams/{own}/events/{event_id}").status_code == 404


def test_list_periods_and_paging(client, db):
    team_id, _, _ = team_with_member(client, db)
    base = f"/teams/{team_id}/events"
    for title, starts_at in [
        ("先月", "2026-10-01T00:00:00Z"),
        ("昨日", "2026-11-09T14:59:00Z"),  # 11/9 23:59 JST
        ("今朝", "2026-11-09T15:00:00Z"),  # 11/10 00:00 JST (開始済みでも今日の分)
        ("来月", "2026-12-01T00:00:00Z"),
    ]:
        create(client, team_id, title=title, starts_at=starts_at)

    assert titles(client, base) == ["今朝", "来月"]
    month = client.get(f"{base}?from=2026-11-01&to=2026-12-01").json()["items"]
    assert [item["is_past"] for item in month] == [True, False]
    assert titles(client, f"{base}?period=past") == ["昨日", "先月"]
    assert titles(client, f"{base}?from=2026-11-01&to=2026-12-01") == ["昨日", "今朝"]
    page = client.get(f"{base}?period=past&limit=1&offset=1").json()
    assert ([i["title"] for i in page["items"]], page["total"]) == (["先月"], 2)


@pytest.mark.parametrize("query", ["from=abc", "to=2026-13-01", "limit=201", "offset=-1", "order=x"])
def test_list_rejects_invalid_query(client, db, query):
    team_id, _, _ = team_with_member(client, db)

    assert client.get(f"/teams/{team_id}/events?{query}").status_code == 422
