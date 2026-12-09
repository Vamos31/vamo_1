"""日程の取得・作成・更新・削除。"""
import re
from datetime import date, datetime, time

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.errors import AppError
from app.models.competition import Competition
from app.models.event import Event
from app.models.match import Match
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


def get_event(db: Session, team_id: int, event_id: int, *, lock: bool = False) -> Event:
    """team_id も条件にして取得する (別チームの日程は 404)。

    lock=True なら、日程の行をロックする。結果の登録と、日程の種別変更・削除が同時に走っても、
    順番に処理される (結果がある日程の種別を変えてしまう、といったことが起きない)。
    出欠の回答は行の「キー」を共有するだけなので、このロックでは止まらない。
    """
    query = select(Event).where(Event.id == event_id, Event.team_id == team_id)
    if lock:
        query = query.with_for_update(key_share=True)
    event = db.scalar(query)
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
    has_result: bool = False,
    competition_id: int | None = None,
    limit: int,
    offset: int,
) -> tuple[list, int]:
    """(Event, 作成者の User, 属する大会 or None) の組と、条件に合う総件数を返す。

    has_result=True なら、結果が登録された試合だけを返す。開始位置の既定 (今日) は付けない
    (今日の試合の結果も、「直近の結果」として出したいため)。
    """
    if period == "past":
        today = clock.today_start()
        end = min(end, today) if end else today
        order = order or "desc"
    elif not has_result:
        start = start or clock.today_start()

    conditions = [Event.team_id == team_id]
    if competition_id is not None:
        conditions.append(Event.competition_id == competition_id)
    if has_result:
        conditions.append(Event.id.in_(select(Match.event_id)))
    if start:
        conditions.append(Event.starts_at >= start)
    if end:
        conditions.append(Event.starts_at < end)

    total = db.scalar(select(func.count()).select_from(Event).where(*conditions))
    sort = (Event.starts_at.desc(), Event.id.desc()) if order == "desc" else (Event.starts_at, Event.id)
    rows = db.execute(
        select(Event, User, Competition)
        .join(User, User.id == Event.created_by)
        .outerjoin(Competition, Competition.id == Event.competition_id)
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


def _check_competition(db: Session, event: Event) -> None:
    """大会に入れられるのは、同じチームの大会と、種別が試合の日程だけ。"""
    if event.competition_id is None:
        return
    if event.type != "match":
        raise invalid([{"field": "competition_id", "message": "大会に入れられるのは試合だけです"}])
    # 検査してから保存するまでの間に大会を消されないよう、共有ロックする
    found = db.scalar(
        select(Competition.id)
        .where(Competition.id == event.competition_id, Competition.team_id == event.team_id)
        .with_for_update(read=True)
    )
    if found is None:
        raise invalid([{"field": "competition_id", "message": "選んだ大会が見つかりません"}])


def competition_of(db: Session, event: Event) -> Competition | None:
    return db.get(Competition, event.competition_id) if event.competition_id else None


def create_event(db: Session, team_id: int, user_id: int, values: dict) -> Event:
    event = Event(team_id=team_id, created_by=user_id, **values)
    _check_order(event)
    _check_competition(db, event)
    db.add(event)
    db.commit()
    return event


def _has_result(db: Session, event_id: int) -> bool:
    return db.scalar(select(Match.id).where(Match.event_id == event_id)) is not None


def update_event(db: Session, team_id: int, event_id: int, changes: dict) -> Event:
    event = get_event(db, team_id, event_id, lock=True)
    if changes.get("type", event.type) != "match" and _has_result(db, event_id):
        raise AppError(
            409, "EVENT_HAS_RESULT", "試合結果が登録されているため、種別は変更できません。先に試合結果を削除してください"
        )
    for field, value in changes.items():
        setattr(event, field, value)
    _check_order(event)
    _check_competition(db, event)
    db.commit()
    return event


def delete_event(db: Session, team_id: int, event_id: int) -> None:
    event = get_event(db, team_id, event_id, lock=True)
    if _has_result(db, event_id):
        raise AppError(
            409, "EVENT_HAS_RESULT", "試合結果が登録されているため削除できません。先に試合結果を削除してください"
        )
    db.delete(event)  # 出欠は DB の CASCADE で一緒に消える
    db.commit()
