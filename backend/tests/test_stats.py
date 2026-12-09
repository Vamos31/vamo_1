"""成績 API (チーム戦績・選手別成績) のテスト"""
from datetime import datetime, timezone

import pytest

from tests.helpers import add_member, login, signup, team_with_member
from tests.test_matches import add_user, body, create_event, goal, url


def utc(*args):
    return datetime(*args, tzinfo=timezone.utc)


def record(client, team_id, starts_at, participants, goals=(), ours=None, theirs=0, title="試合"):
    """試合の日程を作って、結果を登録する。得点の記録数 (goals) が自チームの得点の下限。"""
    event_id = create_event(client, team_id, title=title, starts_at=starts_at)
    res = client.put(
        url(team_id, event_id),
        json=body(participants, goals, our_score=len(goals) if ours is None else ours, opponent_score=theirs),
    )
    assert res.status_code == 200, res.text
    return event_id


def players(client, team_id, query=""):
    res = client.get(f"/teams/{team_id}/stats/players{query}")
    assert res.status_code == 200, res.text
    return res.json()["items"]


def test_team_stats(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    record(client, team_id, utc(2026, 3, 1), [admin_id], [goal(admin_id)] * 3, theirs=1)  # 勝 3-1
    record(client, team_id, utc(2026, 4, 1), [admin_id], [goal(admin_id)], theirs=1)  # 分 1-1
    record(client, team_id, utc(2026, 5, 1), [admin_id], [], ours=0, theirs=4)  # 負 0-4
    create_event(client, team_id, title="結果なし")  # 結果のない試合は数えない
    create_event(client, team_id, "practice", "練習")

    res = client.get(f"/teams/{team_id}/stats/team")

    assert res.status_code == 200
    assert res.json() == {"played": 3, "wins": 1, "draws": 1, "losses": 1, "goals_for": 4, "goals_against": 6}


def test_team_stats_without_matches_is_all_zero(client, db):
    team_id, _, _ = team_with_member(client, db)

    assert client.get(f"/teams/{team_id}/stats/team").json() == {
        "played": 0, "wins": 0, "draws": 0, "losses": 0, "goals_for": 0, "goals_against": 0,
    }
    assert players(client, team_id) == []


def test_year_uses_japan_time_boundary(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    # 日本時間の 2026/1/1 0:00 = UTC の 2025/12/31 15:00。その 1 分前は、日本時間では 2025 年
    record(client, team_id, utc(2025, 12, 31, 14, 59), [admin_id], title="2025年の最後")
    record(client, team_id, utc(2025, 12, 31, 15, 0), [admin_id], title="2026年の最初")
    # 日本時間の 2027/1/1 0:00 = UTC の 2026/12/31 15:00
    record(client, team_id, utc(2026, 12, 31, 14, 59), [admin_id], title="2026年の最後")
    record(client, team_id, utc(2026, 12, 31, 15, 0), [admin_id], title="2027年の最初")

    def played(year):
        return client.get(f"/teams/{team_id}/stats/team?year={year}").json()["played"]

    assert (played(2025), played(2026), played(2027)) == (1, 2, 1)
    assert client.get(f"/teams/{team_id}/stats/team").json()["played"] == 4
    assert players(client, team_id, "?year=2026")[0]["appearances"] == 2


def test_ranking_ties_share_rank_and_sort_by_appearances(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    ids = {name: add_user(client, db, team_id, f"{name}@example.com", name) for name in "ABCD"}
    a, b, c, d = (ids[name] for name in "ABCD")
    # A: 2 得点 / 出場 1、B: 3 得点 / 出場 2、C: 1 得点 / 出場 2、D: 0 得点 / 出場 1
    record(client, team_id, utc(2026, 3, 1), [a, b, c], [goal(a), goal(a), goal(b)], title="1")
    record(client, team_id, utc(2026, 4, 1), [b, c, d], [goal(b), goal(b), goal(c)], title="2")

    items = players(client, team_id)

    assert [(i["name"], i["goals"], i["appearances"], i["goal_rank"]) for i in items] == [
        ("B", 3, 2, 1),
        ("A", 2, 1, 2),
        ("C", 1, 2, 3),
        ("D", 0, 1, 4),
    ]


def test_same_goals_share_the_same_rank(client, db):
    """同数は同順位。次の順位は飛ぶ (1, 1, 3)。"""
    team_id, admin_id, _ = team_with_member(client, db)
    a = add_user(client, db, team_id, "a@example.com", "A")
    b = add_user(client, db, team_id, "b@example.com", "B")
    c = add_user(client, db, team_id, "c@example.com", "C")
    record(client, team_id, utc(2026, 3, 1), [a, b, c], [goal(a), goal(a), goal(b), goal(b), goal(c)], title="1")
    record(client, team_id, utc(2026, 4, 1), [a], [], ours=0, title="2")  # A だけ出場が多い

    items = players(client, team_id)

    assert [(i["name"], i["goals"], i["appearances"], i["goal_rank"]) for i in items] == [
        ("A", 2, 2, 1),  # 得点が同じなら出場回数の多い方が上。順位は同じ
        ("B", 2, 1, 1),
        ("C", 1, 1, 3),
    ]


def test_assists_and_appearances_without_goals(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    record(client, team_id, utc(2026, 3, 1), [admin_id, member_id], [goal(admin_id, member_id), goal(admin_id, member_id)])
    record(client, team_id, utc(2026, 4, 1), [member_id], [goal(member_id)], title="2")

    by_name = {i["name"]: i for i in players(client, team_id)}

    assert (by_name["幹事"]["goals"], by_name["幹事"]["assists"], by_name["幹事"]["appearances"]) == (2, 0, 1)
    assert (by_name["選手"]["goals"], by_name["選手"]["assists"], by_name["選手"]["appearances"]) == (1, 2, 2)


def test_former_member_is_included_with_flag(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    left_id = add_user(client, db, team_id, "left@example.com", "元部員")
    record(client, team_id, utc(2026, 3, 1), [admin_id, left_id], [goal(left_id)])
    client.delete(f"/teams/{team_id}/members/{left_id}")  # 退会させる

    items = {i["name"]: i for i in players(client, team_id)}

    assert items["元部員"]["is_former_member"] is True and items["元部員"]["goals"] == 1
    assert items["幹事"]["is_former_member"] is False


def test_only_this_team_is_counted(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    record(client, team_id, utc(2026, 3, 1), [admin_id], [goal(admin_id)])
    # 同じ人が別のチームでも試合に出ている
    other_team = client.post("/teams", json={"name": "別チーム"}).json()["id"]
    record(client, other_team, utc(2026, 3, 1), [admin_id], [goal(admin_id)] * 2, title="別の試合")

    assert client.get(f"/teams/{team_id}/stats/team").json()["goals_for"] == 1
    assert players(client, team_id)[0]["goals"] == 1


def test_member_can_view_but_outsider_cannot(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    record(client, team_id, utc(2026, 3, 1), [admin_id])

    login(client, "member@example.com")
    assert client.get(f"/teams/{team_id}/stats/team").status_code == 200
    assert client.get(f"/teams/{team_id}/stats/players").status_code == 200

    signup(client, "outsider@example.com", "部外者")
    assert client.get(f"/teams/{team_id}/stats/team").status_code == 404
    assert client.get(f"/teams/{team_id}/stats/players").status_code == 404


def test_unauthenticated_gets_401(client):
    assert client.get("/teams/1/stats/team").status_code == 401
    assert client.get("/teams/1/stats/players").status_code == 401


@pytest.mark.parametrize("year", ["abc", "1999", "2101", "0"])
def test_invalid_year_is_422(client, db, year):
    team_id, _, _ = team_with_member(client, db)

    for kind in ("team", "players"):
        res = client.get(f"/teams/{team_id}/stats/{kind}?year={year}")
        assert res.status_code == 422
        assert res.json()["error"]["code"] == "VALIDATION_ERROR"
