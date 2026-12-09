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
    assert ta.contains_safe_word("blue umbrella", "blue umbrella")
    assert not ta.contains_safe_word("umbrella blue", "blue umbrella")
    assert not ta.contains_safe_word("anything", "")


def test_safe_word_words_must_be_next_to_each_other():
    # Ordinary ride talk that happens to contain both words must not raise an alert.
    assert not ta.contains_safe_word("the blue car has an umbrella", "blue umbrella")
    assert not ta.contains_safe_word("blue gate, then umbrella shop", "blue umbrella")
    assert not ta.contains_safe_word("blueumbrella", "blue umbrella")


def test_partial_transcripts_are_not_used_as_variants():
    # Speech recognition caught only part of the safe word: matching on it would fire on ordinary speech.
    assert not ta.usable_variant("umbrella", "blue umbrella")
    assert not ta.usable_variant("Blue", "blue umbrella")
    assert not ta.usable_variant("blu", "blue umbrella")
    # A real transcript in another script is kept.
    assert ta.usable_variant("ब्लू अम्ब्रेला", "blue umbrella")
    assert ta.usable_variant("blew umbrella", "blue umbrella")


def test_contains_any_safe_word_ignores_unusable_variants():
    assert not ta.contains_any_safe_word("is it going to rain, take an umbrella", "blue umbrella", ["umbrella"])
    assert ta.contains_any_safe_word("ब्लू अम्ब्रेला", "blue umbrella", ["ब्लू अम्ब्रेला"])
    assert not ta.contains_any_safe_word("blue umbrella", "", ["blue umbrella"])


def test_stop_request():
    assert ta.is_stop_request("Bhaiya yahin rok do")
    assert ta.is_stop_request("Please stop here")
    assert not ta.is_stop_request("Don't stop, keep going")
    assert ta.is_stop_request("Bhaiya yahin roko na")  # "na" here means "please"


def test_negated_stop_request_does_not_end_the_ride():
    assert not ta.is_stop_request("Don't stop here")
    assert not ta.is_stop_request("Please do not stop here")
    assert not ta.is_stop_request("Bhaiya yahan rokiye mat, aage chalo")
    assert not ta.is_stop_request("यहाँ रोकिए मत")
    assert not ta.is_stop_request("ಇಲ್ಲೇ ನಿಲ್ಲಿಸಿ ಬೇಡ")


def test_place_names_skip_sentence_start():
    assert ta.latin_place_names("Traffic is heavy near Forum Mall") == ["Forum Mall"]
    assert ta.latin_place_names("MG Road metro please") == ["MG Road"]


def test_overlap_keeps_the_clearer_voice():
    from app.services.text_analysis import split_overlap

    clearer, kept = split_overlap("नहीं मॉल के गेट तक चलिए ಸರಿ ಸರಿ", "hi", "kn")
    assert clearer == "hi"
    assert kept == "नहीं मॉल के गेट तक चलिए"


def test_code_mixing_is_not_overlap():
    from app.services.text_analysis import split_overlap

    # English place names inside Hindi: normal speech.
    assert split_overlap("मुझे Forum Mall जाना है", "hi", "kn")[0] is None
    # A passenger who speaks English: Latin + one Indian script is never overlap.
    assert split_overlap("go slowly ಸರಿ ಸರಿ ಅಣ್ಣ", "en", "kn")[0] is None
    # A stray character or two from the other script is noise, not a second voice.
    assert split_overlap("ठीक है, गेट के पास छोड़ दूँगा ಸ", "hi", "kn")[0] is None


def test_detects_new_scripts():
    assert ta.detect_language("ભાઈ, અહીં રોકો")[0] == "gu"
    assert ta.detect_language("ഇവിടെ നിർത്തൂ")[0] == "ml"
    assert ta.detect_language("ਇੱਥੇ ਰੋਕੋ")[0] == "pa"
    assert ta.detect_language("ଏଠି ରଖନ୍ତୁ")[0] == "or"
    assert ta.detect_language("یہیں روک دیجیے")[0] == "ur"


def test_hindi_and_marathi_share_devanagari():
    # Marathi words give it away; otherwise Hindi, unless the hint says Marathi.
    assert ta.detect_language("मला इथे थांबायचं आहे")[0] == "mr"
    assert ta.detect_language("मुझे फोरम मॉल जाना है")[0] == "hi"
    assert ta.detect_language("मुझे फोरम मॉल जाना है", hint="mr")[0] == "mr"
    assert ta.shares_script("hi", "mr")
    # Same script: one transcript can't be two people talking over each other.
    assert ta.split_overlap("नहीं मॉल के गेट तक मला इथे", "hi", "mr")[0] is None
    # Marathi against another script still counts as an overlap.
    assert ta.split_overlap("नहीं मॉल के गेट तक ಸರಿ ಸರಿ ಸರಿ", "mr", "kn")[0] == "mr"


def test_amounts_in_new_scripts():
    assert ta.extract_amounts("૨૫૦ રૂપિયા") == [250.0]
    assert ta.extract_amounts("۲۵۰ روپے") == [250.0]
    assert ta.extract_amounts("250 ਰੁਪਏ") == [250.0]


def test_every_language_has_every_phrase():
    from app.data.languages import LANGUAGES
    from app.data.phrasebook import AMOUNT_CONFIRM_TEMPLATE, DESTINATION_TEMPLATE, PHRASE_LABELS, PHRASES

    for table in (*PHRASES.values(), *PHRASE_LABELS.values(), DESTINATION_TEMPLATE, AMOUNT_CONFIRM_TEMPLATE):
        assert set(table) == set(LANGUAGES)


def test_shared_scripts_pick_the_right_language():
    """Every phrasebook line is detected as its own language, even in a shared script."""
    from app.data.phrasebook import PHRASES

    for lang in ("as", "ne", "kok", "mai", "sa", "doi", "brx", "sd", "ks", "mni", "sat"):
        assert ta.detect_language(PHRASES["stop_here"][lang])[0] == lang, lang
    # The script's first language stays the default.
    assert ta.detect_language("এখানে থামান")[0] == "bn"
    assert ta.detect_language("یہیں روک دیجیے")[0] == "ur"
    assert ta.shares_script("bn", "as") and ta.shares_script("ur", "sd") and ta.shares_script("hi", "doi")
    assert not ta.shares_script("bn", "hi")


def test_whisper_gets_only_language_hints_it_knows():
    from app.services.stt import _whisper_hint

    assert _whisper_hint("hi") == "hi"
    assert _whisper_hint("kfy") == "hi"  # Kumaoni: recognised as its official fallback
    assert _whisper_hint("kok") is None  # Konkani: Whisper detects the language itself
    assert _whisper_hint("xx") == "en"



def test_stray_devanagari_is_rewritten_in_the_target_script():
    from app.services.text_analysis import fix_stray_devanagari

    gu = (0x0A80, 0x0AFF)
    assert fix_stray_devanagari("ભાઈ, બિલાस्पुर જવું છે.", gu) == "ભાઈ, બિલાસ્પુર જવું છે."
    assert fix_stray_devanagari("मुझे बिलासपुर जाना है।", (0x0900, 0x097F)) == "मुझे बिलासपुर जाना है।"
    assert fix_stray_devanagari("Go to बिलासपुर", None) == "Go to बिलासपुर"
