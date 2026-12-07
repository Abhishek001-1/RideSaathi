"""The setup guide's cute voice: lines spoken by a neural voice (edge-tts), as MP3.

Phones only have adult voices, so the guide gets its voice here instead. Ana (English) is a
child's voice; the Indian-language voices are young women's voices, raised in pitch and a
little quicker to sound like the mascot. Needs internet. Without it (or without edge-tts
installed), the request fails and the app falls back to the phone's own voice.
"""

from collections import OrderedDict
from dataclasses import dataclass


@dataclass(frozen=True)
class Voice:
    name: str
    pitch: str = "+0Hz"
    rate: str = "+0%"


# Every language the guide speaks, except Punjabi: there is no Punjabi neural voice, so the
# phone speaks it.
_YOUNG = {"pitch": "+45Hz", "rate": "+6%"}
VOICES: dict[str, Voice] = {
    "en": Voice("en-US-AnaNeural"),
    "hi": Voice("hi-IN-SwaraNeural", **_YOUNG),
    "kn": Voice("kn-IN-SapnaNeural", **_YOUNG),
    "ta": Voice("ta-IN-PallaviNeural", **_YOUNG),
    "te": Voice("te-IN-ShrutiNeural", **_YOUNG),
    "bn": Voice("bn-IN-TanishaaNeural", **_YOUNG),
    "mr": Voice("mr-IN-AarohiNeural", **_YOUNG),
    "gu": Voice("gu-IN-DhwaniNeural", **_YOUNG),
    "ml": Voice("ml-IN-SobhanaNeural", **_YOUNG),
    "ur": Voice("ur-IN-GulNeural", **_YOUNG),
}

MAX_CHARS = 400
_CACHE_SIZE = 300
# The same lines come up for every passenger: keep the recent ones.
_cache: "OrderedDict[tuple[str, str], bytes]" = OrderedDict()


class VoiceUnavailable(Exception):
    """No voice for this language, or the speech service couldn't be reached."""


async def _synthesize(text: str, voice: Voice) -> bytes:
    try:
        import edge_tts
    except ImportError as exc:  # optional dependency
        raise VoiceUnavailable("edge-tts is not installed") from exc
    audio = bytearray()
    try:
        async for chunk in edge_tts.Communicate(text, voice.name, rate=voice.rate, pitch=voice.pitch).stream():
            if chunk.get("type") == "audio":
                audio.extend(chunk["data"])
    except Exception as exc:  # network errors, service refusals
        raise VoiceUnavailable(str(exc)) from exc
    if not audio:
        raise VoiceUnavailable("no audio returned")
    return bytes(audio)


async def speak(text: str, lang: str) -> bytes:
    """MP3 of `text` in the guide's voice for `lang`."""
    voice = VOICES.get(lang)
    if voice is None:
        raise VoiceUnavailable(f"no guide voice for {lang}")
    key = (lang, text)
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    audio = await _synthesize(text, voice)
    _cache[key] = audio
    while len(_cache) > _CACHE_SIZE:
        _cache.popitem(last=False)
    return audio
