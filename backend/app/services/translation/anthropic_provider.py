"""Claude-backed translator for free-form, code-mixed ride conversation."""

from __future__ import annotations

import json
import logging

import anthropic

from app.core.config import Settings
from app.data.languages import LANGUAGES, OTHER
from app.services.translation.base import ReplySuggestion, TranslationRequest, TranslationResult

logger = logging.getLogger(__name__)

# Kept byte-stable so it can be prompt-cached across requests.
SYSTEM_PROMPT = """You are RideSaathi, a live interpreter inside an auto-rickshaw or cab in India.
A passenger and a driver who do not share a language are talking. You translate one finished sentence at a time.

Rules:
- Translate the meaning naturally, as a local person would say it in the target language and script.
- Keep it short: under 12 words where possible. Be polite.
- When the passenger speaks to the driver, address the driver with the local polite form of address for the target language (for example "anna" in Kannada or Tamil, "bhaiya" in Hindi, "dada" in Bengali or Marathi, "chetta" in Malayalam, "bhai" in Gujarati, Odia or Urdu, "paaji" in Punjabi, "dai" in Nepali, "bhava" in Konkani, "ada" in Sindhi or Bodo, "ibungo" in Manipuri), written in the target script.
- Keep place names, landmarks, road names, shop names, numbers and money amounts exactly as spoken. Never replace a landmark with a different place. Write amounts with digits and the ₹ sign (for example ₹250).
- Speech is often code-mixed (Hindi + English, Kannada + English, ...). Treat a code-mixed sentence as the speaker's main language.
- If the sentence is garbled, cut off, or you cannot tell what was meant, do not guess: set "unclear" to true and leave "translation" empty.
- "confidence" is your honest estimate from 0 to 1 that the translation is correct and complete.
- "detected_language" is the ISO 639 code of the language actually spoken (one of: hi, en, kn, ta, te, bn, mr, gu, ml, pa, or, ur, as, ne, kok, mai, sa, sd, ks, doi, brx, mni, sat, bho, raj, bgc, hne, mag, awa, bns, gbm, kfy, tcy, kfa, kha, grt, lus, trp, bhb, gon, hoc, unr, kru, or xx for any other language).
- List every landmark you kept in "landmarks" and every money amount (as a number of rupees) in "amounts".
- "suggested_replies": only when the request asks for replies, give up to 3 short replies the passenger would most likely say back to the driver, most likely first, and different from each other (for example agree, decline, or ask something useful). Each has "passenger_text" in the passenger's language and script, and "driver_text", the same reply translated for the driver following the rules above (polite form of address, places and amounts exactly as in "passenger_text"). Otherwise, or when "unclear" is true, return an empty list.
Return only the JSON object."""

OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {
        "translation": {"type": "string"},
        "detected_language": {"type": "string", "enum": ["hi", "en", "kn", "ta", "te", "bn", "mr", "gu", "ml", "pa", "or", "ur", "as", "ne", "kok", "mai", "sa", "sd", "ks", "doi", "brx", "mni", "sat", "bho", "raj", "bgc", "hne", "mag", "awa", "bns", "gbm", "kfy", "tcy", "kfa", "kha", "grt", "lus", "trp", "bhb", "gon", "hoc", "unr", "kru", "xx"]},
        "confidence": {"type": "number"},
        "unclear": {"type": "boolean"},
        "landmarks": {"type": "array", "items": {"type": "string"}},
        "amounts": {"type": "array", "items": {"type": "number"}},
        # No maxItems: structured outputs don't support array-length limits, so the
        # prompt asks for up to 3 and the replies service caps the list.
        "suggested_replies": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "passenger_text": {"type": "string"},
                    "driver_text": {"type": "string"},
                },
                "required": ["passenger_text", "driver_text"],
                "additionalProperties": False,
            },
        },
    },
    "required": [
        "translation",
        "detected_language",
        "confidence",
        "unclear",
        "landmarks",
        "amounts",
        "suggested_replies",
    ],
    "additionalProperties": False,
}


def _language(code: str, typed_name: str) -> tuple[str, str]:
    """(name, script) for the prompt. A "not listed" language uses the name the passenger typed."""
    lang = LANGUAGES[code]
    if code == OTHER:
        return (typed_name or "the speaker's own language"), "the script its speakers normally use"
    if lang.fallback:  # Regional language: say which script, since the model may not know.
        return lang.name, f"{lang.native}, in the script its speakers normally use"
    return lang.name, f"{lang.native} script"


