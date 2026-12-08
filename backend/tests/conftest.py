"""テスト共通の準備。pytest はこのファイルを自動で読み込む。

開発用の DB は使わず、同じ PostgreSQL の中に「<DB名>_test」を作って使う。
"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401  全テーブルを Base に登録する
from app.core.config import settings
from app.db import Base, get_db
from main import app as fastapi_app

_dev_url = make_url(settings.database_url)
_test_url = _dev_url.set(database=f"{_dev_url.database}_test")


@pytest.fixture(scope="session")
def engine():
    """テスト用 DB を (なければ) 作り、テーブルを作り直す。実行全体で 1 回だけ。"""
    admin = create_engine(_dev_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"),
            {"name": _test_url.database},
        )
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{_test_url.database}"'))
    admin.dispose()

    test_engine = create_engine(_test_url)
    Base.metadata.drop_all(test_engine)
    Base.metadata.create_all(test_engine)
    yield test_engine
    test_engine.dispose()


@pytest.fixture
def session_factory(engine):
    """テスト 1 件ごとに、終わったら全テーブルを空にする。"""
    yield sessionmaker(bind=engine, autoflush=False)
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def db(session_factory):
    """テストの中で DB の中身を確認・変更するための接続。"""
    with session_factory() as session:
        yield session


@pytest.fixture
def client(session_factory):
    """API を呼ぶためのクライアント。Cookie はブラウザのように保持される。"""

    def override_get_db():
        with session_factory() as session:
            yield session

    # アプリが使う DB 接続を、テスト用 DB に差し替える
    fastapi_app.dependency_overrides[get_db] = override_get_db
    yield TestClient(fastapi_app)
    fastapi_app.dependency_overrides.clear()
