"""試合結果 API のテスト"""
import threading
from datetime import datetime, timezone

import pytest
from sqlalchemy import event as sa_event
from sqlalchemy import func, select

from app.errors import AppError
from app.models.match import Match, MatchGoal, MatchParticipant
from app.schemas.match import MatchRequest
from app.services import match_service
from tests.helpers import add_member, create_team, login, signup, team_with_member

STARTS_AT = datetime(2026, 11, 21, 0, 0, tzinfo=timezone.utc)


def create_event(client, team_id, event_type="match", title="リーグ第5節", starts_at=STARTS_AT):
    res = client.post(
        f"/teams/{team_id}/events",
        json={"type": event_type, "title": title, "starts_at": starts_at.isoformat()},
    )
    assert res.status_code == 201, res.text
    return res.json()["id"]


def add_user(client, db, team_id, email, name, left=False):
    """メンバーを 1 人増やす。client は幹事に戻した状態にする。"""
    user_id = signup(client, email, name)
    add_member(db, user_id, team_id, left=left)
    login(client, "admin@example.com")
    return user_id


def body(participants, goals=(), **override):
    return {
        "opponent": "FC ライバル",
        "our_score": 3,
        "opponent_score": 1,
        "note": None,
        "participant_user_ids": list(participants),
        "goals": list(goals),
        **override,
    }


def goal(scorer, assist=None, minute=None):
    return {"scorer_user_id": scorer, "assist_user_id": assist, "minute": minute}


def url(team_id, event_id):
    return f"/teams/{team_id}/events/{event_id}/match"


def fields(res):
    return [d["field"] for d in res.json()["error"]["details"]]


def test_save_and_get(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)

    res = client.put(
        url(team_id, event_id),
        json=body(
            [member_id, admin_id],
            [goal(member_id, admin_id, 58), goal(admin_id, None, 23), goal(member_id)],
            opponent="  FC ライバル ",
            note="  雨でした ",
        ),
    )

    assert res.status_code == 200, res.text
    result = res.json()
    assert (result["opponent"], result["note"], result["result"]) == ("FC ライバル", "雨でした", "win")
    assert [p["name"] for p in result["participants"]] == ["幹事", "選手"]  # 名前順 (文字コード順)
    # 得点は時間の順。時間のないものは最後
    assert [g["minute"] for g in result["goals"]] == [23, 58, None]
    assert result["goals"][1]["assist"] == {"user_id": admin_id, "name": "幹事"}
    assert result["goals"][0]["assist"] is None

    # 選手も見られる
    login(client, "member@example.com")
    assert client.get(url(team_id, event_id)).json() == result


@pytest.mark.parametrize(
    ("ours", "theirs", "expected"), [(2, 1, "win"), (1, 1, "draw"), (0, 0, "draw"), (0, 3, "lose")]
)
def test_result_is_calculated_from_score(client, db, ours, theirs, expected):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)

    res = client.put(
        url(team_id, event_id), json=body([admin_id], our_score=ours, opponent_score=theirs)
    )

    assert res.json()["result"] == expected


def test_put_replaces_everything(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)
    client.put(url(team_id, event_id), json=body([admin_id, member_id], [goal(admin_id), goal(member_id)]))

    res = client.put(
        url(team_id, event_id),
        json=body([admin_id], [goal(admin_id, minute=5)], opponent="別のチーム", our_score=1, opponent_score=0),
    )

    assert res.status_code == 200
    assert [p["user_id"] for p in res.json()["participants"]] == [admin_id]
    assert len(res.json()["goals"]) == 1
    assert db.scalar(select(func.count()).select_from(Match)) == 1
    assert db.scalar(select(func.count()).select_from(MatchParticipant)) == 1
    assert db.scalar(select(func.count()).select_from(MatchGoal)) == 1


@pytest.mark.parametrize(
    ("make", "expected"),
    [
        # 得点の記録数 > 自チームの得点
        (lambda a, m: body([a], [goal(a)] * 2, our_score=1), ["goals"]),
        (lambda a, m: body([a], [goal(a)], our_score=0, opponent_score=2), ["goals"]),
        # 得点者・アシスト者が出場者ではない
        (lambda a, m: body([a], [goal(m)]), ["goals.0.scorer_user_id"]),
        (lambda a, m: body([a], [goal(a, m)]), ["goals.0.assist_user_id"]),
        # 得点者とアシストが同じ人
        (lambda a, m: body([a], [goal(a, a)]), ["goals.0.assist_user_id"]),
        # 出場者の重複・存在しない人
        (lambda a, m: body([a, a]), ["participant_user_ids"]),
        (lambda a, m: body([a, 9999]), ["participant_user_ids"]),
        # 入力の形式
        (lambda a, m: body([a], opponent="   "), ["opponent"]),
        (lambda a, m: body([a], opponent="あ" * 101), ["opponent"]),
        (lambda a, m: body([a], our_score=-1), ["our_score"]),
        (lambda a, m: body([a], opponent_score=100), ["opponent_score"]),
        (lambda a, m: body([a], note="a" * 1001), ["note"]),
        (lambda a, m: body([a], [goal(a, minute=0)]), ["goals.0.minute"]),
        (lambda a, m: body([a], [goal(a, minute=151)]), ["goals.0.minute"]),
        (lambda a, m: body([10**30]), ["participant_user_ids.0"]),
    ],
)
def test_invalid_input_is_rejected(client, db, make, expected):
    team_id, admin_id, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)

    res = client.put(url(team_id, event_id), json=make(admin_id, member_id))

    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"
    assert fields(res) == expected
    assert db.scalar(select(func.count()).select_from(Match)) == 0


