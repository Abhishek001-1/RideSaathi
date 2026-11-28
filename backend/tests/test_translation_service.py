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
