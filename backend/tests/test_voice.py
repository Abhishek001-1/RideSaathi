import pytest

from app.core.config import get_settings
from app.services import voice


@pytest.fixture()
def fake_voice(monkeypatch):
    """No network in tests: 'synthesis' records what was asked and returns fake MP3 bytes."""
    calls: list[tuple[str, str]] = []

    async def fake(text, v):
        calls.append((text, v.name))
        return b"ID3fake"

    monkeypatch.setattr(voice, "_synthesize", fake)
    voice._cache.clear()
    yield calls
    voice._cache.clear()


def test_voice_returns_mp3_and_caches(client, fake_voice):
    for _ in range(2):
        r = client.post("/api/voice", json={"text": "आपका नाम क्या है?", "lang": "hi"})
        assert r.status_code == 200
        assert r.headers["content-type"] == "audio/mpeg"
        assert r.content == b"ID3fake"
    assert fake_voice == [("आपका नाम क्या है?", "hi-IN-SwaraNeural")]


def test_english_uses_the_cute_child_voice(client, fake_voice):
    assert client.post("/api/voice", json={"text": "Hi!", "lang": "en"}).status_code == 200
    assert fake_voice[0][1] == "en-US-AnaNeural"


def test_language_without_a_voice_falls_back(client, fake_voice):
    r = client.post("/api/voice", json={"text": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "lang": "pa"})
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "voice_unavailable"
    assert fake_voice == []


def test_service_down_is_a_503(client, monkeypatch):
    async def down(text, v):
        raise voice.VoiceUnavailable("offline")

    monkeypatch.setattr(voice, "_synthesize", down)
    voice._cache.clear()
    r = client.post("/api/voice", json={"text": "Hello", "lang": "en"})
    assert r.status_code == 503


def test_switched_off(client, fake_voice, monkeypatch):
    monkeypatch.setattr(get_settings(), "cloud_voice", False)
    r = client.post("/api/voice", json={"text": "Hello", "lang": "en"})
    assert r.status_code == 503 and r.json()["error"]["code"] == "voice_off"
    assert fake_voice == []


def test_long_text_rejected(client, fake_voice):
    assert client.post("/api/voice", json={"text": "a" * 500, "lang": "en"}).status_code == 422


def test_ride_voice_is_plain_and_can_be_male(client, fake_voice):
    r = client.post("/api/voice", json={"text": "ભાઈ, બિલાસપુર જવું છે.", "lang": "gu", "style": "ride"})
    assert r.status_code == 200
    r = client.post("/api/voice", json={"text": "ભાઈ, બિલાસપુર જવું છે.", "lang": "gu", "style": "ride", "gender": "male"})
    assert r.status_code == 200
    assert [name for _, name in fake_voice] == ["gu-IN-DhwaniNeural", "gu-IN-NiranjanNeural"]
    assert voice.pick("gu", "ride").pitch == "+0Hz"


def test_ride_and_guide_voices_are_cached_apart(client, fake_voice):
    for style in ("guide", "ride"):
        assert client.post("/api/voice", json={"text": "नमस्ते", "lang": "hi", "style": style}).status_code == 200
    assert len(fake_voice) == 2
