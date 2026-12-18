"""Test setup: an isolated SQLite file and the TF-IDF backend only, so the
suite is fast, deterministic and works offline."""

import os
import tempfile

_tmpdir = tempfile.mkdtemp(prefix="loopify-test-")
os.environ["LOOPIFY_DATABASE_URL"] = f"sqlite:///{_tmpdir}/test.db"
os.environ["LOOPIFY_DISABLE_EMBEDDINGS"] = "1"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.seed_data import seed  # noqa: E402


@pytest.fixture()
def seeded():
    """A fresh copy of the full Malatya demo scenario."""
    seed(verbose=False, model_wait_seconds=0)
    yield


@pytest.fixture()
def db(seeded):
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(seeded):
    with TestClient(app) as c:
        yield c
