"""Checks indic_processor_ref's Brahmic normalisers against upstream indic-nlp-library.

The tools environment has the toolkit's fork (indic-nlp-library-itt) installed as
`indicnlp`; upstream uses the same module name, so install it into its own folder:

    pip install --no-deps --target ./upstream indic-nlp-library==0.92
    python check_normalizers.py ./upstream

Every corpus line (gen_test_vectors.corpus) in a Brahmic script, plus each script's
special characters, is normalised both ways and must match exactly.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
BRAHMIC = ("hi", "mr", "sa", "kK", "ne", "sd", "pa", "gu", "bn", "as", "or", "ml", "kn", "ta", "te")


def samples() -> list[str]:
    sys.path.insert(0, str(HERE))
    from gen_test_vectors import corpus

    lines = [s for sentences in corpus().values() for s in sentences]
    # Every code point of each script block, with a colon after it, and the special spaces.
    for start in (0x0900, 0x0980, 0x0A00, 0x0A80, 0x0B00, 0x0B80, 0x0C00, 0x0C80, 0x0D00):
        lines.append(" ".join(chr(c) + ":" for c in range(start, start + 0x80)))
    lines.append("9:30 A: \u200b\u00a0\u200c\u200d\ufeff\u2060\u00ad „“”–—´‘‚’''´´… |")
    return lines


UPSTREAM_SNIPPET = """
import json, sys
sys.path.insert(0, sys.argv[1])
from indicnlp.normalize.indic_normalize import IndicNormalizerFactory
data = json.load(sys.stdin)
f = IndicNormalizerFactory()
out = {iso: [f.get_normalizer(iso).normalize(s) for s in data["lines"]] for iso in data["isos"]}
sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))
"""


def main() -> None:
    upstream = sys.argv[1]
    lines = samples()
    proc = subprocess.run(
        [sys.executable, "-I", "-c", UPSTREAM_SNIPPET, upstream],
        input=json.dumps({"lines": lines, "isos": BRAHMIC}).encode("utf-8"),
        capture_output=True, check=True,
    )
    expected = json.loads(proc.stdout.decode("utf-8"))

    import indic_processor_ref as ref

    bad = 0
    for iso in BRAHMIC:
        for line, want in zip(lines, expected[iso]):
            got = ref._normalizer(iso)(line)
            if got != want:
                bad += 1
                print(f"[{iso}] {line!r}\n  upstream: {want!r}\n  ref:      {got!r}")
    total = len(lines) * len(BRAHMIC)
    print(f"{total - bad}/{total} match")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
