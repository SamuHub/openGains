import os

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("AUTO_CREATE_TABLES", "false")
os.environ.setdefault("BACKEND_CORS_ORIGINS", "http://testserver")

os.environ["ENVIRONMENT"] = "test"
os.environ["CF_ACCESS_TEAM_DOMAIN"] = ""
os.environ["CF_ACCESS_AUD"] = ""
os.environ["AUTH_DEV_EMAIL"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from src.database.core import Base, get_db
from src.main import app
from src.settings import get_settings


@pytest.fixture
def accounts(monkeypatch):
    get_settings.cache_clear()
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine)
    def database():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = database
    monkeypatch.setattr('src.realtime.controller.SessionLocal', factory)
    with TestClient(app, base_url='http://testserver/api/nutricion/', headers={'X-Food-Client': '1'}) as client:
        yield client, factory
    app.dependency_overrides.clear()
    engine.dispose()
    get_settings.cache_clear()
