import os
import sys
from pathlib import Path

import pytest

# Isolated DB and no keys, before the app is imported.
# TEST_DATABASE_URL runs the suite against another database, e.g. the Postgres used when hosted.
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or "sqlite:///./data/test_ridesaathi.db"
os.environ["ANTHROPIC_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROK_API_KEY"] = ""
os.environ["STT_API_KEY"] = ""
for _key in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_SMS_FROM", "TWILIO_WHATSAPP_FROM", "TWILIO_VOICE_FROM", "PUBLIC_BASE_URL"):
    os.environ[_key] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import Settings  # noqa: E402

# Tests never read a real .env (it holds the developer's keys).
Settings.model_config["env_file"] = None

from fastapi.testclient import TestClient  # noqa: E402

from app.db.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

DEVICE = {"X-Device-Id": "test-device-0001"}


@pytest.fixture(autouse=True)
def _alerts_run_inline(monkeypatch):
    """SOS messages and calls run in background threads; in tests they run right away, with no waiting."""
    from app.services import sos_alerts

    monkeypatch.setattr(sos_alerts, "run_in_background", lambda fn, *args: fn(*args))
    monkeypatch.setattr(sos_alerts, "sleep", lambda seconds: None)


@pytest.fixture()
def client():
    from app.core.ratelimit import limiter

    limiter.reset()
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def profile(client):
    body = {
        "passenger_lang": "hi",
        "driver_lang": "kn",
        "output_mode": "text",
        "safe_word": "blue umbrella",
        "contact_name": "Asha",
        "contact_phone": "+91 98765 43210",
    }
    r = client.put("/api/profile", json=body, headers=DEVICE)
    assert r.status_code == 200
    return r.json()


@pytest.fixture()
def ride(client, profile):
    r = client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE)
    assert r.status_code == 201
    return r.json()
