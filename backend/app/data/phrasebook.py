"""Curated, offline phrasebook.

These phrases are hand-written in every supported language so the core ride
flow (quick phrases, destination card, navigation turns, "please repeat")
works with no internet and no API key. Driver-facing lines use the polite
local form of address ("anna", "bhaiya", "dada").
"""

from typing import Final

Phrase = dict[str, str]

# Quick-phrase buttons shown on the ride screen, in display order.
QUICK_PHRASE_KEYS: Final = ("stop_here", "go_slowly", "how_much", "wait_5", "why_route", "intro")

PHRASES: Final[dict[str, Phrase]] = {
    "stop_here": {
        "en": "Please stop here.",
        "hi": "भैया, यहीं रोक दीजिए।",
        "kn": "ಅಣ್ಣ, ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ.",
        "ta": "அண்ணா, இங்கே நிறுத்துங்கள்.",
        "te": "అన్నా, ఇక్కడ ఆపండి.",
        "bn": "দাদা, এখানে থামান।",
    },
    "go_slowly": {
        "en": "Please go slowly.",
        "hi": "भैया, धीरे चलाइए।",
        "kn": "ಅಣ್ಣ, ನಿಧಾನವಾಗಿ ಹೋಗಿ.",
        "ta": "அண்ணா, மெதுவாகப் போங்கள்.",
        "te": "అన్నా, నెమ్మదిగా వెళ్ళండి.",
        "bn": "দাদা, আস্তে চালান।",
    },
    "how_much": {
        "en": "How much is the fare?",
        "hi": "भैया, कितना किराया हुआ?",
        "kn": "ಅಣ್ಣ, ಎಷ್ಟು ಆಯ್ತು?",
        "ta": "அண்ணா, எவ்வளவு ஆச்சு?",
        "te": "అన్నా, ఎంత అయ్యింది?",
        "bn": "দাদা, ভাড়া কত হলো?",
    },
    "wait_5": {
        "en": "Please wait 5 minutes.",
        "hi": "भैया, 5 मिनट रुकिए।",
        "kn": "ಅಣ್ಣ, 5 ನಿಮಿಷ ಕಾಯಿರಿ.",
        "ta": "அண்ணா, 5 நிமிடம் காத்திருங்கள்.",
        "te": "అన్నా, 5 నిమిషాలు ఆగండి.",
        "bn": "দাদা, 5 মিনিট অপেক্ষা করুন।",
    },
    "why_route": {
        "en": "Why are we going this way?",
        "hi": "भैया, इस रास्ते से क्यों जा रहे हैं?",
        "kn": "ಅಣ್ಣ, ಈ ದಾರಿಯಲ್ಲಿ ಯಾಕೆ ಹೋಗ್ತಿದ್ದೀರಾ?",
        "ta": "அண்ணா, ஏன் இந்த வழியில் போகிறோம்?",
        "te": "అన్నా, ఈ దారిలో ఎందుకు వెళ్తున్నాం?",
        "bn": "দাদা, এই রাস্তা দিয়ে কেন যাচ্ছি?",
    },
    # First thing to show a new driver: why the passenger is holding a phone up.
    "intro": {
        "en": "Hello! I don't speak your language, so this phone translates for us. Please speak normally, one sentence at a time.",
        "hi": "नमस्ते भैया! मुझे आपकी भाषा नहीं आती, इसलिए यह फ़ोन हमारे लिए अनुवाद करेगा। कृपया आराम से, एक-एक वाक्य बोलिए।",
        "kn": "ನಮಸ್ಕಾರ ಅಣ್ಣ! ನನಗೆ ನಿಮ್ಮ ಭಾಷೆ ಬರುವುದಿಲ್ಲ, ಈ ಫೋನ್ ನಮಗಾಗಿ ಅನುವಾದ ಮಾಡುತ್ತದೆ. ದಯವಿಟ್ಟು ಸಹಜವಾಗಿ, ಒಂದೊಂದೇ ವಾಕ್ಯ ಮಾತನಾಡಿ.",
        "ta": "வணக்கம் அண்ணா! எனக்கு உங்கள் மொழி தெரியாது, இந்த போன் நமக்காக மொழிபெயர்க்கும். தயவுசெய்து இயல்பாக, ஒவ்வொரு வாக்கியமாகப் பேசுங்கள்.",
        "te": "నమస్కారం అన్నా! నాకు మీ భాష రాదు, ఈ ఫోన్ మన కోసం అనువదిస్తుంది. దయచేసి మామూలుగా, ఒక్కో వాక్యం మాట్లాడండి.",
        "bn": "নমস্কার দাদা! আমি আপনার ভাষা জানি না, তাই এই ফোন আমাদের জন্য অনুবাদ করবে। দয়া করে স্বাভাবিকভাবে, একটা একটা বাক্য বলুন।",
    },
    # Short replies offered after the driver speaks (when the AI has none to suggest).
    "yes_ok": {
        "en": "Yes, okay.",
        "hi": "हाँ भैया, ठीक है।",
        "kn": "ಹೌದು ಅಣ್ಣ, ಸರಿ.",
        "ta": "சரி அண்ணா.",
        "te": "సరే అన్నా.",
        "bn": "হ্যাঁ দাদা, ঠিক আছে।",
    },
    "no": {
        "en": "No.",
        "hi": "नहीं भैया।",
        "kn": "ಇಲ್ಲ ಅಣ್ಣ.",
        "ta": "இல்லை அண்ணா.",
        "te": "లేదు అన్నా.",
        "bn": "না দাদা।",
    },
    "too_much": {
        "en": "That's too much. Please make it a little less.",
        "hi": "भैया, यह ज़्यादा है। थोड़ा कम कीजिए।",
        "kn": "ಅಣ್ಣ, ಇದು ಜಾಸ್ತಿ ಆಯ್ತು. ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ.",
        "ta": "அண்ணா, இது அதிகம். கொஞ்சம் குறைத்துக் கொள்ளுங்கள்.",
        "te": "అన్నా, ఇది ఎక్కువ. కొంచెం తగ్గించండి.",
        "bn": "দাদা, এটা বেশি হয়ে গেল। একটু কম করুন।",
    },
    "repeat": {
        "en": "Please say that again.",
        "hi": "भैया, फिर से बोलिए।",
        "kn": "ಅಣ್ಣ, ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ.",
        "ta": "அண்ணா, மீண்டும் சொல்லுங்கள்.",
        "te": "అన్నా, మళ్ళీ చెప్పండి.",
        "bn": "দাদা, আবার বলুন।",
    },
    "turn_left": {
        "en": "Turn left ahead.",
        "hi": "आगे बाएँ मुड़िए।",
        "kn": "ಮುಂದೆ ಎಡಕ್ಕೆ ತಿರುಗಿ.",
        "ta": "முன்னால் இடது பக்கம் திரும்புங்கள்.",
        "te": "ముందు ఎడమవైపు తిరగండి.",
        "bn": "সামনে বাঁ দিকে ঘুরুন।",
    },
    "turn_right": {
        "en": "Turn right ahead.",
        "hi": "आगे दाएँ मुड़िए।",
        "kn": "ಮುಂದೆ ಬಲಕ್ಕೆ ತಿರುಗಿ.",
        "ta": "முன்னால் வலது பக்கம் திரும்புங்கள்.",
        "te": "ముందు కుడివైపు తిరగండి.",
        "bn": "সামনে ডান দিকে ঘুরুন।",
    },
    "go_straight": {
        "en": "Go straight ahead.",
        "hi": "सीधे चलिए।",
        "kn": "ನೇರವಾಗಿ ಹೋಗಿ.",
        "ta": "நேராகப் போங்கள்.",
        "te": "నేరుగా వెళ్ళండి.",
        "bn": "সোজা চলুন।",
    },
    "u_turn": {
        "en": "Take a U-turn ahead.",
        "hi": "आगे यू-टर्न लीजिए।",
        "kn": "ಮುಂದೆ ಯು-ಟರ್ನ್ ತೆಗೆದುಕೊಳ್ಳಿ.",
        "ta": "முன்னால் யு-டர்ன் எடுங்கள்.",
        "te": "ముందు యు-టర్న్ తీసుకోండి.",
        "bn": "সামনে ইউ-টার্ন নিন।",
    },
    "thank_you": {
        "en": "Thank you.",
        "hi": "धन्यवाद, भैया।",
        "kn": "ಧನ್ಯವಾದಗಳು, ಅಣ್ಣ.",
        "ta": "நன்றி, அண்ணா.",
        "te": "ధన్యవాదాలు, అన్నా.",
        "bn": "ধন্যবাদ, দাদা।",
    },
}

