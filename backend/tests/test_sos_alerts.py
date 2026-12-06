"""SOS alerts to trusted contacts: texts, calls in priority order, retries, "pressed 1", and "I'm safe"."""

import base64
import hashlib
import hmac

import pytest

from app.core.config import Settings, get_settings
from app.db.models import SosDelivery, SosEvent
from app.db.session import SessionLocal
from app.main import app
from app.services import messaging, sos_alerts

from .conftest import DEVICE

PROFILE = {
    "passenger_lang": "hi",
    "driver_lang": "kn",
    "safe_word": "blue umbrella",
    "passenger_name": "Aniket",
    "passenger_phone": "98765 43210",
    "contacts": [{"name": "Asha", "phone": "91234 56789"}, {"name": "Ravi", "phone": "99887 76655"}],
}
ASHA, RAVI = "+919123456789", "+919988776655"


@pytest.fixture()
def passenger(client):
    assert client.put("/api/profile", json=PROFILE, headers=DEVICE).status_code == 200


def _deliveries(sos_id: str) -> list[SosDelivery]:
    with SessionLocal() as db:
        return list(db.get(SosEvent, sos_id).deliveries)


class FakeTwilio:
    """Stands in for Twilio voice: each number answers with a scripted list of call outcomes."""

    def __init__(self, monkeypatch, outcomes: dict[str, list[str]], *, base_url: str = "", verified: set[str] = frozenset()):
        self.calls: list[tuple[str, str, str]] = []  # (to, from, twiml)
        self.ended: list[str] = []
        self.outcomes = {k: list(v) for k, v in outcomes.items()}
        self.on_ringing = None
        settings = Settings(
            twilio_account_sid="AC123", twilio_auth_token="tok", twilio_voice_from="+15550001111",
            public_base_url=base_url, call_max_wait_seconds=30,
        )
        monkeypatch.setattr(sos_alerts, "get_settings", lambda: settings)
        monkeypatch.setattr(messaging, "start_call", self.start_call)
        monkeypatch.setattr(messaging, "call_status", self.call_status)
        monkeypatch.setattr(messaging, "end_call", lambda sid, s=None: self.ended.append(sid))
        monkeypatch.setattr(messaging, "is_verified_caller_id", lambda phone, s=None: phone in verified)
        self.final: dict[str, str] = {}

    def start_call(self, to, twiml, from_, s=None):
        sid = f"CA{len(self.calls)}"
        self.calls.append((to, from_, twiml))
        self.final[sid] = self.outcomes[to].pop(0)
        return "sent", sid

    def call_status(self, sid, s=None):
        if self.on_ringing:
            self.on_ringing(sid)
        return self.final[sid]


# --- Texts -------------------------------------------------------------------------


def test_alert_texts_every_contact_with_name_number_and_location(client, passenger):
    sos = client.post("/api/sos", json={"trigger": "long_press", "lat": 12.97, "lng": 77.59}, headers=DEVICE).json()
    texts = [d for d in _deliveries(sos["id"]) if d.channel in ("sms", "whatsapp")]
    assert sorted((d.phone, d.channel) for d in texts) == sorted(
        [(ASHA, "sms"), (ASHA, "whatsapp"), (RAVI, "sms"), (RAVI, "whatsapp")]
    )
    assert all(d.status == "simulated" and d.purpose == "alert" for d in texts)

    with SessionLocal() as db:
        body = sos_alerts.alert_text(db.get(SosEvent, sos["id"]))
    assert "Aniket (+919876543210) feels unsafe" in body
    assert "https://maps.google.com/?q=12.970000,77.590000" in body
    assert not body.startswith("[TEST]")


def test_test_alert_is_marked_as_a_test(client, passenger):
    sos = client.post("/api/sos", json={"trigger": "test"}, headers=DEVICE).json()
    with SessionLocal() as db:
        event = db.get(SosEvent, sos["id"])
        assert sos_alerts.alert_text(event).startswith("[TEST] ")
        assert "location isn't available" in sos_alerts.alert_text(event)
        assert "टेस्ट अलर्ट" in sos_alerts.call_twiml(event, None)


def test_location_updates_send_nothing(client, passenger):
    sos = client.post("/api/sos", json={"trigger": "long_press", "lat": 12.9, "lng": 77.5}, headers=DEVICE).json()
    before = len(_deliveries(sos["id"]))
    client.post(f"/api/sos/{sos['id']}/location", json={"lat": 12.95, "lng": 77.6}, headers=DEVICE)
    assert len(_deliveries(sos["id"])) == before


