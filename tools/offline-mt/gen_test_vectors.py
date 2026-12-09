"""Writes the test vectors the TypeScript IndicProcessor port is checked against.

    python gen_test_vectors.py                 # reference port -> frontend fixture
    python gen_test_vectors.py --impl toolkit --out toolkit.json
                                               # the real (Cython) IndicTransToolkit, on Linux

Run both and compare (see README) to confirm indic_processor_ref.py matches the toolkit.
The corpus is the backend phrasebook (hand-written lines in all 22 languages) plus edge
cases for numbers, placeholders, punctuation and script normalisation.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

# App language code -> IndicTrans2 (FLORES-200) code. Keep in step with
# frontend/src/offline/languages.ts.
APP_TO_FLORES = {
    "en": "eng_Latn",
    "as": "asm_Beng", "bn": "ben_Beng", "brx": "brx_Deva", "doi": "doi_Deva", "gu": "guj_Gujr",
    "hi": "hin_Deva", "kn": "kan_Knda", "ks": "kas_Arab", "kok": "gom_Deva", "mai": "mai_Deva",
    "ml": "mal_Mlym", "mni": "mni_Mtei", "mr": "mar_Deva", "ne": "npi_Deva", "or": "ory_Orya",
    "pa": "pan_Guru", "sa": "san_Deva", "sat": "sat_Olck", "sd": "snd_Arab", "ta": "tam_Taml",
    "te": "tel_Telu", "ur": "urd_Arab",
}

EDGE_CASES: dict[str, list[str]] = {
    "eng_Latn": [
        "Brother, I'll pay ₹250. OK?  Don't go via the flyover.",
        "Mr. Rao's car is at Gate No. 5, near the U.S. consulate (approx. 2 km).",
        "My number is 98-765-43210, email a.b@example.com",
        "Reach by 10:30... (quickly) - it's 25% more? No!",
        "Koramangala Forum Mall | go straight, then 'left'",
        "“Hurry” – ‘now’ — fine…",
        "Visit www.ridesaathi.in #ride @driver",
        "1,500 rupees or 1500? 9:30 a.m.",
        "We're late, aren't we? I can't wait.",
        "3 4 and 3 %, OK ? yes, go nº 5  ºC",
    ],
    "hin_Deva": [
        "भैया, ₹250 दूंगा।  ठीक है?",
        "भैया, ₹२५० दूंगा। १० मिनट रुकिए",
        "मेरा नंबर 98-765-43210 है, ईमेल a.b@example.com",
        "10:30 बजे तक पहुँचना है... (जल्दी)",
        "25% ज़्यादा? नहीं!  2-3 मिनट लगेंगे",
        "कोरमंगला फ़ोरम मॉल\u00a0के पास | सीधे चलो",
        "क़ख़ग़ज़ड़ढ़फ़य़ऩऱऴ क़ ख़",
        "“जल्दी” – ‘अभी’ — ठीक…",
        "राम:श्याम  www.ridesaathi.in देखो #ride @driver",
        "3 4 और 3 %",
        "भैया, 9:30 बजे आना। A: ठीक",
        "3\u00a04 और 3\u00a0%, ठीक\u00a0? हाँ,\u00a0चलो nº\u00a05 \u00a0ºC",
        "\u200dक्\u200cष\u200b त्र\ufeff",
    ],
    "kan_Knda": [
        "ಅಣ್ಣ, ₹250 ಕೊಡ್ತೀನಿ. ಸರಿನಾ?",
        "ಕೊರಮಂಗಲ ಫೋರಂ ಮಾಲ್ ಹತ್ತಿರ ಇಳಿಸಿ, 5 ನಿಮಿಷ.",
        "ೀ ೇ ೈ ೊ ೧೦ ರೂಪಾಯಿ",
    ],
    "tam_Taml": ["அண்ணா, ₹120 தான் தருவேன். 9.30க்கு போகணும்.", "ஔ ொ ோ ௌ"],
    "tel_Telu": ["అన్నా, ₹300 ఇస్తాను. సరేనా?", "ై ౧౨"],
    "mal_Mlym": ["ചേട്ടാ, ₹200 തരാം.", "ണ്\u200d ന്\u200d ര്\u200d ൌ ൗ"],
    "pan_Guru": ["ਪਾਜੀ, ₹150 ਦਿਆਂਗਾ।", "ਅਾ ੲਿ ਲ਼ ਸ਼ ੤ ਰਾਮ:ਸ਼ਿਆਮ"],
    "ory_Orya": ["ଭାଇ, ₹100 ଦେବି।", "ଅା ଵ ୈ ଡ଼ ୼"],
    "ben_Beng": ["দাদা, ₹80 দেব। ঠিক আছে?", "ড় ঢ় য় ৷ ো ১২৩"],
    "asm_Beng": ["দাদা, ₹৯০ দিম।"],
    "guj_Gujr": ["ભાઈ, ₹70 આપીશ. બરાબર?", "૤ રામ:શ્યામ ૧૫"],
    "urd_Arab": [
        "بھائی، ₹250 دوں گا۔ ٹھیک ہے؟",
        "ﻣﯿﮟ 20سال سے یہاں ہوں،ٹھیک؟ Aliyaنے کہا",
        "شیرِ پنجاب ۱۲ بجے",
    ],
    "snd_Arab": ["ادا، ₹200 ڏيندس."],
    "kas_Arab": ["بٲے، ₹100 دِمہٕ۔"],
    "mni_Mtei": ["ꯏꯕꯨꯡꯉꯣ, ₹꯱꯰꯰ ꯄꯤꯒꯅꯤ꯫"],
    "sat_Olck": ["ᱫᱟᱫᱟ, ₹᱕᱐ ᱮᱢ ᱟᱢ ᱾"],
    "npi_Deva": ["दाइ, ₹१०० दिन्छु।"],
    "mar_Deva": ["दादा, ₹60 देतो. ठीक आहे?"],
}


def corpus() -> dict[str, list[str]]:
    from app.data import phrasebook

    by_lang: dict[str, list[str]] = {code: [] for code in APP_TO_FLORES.values()}
    for table in phrasebook.PHRASES.values():
        for app_code, text in table.items():
            if app_code in APP_TO_FLORES:
                by_lang[APP_TO_FLORES[app_code]].append(text)
    for app_code, template in phrasebook.DESTINATION_TEMPLATE.items():
        if app_code in APP_TO_FLORES:
            try:
                by_lang[APP_TO_FLORES[app_code]].append(template.format(place="Koramangala Forum Mall"))
            except (KeyError, IndexError):
                pass
    for flores, extra in EDGE_CASES.items():
        by_lang[flores].extend(extra)
    return by_lang


class RefImpl:
    def __init__(self) -> None:
        import indic_processor_ref as ref

        self.ref = ref

    def preprocess(self, sent: str, src: str, tgt: str) -> str:
        return self.ref.preprocess(sent, src, tgt)[0]

    def roundtrip(self, sent: str, lang: str) -> tuple[str, str]:
        model_side, entity_map = self.ref.preprocess(sent, lang, None, is_target=True)
        return model_side, self.ref.postprocess(model_side, lang, entity_map)


class ToolkitImpl:
    def __init__(self) -> None:
        from IndicTransToolkit.processor import IndicProcessor

        self.ip = IndicProcessor(inference=True)

    def preprocess(self, sent: str, src: str, tgt: str) -> str:
        out = self.ip.preprocess_batch([sent], src_lang=src, tgt_lang=tgt)[0]
        self.ip.postprocess_batch(["x"], lang="hin_Deva")  # drain the placeholder queue
        return out

    def roundtrip(self, sent: str, lang: str) -> tuple[str, str]:
        model_side = self.ip.preprocess_batch([sent], src_lang=lang, tgt_lang=None, is_target=True)[0]
        return model_side, self.ip.postprocess_batch([model_side], lang=lang)[0]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--impl", choices=("ref", "toolkit"), default="ref")
    parser.add_argument(
        "--out", type=Path, default=ROOT / "frontend" / "src" / "offline" / "__fixtures__" / "indic-processor.json"
    )
    args = parser.parse_args()
    impl = RefImpl() if args.impl == "ref" else ToolkitImpl()

    pre, post = [], []
    for lang, sentences in corpus().items():
        tgt = "kan_Knda" if lang == "hin_Deva" else "eng_Latn" if lang == "tam_Taml" else "hin_Deva"
        for sent in sentences:
            pre.append({"src": lang, "tgt": tgt, "input": sent, "output": impl.preprocess(sent, lang, tgt)})
            model_side, restored = impl.roundtrip(sent, lang)
            post.append({"lang": lang, "input": model_side, "output": restored, "source": sent})

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps({"preprocess": pre, "postprocess": post}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"{len(pre)} preprocess and {len(post)} postprocess vectors -> {args.out}")


if __name__ == "__main__":
    main()
