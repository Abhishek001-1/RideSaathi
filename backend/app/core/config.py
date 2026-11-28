"""Application settings, loaded from environment variables.

Every setting has a safe default so the app boots with no `.env` file and no
secret keys. Features that need a key report "key not set" instead of failing.
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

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

    # --- Server-side speech-to-text (optional) ------------------------------
    # Any Whisper-compatible `/audio/transcriptions` endpoint.
    stt_api_url: str = "https://api.openai.com/v1/audio/transcriptions"
    stt_api_key: str = ""
    stt_model: str = "whisper-1"
    stt_max_upload_bytes: int = 10 * 1024 * 1024

    # --- Translation quality thresholds ---------------------------------------
    low_confidence_threshold: float = Field(default=0.6, ge=0.0, le=1.0)
    unclear_stt_threshold: float = Field(default=0.45, ge=0.0, le=1.0)

    max_text_length: int = 1000

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def llm_enabled(self) -> bool:
        return bool(self.anthropic_api_key.strip())

    @property
    def stt_enabled(self) -> bool:
        return bool(self.stt_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
