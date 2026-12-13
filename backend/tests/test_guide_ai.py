import asyncio

import pytest

from app.core.config import Settings
from app.services import guide_ai
from tests.conftest import DEVICE


def _row(**kw):
    row = {k: "" for k in guide_ai._KEYS}
    row.update(kw)
    return row


def test_parse_fills_every_field_said():
    u = guide_ai.parse(_row(intent="answer", name="Nidhi", phone="+91 98765-43210"), "gemini")
    assert u is not None
    assert u.values == {"name": "Nidhi", "phone": "9876543210"}
    assert u.reply == ""


def test_parse_drops_bad_values():
    u = guide_ai.parse(_row(intent="answer", passenger_lang="klingon", driver_lang="kn", contact_phone="call me"), "x")
    assert u is not None
    assert u.values == {"driverLang": "kn"}


def test_parse_keeps_reply_only_when_off_topic():
    assert guide_ai.parse(_row(intent="answer", name="A", reply="hi"), "x").reply == ""
    assert guide_ai.parse(_row(intent="offtopic", reply="That's not a name. What's your name?"), "x").reply.startswith("That's")


@pytest.mark.parametrize(
    "row",
    [
        _row(intent="maybe"),
        _row(intent="command", command=""),
        _row(intent="command", command="dance"),
        "not an object",
    ],
)
def test_parse_rejects_nonsense(row):
    assert guide_ai.parse(row, "x") is None


def test_parse_strips_leading_zero_and_country_code():
    assert guide_ai.parse(_row(intent="answer", phone="09876543210"), "x").values["phone"] == "9876543210"
    assert guide_ai.parse(_row(intent="answer", phone="919876543210"), "x").values["phone"] == "9876543210"


def _settings(**kw) -> Settings:
    return Settings(_env_file=None, gemini_api_key="g-test", grok_api_key="gsk_test", **kw)


def _fake(delay: float, result):
    async def call(client, settings, message):
        await asyncio.sleep(delay)
        return result

    return call


def _counting(delay: float, result, calls: list, name: str):
    async def call(client, settings, message):
        calls.append(name)
        await asyncio.sleep(delay)
        return result

    return call


def test_quick_first_answer_needs_no_backup(monkeypatch):
    calls: list = []
    monkeypatch.setattr(guide_ai, "_grok", _counting(0.01, guide_ai.Understanding(intent="yes", provider="groq"), calls, "grok"))
    monkeypatch.setattr(guide_ai, "_gemini", _counting(0.01, guide_ai.Understanding(intent="no", provider="gemini"), calls, "gemini"))
    assert asyncio.run(guide_ai.understand("haan", "confirm", "name", "?", "hi", _settings())).intent == "yes"
    assert calls == ["grok"]


def test_slow_first_brings_in_the_backup(monkeypatch):
    calls: list = []
    monkeypatch.setattr(guide_ai, "_grok", _counting(1.0, guide_ai.Understanding(intent="yes", provider="groq"), calls, "grok"))
    monkeypatch.setattr(guide_ai, "_gemini", _counting(0.01, guide_ai.Understanding(intent="no", provider="gemini"), calls, "gemini"))
    u = asyncio.run(guide_ai.understand("x", "confirm", "name", "?", "en", _settings(guide_ai_backup_after_seconds=0.1)))
    assert u.provider == "gemini" and calls == ["grok", "gemini"]


def test_a_failed_provider_falls_through_to_the_other(monkeypatch):
    calls: list = []
    monkeypatch.setattr(guide_ai, "_grok", _counting(0.01, None, calls, "grok"))
    monkeypatch.setattr(guide_ai, "_gemini", _counting(0.05, guide_ai.Understanding(intent="yes", provider="gemini"), calls, "gemini"))
    # Asked at once, not after the backup's waiting time.
    u = asyncio.run(guide_ai.understand("haan", "confirm", "name", "?", "hi", _settings(guide_ai_backup_after_seconds=5)))
    assert u.intent == "yes" and calls == ["grok", "gemini"]


def test_only_one_key_set(monkeypatch):
    monkeypatch.setattr(guide_ai, "_gemini", _fake(0.01, guide_ai.Understanding(intent="yes", provider="gemini")))
    s = Settings(_env_file=None, gemini_api_key="g-test", grok_api_key="")
    assert asyncio.run(guide_ai.understand("x", "next", None, "", "en", s)).provider == "gemini"


def test_gives_up_after_the_time_limit(monkeypatch):
    monkeypatch.setattr(guide_ai, "_gemini", _fake(5, None))
    monkeypatch.setattr(guide_ai, "_grok", _fake(5, None))
    with pytest.raises(guide_ai.GuideAIUnavailable):
        asyncio.run(guide_ai.understand("x", "next", None, "", "en", _settings(guide_ai_timeout_seconds=0.2)))


def test_no_keys_means_unavailable():
    with pytest.raises(guide_ai.GuideAIUnavailable):
        asyncio.run(guide_ai.understand("x", "next", None, "", "en", Settings(_env_file=None, gemini_api_key="", grok_api_key="")))


def test_message_says_what_was_asked():
    m = guide_ai._user_message("Nidhi", "confirm", "name", "Nidhi. Is that right?", "hi")
    assert "Nidhi. Is that right?" in m and "passenger's name" in m and "Hindi" in m


def test_route_without_keys_is_unavailable(client):
    r = client.post("/api/guide/understand", json={"text": "I'm Nidhi", "ask": "field", "field": "name"}, headers=DEVICE)
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "guide_ai_unavailable"


def test_route_returns_what_was_understood(client, monkeypatch):
    async def fake(text, ask, field_name, question, lang, settings):
        return guide_ai.Understanding(intent="answer", values={"name": "Nidhi", "phone": "9876543210"}, provider="test")

    monkeypatch.setattr(guide_ai, "understand", fake)
    r = client.post(
        "/api/guide/understand",
        json={"text": "I'm Nidhi, 98765 43210", "ask": "field", "field": "name", "question": "What's your name?", "lang": "en"},
        headers=DEVICE,
    )
    assert r.status_code == 200
    assert r.json()["values"] == {"name": "Nidhi", "phone": "9876543210"}


def test_route_rejects_a_bad_question_kind(client):
    r = client.post("/api/guide/understand", json={"text": "x", "ask": "favouriteColour"}, headers=DEVICE)
    assert r.status_code == 422
