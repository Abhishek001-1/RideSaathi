from app.services import replies
from app.services.translation.base import ReplySuggestion


def test_reply_with_changed_amount_is_dropped_and_list_is_capped():
    out = replies.clean(
        [
            ReplySuggestion("₹200 चलेगा?", "₹250 ಆಗುತ್ತಾ?"),  # number changed: dropped
            ReplySuggestion("ठीक है", "ಸರಿ ಅಣ್ಣ"),
            ReplySuggestion("ठीक है", "ಸರಿ"),  # duplicate: dropped
            ReplySuggestion("₹200 चलेगा?", "ಅಣ್ಣ, ₹200 ಆಗುತ್ತಾ?"),
            ReplySuggestion("कितनी देर?", "ಎಷ್ಟು ಹೊತ್ತು?"),
            ReplySuggestion("धन्यवाद", "ಧನ್ಯವಾದ"),  # fourth valid: over the cap
        ]
    )
    assert [r["passenger_text"] for r in out] == ["ठीक है", "₹200 चलेगा?", "कितनी देर?"]


def test_fallback_depends_on_what_the_driver_said():
    fare = replies.fallback("ಇನ್ನೂರ ಐವತ್ತು ಆಗುತ್ತೆ", "₹250 होगा", [250.0], "hi", "kn")
    assert [r["key"] for r in fare] == ["yes_ok", "too_much", "repeat"]
    question = replies.fallback("ಎಲ್ಲಿ ಇಳೀತೀರಾ", "कहाँ उतरेंगे", [], "hi", "kn")
    assert [r["key"] for r in question] == ["yes_ok", "no", "repeat"]
    statement = replies.fallback("ಟ್ರಾಫಿಕ್ ಇದೆ", "ट्रैफिक है", [], "hi", "kn")
    assert [r["key"] for r in statement] == ["yes_ok", "repeat"]
    assert statement[0]["driver_text"] == "ಹೌದು ಅಣ್ಣ, ಸರಿ."


def test_no_suggestions_without_a_translation():
    assert replies.for_driver_message(
        original="...", translation=None, amounts=[], passenger_lang="hi", driver_lang="kn", proposed=[]
    ) == []
