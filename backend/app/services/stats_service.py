"""成績の集計 (仕様書 10.5.3 節)。出場者と得点の記録をもとに、DB でまとめて数える。"""
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.models.event import Event
from app.models.match import Match, MatchGoal, MatchParticipant
from app.models.team import TeamMember
from app.models.user import User


def _conditions(team_id: int, year: int | None, competition_id: int | None) -> list:
    """対象の日程の条件。year は日本時間の暦年で、日程の開始日時が基準。"""
    conditions = [Event.team_id == team_id]
    if competition_id is not None:
        conditions.append(Event.competition_id == competition_id)
    if year is not None:
        # 日本時間の 1/1 0:00 〜 翌年 1/1 0:00。DB の比較はタイムゾーン付きの日時どうしで行われる
        conditions.append(Event.starts_at >= datetime(year, 1, 1, tzinfo=clock.JST))
        conditions.append(Event.starts_at < datetime(year + 1, 1, 1, tzinfo=clock.JST))
    return conditions


def team_stats(db: Session, team_id: int, year: int | None, competition_id: int | None = None) -> dict:
    row = db.execute(
        select(
            func.count().label("played"),
            func.count().filter(Match.our_score > Match.opponent_score).label("wins"),
            func.count().filter(Match.our_score == Match.opponent_score).label("draws"),
            func.count().filter(Match.our_score < Match.opponent_score).label("losses"),
            func.coalesce(func.sum(Match.our_score), 0).label("goals_for"),
            func.coalesce(func.sum(Match.opponent_score), 0).label("goals_against"),
        )
        .select_from(Match)
        .join(Event, Event.id == Match.event_id)
        .where(*_conditions(team_id, year, competition_id))
    ).one()
    return dict(row._mapping)


def player_stats(
    db: Session, team_id: int, year: int | None, competition_id: int | None = None
) -> list[dict]:
    """選手ごとの出場回数・得点・アシストと、得点の順位。出場記録のある人だけを返す。"""
    conditions = _conditions(team_id, year, competition_id)

    appearances = (
        select(MatchParticipant.user_id.label("user_id"), func.count().label("appearances"))
        .join(Match, Match.id == MatchParticipant.match_id)
        .join(Event, Event.id == Match.event_id)
        .where(*conditions)
        .group_by(MatchParticipant.user_id)
        .cte("appearance_counts")
    )
    goals = (
        select(MatchGoal.scorer_user_id.label("user_id"), func.count().label("goals"))
        .join(Match, Match.id == MatchGoal.match_id)
        .join(Event, Event.id == Match.event_id)
        .where(*conditions)
        .group_by(MatchGoal.scorer_user_id)
        .cte("goal_counts")
    )
    assists = (
        select(MatchGoal.assist_user_id.label("user_id"), func.count().label("assists"))
        .join(Match, Match.id == MatchGoal.match_id)
        .join(Event, Event.id == Match.event_id)
        .where(*conditions, MatchGoal.assist_user_id.is_not(None))
        .group_by(MatchGoal.assist_user_id)
        .cte("assist_counts")
    )

    goal_count = func.coalesce(goals.c.goals, 0)
    rows = db.execute(
        select(
            User.id,
            User.name,
            TeamMember.left_at,
            appearances.c.appearances,
            goal_count.label("goals"),
            func.coalesce(assists.c.assists, 0).label("assists"),
            # 同じ得点数は同じ順位 (1, 1, 3)。並べる順とは別に、順位は得点だけで決める
            func.rank().over(order_by=goal_count.desc()).label("goal_rank"),
        )
        .select_from(appearances)
        .join(User, User.id == appearances.c.user_id)
        .join(TeamMember, (TeamMember.user_id == User.id) & (TeamMember.team_id == team_id))
        .outerjoin(goals, goals.c.user_id == User.id)
        .outerjoin(assists, assists.c.user_id == User.id)
        .order_by(goal_count.desc(), appearances.c.appearances.desc(), User.id)
    ).all()

    return [
        {
            "user_id": user_id,
            "name": name,
            "is_former_member": left_at is not None,
            "appearances": appearance_count,
            "goals": goal_total,
            "assists": assist_total,
            "goal_rank": rank,
        }
        for user_id, name, left_at, appearance_count, goal_total, assist_total, rank in rows
    ]
