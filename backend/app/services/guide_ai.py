"""Understanding what the passenger says to Ana during voice setup.

The app understands simple answers itself (a language name, yes/no, a number). Anything else
comes here: free speech ("I'm Nidhi and my number is 98…"), corrections ("no, Nidhi with an i"),
and answers that don't fit the question ("what's the weather"), for which Ana says so directly.

Grok/Groq is asked first (the faster); Gemini too when it fails or is slow, and the first good
answer wins: live conversation needs speed more than one particular model. There is a short time
limit; when no model answers in time, the app falls back to its own understanding.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from dataclasses import dataclass, field

import httpx

from app.core.config import Settings
from app.data.languages import LANGUAGES, OTHER

logger = logging.getLogger(__name__)

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

ASKS = ("passengerLang", "driverLang", "driverGuess", "field", "confirm", "next")
FIELDS = ("name", "phone", "contactName", "contactPhone", "safeWord")
INTENTS = ("answer", "yes", "no", "command", "offtopic", "unclear")
COMMANDS = ("next", "back", "repeat", "skip", "start_ride")
# The schemas say "none" for no command: Gemini refuses an empty enum value.
_SCHEMA_COMMANDS = ["none", *COMMANDS]
_LANG_CODES = [code for code in LANGUAGES if code != OTHER]

# What each question is after, in words the model can follow.
_ASK_MEANING = {
    "passengerLang": "the language the passenger speaks",
    "driverLang": "the language the driver speaks",
    "driverGuess": "a yes/no: is Ana's guess of the driver's language right (or another language)",
    "confirm": "a yes/no: did Ana hear the {field} right (or the corrected {field})",
    "next": "a yes/no: ready to go on to the next page",
    "field": "the {field}",
}
_FIELD_WORDS = {
    "name": "passenger's name",
    "phone": "passenger's mobile number",
    "contactName": "name of the trusted contact to alert in an emergency",
    "contactPhone": "trusted contact's mobile number",
    "safeWord": "safe word (a phrase of two or more words that quietly raises an alert)",
}

SYSTEM_PROMPT = f"""You understand what a passenger says to Ana, the friendly voice companion that sets up the
RideSaathi app (a translator between Indian passengers and drivers) by voice.

You get the question Ana just asked and what the passenger said, as written by speech recognition:
it may be in any Indian language or English, mixed, and have recognition mistakes. Return JSON.

- intent: "answer" when they gave what was asked (or any of the fields below); "yes"/"no" for a yes/no
  question; "command" for next/back/repeat/skip/start ride; "offtopic" when it has nothing to do with
  the question; "unclear" when it might be an answer but you can't tell what.
- Fill every field the passenger actually said, even ones not asked for ("I'm Nidhi, my number is
  98765 43210" fills name and phone). Leave the others "". Never guess or invent a value.
- name / contact_name: just the name, as said (drop "my name is", "मेरा नाम", "I'm"), in the script
  it was said in, with English names capitalised.
- phone / contact_phone: digits only. Turn spoken numbers in any language into digits ("double five"
  is 55, "नौ आठ" is 98). Keep it to the 10-digit mobile number (drop a +91 or 0 in front).
- safe_word: only when the safe word is asked for or being corrected: the phrase, in lower case.
- passenger_lang / driver_lang: one of {", ".join(_LANG_CODES)}; only when a language is named
  for that person.
- A "no" that comes with the right value ("no, it's Nidhi") is intent "answer" with that field.
- command: one of next, back, repeat, skip, start_ride when intent is "command", else "none".
- reply: only for "offtopic" or "unclear": one short, warm sentence (at most 18 words) in the reply
  language, saying plainly that this isn't what Ana needs and asking again for what she asked.
  Otherwise ""."""

# One flat object: every key required, so both Gemini's schema subset and OpenAI strict mode take it.
_KEYS = ("intent", "command", "name", "phone", "contact_name", "contact_phone", "safe_word", "passenger_lang", "driver_lang", "reply")
GEMINI_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "intent": {"type": "STRING", "enum": list(INTENTS)},
        "command": {"type": "STRING", "enum": _SCHEMA_COMMANDS},
        **{k: {"type": "STRING"} for k in _KEYS if k not in ("intent", "command")},
    },
    "required": list(_KEYS),
}
OPENAI_SCHEMA = {
    "type": "object",
    "properties": {
        "intent": {"type": "string", "enum": list(INTENTS)},
        "command": {"type": "string", "enum": _SCHEMA_COMMANDS},
        **{k: {"type": "string"} for k in _KEYS if k not in ("intent", "command")},
    },
    "required": list(_KEYS),
    "additionalProperties": False,
}


@dataclass
class Understanding:
    intent: str
    command: str = ""
    values: dict[str, str] = field(default_factory=dict)  # app field name -> value
    reply: str = ""
    provider: str = ""


class GuideAIUnavailable(Exception):
    """No AI key is set, or no model answered in time."""


def _user_message(text: str, ask: str, field_name: str | None, question: str, lang: str) -> str:
    meaning = _ASK_MEANING[ask].format(field=_FIELD_WORDS.get(field_name or "", "answer"))
    reply_lang = LANGUAGES[lang].name if lang in LANGUAGES else "English"
    return (
        f"Ana asked: {question.strip() or '(nothing yet)'}\n"
        f"She is waiting for: {meaning}\n"
        f"Reply language: {reply_lang}\n"
        f"Passenger said: {text.strip()}"
    )


_APP_FIELDS = {
    "name": "name",
    "phone": "phone",
    "contact_name": "contactName",
    "contact_phone": "contactPhone",
    "safe_word": "safeWord",
    "passenger_lang": "passengerLang",
    "driver_lang": "driverLang",
}


def parse(data: object, provider: str) -> Understanding | None:
    """The model's JSON, checked: unknown intents and language codes are dropped, numbers cleaned."""
    if not isinstance(data, dict):
        return None
    intent = str(data.get("intent", ""))
    if intent not in INTENTS:
        return None
    command = str(data.get("command", "")) if intent == "command" else ""
    if intent == "command" and command not in COMMANDS:
        return None
    values: dict[str, str] = {}
    for key, app_name in _APP_FIELDS.items():
        value = str(data.get(key) or "").strip()
        if not value:
            continue
        if key in ("phone", "contact_phone"):
            value = re.sub(r"\D", "", value)
            if len(value) == 12 and value.startswith("91"):
                value = value[2:]
            if len(value) == 11 and value.startswith("0"):
                value = value[1:]
            if not value:
                continue
        if key in ("passenger_lang", "driver_lang") and value not in _LANG_CODES:
            continue
        values[app_name] = value[:80]
    reply = str(data.get("reply") or "").strip()[:200] if intent in ("offtopic", "unclear") else ""
    return Understanding(intent=intent, command=command, values=values, reply=reply, provider=provider)


async def _gemini(client: httpx.AsyncClient, settings: Settings, message: str) -> Understanding | None:
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": message}]}],
        "generationConfig": {
            "temperature": 0,
            "responseMimeType": "application/json",
            "responseSchema": GEMINI_SCHEMA,
            # As little thinking as the model allows: a quick reading of one sentence, and speed
            # is everything here.
            "thinkingConfig": {"thinkingLevel": "minimal"},
        },
    }
    url = GEMINI_URL.format(model=settings.gemini_model)
    headers = {"x-goog-api-key": settings.gemini_api_key.strip()}
    response = await client.post(url, headers=headers, json=body)
    if response.status_code == 400:
        # An older model that has no thinking levels: ask again without.
        body["generationConfig"].pop("thinkingConfig")
        response = await client.post(url, headers=headers, json=body)
    if response.status_code >= 400:
        logger.warning("Guide AI: Gemini status=%s", response.status_code)
        return None
    try:
        parts = response.json()["candidates"][0]["content"]["parts"]
        return parse(json.loads("".join(p.get("text", "") for p in parts)), "gemini")
    except (KeyError, IndexError, TypeError, ValueError):
        logger.warning("Guide AI: Gemini returned unreadable output")
        return None


