"""Neural voices (edge-tts), as MP3, for two uses.

- "guide": the setup guide's cute voice. Phones only have adult voices, so the guide gets its
  voice here instead. Ana (English) is a child's voice; the Indian-language voices are young
  women's voices, raised in pitch and a little quicker to sound like the mascot.
- "ride": a plain adult voice for the ride screen, used when the phone or browser has no voice
  of its own for the language (desktop Chrome and many phones have no Gujarati voice, for one).

Needs internet. Without it (or without edge-tts installed), the request fails and the app
falls back to the phone's own voice.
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
    # As in the hello clip (frontend/public/intro-hi.mp3), so the mascot sounds the same throughout.
    "en": Voice("en-US-AnaNeural", rate="+8%"),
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

# Plain voices for the ride screen: (female, male).
RIDE_VOICES: dict[str, tuple[Voice, Voice]] = {
    "en": (Voice("en-IN-NeerjaNeural"), Voice("en-IN-PrabhatNeural")),
    "hi": (Voice("hi-IN-SwaraNeural"), Voice("hi-IN-MadhurNeural")),
    "kn": (Voice("kn-IN-SapnaNeural"), Voice("kn-IN-GaganNeural")),
    "ta": (Voice("ta-IN-PallaviNeural"), Voice("ta-IN-ValluvarNeural")),
    "te": (Voice("te-IN-ShrutiNeural"), Voice("te-IN-MohanNeural")),
    "bn": (Voice("bn-IN-TanishaaNeural"), Voice("bn-IN-BashkarNeural")),
    "mr": (Voice("mr-IN-AarohiNeural"), Voice("mr-IN-ManoharNeural")),
    "gu": (Voice("gu-IN-DhwaniNeural"), Voice("gu-IN-NiranjanNeural")),
    "ml": (Voice("ml-IN-SobhanaNeural"), Voice("ml-IN-MidhunNeural")),
    "ur": (Voice("ur-IN-GulNeural"), Voice("ur-IN-SalmanNeural")),
}

MAX_CHARS = 400
_CACHE_SIZE = 300
# The same lines come up for every passenger: keep the recent ones.
_cache: "OrderedDict[tuple[str, str], bytes]" = OrderedDict()  # (voice name + settings, text)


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


def pick(lang: str, style: str = "guide", gender: str | None = None) -> Voice | None:
    if style == "ride":
        pair = RIDE_VOICES.get(lang)
        if pair is None:
            return None
        return pair[1] if gender == "male" else pair[0]
    return VOICES.get(lang)


async def speak(text: str, lang: str, style: str = "guide", gender: str | None = None) -> bytes:
    """MP3 of `text` in the `style` voice ("guide" or "ride") for `lang`."""
    voice = pick(lang, style, gender)
    if voice is None:
        raise VoiceUnavailable(f"no {style} voice for {lang}")
    key = (f"{voice.name}|{voice.pitch}|{voice.rate}", text)
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    audio = await _synthesize(text, voice)
    _cache[key] = audio
    while len(_cache) > _CACHE_SIZE:
        _cache.popitem(last=False)
    return audio
