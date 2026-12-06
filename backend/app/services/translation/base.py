"""Translation provider contract."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal, Protocol

TranslationContext = Literal["destination", "conversation", "phrase"]
Speaker = Literal["passenger", "driver"]


@dataclass(frozen=True)
class TranslationRequest:
    text: str
    source_lang: str
    target_lang: str
    context: TranslationContext = "conversation"
    speaker: Speaker = "passenger"
    # Recent turns (oldest first) so pronouns and short replies translate well.
    history: tuple[tuple[str, str], ...] = ()
    # Ask the model for replies the passenger could say back (driver sentences only).
    suggest_replies: bool = False
    # Typed language names, used when a language is "xx" (not listed).
    source_name: str = ""
    target_name: str = ""


@dataclass(frozen=True)
class ReplySuggestion:
    """A reply in the passenger's language and, ready to speak, in the driver's."""

    passenger_text: str
    driver_text: str


@dataclass
class TranslationResult:
    translation: str | None
    source_lang: str
    target_lang: str
    provider: str
    confidence: float
    detected_lang: str | None = None
    unclear: bool = False
    landmarks: list[str] = field(default_factory=list)
    amounts: list[float] = field(default_factory=list)
    notice: str | None = None
    suggestions: list[ReplySuggestion] = field(default_factory=list)


class TranslationProvider(Protocol):
    name: str

    @property
    def available(self) -> bool: ...

    async def translate(self, request: TranslationRequest) -> TranslationResult | None:
        """Return a result, or None when this provider cannot handle the request."""
        ...