async def _grok(client: httpx.AsyncClient, settings: Settings, message: str) -> Understanding | None:
    body: dict = {
        "model": settings.guide_ai_grok_model,
        "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": message}],
        "temperature": 0,
        "response_format": {"type": "json_schema", "json_schema": {"name": "understanding", "schema": OPENAI_SCHEMA, "strict": True}},
    }
    if settings.grok_is_groq:
        body["reasoning_effort"] = "low"
    response = await client.post(
        f"{settings.grok_chat_url}/chat/completions",
        headers={"Authorization": f"Bearer {settings.grok_api_key.strip()}"},
        json=body,
    )
    if response.status_code >= 400:
        logger.warning("Guide AI: %s status=%s", "Groq" if settings.grok_is_groq else "Grok", response.status_code)
        return None
    try:
        return parse(json.loads(response.json()["choices"][0]["message"]["content"]), "groq" if settings.grok_is_groq else "grok")
    except (KeyError, IndexError, TypeError, ValueError):
        logger.warning("Guide AI: Grok returned unreadable output")
        return None


async def understand(text: str, ask: str, field_name: str | None, question: str, lang: str, settings: Settings) -> Understanding:
    """What the passenger meant. Raises GuideAIUnavailable when no model can say in time."""
    # Grok/Groq first (the faster), Gemini as the backup.
    calls = [c for c, on in ((_grok, settings.grok_enabled), (_gemini, settings.gemini_enabled)) if on]
    if not calls:
        raise GuideAIUnavailable("no AI key is set")
    message = _user_message(text, ask, field_name, question, lang)
    timeout = settings.guide_ai_timeout_seconds
    async with httpx.AsyncClient(timeout=timeout) as client:

        async def attempt(call) -> Understanding | None:
            try:
                return await call(client, settings, message)
            except httpx.HTTPError as exc:
                logger.warning("Guide AI: %s unreachable: %s", call.__name__, type(exc).__name__)
                return None

        waiting = list(calls)
        pending = {asyncio.create_task(attempt(waiting.pop(0)))}
        try:
            async with asyncio.timeout(timeout):
                while pending:
                    # Until the backup is asked, wait only so long for the first.
                    patience = settings.guide_ai_backup_after_seconds if waiting else None
                    done, pending = await asyncio.wait(pending, timeout=patience, return_when=asyncio.FIRST_COMPLETED)
                    for task in done:
                        result = task.result()
                        if result is not None:
                            return result
                    if waiting:  # the first failed, or is slow: ask the backup too
                        pending.add(asyncio.create_task(attempt(waiting.pop(0))))
        except TimeoutError:
            logger.warning("Guide AI: no answer within %.1fs", timeout)
        finally:
            for task in pending:
                task.cancel()
    raise GuideAIUnavailable("no model answered")