def test_goals_equal_to_score_is_allowed_and_fewer_too(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)

    for goals in ([goal(admin_id)] * 3, [goal(admin_id)], []):  # オウンゴールなどで記録しない得点もある
        assert client.put(url(team_id, event_id), json=body([admin_id], goals)).status_code == 200


def test_left_member_cannot_be_added_but_can_stay(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    left_id = add_user(client, db, team_id, "left@example.com", "元部員", left=True)
    event_id = create_event(client, team_id)

    # 退会した人は、新しく出場者にはできない
    res = client.put(url(team_id, event_id), json=body([admin_id, left_id]))
    assert res.status_code == 422 and fields(res) == ["participant_user_ids"]

    # すでに出場者として入っている人は、その後に退会していても結果を直せる
    db.add(Match(event_id=event_id, opponent="A", our_score=1, opponent_score=0, created_by=admin_id))
    db.commit()
    match_id = db.scalar(select(Match.id))
    db.add(MatchParticipant(match_id=match_id, user_id=left_id))
    db.commit()
    res = client.put(url(team_id, event_id), json=body([admin_id, left_id], [goal(left_id)], our_score=1))
    assert res.status_code == 200
    former = {p["user_id"]: p["is_former_member"] for p in res.json()["participants"]}
    assert former == {admin_id: False, left_id: True}


def test_only_match_events_can_have_results(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id, "practice")

    res = client.put(url(team_id, event_id), json=body([admin_id]))

    assert res.status_code == 422
    assert res.json()["error"]["code"] == "EVENT_NOT_MATCH"


def test_delete_removes_participants_and_goals(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)
    client.put(url(team_id, event_id), json=body([admin_id], [goal(admin_id)]))

    assert client.delete(url(team_id, event_id)).status_code == 204

    assert client.get(url(team_id, event_id)).status_code == 404
    assert client.delete(url(team_id, event_id)).status_code == 404
    for model in (Match, MatchParticipant, MatchGoal):
        assert db.scalar(select(func.count()).select_from(model)) == 0


def test_get_without_result_is_404(client, db):
    team_id, _, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)

    assert client.get(url(team_id, event_id)).status_code == 404


# --- 認可 ---


def test_member_cannot_write(client, db):
    team_id, admin_id, member_id = team_with_member(client, db)
    event_id = create_event(client, team_id)
    client.put(url(team_id, event_id), json=body([admin_id]))
    login(client, "member@example.com")

    put = client.put(url(team_id, event_id), json=body([member_id]))
    delete = client.delete(url(team_id, event_id))

    assert (put.status_code, delete.status_code) == (403, 403)
    assert put.json()["error"]["code"] == "FORBIDDEN"
    assert db.scalar(select(func.count()).select_from(Match)) == 1


def test_outsider_gets_404(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)
    client.put(url(team_id, event_id), json=body([admin_id]))
    signup(client, "outsider@example.com", "部外者")

    assert client.get(url(team_id, event_id)).status_code == 404
    assert client.put(url(team_id, event_id), json=body([admin_id])).status_code == 404
    assert client.delete(url(team_id, event_id)).status_code == 404


def test_left_member_gets_404(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)
    client.put(url(team_id, event_id), json=body([admin_id]))
    add_user(client, db, team_id, "left@example.com", "元部員", left=True)
    login(client, "left@example.com")

    assert client.get(url(team_id, event_id)).status_code == 404


