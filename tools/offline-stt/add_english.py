"""Add English to the offline speech model built by prepare_model.py.

IndicConformer has no English, so English speech is written down by a second, smaller model:
NVIDIA Parakeet TDT-CTC 110M (CC-BY-4.0), its CTC branch exported to ONNX (int8) by sherpa-onnx.
It is a NeMo model like IndicConformer, so the browser computes its features with the same code
(core.ts featurize) and decodes it with the same greedy CTC. It is added to the same folder and
manifest, so Settings → Offline speech downloads both in one go.

    curl -LO https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8.tar.bz2
    tar xjf sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8.tar.bz2
    python tools/offline-stt/add_english.py --model sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8 \
        --out frontend/public/models/indic-conformer --test clip.wav=clip.txt [--test …]

Each --test is an English WAV and a UTF-8 text file with its words. Every clip must be written down
closely enough, or nothing is written. Run it again after every prepare_model.py build (that
rewrites the manifest).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_model import cer, ctc_decode, featurize, read_wav, sha256  # noqa: E402

FILE = "parakeet-tdt-ctc-110m-en.int8.onnx"
SOURCE = "https://catalog.ngc.nvidia.com/orgs/nvidia/teams/nemo/models/parakeet-tdt_ctc-110m"
MAX_CER = 0.10  # per clip, after lower-casing and dropping punctuation


def normalise(text: str) -> str:
    return " ".join("".join(c for c in text.lower() if c.isalnum() or c.isspace() or c == "'").split())


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", type=Path, required=True, help="the unpacked sherpa-onnx folder")
    ap.add_argument("--out", type=Path, required=True, help="the folder prepare_model.py wrote")
    ap.add_argument("--test", action="append", required=True, metavar="WAV=TXT", help="English clip and a text file with its words (repeatable)")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    import onnxruntime as ort

    manifest_path = args.out / "manifest.json"
    m = json.loads(manifest_path.read_text(encoding="utf-8"))
    onnx_path = args.model / "model.int8.onnx"

    # tokens.txt: "<token> <id>" per line; the last id is the CTC blank.
    tokens: list[str] = []
    for line in (args.model / "tokens.txt").read_text(encoding="utf-8").splitlines():
        tok, idx = line.rsplit(" ", 1)
        assert int(idx) == len(tokens), f"tokens.txt is out of order at {line!r}"
        tokens.append(tok)
    vocab = {"indices": list(range(len(tokens))), "tokens": tokens[:-1] + [""]}

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    ins = {i.name: i for i in sess.get_inputs()}
    out = sess.get_outputs()[0]
    assert set(ins) == {"audio_signal", "length"} and out.shape[-1] == len(tokens), (ins, out.shape)
    io = {"features": "audio_signal", "length": "length", "length_type": "int64", "output": out.name, "time_major": True}

    # Same NeMo preprocessor settings as IndicConformer, except the STFT padding: newer NeMo pads
    # with zeros. Both are tried; the one that reads the references best is kept.
    clips = []
    for spec in args.test:
        wav, _, txt = spec.partition("=")
        clips.append((Path(wav), Path(txt).read_text(encoding="utf-8").strip()))

    def run(pad_mode: str) -> list[tuple[str, str, float]]:
        f = {**m["features"], "pad_mode": pad_mode}
        rows = []
        for wav, ref in clips:
            feats, valid = featurize(read_wav(wav), f)
            logits = sess.run(None, {"audio_signal": feats, "length": np.array([valid], dtype=np.int64)})[0]
            text, conf = ctc_decode(logits, True, logits.shape[1], vocab)
            rows.append((wav.name, text, cer(normalise(text), normalise(ref)), conf))
        return rows

    results = {mode: run(mode) for mode in ("constant", "reflect")}
    pad_mode = min(results, key=lambda k: sum(r[2] for r in results[k]))
    for name, text, err, conf in results[pad_mode]:
        print(f"  {name}: CER {err:.3f}, confidence {conf:.2f}: {text}")
    worst = max(r[2] for r in results[pad_mode])
    if worst > MAX_CER:
        sys.exit(f"English check failed (worst CER {worst:.3f} > {MAX_CER}); nothing written.")

    shutil.copyfile(onnx_path, args.out / FILE)
    m["files"]["english"] = {"path": FILE, "bytes": onnx_path.stat().st_size, "sha256": sha256(args.out / FILE)}
    m["english"] = {"io": io, "pad_mode": pad_mode, "vocab": vocab, "source": SOURCE, "license": "CC-BY-4.0"}
    m["languages"]["en"] = vocab  # so installedLangs() lists English
    # A new version, so phones that have the model without English are offered the update.
    m["version"] = hashlib.sha256("".join(f["sha256"] for f in m["files"].values()).encode()).hexdigest()[:12]
    manifest_path.write_text(json.dumps(m, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    notice = args.out / "NOTICE.txt"
    text = notice.read_text(encoding="utf-8") if notice.exists() else ""
    if "Parakeet" not in text:
        notice.write_text(text + f"English: NVIDIA Parakeet TDT-CTC 110M, {SOURCE}, CC-BY-4.0 (ONNX export by sherpa-onnx).\n", encoding="utf-8")
    total = sum(f["bytes"] for f in m["files"].values())
    print(f"Done: English added (pad {pad_mode}); model {m['version']}, {total / 1e6:.0f} MB download, {len(m['languages'])} languages")


if __name__ == "__main__":
    main()
