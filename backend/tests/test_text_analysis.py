from app.services import text_analysis as ta


def test_detects_scripts():
    assert ta.detect_language("ಸರಿ, ಮೀಟರ್ ಹಾಕ್ತೀನಿ")[0] == "kn"
    assert ta.detect_language("मुझे फोरम मॉल जाना है")[0] == "hi"
    assert ta.detect_language("இங்கே நிறுத்துங்கள்")[0] == "ta"
    assert ta.detect_language("এখানে থামান")[0] == "bn"
    assert ta.detect_language("ఇక్కడ ఆపండి")[0] == "te"


def test_code_mixed_uses_dominant_indic_script():
    assert ta.detect_language("MG Road ಹತ್ತಿರ ಹೋಗಿ")[0] == "kn"


def test_hinglish_vs_english():
    assert ta.detect_language("Bhaiya, MG Road metro ke paas drop karna")[0] == "hi"
    assert ta.detect_language("Please take me to the airport")[0] == "en"


def test_amounts():
    assert ta.extract_amounts("ಸರಿ. ₹250 ಆಯ್ತು.") == [250.0]
    assert ta.extract_amounts("200 rupees") == [200.0]
    assert ta.extract_amounts("Rs. 1,200 only") == [1200.0]
    assert ta.extract_amounts("२५० रुपये") == [250.0]
    assert ta.extract_amounts("wait 5 minutes") == []


def test_numbers_preserved():
    assert ta.numbers_preserved("₹250 हुए", "₹250 ಆಯ್ತು")
    assert not ta.numbers_preserved("₹250 हुए", "₹205 ಆಯ್ತು")


def test_safe_word():
    assert ta.contains_safe_word("I like the Blue, umbrella!", "blue umbrella")
    assert not ta.contains_safe_word("umbrella blue", "blue umbrella")
    assert not ta.contains_safe_word("anything", "")


def test_stop_request():
    assert ta.is_stop_request("Bhaiya yahin rok do")
    assert ta.is_stop_request("Please stop here")
    assert not ta.is_stop_request("Don't stop, keep going")


def test_place_names_skip_sentence_start():
    assert ta.latin_place_names("Traffic is heavy near Forum Mall") == ["Forum Mall"]
    assert ta.latin_place_names("MG Road metro please") == ["MG Road"]
