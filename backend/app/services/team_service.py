from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.errors import AppError
from app.models.team import Team, TeamMember
from app.models.user import User

# 1ユーザーが同時に在籍できるチーム数の上限 (チーム作成時にだけ確認する)
MAX_TEAMS_PER_USER = 10


def create_team(db: Session, user: User, name: str) -> tuple[Team, TeamMember]:
    """チームを作成し、作成者を幹事として登録する。在籍チームが上限に達していたら 409。"""
    joined = db.scalar(
        select(func.count())
        .select_from(TeamMember)
        .where(TeamMember.user_id == user.id, TeamMember.left_at.is_(None))
    )
    if joined >= MAX_TEAMS_PER_USER:
        raise AppError(
            409,
            "TEAM_LIMIT_REACHED",
            f"所属できるチームは最大 {MAX_TEAMS_PER_USER} 個までです",
        )
    team = Team(name=name)
    db.add(team)
    db.flush()  # Team.id を取得するためにフラッシュする
    member = TeamMember(user_id=user.id, team_id=team.id, role="admin")
    db.add(member)
    db.commit()
    return team, member

def list_my_teams(db: Session, user: User) -> list:
    """自分が所属しているチームを、チーム名順で返す。"""
    stmt = (
        select(Team, TeamMember)
        .join(TeamMember, Team.id == TeamMember.team_id)
        .where(TeamMember.user_id == user.id, TeamMember.left_at.is_(None))
        .order_by(Team.name )
    )
    return db.execute(stmt).all()

def count_members(db: Session, team_id: int) -> int:
    """在籍中のメンバー数を返す。"""
    stmt = (
        select(func.count())
        .select_from(TeamMember)
        .where(TeamMember.team_id == team_id, TeamMember.left_at.is_(None))
    )
    return db.scalar(stmt)