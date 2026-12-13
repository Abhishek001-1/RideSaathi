"""Application settings, loaded from environment variables.

Every setting has a safe default so the app boots with no `.env` file and no
secret keys. Features that need a key report "key not set" instead of failing.
"""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


def _key_set(value: str) -> bool:
    """True for a real key; empty values and `.env.example` placeholders count as unset."""
    v = value.strip()
    return bool(v) and not v.lower().startswith("your-")


class Settings(BaseSettings):
    # The project-root .env (next to docker-compose.yml), then one in the working
    # directory, so `uvicorn` run from backend/ still picks up the keys.
    model_config = SettingsConfigDict(
        env_file=(Path(__file__).resolve().parents[3] / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "RideSaathi"
    environment: str = "development"
    log_level: str = "INFO"

    # Comma-separated list of allowed origins for CORS.
    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    database_url: str = "sqlite:///./data/ridesaathi.db"

    # --- Translation (Claude) -------------------------------------------------
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5-5"
    anthropic_effort: str = "low"
    translation_timeout_seconds: float = 20.0

    # --- Translation (Grok / Groq, OpenAI-compatible) ------------------------
    # An xAI key (xai-...) uses Grok; a Groq key (gsk_...) uses Groq. URL and model
    # are picked from the key when left empty.
    grok_api_key: str = ""
    grok_api_url: str = ""
    grok_model: str = ""

    # --- Translation (Gemini, used when no Claude or Grok key is set) ---------
    gemini_api_key: str = ""
    # "-latest" aliases track Google's current models. Lite is fast and less
    # often overloaded. Fallbacks (comma-separated) are tried in order when a
    # model is busy, slow or over its free quota.
    gemini_model: str = "gemini-flash-lite-latest"
    gemini_fallback_model: str = "gemini-flash-lite-latest,gemini-flash-latest,gemini-3.5-flash-lite"

    # --- Server-side speech-to-text (optional) ------------------------------
    # Any Whisper-compatible `/audio/transcriptions` endpoint.
    stt_api_url: str = "https://api.openai.com/v1/audio/transcriptions"
    stt_api_key: str = ""
    stt_model: str = "whisper-1"
    stt_max_upload_bytes: int = 10 * 1024 * 1024

    # --- The setup guide's cute voice (edge-tts, no key; needs internet) ------
    # Off: the guide uses the phone's own voice.
    cloud_voice: bool = True
    cloud_voice_timeout_seconds: float = 8.0

    # --- Ana understanding free speech during voice setup (Gemini and Grok/Groq, raced) ---
    # Short: past this the app understands the answer itself, so the conversation never stalls.
    guide_ai_timeout_seconds: float = 2.5
    # Grok/Groq goes first (the faster); Gemini is asked too when it fails or hasn't answered
    # in this long. Asking both every time would use up free quotas twice as fast.
    guide_ai_backup_after_seconds: float = 0.9
    # Grok/Groq model for this; empty: the translation one (small models misread who is who).
    guide_ai_model: str = ""

    # --- Translation quality thresholds ---------------------------------------
    low_confidence_threshold: float = Field(default=0.6, ge=0.0, le=1.0)
    unclear_stt_threshold: float = Field(default=0.45, ge=0.0, le=1.0)

    max_text_length: int = 1000

    # --- Safety messages (Twilio, optional) ----------------------------------
    # Without these, SMS/WhatsApp are "simulated" (logged only), so the app
    # still works for a demo.
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    # Twilio number that sends SMS, e.g. +15017122661.
    twilio_sms_from: str = ""
    # WhatsApp sender, e.g. +14155238886 (the Twilio sandbox number).
    twilio_whatsapp_from: str = ""
    # Number that places SOS calls. Defaults to TWILIO_SMS_FROM.
    twilio_voice_from: str = ""
    messaging_timeout_seconds: float = 10.0

    # --- SOS calls and live-location links ------------------------------------
    # Public https address of this app. Used for the live-location link in alerts
    # and so Twilio can report "pressed 1". On Render it is filled in automatically
    # (RENDER_EXTERNAL_URL). Without it, alerts carry a map pin instead of the live
    # map, and an answered call counts as confirmed.
    public_base_url: str = ""
    render_external_url: str = ""
    # How long a call rings before it counts as unanswered.
    call_ring_seconds: int = 30
    # Wait before calling the same contact again.
    call_retry_delay_seconds: float = 60.0
    call_poll_seconds: float = 3.0
    # Give up waiting on one call after this long (rings + message + key press).
    call_max_wait_seconds: float = 180.0
    # Follow each SMS/WhatsApp until Twilio says delivered or failed, for at most this long.
    message_poll_seconds: float = 5.0
    message_max_wait_seconds: float = 120.0

    @property
    def voice_from(self) -> str:
        return (self.twilio_voice_from or self.twilio_sms_from).strip()

    @property
    def voice_enabled(self) -> bool:
        return self.twilio_enabled and bool(self.voice_from)

    @property
    def callback_base_url(self) -> str:
        """Where Twilio can reach this server, or "" when it can't (local runs)."""
        url = (self.public_base_url or self.render_external_url).strip().rstrip("/")
        return url if url.startswith("https://") else ""

    @property
    def twilio_enabled(self) -> bool:
        return _key_set(self.twilio_account_sid) and _key_set(self.twilio_auth_token)

    @property
    def sms_enabled(self) -> bool:
        return self.twilio_enabled and bool(self.twilio_sms_from.strip())

    @property
    def whatsapp_enabled(self) -> bool:
        return self.twilio_enabled and bool(self.twilio_whatsapp_from.strip())

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def llm_enabled(self) -> bool:
        return _key_set(self.anthropic_api_key)

    @property
    def gemini_enabled(self) -> bool:
        return _key_set(self.gemini_api_key)

    @property
    def grok_enabled(self) -> bool:
        return _key_set(self.grok_api_key)

    @property
    def grok_is_groq(self) -> bool:
        return self.grok_api_key.strip().startswith("gsk_") or "groq.com" in self.grok_api_url

    @property
    def grok_chat_url(self) -> str:
        if self.grok_api_url.strip():
            return self.grok_api_url.strip().rstrip("/")
        return "https://api.groq.com/openai/v1" if self.grok_is_groq else "https://api.x.ai/v1"

    @property
    def grok_chat_model(self) -> str:
        if self.grok_model.strip():
            return self.grok_model.strip()
        return "openai/gpt-oss-120b" if self.grok_is_groq else "grok-4-fast-non-reasoning"

    @property
    def guide_ai_grok_model(self) -> str:
        return self.guide_ai_model.strip() or self.grok_chat_model

    @property
    def translation_provider(self) -> str:
        if self.llm_enabled:
            return "claude"
        if self.grok_enabled and not self.grok_is_groq:
            return "grok"
        if self.grok_enabled and not self.gemini_enabled:
            return "groq"
        return "gemini" if self.gemini_enabled else "offline"

    @property
    def stt_enabled(self) -> bool:
        return _key_set(self.stt_api_key)

    @property
    def regional_stt_enabled(self) -> bool:
        """Server speech-to-text for regional languages (Chhattisgarhi…), which browsers can't recognise."""
        return self.gemini_enabled or self.stt_enabled


@lru_cache
def get_settings() -> Settings:
    return Settings()
