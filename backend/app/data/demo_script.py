"""Scripted demo ride: Hindi-speaking passenger, Kannada-speaking driver, Bengaluru.

Every line carries its pre-written translation so the demo runs end to end
without an API key or a microphone. It also exercises the edge cases: both
people talking at once, an unclear line (horn noise), a fare amount that needs
confirming and the "Stop here" quick phrase that ends the ride.
"""

from typing import Final, TypedDict


class DemoLine(TypedDict, total=False):
    speaker: str  # "passenger" | "driver"
    lang: str
    text: str
    translation: str
    kind: str  # "destination" | "speech" | "unclear" | "quick_phrase"
    phrase_key: str
    amount: int
    pause_ms: int
    overlapping: bool  # both spoke at once; the clearer voice is kept


DEMO_RIDE: Final[dict] = {
    "city": "Bengaluru",
    "passenger_lang": "hi",
    "driver_lang": "kn",
    "destination": "Forum Mall, Koramangala",
    "lines": [
        DemoLine(
            speaker="passenger",
            lang="hi",
            kind="destination",
            text="मुझे कोरमंगला फोरम मॉल के पास जाना है।",
            translation="ಅಣ್ಣ, ಕೋರಮಂಗಲ ಫೋರಂ ಮಾಲ್ ಹತ್ತಿರ ಹೋಗಿ.",
            pause_ms=1200,
        ),
        DemoLine(
            speaker="driver",
            lang="kn",
            kind="speech",
            text="ಸರಿ, ಮೀಟರ್ ಹಾಕ್ತೀನಿ. ಹೊಸೂರು ರೋಡ್ ಮೂಲಕ ಹೋಗೋಣ್ವಾ?",
            translation="ठीक है, मीटर चालू करता हूँ। होसूर रोड से चलें?",
            pause_ms=1500,
        ),
        DemoLine(
            speaker="passenger",
            lang="hi",
            kind="speech",
            text="हाँ, ठीक है। थोड़ा जल्दी चलिए, प्लीज़।",
            translation="ಹೌದು, ಸರಿ. ಸ್ವಲ್ಪ ಬೇಗ ಹೋಗಿ, ದಯವಿಟ್ಟು.",
            pause_ms=1500,
        ),
        DemoLine(
            speaker="driver",
            lang="kn",
            kind="speech",
            text="ಮುಂದೆ ತುಂಬಾ ಟ್ರಾಫಿಕ್ ಇದೆ. ಸೋನಿ ಸಿಗ್ನಲ್ ಹತ್ತಿರ ಇಳಿತೀರಾ?",
            translation="आगे बहुत ट्रैफिक है। सोनी सिग्नल के पास उतरेंगे?",
            pause_ms=1500,
        ),
        DemoLine(
            speaker="passenger",
            lang="hi",
            kind="speech",
            text="नहीं, मॉल के गेट तक चलिए।",
            translation="ಇಲ್ಲ, ಮಾಲ್ ಗೇಟ್ ವರೆಗೂ ಹೋಗಿ.",
            pause_ms=1500,
        ),
        # The driver answers while the passenger is still talking.
        DemoLine(
            speaker="driver",
            lang="kn",
            kind="speech",
            text="ಸರಿ ಸರಿ, ಗೇಟ್ ಹತ್ತಿರ ಬಿಡ್ತೀನಿ.",
            translation="ठीक है, गेट के पास छोड़ दूँगा।",
            overlapping=True,
            pause_ms=900,
        ),
        DemoLine(speaker="driver", lang="kn", kind="unclear", text="", translation="", pause_ms=1500),
        DemoLine(
            speaker="driver",
            lang="kn",
            kind="speech",
            text="ಸರಿ. ₹250 ಆಯ್ತು.",
            translation="ठीक है। ₹250 हुए।",
            amount=250,
            pause_ms=1500,
        ),
        DemoLine(speaker="passenger", lang="hi", kind="quick_phrase", phrase_key="stop_here", pause_ms=1200),
    ],
}

# Two to three local phrases shown after the demo ride so passengers slowly
# need the app less (see Round 1, activity 3).
LEARNED_PHRASES_KEYS: Final = ("stop_here", "how_much", "go_slowly")
