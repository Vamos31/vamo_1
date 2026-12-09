"""試合結果の取得・登録・削除 (仕様書 10.5 節)。"""
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, aliased

from app.core import clock
from app.errors import AppError
from app.models.match import Match, MatchGoal, MatchParticipant
from app.models.team import TeamMember
from app.models.user import User
from app.schemas.match import MatchRequest
from app.services import event_service


def result_of(our_score: int, opponent_score: int) -> str:
    """勝敗は保存せず、スコアからその都度求める。"""
    if our_score > opponent_score:
        return "win"
    return "draw" if our_score == opponent_score else "lose"


def summary_of(match: Match) -> dict:
    return {
        "opponent": match.opponent,
        "our_score": match.our_score,
        "opponent_score": match.opponent_score,
        "result": result_of(match.our_score, match.opponent_score),
    }


def summaries_by_event(db: Session, event_ids: list[int]) -> dict[int, dict]:
    """日程ごとの結果の要約。一覧の日程分を 1 回のクエリで取る (N+1 にしない)。"""
    if not event_ids:
        return {}
    matches = db.scalars(select(Match).where(Match.event_id.in_(event_ids)))
    return {match.event_id: summary_of(match) for match in matches}


def _find(db: Session, event_id: int) -> Match | None:
    return db.scalar(select(Match).where(Match.event_id == event_id))


def get_match(db: Session, team_id: int, event_id: int) -> dict:
    """結果の詳細。日程がない・別チームの日程・結果が未登録のときは 404。"""
    event_service.get_event(db, team_id, event_id)
    match = _find(db, event_id)
    if match is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")

    participants = db.execute(
        select(User, TeamMember.left_at)
        .join(MatchParticipant, MatchParticipant.user_id == User.id)
        .join(TeamMember, (TeamMember.user_id == User.id) & (TeamMember.team_id == team_id))
        .where(MatchParticipant.match_id == match.id)
        .order_by(User.name, User.id)
    ).all()

    assist = aliased(User)
    goals = db.execute(
        select(MatchGoal, User, assist)
        .join(User, User.id == MatchGoal.scorer_user_id)
        .outerjoin(assist, assist.id == MatchGoal.assist_user_id)
        .where(MatchGoal.match_id == match.id)
        .order_by(MatchGoal.minute.asc().nulls_last(), MatchGoal.id)
    ).all()

    return {
        **summary_of(match),
        "note": match.note,
        "participants": [
            {"user_id": user.id, "name": user.name, "is_former_member": left_at is not None}
            for user, left_at in participants
        ],
        "goals": [
            {
                "scorer": {"user_id": scorer.id, "name": scorer.name},
                "assist": {"user_id": helper.id, "name": helper.name} if helper else None,
                "minute": goal.minute,
            }
            for goal, scorer, helper in goals
        ],
        "updated_at": match.updated_at,
    }


def _validate(db: Session, team_id: int, data: MatchRequest, already_in: set[int]) -> None:
    """整合性の検査。項目ごとのエラーをまとめて返す。"""
    details = []
    ids = data.participant_user_ids
    participants = set(ids)
    if len(participants) != len(ids):
        details.append({"field": "participant_user_ids", "message": "出場者が重複しています"})

    # 出場者は在籍メンバー。ただし、この結果にすでに入っている人は、その後に退会していても残せる
    # (古い試合の結果を直すたびに、退会した人を外さなければならなくなるため)。
    # 検査してから保存するまでの間に退会されないよう、在籍の行を共有ロックする
    active = set(
        db.scalars(
            select(TeamMember.user_id)
            .where(
                TeamMember.team_id == team_id,
                TeamMember.user_id.in_(participants),
                TeamMember.left_at.is_(None),
            )
            .with_for_update(read=True)
        )
    )
    if participants - active - already_in:
        details.append(
            {"field": "participant_user_ids", "message": "在籍していない人は出場者にできません"}
        )

    for index, goal in enumerate(data.goals):
        if goal.scorer_user_id not in participants:
            details.append(
                {"field": f"goals.{index}.scorer_user_id", "message": "得点者は出場者から選んでください"}
            )
        if goal.assist_user_id is not None:
            if goal.assist_user_id not in participants:
                details.append(
                    {"field": f"goals.{index}.assist_user_id", "message": "アシストは出場者から選んでください"}
                )
            elif goal.assist_user_id == goal.scorer_user_id:
                details.append(
                    {"field": f"goals.{index}.assist_user_id", "message": "得点者とアシストは別の人にしてください"}
                )

    # オウンゴールなど、記録しない得点があるので「一致」ではなく「以下」
    if len(data.goals) > data.our_score:
        details.append(
            {"field": "goals", "message": f"得点の記録は、自チームの得点({data.our_score}点)以下にしてください"}
        )

    if details:
        raise event_service.invalid(details)


def save_match(db: Session, *, team_id: int, event_id: int, actor_id: int, data: MatchRequest) -> dict:
    """結果を登録する (すでにあれば更新)。出場者と得点は全件入れ替える。"""
    # 日程の行をロックして、同時の登録・日程の変更や削除と順番に処理する
    event = event_service.get_event(db, team_id, event_id, lock=True)
    if event.type != "match":
        raise AppError(422, "EVENT_NOT_MATCH", "試合の日程にだけ結果を登録できます")

    match = _find(db, event_id)
    already_in = set()
    if match is not None:
        already_in = set(
            db.scalars(select(MatchParticipant.user_id).where(MatchParticipant.match_id == match.id))
        )
    _validate(db, team_id, data, already_in)

    if match is None:
        match = Match(event_id=event_id, created_by=actor_id)
        db.add(match)
    match.opponent = data.opponent
    match.our_score = data.our_score
    match.opponent_score = data.opponent_score
    match.note = data.note
    match.updated_at = clock.now()  # 出場者・得点だけの変更でも更新日時を進める
    db.flush()

    db.execute(delete(MatchGoal).where(MatchGoal.match_id == match.id))
    db.execute(delete(MatchParticipant).where(MatchParticipant.match_id == match.id))
    db.add_all(MatchParticipant(match_id=match.id, user_id=user_id) for user_id in data.participant_user_ids)
    db.add_all(
        MatchGoal(
            match_id=match.id,
            scorer_user_id=goal.scorer_user_id,
            assist_user_id=goal.assist_user_id,
            minute=goal.minute,
        )
        for goal in data.goals
    )
    db.commit()
    return get_match(db, team_id, event_id)


def delete_match(db: Session, team_id: int, event_id: int) -> None:
    event_service.get_event(db, team_id, event_id, lock=True)
    match = _find(db, event_id)
    if match is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")
    db.delete(match)  # 出場者と得点は DB の CASCADE で一緒に消える
    db.commit()