def test_marked_safe_texts_every_contact_without_a_call(client, passenger):
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    client.post(f"/api/sos/{sos['id']}/cancel", headers=DEVICE)
    client.post(f"/api/sos/{sos['id']}/cancel", headers=DEVICE)  # twice: told only once
    safe = [d for d in _deliveries(sos["id"]) if d.purpose == "safe"]
    assert sorted((d.phone, d.channel) for d in safe) == sorted(
        [(ASHA, "sms"), (ASHA, "whatsapp"), (RAVI, "sms"), (RAVI, "whatsapp")]
    )
    with SessionLocal() as db:
        assert "Aniket (+919876543210) has marked themselves safe" in sos_alerts.safe_text(db.get(SosEvent, sos["id"]))


def test_no_contacts_means_nothing_is_sent(client):
    client.put("/api/profile", json={**PROFILE, "contacts": []}, headers=DEVICE)
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    assert sos["delivery"] == "no_contact"
    assert _deliveries(sos["id"]) == []


def test_sos_log_lists_deliveries(client, passenger):
    client.post("/api/sos", json={"trigger": "test"}, headers=DEVICE)
    log = client.get("/api/sos", headers=DEVICE).json()
    channels = {(d["contact_name"], d["channel"]) for d in log[0]["deliveries"]}
    assert ("Asha", "call") in channels and ("Ravi", "whatsapp") in channels
    # Times carry their timezone, so phones don't show UTC as local time.
    assert log[0]["created_at"].endswith(("Z", "+00:00"))
    assert log[0]["deliveries"][0]["created_at"].endswith(("Z", "+00:00"))


# --- Calls -------------------------------------------------------------------------


def test_simulated_calls_without_twilio(client, passenger):
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    calls = [d for d in _deliveries(sos["id"]) if d.channel == "call"]
    assert [(d.phone, d.status) for d in calls] == [(ASHA, "simulated"), (RAVI, "simulated")]


def test_unanswered_contact_is_retried_once_then_next_contact_is_called(client, passenger, monkeypatch):
    fake = FakeTwilio(monkeypatch, {ASHA: ["no-answer", "busy"], RAVI: ["completed"]})
    waits: list[float] = []
    monkeypatch.setattr(sos_alerts, "sleep", waits.append)

    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()

    assert [to for to, _, _ in fake.calls] == [ASHA, ASHA, RAVI]
    assert 60.0 in waits  # the pause before calling Asha again
    calls = [d for d in _deliveries(sos["id"]) if d.channel == "call"]
    assert [(d.phone, d.attempt, d.status) for d in calls] == [
        (ASHA, 1, "no-answer"), (ASHA, 2, "busy"), (RAVI, 1, "completed")
    ]
    # No public address, so Twilio can't report "pressed 1": an answered call counts as confirmed.
    assert calls[-1].confirmed is True
    with SessionLocal() as db:
        assert db.get(SosEvent, sos["id"]).delivery == "confirmed"


def test_pressing_1_stops_further_calls(client, passenger, monkeypatch):
    fake = FakeTwilio(monkeypatch, {ASHA: ["in-progress"], RAVI: ["completed"]}, base_url="https://rs.example")

    def press_1(sid):
        with SessionLocal() as db:
            call = db.query(SosDelivery).filter_by(provider_sid=sid).one()
            sos_alerts.record_key_press(db, call.id, "1")

    fake.on_ringing = press_1
    client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE)
    assert [to for to, _, _ in fake.calls] == [ASHA]
    assert '<Gather numDigits="1"' in fake.calls[0][2]
    assert "https://rs.example/api/sos/calls/" in fake.calls[0][2]


def test_answered_without_pressing_1_counts_as_unconfirmed(client, passenger, monkeypatch):
    fake = FakeTwilio(monkeypatch, {ASHA: ["completed", "completed"], RAVI: ["completed", "completed"]},
                      base_url="https://rs.example")
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    assert [to for to, _, _ in fake.calls] == [ASHA, ASHA, RAVI, RAVI]
    with SessionLocal() as db:
        assert db.get(SosEvent, sos["id"]).delivery != "confirmed"


def test_marked_safe_during_a_call_hangs_up_and_stops(client, passenger, monkeypatch):
    fake = FakeTwilio(monkeypatch, {ASHA: ["ringing"], RAVI: ["completed"]})

    def passenger_is_safe(sid):
        client.post(f"/api/sos/{sos_id[0]}/cancel", headers=DEVICE)

    sos_id: list[str] = []
    real_start = fake.start_call

    def start_call(to, twiml, from_, s=None):
        with SessionLocal() as db:
            sos_id[:] = [db.query(SosEvent).order_by(SosEvent.created_at.desc()).first().id]
        return real_start(to, twiml, from_, s)

    monkeypatch.setattr(messaging, "start_call", start_call)
    fake.on_ringing = passenger_is_safe
    client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE)
    assert [to for to, _, _ in fake.calls] == [ASHA]
    assert fake.ended == ["CA0"]


