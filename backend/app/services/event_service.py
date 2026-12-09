"""日程の取得・作成・更新・削除。"""
import re
from datetime import date, datetime, time

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.errors import AppError
from app.models.event import Event
from app.models.user import User


def invalid(details: list[dict]) -> AppError:
    return AppError(422, "VALIDATION_ERROR", "入力内容が正しくありません", details)


def parse_boundary(value: str | None, field: str) -> datetime | None:
    """一覧の from / to。日付 (JST の 0 時とみなす) か、タイムゾーン付きの日時を受け付ける。"""
    if value is None:
        return None
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            parsed = datetime.combine(date.fromisoformat(value), time.min, tzinfo=clock.JST)
        else:
            parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None or not 1900 <= parsed.year <= 2200:
            raise ValueError
    except ValueError:
        raise invalid([{"field": field, "message": "日付の形式が正しくありません"}])
    return parsed


def get_event(db: Session, team_id: int, event_id: int) -> Event:
    """team_id も条件にして取得する (別チームの日程は 404)。"""
    event = db.scalar(select(Event).where(Event.id == event_id, Event.team_id == team_id))
    if event is None:
        raise AppError(404, "NOT_FOUND", "見つかりません")
    return event


def list_events(
    db: Session,
    team_id: int,
    *,
    period: str | None,
    start: datetime | None,
    end: datetime | None,
    order: str | None,
    limit: int,
    offset: int,
) -> tuple[list, int]:
    """(Event, 作成者の User) の組と、条件に合う総件数を返す。"""
    if period == "past":
        today = clock.today_start()
        end = min(end, today) if end else today
        order = order or "desc"
    else:
        start = start or clock.today_start()

    conditions = [Event.team_id == team_id]
    if start:
        conditions.append(Event.starts_at >= start)
    if end:
        conditions.append(Event.starts_at < end)

    total = db.scalar(select(func.count()).select_from(Event).where(*conditions))
    sort = (Event.starts_at.desc(), Event.id.desc()) if order == "desc" else (Event.starts_at, Event.id)
    rows = db.execute(
        select(Event, User)
        .join(User, User.id == Event.created_by)
        .where(*conditions)
        .order_by(*sort)
        .limit(limit)
        .offset(offset)
    ).all()
    return rows, total


def _check_order(event: Event) -> None:
    """開始・終了・締切の前後関係。部分更新でも、変更後の組み合わせ全体を確かめる。"""
    details = []
    if event.ends_at is not None and event.ends_at <= event.starts_at:
        details.append({"field": "ends_at", "message": "終了日時は開始日時より後にしてください"})
    if event.attendance_deadline is not None and event.attendance_deadline > event.starts_at:
        details.append({"field": "attendance_deadline", "message": "締切は開始日時より前にしてください"})
    if details:
        raise invalid(details)


def create_event(db: Session, team_id: int, user_id: int, values: dict) -> Event:
    event = Event(team_id=team_id, created_by=user_id, **values)
    _check_order(event)
    db.add(event)
    db.commit()
    return event


def update_event(db: Session, team_id: int, event_id: int, changes: dict) -> Event:
    event = get_event(db, team_id, event_id)
    for field, value in changes.items():
        setattr(event, field, value)
    _check_order(event)
    db.commit()
    return event


def delete_event(db: Session, team_id: int, event_id: int) -> None:
    db.delete(get_event(db, team_id, event_id))  # 出欠は DB の CASCADE で一緒に消える
    db.commit()
