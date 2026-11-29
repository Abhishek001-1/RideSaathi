import os
import sys
from pathlib import Path

import pytest

# Isolated DB and no keys, before the app is imported.
os.environ["DATABASE_URL"] = "sqlite:///./data/test_ridesaathi.db"
os.environ["ANTHROPIC_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["STT_API_KEY"] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app.db.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

DEVICE = {"X-Device-Id": "test-device-0001"}


@pytest.fixture()
def client():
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
