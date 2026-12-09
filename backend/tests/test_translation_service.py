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


def test_driver_sentence_asks_for_replies_and_parses_them():
    service, fake = _service_with(
        {"translation": "आगे बहुत ट्रैफिक है। सोनी सिग्नल के पास उतरेंगे?", "detected_language": "kn",
         "confidence": 0.9, "unclear": False, "landmarks": ["Sony Signal"], "amounts": [],
         "suggested_replies": [
             {"passenger_text": "हाँ, ठीक है।", "driver_text": "ಹೌದು ಅಣ್ಣ, ಸರಿ."},
             {"passenger_text": "नहीं, मॉल के गेट तक चलिए।", "driver_text": "ಇಲ್ಲ ಅಣ್ಣ, ಮಾಲ್ ಗೇಟ್ ವರೆಗೂ ಹೋಗಿ."},
         ]}
    )
    result = _run(service, text="ಮುಂದೆ ತುಂಬಾ ಟ್ರಾಫಿಕ್ ಇದೆ. ಸೋನಿ ಸಿಗ್ನಲ್ ಹತ್ತಿರ ಇಳೀತೀರಾ?",
                  source_lang="kn", target_lang="hi", speaker="driver", suggest_replies=True)
    assert [s.passenger_text for s in result.suggestions] == ["हाँ, ठीक है।", "नहीं, मॉल के गेट तक चलिए।"]
    prompt = fake.calls[0]["messages"][0]["content"]
    assert "Also suggest replies" in prompt


def test_passenger_sentence_does_not_ask_for_replies():
    service, fake = _service_with(
        {"translation": "ಅಣ್ಣ, ನಿಧಾನವಾಗಿ ಹೋಗಿ.", "detected_language": "en", "confidence": 0.9,
         "unclear": False, "landmarks": [], "amounts": [], "suggested_replies": []}
    )
    _run(service, text="Go slow please", source_lang="en", target_lang="kn")
    assert "Do not suggest replies" in fake.calls[0]["messages"][0]["content"]


def test_reply_schema_is_valid_for_structured_outputs():
    """Every object needs additionalProperties false; array length limits aren't supported."""
    from app.services.translation.anthropic_provider import OUTPUT_SCHEMA

    def walk(node):
        if isinstance(node, dict):
            assert "maxItems" not in node and "minItems" not in node
            if node.get("type") == "object":
                assert node.get("additionalProperties") is False
                assert set(node["required"]) == set(node["properties"])
            for v in node.values():
                walk(v)

    walk(OUTPUT_SCHEMA)


def test_unclear_result_has_no_suggestions():
    service, _ = _service_with(
        {"translation": "", "detected_language": "kn", "confidence": 0.1, "unclear": True,
         "landmarks": [], "amounts": [], "suggested_replies": [{"passenger_text": "x", "driver_text": "y"}]}
    )
    result = _run(service, text="ಅದು... ಹೂಂ", source_lang="kn", target_lang="hi", speaker="driver",
                  suggest_replies=True)
    assert result.suggestions == []


def _messages_text(call) -> str:
    return json.dumps(call["messages"], ensure_ascii=False)


def test_regional_language_goes_to_the_ai_first():
    """A phrasebook sentence into Kumaoni is not answered with the Hindi fallback when the AI is on."""
    service, fake = _service_with(
        {"translation": "दाज्यू, यैं रोकि दियो।", "detected_language": "en", "confidence": 0.8,
         "unclear": False, "landmarks": [], "amounts": []}
    )
    result = _run(service, text="Please stop here.", source_lang="en", target_lang="kfy")
    assert result.provider == "claude"
    assert "Kumaoni" in _messages_text(fake.calls[0])


def test_regional_language_offline_uses_the_fallback_phrase():
    service = TranslationService(Settings(anthropic_api_key="", gemini_api_key="", database_url="sqlite://"))
    result = _run(service, text="Please stop here.", source_lang="en", target_lang="kfy")
    assert result.provider == "offline"
    assert result.translation == "भैया, यहीं रोक दीजिए।"  # Hindi, the closest official language