def _build_user_message(request: TranslationRequest) -> str:
    src_name, _ = _language(request.source_lang, request.source_name)
    tgt_name, tgt_script = _language(request.target_lang, request.target_name)
    listener = "driver" if request.speaker == "passenger" else "passenger"
    lines = []
    if request.history:
        lines.append("Recent conversation (for context only, do not translate):")
        lines.extend(f"- {who}: {said}" for who, said in request.history)
        lines.append("")
    purpose = {
        "destination": (
            "The passenger is usually telling the driver where to go: if so, phrase it as a polite request to go there. "
            "If the sentence is not about a destination, just translate it as said. That is not a reason to mark it unclear."
        ),
        "phrase": "This is a short ride phrase.",
        "conversation": "This is one sentence of the ongoing conversation.",
    }[request.context]
    lines += [purpose, f"Speaker: {request.speaker} (expected language: {src_name})."]
    src = LANGUAGES[request.source_lang]
    if src.fallback and src.code != OTHER:
        official = LANGUAGES[src.fallback].name
        lines.append(
            f"{src_name} has no speech recognizer of its own, so a spoken sentence was written down by a {official} "
            f"recognizer: expect {src_name} words spelled as they sounded, or replaced by similar-sounding {official} "
            f"words, and place names slightly misheard (fix an obvious mishearing of a well-known place). "
            f"Work out what the speaker meant in {src_name} and translate that meaning."
        )
    lines += [
        f"Use real {tgt_name} words: never just rewrite the {src_name} words in the {tgt_name} script.",
        f"Translate for the {listener} into {tgt_name} ({tgt_script}).",
        (
            f"Also suggest replies the passenger could say back: passenger_text in {tgt_name}, "
            f"driver_text in {src_name}."
            if request.suggest_replies
            else "Do not suggest replies: return an empty suggested_replies list."
        ),
        "",
        "Sentence:",
        request.text,
    ]
    return "\n".join(lines)


def parse_suggestions(raw: object) -> list[ReplySuggestion]:
    """Shared by the Claude and Gemini providers; the replies service filters further."""
    if not isinstance(raw, list):
        return []
    return [
        ReplySuggestion(str(item.get("passenger_text", "")).strip(), str(item.get("driver_text", "")).strip())
        for item in raw
        if isinstance(item, dict)
    ]


class AnthropicProvider:
    name = "claude"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: anthropic.AsyncAnthropic | None = None
        if settings.llm_enabled:
            self._client = anthropic.AsyncAnthropic(
                api_key=settings.anthropic_api_key,
                timeout=settings.translation_timeout_seconds,
                max_retries=1,
            )

    @property
    def available(self) -> bool:
        return self._client is not None

    async def translate(self, request: TranslationRequest) -> TranslationResult | None:
        if self._client is None:
            return None
        try:
            response = await self._client.beta.messages.create(
                model=self._settings.anthropic_model,
                max_tokens=4096,
                system=[{"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}],
                messages=[{"role": "user", "content": _build_user_message(request)}],
                output_config={
                    "effort": self._settings.anthropic_effort,
                    "format": {"type": "json_schema", "schema": OUTPUT_SCHEMA},
                },
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.AuthenticationError:
            logger.error("Claude rejected the API key")
            return self._failure(request, "Translation key is invalid.")
        except anthropic.RateLimitError:
            logger.warning("Claude rate limit hit")
            return self._failure(request, "Translation is busy. Try again in a moment.")
        except anthropic.APIStatusError as exc:
            logger.warning("Claude API error status=%s request_id=%s", exc.status_code, exc.request_id)
            return self._failure(request, "Translation service error.")
        except anthropic.APIConnectionError:
            logger.warning("Claude unreachable")
            return self._failure(request, "No connection to translation service.")

        if response.stop_reason == "refusal":
            return self._failure(request, "This sentence could not be translated.")

        text = next((b.text for b in response.content if b.type == "text"), "")
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            logger.warning("Claude returned non-JSON output request_id=%s", response._request_id)
            return self._failure(request, "Translation could not be read.")

        unclear = bool(data.get("unclear")) or not str(data.get("translation", "")).strip()
        return TranslationResult(
            translation=None if unclear else data["translation"].strip(),
            source_lang=request.source_lang,
            target_lang=request.target_lang,
            provider=self.name,
            confidence=max(0.0, min(1.0, float(data.get("confidence", 0.0)))),
            detected_lang=data.get("detected_language"),
            unclear=unclear,
            landmarks=[str(x) for x in data.get("landmarks", [])],
            amounts=[float(x) for x in data.get("amounts", [])],
            suggestions=[] if unclear else parse_suggestions(data.get("suggested_replies")),
        )

    def _failure(self, request: TranslationRequest, notice: str) -> TranslationResult:
        return TranslationResult(
            translation=None,
            source_lang=request.source_lang,
            target_lang=request.target_lang,
            provider=self.name,
            confidence=0.0,
            notice=notice,
        )