# Labels for quick-phrase buttons, shown in the passenger's language.
PHRASE_LABELS: Final[dict[str, Phrase]] = {
    "stop_here": {"en": "Stop here", "hi": "यहीं रोकिए", "kn": "ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ", "ta": "இங்கே நிறுத்து", "te": "ఇక్కడ ఆపండి", "bn": "এখানে থামুন"},
    "go_slowly": {"en": "Go slowly", "hi": "धीरे चलिए", "kn": "ನಿಧಾನವಾಗಿ", "ta": "மெதுவாக", "te": "నెమ్మదిగా", "bn": "আস্তে চলুন"},
    "how_much": {"en": "How much?", "hi": "कितना हुआ?", "kn": "ಎಷ್ಟು?", "ta": "எவ்வளவு?", "te": "ఎంత?", "bn": "কত হলো?"},
    "wait_5": {"en": "Wait 5 minutes", "hi": "5 मिनट रुकिए", "kn": "5 ನಿಮಿಷ ಕಾಯಿರಿ", "ta": "5 நிமிடம் காத்திரு", "te": "5 నిమిషాలు ఆగండి", "bn": "5 মিনিট দাঁড়ান"},
    "intro": {"en": "Introduce me", "hi": "मेरा परिचय दें", "kn": "ನನ್ನ ಪರಿಚಯ", "ta": "என்னை அறிமுகம் செய்", "te": "నా పరిచయం", "bn": "আমার পরিচয় দিন"},
    "why_route": {"en": "Why this way?", "hi": "इस रास्ते से क्यों?", "kn": "ಈ ದಾರಿ ಯಾಕೆ?", "ta": "ஏன் இந்த வழி?", "te": "ఈ దారి ఎందుకు?", "bn": "এই রাস্তা কেন?"},
}

