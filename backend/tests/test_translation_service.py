import asyncio
import json
from types import SimpleNamespace

from app.core.config import Settings
from app.services.translation import TranslationRequest, TranslationService


class _FakeMessages:
    def __init__(self, payload: dict):
        self.payload = payload
        self.calls = []

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(
            stop_reason="end_turn",
            content=[SimpleNamespace(type="text", text=json.dumps(self.payload))],
            _request_id="req_test",
        )


def _service_with(payload: dict) -> tuple[TranslationService, _FakeMessages]:
    service = TranslationService(Settings(anthropic_api_key="test-key", database_url="sqlite://"))
    fake = _FakeMessages(payload)
    service.llm._client = SimpleNamespace(beta=SimpleNamespace(messages=fake))
    return service, fake


def _run(service, **kw):
    return asyncio.run(service.translate(TranslationRequest(**kw)))


def test_claude_result_is_used_for_freeform():
    service, fake = _service_with(
        {"translation": "ಅಣ್ಣ, ಇಂದು ತುಂಬಾ ಟ್ರಾಫಿಕ್ ಇದೆ.", "detected_language": "en", "confidence": 0.92,
         "unclear": False, "landmarks": [], "amounts": []}
    )
    result = _run(service, text="Traffic is heavy today", source_lang="en", target_lang="kn")
    assert result.provider == "claude"
    assert result.confidence == 0.92
    call = fake.calls[0]
    assert call["output_config"]["format"]["type"] == "json_schema"
    assert call["fallbacks"] == "default"


def test_changed_amount_lowers_confidence():
    service, _ = _service_with(
        {"translation": "ठीक है। ₹205 हुए।", "detected_language": "kn", "confidence": 0.95,
         "unclear": False, "landmarks": [], "amounts": [205]}
    )
    result = _run(service, text="ಸರಿ. ₹250 ಆಯ್ತು.", source_lang="kn", target_lang="hi", speaker="driver")
    assert result.confidence <= 0.4
    assert "number" in result.notice.lower()


def test_unclear_is_never_guessed():
    service, _ = _service_with(
        {"translation": "", "detected_language": "kn", "confidence": 0.1,
         "unclear": True, "landmarks": [], "amounts": []}
    )
    result = _run(service, text="ಅ... ಸ...", source_lang="kn", target_lang="hi", speaker="driver")
    assert result.unclear and result.translation is None


def test_phrasebook_is_used_before_claude():
    service, fake = _service_with({})
    result = _run(service, text="Please stop here.", source_lang="en", target_lang="ta")
    assert result.provider == "offline"
    assert fake.calls == []


def test_gemini_used_when_no_claude_key(monkeypatch):
    import httpx

    payload = {"translation": "ಅಣ್ಣ, ನಾನು ಮನೆಗೆ ಹೋಗುತ್ತಿದ್ದೇನೆ.", "detected_language": "hi", "confidence": 0.9,
               "unclear": False, "landmarks": [], "amounts": []}
    calls = []

    async def fake_post(self, url, **kw):
        calls.append((url, kw))
        body = {"candidates": [{"content": {"parts": [{"text": json.dumps(payload)}]}}]}
        return httpx.Response(200, json=body)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    service = TranslationService(Settings(anthropic_api_key="", gemini_api_key="g-key", database_url="sqlite://"))
    assert service.llm_available
    result = _run(service, text="main ghar ja rahi hun", source_lang="hi", target_lang="kn")
    assert result.provider == "gemini"
    assert result.translation == payload["translation"]
    url, kw = calls[0]
    assert "gemini-flash-lite-latest:generateContent" in url
    assert kw["headers"]["x-goog-api-key"] == "g-key"


def test_gemini_rate_limit_shows_notice(monkeypatch):
    import httpx

    seen = []

    async def fake_post(self, url, **kw):
        seen.append(url)
        return httpx.Response(429, json={"error": {"status": "RESOURCE_EXHAUSTED"}})

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    service = TranslationService(Settings(anthropic_api_key="", gemini_api_key="g-key", database_url="sqlite://"))
    result = _run(service, text="main ghar ja rahi hun", source_lang="hi", target_lang="kn")
    assert result.translation is None
    assert "limit" in result.notice
    assert len(seen) == 3  # primary, then each distinct fallback model


def test_example_placeholder_keys_count_as_unset():
    s = Settings(anthropic_api_key="your-anthropic-api-key", gemini_api_key="real",
                 stt_api_key="your-whisper-compatible-api-key", database_url="sqlite://")
    assert not s.llm_enabled and not s.stt_enabled
    assert s.translation_provider == "gemini"
