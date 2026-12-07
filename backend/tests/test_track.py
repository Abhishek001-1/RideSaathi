"""The public live-location page for trusted contacts (/track/<token>)."""

from datetime import datetime, timedelta, timezone

from app.core.config import Settings
from app.db.models import Ride, SosEvent
from app.db.session import SessionLocal
from app.services import sos_alerts

from .conftest import DEVICE

PROFILE = {
    "passenger_lang": "hi",
    "driver_lang": "kn",
    "safe_word": "blue umbrella",
    "passenger_name": "Aniket",
    "passenger_phone": "98765 43210",
    "contacts": [{"name": "Asha", "phone": "91234 56789"}],
}


def _alert(client, **body):
    client.put("/api/profile", json=PROFILE, headers=DEVICE)
    return client.post("/api/sos", json={"trigger": "long_press", **body}, headers=DEVICE).json()


def test_contact_sees_latest_location_without_a_device_id(client):
    sos = _alert(client, lat=12.9, lng=77.5)
    assert sos["track_path"].startswith("/track/")
    client.post(f"/api/sos/{sos['id']}/location", json={"lat": 12.95, "lng": 77.6}, headers=DEVICE)

    r = client.get(f"/api{sos['track_path']}")  # no X-Device-Id: any contact can open it
    assert r.status_code == 200
    assert r.headers["cache-control"] == "no-store"
    t = r.json()
    assert t["status"] == "active"
    assert (t["passenger_name"], t["passenger_phone"]) == ("Aniket", "+919876543210")
    assert (t["lat"], t["lng"]) == (12.95, 77.6)
    # Times carry their timezone, so a phone in India doesn't read UTC as local time.
    assert t["updated_at"].endswith(("Z", "+00:00"))
    assert t["started_at"].endswith(("Z", "+00:00"))
    assert t["is_test"] is False


def test_ride_destination_is_shown(client):
    client.put("/api/profile", json=PROFILE, headers=DEVICE)
    ride = client.post(
        "/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn", "destination_text": "MG Road"}, headers=DEVICE
    ).json()
    sos = client.post("/api/sos", json={"trigger": "long_press", "ride_id": ride["id"]}, headers=DEVICE).json()
    assert client.get(f"/api{sos['track_path']}").json()["destination"] == "MG Road"


def test_location_is_hidden_once_marked_safe(client):
    sos = _alert(client, lat=12.9, lng=77.5)
    client.post(f"/api/sos/{sos['id']}/cancel", headers=DEVICE)
    t = client.get(f"/api{sos['track_path']}").json()
    assert t["status"] == "safe"
    assert t["lat"] is None and t["lng"] is None


def test_link_expires_an_hour_after_the_ride_ends(client):
    client.put("/api/profile", json=PROFILE, headers=DEVICE)
    ride = client.post("/api/rides", json={"passenger_lang": "hi", "driver_lang": "kn"}, headers=DEVICE).json()
    sos = client.post("/api/sos", json={"trigger": "long_press", "ride_id": ride["id"], "lat": 1, "lng": 1}, headers=DEVICE).json()
    with SessionLocal() as db:
        db.get(Ride, ride["id"]).ended_at = datetime.now(timezone.utc) - timedelta(minutes=30)
        db.commit()
    assert client.get(f"/api{sos['track_path']}").json()["status"] == "active"
    with SessionLocal() as db:
        db.get(Ride, ride["id"]).ended_at = datetime.now(timezone.utc) - timedelta(minutes=61)
        db.commit()
    t = client.get(f"/api{sos['track_path']}").json()
    assert t["status"] == "expired" and t["lat"] is None


def test_link_expires_after_12_hours_at_most(client):
    sos = _alert(client, lat=1, lng=1)
    with SessionLocal() as db:
        db.get(SosEvent, sos["id"]).created_at = datetime.now(timezone.utc) - timedelta(hours=13)
        db.commit()
    assert client.get(f"/api{sos['track_path']}").json()["status"] == "expired"


def test_unknown_link_is_404(client):
    _alert(client)
    assert client.get("/api/track/not-a-real-token").status_code == 404


def test_each_alert_has_its_own_unguessable_link(client):
    a = _alert(client)
    client.post(f"/api/sos/{a['id']}/cancel", headers=DEVICE)  # a second open alert would reuse the first
    b = _alert(client)
    assert a["track_path"] != b["track_path"]
    assert len(a["track_path"].removeprefix("/track/")) >= 20


def test_alert_text_carries_the_live_link_when_hosted(client, monkeypatch):
    sos = _alert(client, lat=12.9, lng=77.5)
    with SessionLocal() as db:
        event = db.get(SosEvent, sos["id"])
        # Run locally: no public address, so the map pin is sent instead.
        assert "Their location: https://maps.google.com/" in sos_alerts.alert_text(event)
        monkeypatch.setattr(sos_alerts, "get_settings", lambda: Settings(public_base_url="https://rs.example"))
        assert f"Live location: https://rs.example{sos['track_path']}" in sos_alerts.alert_text(event)
