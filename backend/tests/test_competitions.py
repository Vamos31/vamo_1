"""大会 API と、日程・成績との連携のテスト"""
import threading
from datetime import datetime, timezone

import pytest
from sqlalchemy import event as sa_event
from sqlalchemy import func, select

from app.errors import AppError
from app.models.competition import Competition
from app.models.event import Event
from app.services import competition_service, event_service
from tests.helpers import create_team, login, signup, team_with_member
from tests.test_matches import add_user, body, goal, url

STARTS_AT = datetime(2026, 11, 21, 0, 0, tzinfo=timezone.utc)


def make_competition(client, team_id, name="春季リーグ", **extra):
    res = client.post(f"/teams/{team_id}/competitions", json={"name": name, **extra})
    assert res.status_code == 201, res.text
    return res.json()


def make_event(client, team_id, competition_id=None, event_type="match", title="第1節", starts_at=STARTS_AT):
    res = client.post(
        f"/teams/{team_id}/events",
        json={
            "type": event_type,
            "title": title,
            "starts_at": starts_at.isoformat(),
            "competition_id": competition_id,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def fields(res):
    return [d["field"] for d in res.json()["error"]["details"]]


# --- 大会の作成・取得・更新・削除 ---


def test_create_get_update_delete(client, db):
    team_id, _, _ = team_with_member(client, db)

    created = make_competition(
        client, team_id, name="  春季リーグ ", starts_on="2026-04-01", ends_on="2026-06-30", note="  全 5 節 "
    )

    assert created["name"] == "春季リーグ" and created["note"] == "全 5 節"
    assert (created["event_count"], created["played"]) == (0, 0)
    url_ = f"/teams/{team_id}/competitions/{created['id']}"
    assert client.get(url_).json()["name"] == "春季リーグ"

    updated = client.patch(url_, json={"name": "春季リーグ 2026", "note": "  ", "ends_on": None})
    assert updated.status_code == 200
    assert (updated.json()["name"], updated.json()["note"], updated.json()["ends_on"]) == (
        "春季リーグ 2026", None, None,
    )
    assert updated.json()["starts_on"] == "2026-04-01"  # 送らなかった項目は変わらない

    assert client.delete(url_).status_code == 204
    assert client.get(url_).status_code == 404
    assert client.delete(url_).status_code == 404


@pytest.mark.parametrize(
    ("override", "field"),
    [
        ({"name": "   "}, "name"),
        ({"name": "あ" * 51}, "name"),
        ({"note": "a" * 501}, "note"),
        ({"starts_on": "2026-06-30", "ends_on": "2026-04-01"}, "ends_on"),
        ({"starts_on": "1999-12-31"}, "starts_on"),
        ({"starts_on": "2101-01-01"}, "starts_on"),
        ({"starts_on": "2026-13-01"}, "starts_on"),
    ],
)
def test_invalid_input(client, db, override, field):
    team_id, _, _ = team_with_member(client, db)

    res = client.post(f"/teams/{team_id}/competitions", json={"name": "リーグ", **override})

    assert res.status_code == 422
    assert fields(res) == [field]


def test_update_checks_dates_against_saved_values(client, db):
    team_id, _, _ = team_with_member(client, db)
    competition = make_competition(client, team_id, starts_on="2026-04-01")

    res = client.patch(f"/teams/{team_id}/competitions/{competition['id']}", json={"ends_on": "2026-03-01"})

    assert res.status_code == 422 and fields(res) == ["ends_on"]


def test_name_must_be_unique_within_team(client, db):
    team_id, _, _ = team_with_member(client, db)
    first = make_competition(client, team_id, "春季リーグ")
    other = make_competition(client, team_id, "市民大会")

    duplicate = client.post(f"/teams/{team_id}/competitions", json={"name": " 春季リーグ "})
    rename = client.patch(f"/teams/{team_id}/competitions/{other['id']}", json={"name": "春季リーグ"})
    same_name = client.patch(f"/teams/{team_id}/competitions/{first['id']}", json={"name": "春季リーグ", "note": "x"})

    assert duplicate.status_code == 422 and fields(duplicate) == ["name"]
    assert rename.status_code == 422 and fields(rename) == ["name"]
    assert same_name.status_code == 200  # 自分自身の名前は、重複ではない
    # 別のチームなら同じ名前でよい
    other_team = create_team(client, "別チーム")
    make_competition(client, other_team, "春季リーグ")


def test_list_is_newest_first_with_summary(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    old = make_competition(client, team_id, "秋季リーグ", starts_on="2025-09-01")
    new = make_competition(client, team_id, "春季リーグ", starts_on="2026-04-01")
    undated = make_competition(client, team_id, "親善試合")
    for number, (ours, theirs) in enumerate([(3, 1), (1, 1), (0, 2)]):
        event = make_event(client, team_id, new["id"], title=f"第{number}節")
        client.put(url(team_id, event["id"]), json=body([admin_id], [goal(admin_id)] * min(ours, 1), our_score=ours, opponent_score=theirs))
    make_event(client, team_id, new["id"], title="結果なし")  # 日程数には入るが、戦績には入らない
    make_event(client, team_id, None, title="大会なしの試合")

    items = client.get(f"/teams/{team_id}/competitions").json()["items"]

    assert [i["name"] for i in items] == ["春季リーグ", "秋季リーグ", "親善試合"]
    spring = items[0]
    assert (spring["event_count"], spring["played"], spring["wins"], spring["draws"], spring["losses"]) == (4, 3, 1, 1, 1)
    assert (spring["goals_for"], spring["goals_against"]) == (4, 4)
    assert items[1]["event_count"] == 0 and items[1]["goals_for"] == 0
    assert old["id"] == items[1]["id"] and undated["id"] == items[2]["id"]


def test_list_query_count_does_not_grow(client, db, engine):
    team_id, _, _ = team_with_member(client, db)

    def count_queries():
        statements = []

        def record(*args):
            statements.append(args[2])

        sa_event.listen(engine, "before_cursor_execute", record)
        try:
            assert client.get(f"/teams/{team_id}/competitions").status_code == 200
        finally:
            sa_event.remove(engine, "before_cursor_execute", record)
        return len(statements)

    make_event(client, team_id, make_competition(client, team_id, "A")["id"])
    one = count_queries()
    for name in "BCDE":
        make_event(client, team_id, make_competition(client, team_id, name)["id"])

    assert count_queries() == one


# --- 認可 ---


def test_member_can_view_but_not_change(client, db):
    team_id, _, _ = team_with_member(client, db)
    competition = make_competition(client, team_id)
    login(client, "member@example.com")
    base = f"/teams/{team_id}/competitions"

    assert client.get(base).status_code == 200
    assert client.get(f"{base}/{competition['id']}").status_code == 200
    assert client.post(base, json={"name": "新大会"}).status_code == 403
    assert client.patch(f"{base}/{competition['id']}", json={"name": "改名"}).status_code == 403
    assert client.delete(f"{base}/{competition['id']}").status_code == 403
    assert db.scalar(select(func.count()).select_from(Competition)) == 1


def test_outsider_and_other_team(client, db):
    team_id, _, _ = team_with_member(client, db)
    competition = make_competition(client, team_id)
    base = f"/teams/{team_id}/competitions"

    # 他チームの大会 ID を、自分のチームの URL に入れる
    other_team = create_team(client, "別チーム")
    other_url = f"/teams/{other_team}/competitions/{competition['id']}"
    assert client.get(other_url).status_code == 404
    assert client.patch(other_url, json={"name": "x"}).status_code == 404
    assert client.delete(other_url).status_code == 404

    signup(client, "outsider@example.com", "部外者")
    assert client.get(base).status_code == 404
    assert client.post(base, json={"name": "x"}).status_code == 404
    assert client.get(f"{base}/{competition['id']}").status_code == 404


def test_unauthenticated_and_huge_id(client, db):
    assert client.get("/teams/1/competitions").status_code == 401
    team_id, _, _ = team_with_member(client, db)
    assert client.get(f"/teams/{team_id}/competitions/{10**30}").status_code == 422  # 500 にならない


# --- 日程との連携 ---


def test_event_with_competition(client, db):
    team_id, _, _ = team_with_member(client, db)
    competition = make_competition(client, team_id)

    event = make_event(client, team_id, competition["id"])

    assert event["competition"] == {"id": competition["id"], "name": "春季リーグ"}
    detail = client.get(f"/teams/{team_id}/events/{event['id']}").json()
    assert detail["competition"]["name"] == "春季リーグ"
    items = client.get(f"/teams/{team_id}/events?from=2026-01-01").json()["items"]
    assert items[0]["competition"]["name"] == "春季リーグ"

    # 大会から外す / 付け直す
    event_url = f"/teams/{team_id}/events/{event['id']}"
    assert client.patch(event_url, json={"competition_id": None}).json()["competition"] is None
    assert client.patch(event_url, json={"competition_id": competition["id"]}).json()["competition"]["id"] == competition["id"]
    # 関係のない更新では、大会は変わらない
    assert client.patch(event_url, json={"title": "決勝"}).json()["competition"]["id"] == competition["id"]


def test_competition_must_be_same_team_and_match_only(client, db):
    team_id, _, _ = team_with_member(client, db)
    competition = make_competition(client, team_id)
    other_team = create_team(client, "別チーム")
    foreign = make_competition(client, other_team, "別チームの大会")

    def create(**override):
        return client.post(
            f"/teams/{team_id}/events",
            json={"type": "match", "title": "試合", "starts_at": STARTS_AT.isoformat(), **override},
        )

    for bad in (foreign["id"], 99999):
        res = create(competition_id=bad)
        assert res.status_code == 422 and fields(res) == ["competition_id"]
    res = create(type="practice", competition_id=competition["id"])
    assert res.status_code == 422 and fields(res) == ["competition_id"]
    assert create(competition_id=10**30).status_code == 422

    # 更新でも同じ
    event = make_event(client, team_id, competition["id"])
    event_url = f"/teams/{team_id}/events/{event['id']}"
    assert client.patch(event_url, json={"competition_id": foreign["id"]}).status_code == 422
    res = client.patch(event_url, json={"type": "practice"})  # 大会に入ったまま、試合以外にはできない
    assert res.status_code == 422 and fields(res) == ["competition_id"]
    assert client.patch(event_url, json={"type": "practice", "competition_id": None}).status_code == 200


def test_deleting_competition_keeps_events(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    competition = make_competition(client, team_id)
    event = make_event(client, team_id, competition["id"])
    client.put(url(team_id, event["id"]), json=body([admin_id]))

    assert client.delete(f"/teams/{team_id}/competitions/{competition['id']}").status_code == 204

    after = client.get(f"/teams/{team_id}/events/{event['id']}").json()
    assert after["competition"] is None
    assert after["match"] is not None  # 結果も残る
    assert client.get(f"/teams/{team_id}/stats/team").json()["played"] == 1


def test_event_list_filter(client, db):
    team_id, _, _ = team_with_member(client, db)
    league = make_competition(client, team_id, "リーグ")
    cup = make_competition(client, team_id, "大会")
    make_event(client, team_id, league["id"], title="リーグ戦")
    make_event(client, team_id, cup["id"], title="大会戦")
    make_event(client, team_id, None, title="単発の試合")

    def titles(query):
        res = client.get(f"/teams/{team_id}/events?from=2026-01-01&{query}")
        assert res.status_code == 200, res.text
        return [item["title"] for item in res.json()["items"]]

    assert titles(f"competition_id={league['id']}") == ["リーグ戦"]
    assert titles(f"competition_id={cup['id']}") == ["大会戦"]
    assert sorted(titles("")) == ["リーグ戦", "単発の試合", "大会戦"]
    other_team = create_team(client, "別チーム")
    foreign = make_competition(client, other_team, "別")
    assert client.get(f"/teams/{team_id}/events?competition_id={foreign['id']}").status_code == 404


# --- 成績 ---


def test_stats_by_competition(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    league = make_competition(client, team_id, "リーグ")
    cup = make_competition(client, team_id, "大会")
    results = [  # (大会, 自チーム, 相手, 得点者)
        (league["id"], 2, 0, admin_id),
        (league["id"], 1, 1, member_id),
        (cup["id"], 3, 2, member_id),
        (None, 5, 0, admin_id),
    ]
    for number, (competition_id, ours, theirs, scorer) in enumerate(results):
        event = make_event(client, team_id, competition_id, title=f"試合{number}")
        res = client.put(
            url(team_id, event["id"]),
            json=body([admin_id, member_id], [goal(scorer)] * ours, our_score=ours, opponent_score=theirs),
        )
        assert res.status_code == 200, res.text

    base = f"/teams/{team_id}/stats"
    assert client.get(f"{base}/team").json()["played"] == 4
    league_stats = client.get(f"{base}/team?competition_id={league['id']}").json()
    assert league_stats == {"played": 2, "wins": 1, "draws": 1, "losses": 0, "goals_for": 3, "goals_against": 1}
    cup_stats = client.get(f"{base}/team?competition_id={cup['id']}").json()
    assert (cup_stats["played"], cup_stats["goals_for"]) == (1, 3)

    players = {p["name"]: p for p in client.get(f"{base}/players?competition_id={league['id']}").json()["items"]}
    assert (players["幹事"]["goals"], players["選手"]["goals"]) == (2, 1)
    assert players["幹事"]["appearances"] == 2
    # 年との組み合わせ
    assert client.get(f"{base}/team?competition_id={league['id']}&year=2026").json()["played"] == 2
    assert client.get(f"{base}/team?competition_id={league['id']}&year=2025").json()["played"] == 0


def test_stats_with_unknown_competition_is_404(client, db):
    team_id, _, _ = team_with_member(client, db)
    other_team = create_team(client, "別チーム")
    foreign = make_competition(client, other_team, "別")

    for kind in ("team", "players"):
        for bad in (foreign["id"], 99999):
            assert client.get(f"/teams/{team_id}/stats/{kind}?competition_id={bad}").status_code == 404
        assert client.get(f"/teams/{team_id}/stats/{kind}?competition_id=0").status_code == 422


# --- 同時に操作したとき ---


def test_deleting_competition_and_creating_event_at_once(client, db, session_factory):
    """大会の削除と、その大会への日程の追加が重なっても、エラー (500) にならず矛盾も残らない。"""
    team_id, admin_id, _ = team_with_member(client, db)
    for attempt in range(5):
        competition = make_competition(client, team_id, f"大会{attempt}")
        make_event(client, team_id, competition["id"], title=f"既存{attempt}")
        barrier = threading.Barrier(3)
        problems = []

        def delete():
            with session_factory() as session:
                barrier.wait()
                try:
                    competition_service.delete_competition(session, team_id, competition["id"])
                except AppError:
                    pass
                except Exception as error:  # noqa: BLE001
                    problems.append(error)

        def add_event():
            with session_factory() as session:
                barrier.wait()
                try:
                    event_service.create_event(
                        session,
                        team_id,
                        admin_id,
                        {"type": "match", "title": "追加", "starts_at": STARTS_AT, "competition_id": competition["id"]},
                    )
                except AppError:
                    pass
                except Exception as error:  # noqa: BLE001
                    problems.append(error)

        def rename_event():
            with session_factory() as session:
                barrier.wait()
                try:
                    event_id = session.scalar(select(Event.id).where(Event.title == f"既存{attempt}"))
                    event_service.update_event(session, team_id, event_id, {"title": "改名"})
                except AppError:
                    pass
                except Exception as error:  # noqa: BLE001
                    problems.append(error)

        threads = [threading.Thread(target=f) for f in (delete, add_event, rename_event)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=15)

        assert problems == []
        db.expire_all()
        # 大会が消えていれば、どの日程も大会を指していない
        remaining = set(db.scalars(select(Competition.id)))
        for competition_id in db.scalars(select(Event.competition_id).where(Event.competition_id.is_not(None))):
            assert competition_id in remaining