def test_passengers_number_is_caller_id_when_verified_with_twilio(client, passenger, monkeypatch):
    fake = FakeTwilio(monkeypatch, {ASHA: ["completed"]}, verified={"+919876543210"})
    client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE)
    assert fake.calls[0][1] == "+919876543210"


def test_twilio_number_is_caller_id_otherwise(client, passenger, monkeypatch):
    fake = FakeTwilio(monkeypatch, {ASHA: ["completed"]})
    client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE)
    assert fake.calls[0][1] == "+15550001111"


# --- Call script --------------------------------------------------------------------


def test_call_script_in_passenger_language_then_english_with_digits(client, passenger):
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    with SessionLocal() as db:
        twiml = sos_alerts.call_twiml(db.get(SosEvent, sos["id"]), None)
    assert twiml.index('language="hi-IN"') < twiml.index('language="en-IN"')
    assert "Aniket, फ़ोन नंबर 9 8 7 6 5, 4 3 2 1 0," in twiml
    assert "Aniket, phone number 9 8 7 6 5, 4 3 2 1 0, feels unsafe" in twiml
    assert "<Gather" not in twiml  # no public address to report a key press to


def test_call_script_without_passenger_phone(client):
    client.put("/api/profile", json={**PROFILE, "passenger_phone": "", "passenger_lang": "en"}, headers=DEVICE)
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    with SessionLocal() as db:
        twiml = sos_alerts.call_twiml(db.get(SosEvent, sos["id"]), None)
    assert "Aniket feels unsafe" in twiml
    assert "phone number" not in twiml


def test_names_are_escaped_in_the_call_script(client):
    client.put("/api/profile", json={**PROFILE, "passenger_name": "A&B <x>"}, headers=DEVICE)
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    with SessionLocal() as db:
        twiml = sos_alerts.call_twiml(db.get(SosEvent, sos["id"]), "https://rs.example/g?a=1&b=2")
    assert "A&amp;B &lt;x&gt;" in twiml and "<x>" not in twiml
    assert "a=1&amp;b=2" in twiml


@pytest.mark.parametrize("phone, spoken", [("+919876543210", "9 8 7 6 5, 4 3 2 1 0"), ("+447700900123", "4 4 7 7 0 0 9 0 0 1 2 3")])
def test_spoken_digits(phone, spoken):
    assert sos_alerts.spoken_digits(phone) == spoken


# --- "Press 1" callback from Twilio ----------------------------------------------------------


def _signed(url: str, params: dict[str, str], token: str = "tok") -> str:
    payload = url + "".join(k + params[k] for k in sorted(params))
    return base64.b64encode(hmac.new(token.encode(), payload.encode(), hashlib.sha1).digest()).decode()


@pytest.fixture()
def twilio_settings():
    settings = Settings(twilio_account_sid="AC123", twilio_auth_token="tok", public_base_url="https://rs.example")
    app.dependency_overrides[get_settings] = lambda: settings
    yield settings
    app.dependency_overrides.pop(get_settings, None)


def _call_delivery_id(client) -> str:
    sos = client.post("/api/sos", json={"trigger": "long_press"}, headers=DEVICE).json()
    return next(d.id for d in _deliveries(sos["id"]) if d.channel == "call")


def test_key_press_from_twilio_confirms_the_call(client, passenger, twilio_settings):
    call_id = _call_delivery_id(client)
    url = f"https://rs.example/api/sos/calls/{call_id}/gather"
    params = {"Digits": "1", "CallSid": "CA1"}
    r = client.post(f"/api/sos/calls/{call_id}/gather", data=params, headers={"X-Twilio-Signature": _signed(url, params)})
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/xml")
    assert "धन्यवाद" in r.text
    with SessionLocal() as db:
        assert db.get(SosDelivery, call_id).confirmed is True


def test_other_key_does_not_confirm(client, passenger, twilio_settings):
    call_id = _call_delivery_id(client)
    url = f"https://rs.example/api/sos/calls/{call_id}/gather"
    params = {"Digits": "5"}
    client.post(f"/api/sos/calls/{call_id}/gather", data=params, headers={"X-Twilio-Signature": _signed(url, params)})
    with SessionLocal() as db:
        assert db.get(SosDelivery, call_id).confirmed is False


def test_key_press_without_valid_twilio_signature_is_rejected(client, passenger, twilio_settings):
    call_id = _call_delivery_id(client)
    r = client.post(f"/api/sos/calls/{call_id}/gather", data={"Digits": "1"}, headers={"X-Twilio-Signature": "forged"})
    assert r.status_code == 403
    with SessionLocal() as db:
        assert db.get(SosDelivery, call_id).confirmed is False
