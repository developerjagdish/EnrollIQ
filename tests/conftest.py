"""Use a disposable database, never a configured deployment database."""

import os, tempfile
from pathlib import Path
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient

from tests.disposable import database

folder = tempfile.TemporaryDirectory()
url = database("sqlite:///" + str(Path(folder.name) / "suite.db"))
os.environ.update(
    APP_ENV="development",
    DATABASE_URL=url,
    ADMIN_EMAIL="coordinator@example.org",
    ADMIN_PASSWORD="test-only-example-pass",
    AI_LEDGER="testing",
    MISTRAL_API_KEY="",
    MISTRAL_INPUT_USD_PER_MILLION="",
    MISTRAL_OUTPUT_USD_PER_MILLION="",
    MISTRAL_MODEL="mock",
)
from app import ai
from app.db import Base, engine, today
from app.main import app, attempts


@pytest.fixture
def client(monkeypatch):
    from sqlalchemy.engine import make_url

    assert engine.url.database == make_url(url).database
    assert engine.dialect.name == "sqlite" or engine.url.database.startswith("iqtest_")
    Base.metadata.drop_all(engine)
    attempts.clear()

    def block(*args, **kwargs):
        pytest.fail("Unexpected outbound AI call")

    monkeypatch.setattr(ai.httpx, "post", block)
    with TestClient(app, headers={"X-EnrollIQ": "1"}) as test:
        yield test


@pytest.fixture
def admin(client):
    r = client.post(
        "/api/login",
        json={
            "email": os.environ["ADMIN_EMAIL"],
            "password": os.environ["ADMIN_PASSWORD"],
        },
    )
    assert r.status_code == 200
    return client


@pytest.fixture
def records(admin):
    s = admin.post(
        "/api/students",
        json={
            "code": "LEARN-001",
            "name": "Example Learner",
            "email": "learner@example.org",
            "phone": "919876543210",
            "consent": True,
            "interests": "ML",
            "notes": "Confidential internal note",
        },
    ).json()["id"]
    c = admin.post(
        "/api/courses",
        json={
            "name": "Machine Learning",
            "fee": 50000,
            "capacity": 2,
            "status": "Active",
        },
    ).json()["id"]
    return {"student_id": s, "course_id": c}


@pytest.fixture
def registration(records):
    return dict(**records, date_joined=today().isoformat(), expected_fee=50000)


@pytest.fixture
def fake(monkeypatch):
    calls = []

    def respond(content):
        monkeypatch.setattr(ai, "KEY", "test-key")
        monkeypatch.setattr(ai, "INPUT", Decimal("1"))
        monkeypatch.setattr(ai, "OUTPUT", Decimal("2"))

        def send(url, **kwargs):
            calls.append(kwargs["json"])
            return ai.httpx.Response(
                200,
                request=ai.httpx.Request("POST", url),
                json={
                    "usage": {"prompt_tokens": 100, "completion_tokens": 15},
                    "choices": [{"message": {"content": content}}],
                },
            )

        monkeypatch.setattr(ai.httpx, "post", send)
        return calls

    return respond
