"""Passenger name/phone, multiple contacts and the contact welcome message."""

import pytest

from app.services import messaging
from app.services.phone import normalize_phone

from .conftest import DEVICE

BASE = {"passenger_lang": "hi", "driver_lang": "kn", "safe_word": "blue umbrella"}


@pytest.fixture()
def sent(monkeypatch):
    """Record SMS/WhatsApp messages instead of sending them."""
    log: list[tuple[str, str, str]] = []
    monkeypatch.setattr(messaging, "send_sms", lambda to, body, settings=None: log.append(("sms", to, body)) or "simulated")
    monkeypatch.setattr(
        messaging, "send_whatsapp", lambda to, body, settings=None: log.append(("whatsapp", to, body)) or "simulated"
    )
    return log


# --- Phone numbers ---------------------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    ["+91 98765 43210", "98765 43210", "098765-43210", "91 9876543210", "0091 98765 43210", "(+91) 98765.43210"],
)
def test_indian_numbers_normalize_to_e164(raw):
    assert normalize_phone(raw) == "+919876543210"


def test_foreign_number_kept_with_its_country_code():
    assert normalize_phone("+44 7700 900123") == "+447700900123"


@pytest.mark.parametrize("raw", ["12345", "+91 12345 67890", "98765abc10", "+0 123456789"])
def test_invalid_numbers_rejected(raw):
    with pytest.raises(ValueError):
        normalize_phone(raw)


def test_empty_phone_stays_empty():
    assert normalize_phone("  ") == ""


# --- Profile -----------------------------------------------------------------------


def test_profile_stores_name_phone_and_ordered_contacts(client, sent):
    body = {
        **BASE,
        "passenger_name": " Aniket ",
        "passenger_phone": "98765 43210",
        "contacts": [{"name": "Asha", "phone": "91234 56789"}, {"name": "Ravi", "phone": "+91 99887 76655"}],
    }
    r = client.put("/api/profile", json=body, headers=DEVICE)
    assert r.status_code == 200
    p = r.json()
    assert p["passenger_name"] == "Aniket"
    assert p["passenger_phone"] == "+919876543210"
    assert [c["phone"] for c in p["contacts"]] == ["+919123456789", "+919988776655"]
    # The first contact is mirrored for the SOS log and older app versions.
    assert (p["contact_name"], p["contact_phone"]) == ("Asha", "+919123456789")


def test_old_app_single_contact_becomes_contact_list(client, profile):
    assert profile["contacts"] == [{"name": "Asha", "phone": "+919876543210"}]
    assert profile["contact_phone"] == "+919876543210"


def test_removing_all_contacts_clears_the_first_contact(client, profile):
    r = client.put("/api/profile", json={**BASE, "contacts": [], "contact_name": "", "contact_phone": ""}, headers=DEVICE)
    assert r.json()["contacts"] == []
    assert r.json()["contact_phone"] == ""


@pytest.mark.parametrize(
    "extra",
    [
        {"contacts": [{"phone": "98765 43210"}, {"phone": "+919876543210"}]},  # same number twice
        {"passenger_phone": "98765 43210", "contacts": [{"phone": "98765 43210"}]},  # own number
        {"contacts": [{"phone": f"9876543{i:03d}"} for i in range(4)]},  # more than 3
        {"contacts": [{"phone": "12345"}]},
        {"passenger_phone": "12345"},
    ],
)
def test_invalid_contacts_rejected(client, extra):
    assert client.put("/api/profile", json={**BASE, **extra}, headers=DEVICE).status_code == 422


# --- Welcome message to new contacts -----------------------------------------------------


def test_new_contacts_are_told_once_by_sms_and_whatsapp(client, sent):
    body = {
        **BASE,
        "passenger_name": "Aniket",
        "passenger_phone": "+91 98765 43210",
        "contacts": [{"name": "Asha", "phone": "91234 56789"}],
    }
    p = client.put("/api/profile", json=body, headers=DEVICE).json()
    assert [(ch, to) for ch, to, _ in sent] == [("sms", "+919123456789"), ("whatsapp", "+919123456789")]
    assert "Aniket (+919876543210) added you" in sent[0][2]
    assert p["notified_contacts"] == ["+919123456789"]

    # Saving again doesn't message them again; a newly added contact is told.
    sent.clear()
    client.put("/api/profile", json=body, headers=DEVICE)
    assert sent == []
    body["contacts"].append({"name": "Ravi", "phone": "99887 76655"})
    client.put("/api/profile", json=body, headers=DEVICE)
    assert {to for _, to, _ in sent} == {"+919988776655"}


def test_contacts_are_told_only_once_the_passenger_has_a_name(client, sent):
    body = {**BASE, "contacts": [{"name": "Asha", "phone": "91234 56789"}]}
    client.put("/api/profile", json=body, headers=DEVICE)
    assert sent == []
    client.put("/api/profile", json={**body, "passenger_name": "Aniket"}, headers=DEVICE)
    assert len(sent) == 2
    assert sent[0][2].startswith("RideSaathi: Aniket added you")


def test_failed_welcome_is_retried_on_next_save(client, monkeypatch):
    monkeypatch.setattr(messaging, "send_sms", lambda *a, **k: "failed")
    monkeypatch.setattr(messaging, "send_whatsapp", lambda *a, **k: "failed")
    body = {**BASE, "passenger_name": "Aniket", "contacts": [{"phone": "91234 56789"}]}
    client.put("/api/profile", json=body, headers=DEVICE)
    assert client.get("/api/profile", headers=DEVICE).json()["notified_contacts"] == []


def test_status_says_sms_is_simulated(client):
    notices = client.get("/api/status").json()["notices"]
    assert any("SMS key not set" in n for n in notices)
