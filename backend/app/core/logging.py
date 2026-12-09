"""ログに招待トークンを残さない (仕様書 11.5 節)。"""
import logging
import re

_INVITE_PATH = re.compile(r"(/invitations/)(?!\d+(?:$|[/?]))[^/?]+")


def redact(path: str) -> str:
    """/invitations/{token} の token を伏せる。数字だけの ID (無効化の API) はそのまま。"""
    return _INVITE_PATH.sub(r"\1***", path)


class RedactInviteToken(logging.Filter):
    """uvicorn のアクセスログ用。args は (接続元, メソッド, パス, HTTP版, 状態コード)。"""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple) and len(record.args) == 5:
            client, method, path, version, status = record.args
            record.args = (client, method, redact(str(path)), version, status)
        return True


def setup_logging() -> None:
    logging.getLogger("uvicorn.access").addFilter(RedactInviteToken())
