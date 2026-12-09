"""現在時刻を返す関数を 1 か所にまとめる (仕様書 11.1 節)。テストではここを差し替える。"""
from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

JST = ZoneInfo("Asia/Tokyo")


def now() -> datetime:
    return datetime.now(timezone.utc)


def today_start() -> datetime:
    """日本時間の「今日の 0 時」。"""
    return datetime.combine(now().astimezone(JST).date(), time.min, tzinfo=JST)