def test_not_listed_language_uses_the_typed_name():
    service, fake = _service_with(
        {"translation": "…", "detected_language": "en", "confidence": 0.8,
         "unclear": False, "landmarks": [], "amounts": []}
    )
    _run(service, text="Traffic is heavy today", source_lang="en", target_lang="xx", target_name="Lepcha")
    assert "into Lepcha" in _messages_text(fake.calls[0])


def test_regional_speech_is_explained_and_stray_marks_dropped():
    # Chhattisgarhi heard through Hindi speech recognition; the model left an invisible joiner.
    service, fake = _service_with(
        {"translation": "ભાઈ, બિલાસપુર જવું ͏છે.", "detected_language": "hne", "confidence": 0.8,
         "unclear": False, "landmarks": ["બિલાસપુર"], "amounts": []}
    )
    result = _run(service, text="हलो भइया, बिलासपुर जाना हे", source_lang="hne", target_lang="gu")
    assert result.translation == "ભાઈ, બિલાસપુર જવું છે."
    prompt = fake.calls[0]["messages"][0]["content"]
    prompt = prompt if isinstance(prompt, str) else json.dumps(prompt, ensure_ascii=False)
    assert "Hindi recognizer" in prompt and "Chhattisgarhi" in prompt


def _chat_reply(text: str) -> dict:
    payload = {"translation": text, "detected_language": "kn", "confidence": 0.9, "unclear": False,
               "landmarks": [], "amounts": [], "suggested_replies": []}
    return {"choices": [{"message": {"content": json.dumps(payload)}}]}


def test_grok_key_picks_url_and_model():
    xai = Settings(grok_api_key="xai-abc", database_url="sqlite://")
    assert xai.grok_chat_url == "https://api.x.ai/v1" and xai.grok_chat_model.startswith("grok")
    assert xai.translation_provider == "grok"
    groq = Settings(grok_api_key="gsk_abc", database_url="sqlite://")
    assert groq.grok_chat_url == "https://api.groq.com/openai/v1"
    assert groq.translation_provider == "groq"


def test_xai_grok_goes_before_gemini(monkeypatch):
    import httpx

    seen = []

    async def fake_post(self, url, **kwargs):
        seen.append(url)
        return httpx.Response(200, json=_chat_reply("बहुत ज़्यादा हो गया"), request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    service = TranslationService(Settings(grok_api_key="xai-abc", gemini_api_key="g-key", database_url="sqlite://"))
    result = _run(service, text="ತುಂಬಾ ಜಾಸ್ತಿ ಆಯ್ತು", source_lang="kn", target_lang="hi", speaker="driver")
    assert result.provider == "grok" and result.translation == "बहुत ज़्यादा हो गया"
    assert seen == ["https://api.x.ai/v1/chat/completions"]


def test_groq_is_backup_when_gemini_is_over_its_limit(monkeypatch):
    import httpx

    seen = []

    async def fake_post(self, url, **kwargs):
        seen.append(url)
        request = httpx.Request("POST", url)
        if "googleapis" in url:
            return httpx.Response(429, json={"error": {"code": 429}}, request=request)
        return httpx.Response(200, json=_chat_reply("बहुत ज़्यादा हो गया"), request=request)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    service = TranslationService(Settings(grok_api_key="gsk_abc", gemini_api_key="g-key", database_url="sqlite://"))
    result = _run(service, text="ತುಂಬಾ ಜಾಸ್ತಿ ಆಯ್ತು", source_lang="kn", target_lang="hi", speaker="driver")
    assert result.provider == "grok" and result.translation == "बहुत ज़्यादा हो गया"
    assert "googleapis" in seen[0] and seen[-1] == "https://api.groq.com/openai/v1/chat/completions"