def test_event_of_another_team_gets_404(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    other_team = create_team(client, "別チーム")
    other_event = create_event(client, other_team)

    # 自分の所属するチームの URL に、別チームの日程 ID を入れる
    assert client.get(url(team_id, other_event)).status_code == 404
    assert client.put(url(team_id, other_event), json=body([admin_id])).status_code == 404
    assert client.delete(url(team_id, other_event)).status_code == 404


def test_unauthenticated_gets_401(client):
    assert client.get(url(1, 1)).status_code == 401
    assert client.put(url(1, 1), json={}).status_code == 401
    assert client.delete(url(1, 1)).status_code == 401


# --- 日程 API への影響 ---


def test_event_with_result_cannot_change_type_or_be_deleted(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)
    client.put(url(team_id, event_id), json=body([admin_id]))
    event_url = f"/teams/{team_id}/events/{event_id}"

    changed = client.patch(event_url, json={"type": "practice"})
    deleted = client.delete(event_url)

    assert (changed.status_code, deleted.status_code) == (409, 409)
    assert changed.json()["error"]["code"] == deleted.json()["error"]["code"] == "EVENT_HAS_RESULT"
    # 種別を変えない更新はできる
    assert client.patch(event_url, json={"title": "決勝"}).status_code == 200
    assert client.patch(event_url, json={"type": "match"}).status_code == 200

    # 結果を削除すれば、変更も削除もできる
    client.delete(url(team_id, event_id))
    assert client.patch(event_url, json={"type": "practice"}).status_code == 200
    assert client.delete(event_url).status_code == 204


def test_event_detail_and_list_include_result(client, db):
    team_id, admin_id, _ = team_with_member(client, db)
    with_result = create_event(client, team_id, title="結果あり")
    without = create_event(client, team_id, title="結果なし")
    practice = create_event(client, team_id, "practice", "練習")
    client.put(url(team_id, with_result), json=body([admin_id], our_score=0, opponent_score=2))

    detail = client.get(f"/teams/{team_id}/events/{with_result}").json()
    assert detail["match"] == {"opponent": "FC ライバル", "our_score": 0, "opponent_score": 2, "result": "lose"}
    assert client.get(f"/teams/{team_id}/events/{without}").json()["match"] is None

    items = client.get(f"/teams/{team_id}/events?from=2026-01-01").json()["items"]
    assert {item["title"]: item["match"] is not None for item in items} == {
        "結果あり": True,
        "結果なし": False,
        "練習": False,
    }

    only = client.get(f"/teams/{team_id}/events?has_result=true").json()
    assert [item["id"] for item in only["items"]] == [with_result] and only["total"] == 1
    assert practice not in [item["id"] for item in only["items"]]


def test_list_query_count_does_not_grow_with_results(client, db, engine):
    team_id, admin_id, _ = team_with_member(client, db)

    def count_queries():
        statements = []

        def record(*args):
            statements.append(args[2])

        sa_event.listen(engine, "before_cursor_execute", record)
        try:
            assert client.get(f"/teams/{team_id}/events?from=2026-01-01").status_code == 200
        finally:
            sa_event.remove(engine, "before_cursor_execute", record)
        return len(statements)

    client.put(url(team_id, create_event(client, team_id)), json=body([admin_id]))
    one = count_queries()
    for number in range(5):
        event_id = create_event(client, team_id, title=f"追加{number}")
        client.put(url(team_id, event_id), json=body([admin_id]))

    assert count_queries() == one


# --- 同時に操作したとき ---


def test_two_admins_saving_a_new_result_at_once(client, db, session_factory):
    """同じ試合の結果を 2 人の幹事が同時に新規登録しても、エラーにならず 1 件だけ残る。"""
    team_id, admin_id, member_id = team_with_member(client, db)
    client.patch(f"/teams/{team_id}/members/{member_id}", json={"role": "admin"})
    event_id = create_event(client, team_id)
    barrier = threading.Barrier(2)
    outcomes = []

    def run(actor_id, opponent):
        data = MatchRequest(**body([admin_id, member_id], opponent=opponent))
        with session_factory() as session:
            barrier.wait()
            try:
                match_service.save_match(
                    session, team_id=team_id, event_id=event_id, actor_id=actor_id, data=data
                )
                outcomes.append("ok")
            except AppError as error:
                outcomes.append(error.code)

    threads = [threading.Thread(target=run, args=args) for args in [(admin_id, "A"), (member_id, "B")]]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=10)

    assert outcomes == ["ok", "ok"]
    assert db.scalar(select(func.count()).select_from(Match)) == 1
    assert db.scalar(select(func.count()).select_from(MatchParticipant)) == 2


def test_changing_type_and_saving_result_at_once(client, db, session_factory):
    """種別の変更と結果の登録が同時に走っても、「結果があるのに試合ではない日程」にならない。"""
    from app.services import event_service

    team_id, admin_id, _ = team_with_member(client, db)
    event_id = create_event(client, team_id)
    barrier = threading.Barrier(2)

    def change_type():
        with session_factory() as session:
            barrier.wait()
            try:
                event_service.update_event(session, team_id, event_id, {"type": "practice"})
            except AppError:
                pass

    def save_result():
        data = MatchRequest(**body([admin_id]))
        with session_factory() as session:
            barrier.wait()
            try:
                match_service.save_match(
                    session, team_id=team_id, event_id=event_id, actor_id=admin_id, data=data
                )
            except AppError:
                pass

    threads = [threading.Thread(target=change_type), threading.Thread(target=save_result)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=10)

    db.expire_all()
    has_result = db.scalar(select(func.count()).select_from(Match)) == 1
    event_type = client.get(f"/teams/{team_id}/events/{event_id}").json()["type"]
    assert not (has_result and event_type != "match")
