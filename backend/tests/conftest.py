import os
import sys
import tempfile

# Use an isolated database for the whole test session BEFORE importing the app.
# Default: a fresh temp SQLite file per session. Set PREPPILOT_TEST_DATABASE_URL
# to run the same suite against another backend (e.g. Postgres in verification).
if os.environ.get("PREPPILOT_TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["PREPPILOT_TEST_DATABASE_URL"]
else:
    _tmp = tempfile.mkdtemp(prefix="preppilot_test_")
    os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["JWT_SECRET"] = "test-secret"
# The suite registers many accounts from one TestClient IP; keep the
# production default (10) for real deployments but don't let it throttle
# tests. The limiter itself is covered by a dedicated test that lowers
# the threshold directly.
os.environ.setdefault("REGISTER_RATE_LIMIT", "100000")
# Never call a real provider during tests; relevant tests monkeypatch instead.
os.environ["OPENAI_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["QUESTION_PROVIDER"] = "openai"
# Never call real Neon services either: the repo-root .env.local (pulled by
# `neon pull`) would otherwise leak live credentials into the suite — load_dotenv
# never overrides a key that already exists, even an empty one.
os.environ["NEON_AI_GATEWAY_TOKEN"] = ""
os.environ["NEON_AUTH_BASE_URL"] = ""
os.environ["AWS_ACCESS_KEY_ID"] = ""
os.environ["AWS_SECRET_ACCESS_KEY"] = ""
os.environ["AWS_ENDPOINT_URL_S3"] = ""
os.environ["NEON_BRANCH_ID"] = ""
os.environ["NEON_FUNCTION_HOST_SUFFIX"] = ""
# DATABASE_URL is already set above to the temp SQLite. DATABASE_URL_UNPOOLED
# must also be blanked here so that `neon load_dotenv` below doesn't pull the
# real Neon unpooled URL from .env.local and point alembic at production.
os.environ["DATABASE_URL_UNPOOLED"] = ""
# Realtime sealing is local cryptography (no network). A syntactically valid
# fake secret lets the capability endpoint be tested without Neon.
import base64  # noqa: E402

os.environ["NEON_REALTIME_SECRET"] = "nrt_live_1" + base64.urlsafe_b64encode(
    b"preppilot-test-realtime-key-32b!"
).rstrip(b"=").decode()
os.environ.setdefault("NEON_REALTIME_URL", "wss://realtime.invalid/")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def register(client, name, email, password="secret123"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    return r.json()


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}