# "Please go near {place}." — the place name is inserted exactly as spoken.
DESTINATION_TEMPLATE: Final[Phrase] = {
    "en": "Please go near {place}.",
    "hi": "भैया, {place} के पास चलिए।",
    "kn": "ಅಣ್ಣ, {place} ಹತ್ತಿರ ಹೋಗಿ.",
    "ta": "அண்ணா, {place} பக்கத்தில் போங்கள்.",
    "te": "అన్నా, {place} దగ్గరికి వెళ్ళండి.",
    "bn": "দাদা, {place}-এর কাছে চলুন।",
}

# "Driver said ₹{amount}. Correct?" — shown to the passenger.
AMOUNT_CONFIRM_TEMPLATE: Final[Phrase] = {
    "en": "Driver said ₹{amount}. Correct?",
    "hi": "ड्राइवर ने ₹{amount} कहा। सही है?",
    "kn": "ಚಾಲಕರು ₹{amount} ಎಂದರು. ಸರಿಯೇ?",
    "ta": "ஓட்டுநர் ₹{amount} என்றார். சரியா?",
    "te": "డ్రైవర్ ₹{amount} అన్నారు. సరేనా?",
    "bn": "চালক ₹{amount} বললেন। ঠিক তো?",
}

# Phrases the passenger may say to end the ride (matched loosely, lowercase).
STOP_TRIGGERS: Final[tuple[str, ...]] = (
    "stop here",
    "drop me here",
    "yahin rok",
    "yahi rok",
    "yahan rok",
    "यहीं रोक",
    "यहाँ रोक",
    "यहां रोक",
    "ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ",
    "இங்கே நிறுத்து",
    "ఇక్కడ ఆపండి",
    "এখানে থামান",
    "এখানে থামুন",
)


def phrase(key: str, lang: str) -> str | None:
    entry = PHRASES.get(key)
    return entry.get(lang) if entry else None
