"""Trains small SentencePiece models and writes test vectors for the TypeScript port.

    python gen_spm_vectors.py

Covers both model types and the normaliser paths the IndicTrans2 tokenizers could use:
unigram with nmt_nfkc (precompiled charsmap), unigram with byte fallback, and BPE. The
real model's tokenizer is checked by frontend/src/offline/offline.test.ts against
parity.json, which export_indictrans2.py writes with the Hugging Face tokenizer.
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

import sentencepiece as spm

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "frontend" / "src" / "offline" / "__fixtures__" / "sentencepiece.json"
sys.path.insert(0, str(HERE))

from spm_json import spm_to_json  # noqa: E402

CONFIGS = {
    "unigram_nfkc": dict(model_type="unigram", normalization_rule_name="nmt_nfkc", vocab_size=1200),
    "unigram_bytes": dict(model_type="unigram", normalization_rule_name="identity", vocab_size=1100, byte_fallback=True),
    "bpe_identity": dict(model_type="bpe", normalization_rule_name="identity", vocab_size=1000),
}

# Text the encoders must handle: odd whitespace, compatibility characters (NFKC), marks,
# characters the vocabulary has never seen, and plain model input.
EDGE = [
    "", " ", "   leading and trailing   ", "tab\tand\nnewline", "multiple   inner    spaces",
    "ｆｕｌｌｗｉｄｔｈ １２３ ＡＢＣ", "ﬁ ligature ﬀ", "x\u00a0y\u2003z\u3000w", "é é",
    "control\u0001chars\u200b\u200d", "emoji 🚕🛺 and 中文 and ελληνικά", "₹250 ₹ 9:30",
    "hin_Deva kan_Knda भैया , यहीं रोक दीजिए ।",
]


def training_corpus() -> list[str]:
    data = json.loads((HERE.parents[1] / "frontend" / "src" / "offline" / "__fixtures__" / "indic-processor.json")
                      .read_text(encoding="utf-8"))
    lines = [v["output"] for v in data["preprocess"]] + [v["source"] for v in data["postprocess"]]
    return lines * 3 + ["the quick brown fox jumps over the lazy dog"] * 5


def main() -> None:
    corpus = training_corpus()
    sample = sorted(set(corpus[: len(corpus) // 3]))
    tests = sample[:: max(1, len(sample) // 200)] + EDGE
    out = {"models": {}, "cases": []}
    with tempfile.TemporaryDirectory() as tmp:
        txt = Path(tmp) / "corpus.txt"
        txt.write_text("\n".join(corpus) + "\n", encoding="utf-8")
        for name, cfg in CONFIGS.items():
            prefix = str(Path(tmp) / name)
            spm.SentencePieceTrainer.train(
                input=str(txt), model_prefix=prefix, character_coverage=0.98, hard_vocab_limit=False,
                minloglevel=2, **cfg,
            )
            out["models"][name] = spm_to_json(Path(prefix + ".model"))
            sp = spm.SentencePieceProcessor(model_file=prefix + ".model")
            for text in tests:
                out["cases"].append({"model": name, "text": text, "pieces": sp.encode(text, out_type=str)})
    OUT.write_text(json.dumps(out, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(out['cases'])} cases, {OUT.stat().st_size // 1024} KiB -> {OUT}")


if __name__ == "__main__":
    main()
