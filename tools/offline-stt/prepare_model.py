"""Prepare AI4Bharat IndicConformer (600M, multilingual) for on-device speech-to-text in RideSaathi.

Downloads the model, quantises it to int8 for phones, writes the vocabulary and log-mel settings the
browser needs (manifest.json), and checks the result against the original model. Nothing is written
to --out unless every check passes.

    python -m venv .venv && .venv/Scripts/pip install -r tools/offline-stt/requirements.txt
    hf auth login        # first accept the terms on huggingface.co/ai4bharat/indic-conformer-600m-multilingual
    python tools/offline-stt/prepare_model.py --out frontend/public/models/indic-conformer \
        --test hi:clips/hi.wav --test kn:clips/kn.wav

Each --test is a 16 kHz-or-other mono/stereo WAV of real speech; the fp32 and int8 transcripts are printed
and the run fails if they differ too much. Then host the --out folder (see tools/offline-stt/README.md).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
import tempfile
import time
import wave
from pathlib import Path

import numpy as np

REPO = "ai4bharat/indic-conformer-600m-multilingual"
SAMPLE_RATE = 16_000
MAX_FEATURE_DIFF = 2e-3  # normalised log-mel units
MAX_CER = 0.10  # int8 vs fp32 transcript difference allowed on --test clips
WEB_MAX_IR = 9  # ONNX IR version written for onnxruntime-web


# --- Log-mel features: mirrors frontend/src/offline/stt/core.ts exactly --------------------------


def featurize(pcm: np.ndarray, f: dict) -> tuple[np.ndarray, int]:
    """NeMo AudioToMelSpectrogramPreprocessor (inference mode) → ([1, n_mels, T] float32, valid frames)."""
    x = pcm.astype(np.float64)
    if f["preemph"]:
        x = np.concatenate([x[:1], x[1:] - f["preemph"] * x[:-1]])
    n_fft, hop = f["n_fft"], f["hop"]
    x = np.pad(x, n_fft // 2, mode=f["pad_mode"])
    frames = 1 + (len(x) - n_fft) // hop
    win = np.zeros(n_fft)
    off = (n_fft - len(f["window"])) // 2
    win[off : off + len(f["window"])] = f["window"]
    idx = np.arange(n_fft)[None, :] + hop * np.arange(frames)[:, None]
    spec = np.abs(np.fft.rfft(x[idx] * win, n=n_fft)) ** f["mag_power"]
    fb = np.asarray(f["mel_fb"], dtype=np.float64).reshape(f["n_mels"], n_fft // 2 + 1)
    mel = np.log(spec @ fb.T + f["log_guard"])  # [T, n_mels]
    valid = len(pcm) // hop + 1
    v = mel[:valid]
    mean = v.mean(0)
    std = np.sqrt(np.maximum(((v - mean) ** 2).sum(0) / max(valid - 1, 1), f.get("var_floor", 0.0))) + f["std_eps"]
    mel = (mel - mean) / std
    mel[valid:] = 0
    if f["pad_to"] > 0 and mel.shape[0] % f["pad_to"]:
        mel = np.pad(mel, ((0, f["pad_to"] - mel.shape[0] % f["pad_to"]), (0, 0)))
    return mel.T[None].astype(np.float32), valid


# --- CTC decoding: mirrors core.ts --------------------------------------------------------------


def ctc_decode(logits: np.ndarray, time_major: bool, valid: int, lang: dict) -> tuple[str, float]:
    x = logits[0] if time_major else logits[0].T  # [T, V]
    x = x[:valid, lang["indices"]].astype(np.float64)
    p = np.exp(x - x.max(1, keepdims=True))
    p /= p.sum(1, keepdims=True)
    best = p.argmax(1)
    blank = len(lang["indices"]) - 1
    out, probs, prev = [], [], -1
    for t, k in enumerate(best):
        if k != prev and k != blank:
            out.append(lang["tokens"][k])
            probs.append(p[t, k])
        prev = k
    text = " ".join("".join(out).replace("▁", " ").split())
    return text, float(np.mean(probs)) if probs else 0.0


# --- Helpers ------------------------------------------------------------------------------------


def read_wav(path: Path) -> np.ndarray:
    with wave.open(str(path)) as w:
        if w.getsampwidth() != 2:
            sys.exit(f"{path}: use 16-bit PCM WAV")
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
        x = x.reshape(-1, w.getnchannels()).mean(1)
        rate = w.getframerate()
    if rate != SAMPLE_RATE:
        n = int(len(x) * SAMPLE_RATE / rate)
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    return x


def cer(a: str, b: str) -> float:
    if not a and not b:
        return 0.0
    d = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, cb in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (ca != cb))
    return d[-1] / max(len(a), len(b))


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def attr(mod, paths: list[str], default):
    for path in paths:
        obj = mod
        try:
            for part in path.split("."):
                obj = getattr(obj, part)
        except Exception:
            continue
        if isinstance(obj, (int, float)) and not isinstance(obj, bool):
            return obj
    return default


# --- Steps --------------------------------------------------------------------------------------


def download(cache_dir: Path | None) -> Path:
    from huggingface_hub import snapshot_download
    from huggingface_hub.errors import GatedRepoError, RepositoryNotFoundError

    # Plain files in one folder (local_dir), not the hub cache's symlinks: on Windows those need
    # Developer Mode or admin rights and fail with WinError 1314. Re-running skips finished files.
    local_dir = (cache_dir or Path.home() / ".cache" / "ridesaathi") / "indic-conformer-600m-multilingual"
    try:
        root = snapshot_download(
            REPO,
            local_dir=local_dir,
            allow_patterns=["assets/*", "config.json", "README.md"],
            ignore_patterns=["assets/joint_*", "assets/rnnt_decoder*"],  # RNNT head: not used (CTC is faster)
        )
    except (GatedRepoError, RepositoryNotFoundError) as e:
        sys.exit(f"Download failed: {e}\nAccept the terms at https://huggingface.co/{REPO} and run `hf auth login`.")
    except Exception as e:
        sys.exit(f"Download failed: {e}")
    return Path(root) / "assets"


def feature_config(assets: Path) -> tuple[dict, object]:
    """Read the exact filterbank, window and settings from the model's own TorchScript preprocessor."""
    import torch

    ts = torch.jit.load(str(assets / "preprocessor.ts"), map_location="cpu").eval()
    traced = traced_config(ts)
    if traced:
        return traced, ts
    bufs = {k: v.detach().cpu().numpy() for k, v in ts.named_buffers()}
    fb = next((v for k, v in bufs.items() if k.split(".")[-1] == "fb"), None)
    window = next((v for k, v in bufs.items() if k.split(".")[-1] == "window"), None)
    if fb is None or window is None:
        sys.exit(f"Preprocessor layout not recognised (buffers: {list(bufs)}).")
    fb = fb.reshape(-1, fb.shape[-1])
    n_mels, n_bins = fb.shape
    preemph = attr(ts, ["featurizer.preemph", "preemph"], 0.97)
    guard = attr(ts, ["featurizer.log_zero_guard_value", "log_zero_guard_value"], 2.0**-24)
    return {
        "sample_rate": SAMPLE_RATE,
        "n_fft": (n_bins - 1) * 2,
        "hop": int(attr(ts, ["featurizer.hop_length", "hop_length"], 160)),
        "n_mels": n_mels,
        "preemph": float(preemph or 0.0),
        "pad_mode": "constant",
        "mag_power": float(attr(ts, ["featurizer.mag_power", "mag_power"], 2.0)),
        "log_guard": float(guard),
        "std_eps": 1e-5,
        "pad_to": int(attr(ts, ["featurizer.pad_to", "pad_to"], 0)),
        "var_floor": 0.0,
        "window": window.astype(np.float32).tolist(),
        "mel_fb": fb.astype(np.float32).ravel().tolist(),
    }, ts


def traced_config(ts) -> dict | None:
    """The released preprocessor is traced code with its settings as constants: read them from the code."""
    import re

    try:
        code, consts = ts.code_with_constants
        c = {k: v.detach().cpu().numpy() for k, v in consts.const_mapping.items()}
    except Exception:
        return None

    def const(pattern: str):
        m = re.search(pattern, code)
        if not m:
            sys.exit(f"Preprocessor code not recognised (looked for {pattern!r}).")
        return c[m.group(1)] if m.group(1) in c else float(m.group(1))

    stft = re.search(r"torch\.stft\(\w+, (\d+), (\d+), (\d+), CONSTANTS\.(c\d+)", code)
    pad = re.search(r'torch\.pad\(\w+, \[(\d+), (\d+)\], "(\w+)"\)', code)
    fb_name = re.search(r"torch\.matmul\(torch\.transpose\(\w+, -1, -2\), CONSTANTS\.(c\d+)\)", code)
    if not (stft and pad and fb_name):
        return None
    n_fft, hop = int(stft.group(1)), int(stft.group(2))
    if int(pad.group(1)) != n_fft // 2:
        sys.exit(f"Unexpected STFT padding {pad.group(1)} for n_fft {n_fft}.")
    fb = c[fb_name.group(1)].T  # [n_mels, n_bins]
    return {
        "sample_rate": SAMPLE_RATE,
        "n_fft": n_fft,
        "hop": hop,
        "n_mels": int(fb.shape[0]),
        "preemph": float(const(r"torch\.mul\(torch\.slice\(\w+, 1, 0, -1\), CONSTANTS\.(c\d+)\)")),
        "pad_mode": pad.group(3),
        "mag_power": float(re.search(r"torch\.pow\(torch\.abs\(\w+\), ([\d.]+)\)", code).group(1)),
        "log_guard": float(const(r"torch\.add\(features, CONSTANTS\.(c\d+)\)\s+\w+ = torch\.log")),
        "std_eps": float(const(r"torch\.add\(stds, CONSTANTS\.(c\d+)\)")),
        "pad_to": 0,
        "var_floor": float(const(r"torch\.clamp\(torch\.div\(\w+, \w+\), ([\d.e+-]+)\)")),
        "window": c[stft.group(4)].astype(np.float32).tolist(),
        "mel_fb": fb.astype(np.float32).ravel().tolist(),
    }


def ts_features(ts, pcm: np.ndarray) -> np.ndarray:
    import torch

    sig, length = torch.from_numpy(pcm)[None], torch.tensor([len(pcm)])
    with torch.no_grad():
        try:
            out = ts(input_signal=sig, length=length)
        except Exception:
            out = ts(sig, length)
    return out[0].cpu().numpy()


def match_features(ts, f: dict, clips: list[np.ndarray]) -> dict:
    """Pick the padding mode whose output matches the model's preprocessor; fail if none does."""
    for mode in dict.fromkeys([f["pad_mode"], "constant", "reflect"]):
        f["pad_mode"] = mode
        diffs = []
        for pcm in clips:
            ref = ts_features(ts, pcm)
            ours, _ = featurize(pcm, f)
            if ref.shape != ours.shape:
                diffs.append(float("inf"))
                break
            diffs.append(float(np.abs(ref - ours).max()))
        if max(diffs) < MAX_FEATURE_DIFF:
            print(f"  features match the model's preprocessor (pad={mode}, max diff {max(diffs):.1e})")
            return f
        print(f"  pad={mode}: max diff {max(diffs):.3g}")
    sys.exit("Log-mel features don't match the model's preprocessor; not publishing.")


def quantize(src: Path, dst: Path, work: Path) -> None:
    """Dynamic int8 (uint8 weights: supported by onnxruntime-web for both MatMul and Conv).
    Depthwise and subsampling convolutions stay float for accuracy; 1×1 (pointwise) ones are quantised."""
    import onnx
    from onnxruntime.quantization import QuantType, quantize_dynamic

    model = onnx.load(str(src))
    weights = {i.name: tuple(i.dims) for i in model.graph.initializer}
    keep_float = []
    for n, node in enumerate(model.graph.node):
        if not node.name:
            node.name = f"node_{n}"
        if node.op_type == "Conv":
            dims = weights.get(node.input[1])
            if not dims or any(d != 1 for d in dims[2:]):
                keep_float.append(node.name)
    tmp = work / f"{src.stem}.named.onnx"
    onnx.save(model, str(tmp), save_as_external_data=True, all_tensors_to_one_file=True, location=f"{src.stem}.data")
    del model
    quantize_dynamic(
        str(tmp),
        str(dst),
        weight_type=QuantType.QUInt8,
        op_types_to_quantize=["MatMul", "Gemm", "Conv"],
        nodes_to_exclude=keep_float,
        extra_options={"MatMulConstBOnly": True},
    )
    # Newer `onnx` packages stamp an IR version the browser runtime can't read yet; the ops used
    # here need no more than IR 9 (opset ≤ 21).
    q = onnx.load(str(dst))
    if q.ir_version > WEB_MAX_IR:
        q.ir_version = WEB_MAX_IR
        onnx.save(q, str(dst))
    del q
    size = dst.stat().st_size
    if size >= 2**31:
        sys.exit(f"{dst.name} is {size / 1e9:.1f} GB: too large for one file in the browser.")
    print(f"  {dst.name}: {size / 1e6:.0f} MB")


def session(path: Path):
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    return ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])


def io_names(enc, dec, n_vocab: int, probe: np.ndarray) -> dict:
    ins = {len(i.shape): i for i in enc.get_inputs()}
    outs = enc.get_outputs()
    if 3 not in ins or 1 not in ins or len(dec.get_inputs()) != 1:
        sys.exit(f"Unexpected model inputs: {[(i.name, i.shape) for i in enc.get_inputs()]}")
    length_type = "int32" if "int32" in ins[1].type else "int64"
    io = {
        "encoder": {
            "features": ins[3].name,
            "length": ins[1].name,
            "length_type": length_type,
            "output": outs[0].name,
            "output_length": outs[1].name if len(outs) > 1 else None,
        },
        "decoder": {"input": dec.get_inputs()[0].name, "output": dec.get_outputs()[0].name},
    }
    enc_out = enc.run([outs[0].name], {ins[3].name: probe, ins[1].name: np.array([probe.shape[2]], dtype=length_type)})[0]
    logits = dec.run(None, {io["decoder"]["input"]: enc_out})[0]
    if logits.shape[-1] == n_vocab:
        io["decoder"]["time_major"] = True
    elif logits.shape[1] == n_vocab:
        io["decoder"]["time_major"] = False
    else:
        sys.exit(f"Decoder output {logits.shape} doesn't match vocabulary size {n_vocab}.")
    return io


def transcribe(enc, dec, io: dict, feats: np.ndarray, valid: int, lang: dict) -> str:
    e = io["encoder"]
    names = [e["output"]] + ([e["output_length"]] if e["output_length"] else [])
    out = enc.run(names, {e["features"]: feats, e["length"]: np.array([valid], dtype=e["length_type"])})
    enc_valid = int(out[1][0]) if len(out) > 1 else out[0].shape[2]
    logits = dec.run([io["decoder"]["output"]], {io["decoder"]["input"]: out[0]})[0]
    return ctc_decode(logits, io["decoder"]["time_major"], enc_valid, lang)[0]


def languages(assets: Path) -> tuple[dict, int]:
    vocab = json.loads((assets / "vocab.json").read_text(encoding="utf-8"))
    masks = json.loads((assets / "language_masks.json").read_text(encoding="utf-8"))
    out, n_vocab = {}, None
    for code, mask in masks.items():
        n_vocab = n_vocab or len(mask)
        indices = [i for i, on in enumerate(mask) if on]
        tokens = list(vocab[code])
        if len(indices) == len(tokens) + 1:  # CTC blank is the last entry of each language's slice
            tokens.append("")
        elif len(indices) != len(tokens):
            sys.exit(f"{code}: {len(indices)} vocabulary slots but {len(tokens)} tokens.")
        out[code] = {"indices": indices, "tokens": tokens}
    return out, n_vocab


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, required=True, help="folder to write the browser model into")
    ap.add_argument("--test", action="append", default=[], metavar="LANG:WAV", help="real speech clip to check (repeatable)")
    ap.add_argument("--cache-dir", type=Path, help="Hugging Face download cache")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # Indic transcripts on a Windows console

    tests = []
    for spec in args.test:
        code, _, path = spec.partition(":")
        tests.append((code, Path(path), read_wav(Path(path))))

    print("1/5 Downloading", REPO)
    assets = download(args.cache_dir)
    langs, n_vocab = languages(assets)
    for code, _, _ in tests:
        if code not in langs:
            sys.exit(f"--test language {code!r} is not in the model ({', '.join(langs)}).")

    print("2/5 Reading the preprocessor")
    f, ts = feature_config(assets)
    rng = np.random.default_rng(0)
    t = np.arange(SAMPLE_RATE * 3) / SAMPLE_RATE
    synthetic = [
        (0.1 * np.sin(2 * np.pi * (200 + 600 * t) * t) + 0.01 * rng.standard_normal(len(t))).astype(np.float32),
        (0.05 * rng.standard_normal(SAMPLE_RATE + 1234)).astype(np.float32),
    ]
    f = match_features(ts, f, synthetic + [pcm for _, _, pcm in tests])

    with tempfile.TemporaryDirectory() as tmp:
        work, stage = Path(tmp), Path(tmp) / "out"
        stage.mkdir()
        print("3/5 Quantising to int8 (takes a few minutes, needs ~6 GB free RAM)")
        quantize(assets / "encoder.onnx", stage / "encoder.int8.onnx", work)
        quantize(assets / "ctc_decoder.onnx", stage / "ctc_decoder.int8.onnx", work)

        print("4/5 Checking int8 against the original")
        # One model in memory at a time (the original alone needs ~3 GB).
        probe, _ = featurize(synthetic[0], f)
        enc, dec = session(assets / "encoder.onnx"), session(assets / "ctc_decoder.onnx")
        io = io_names(enc, dec, n_vocab, probe)
        refs = [transcribe(enc, dec, io, ts_features(ts, pcm), len(pcm) // f["hop"] + 1, langs[code]) for code, _, pcm in tests]
        del enc, dec
        enc, dec = session(stage / "encoder.int8.onnx"), session(stage / "ctc_decoder.int8.onnx")
        if io != io_names(enc, dec, n_vocab, probe):
            sys.exit("int8 model inputs/outputs differ from the original.")
        for (code, path, pcm), ref in zip(tests, refs):
            ours, valid = featurize(pcm, f)
            started = time.perf_counter()
            got = transcribe(enc, dec, io, ours, valid, langs[code])
            ms = (time.perf_counter() - started) * 1000
            diff = cer(ref, got)
            print(f"  [{code}] {path.name} ({len(pcm) / SAMPLE_RATE:.1f} s, int8 {ms:.0f} ms on this PC)")
            print(f"     original: {ref}\n     int8:     {got}\n     difference: {diff:.1%}")
            if diff > MAX_CER:
                sys.exit(f"int8 transcript differs by {diff:.0%} (> {MAX_CER:.0%}); not publishing.")
        if not tests:
            print("  (no --test clips given: only features and model shapes were checked)")

        print("5/5 Writing", args.out)
        files = {}
        for key, name in (("encoder", "encoder.int8.onnx"), ("decoder", "ctc_decoder.int8.onnx")):
            files[key] = {"path": name, "bytes": (stage / name).stat().st_size, "sha256": sha256(stage / name)}
        version = hashlib.sha256((files["encoder"]["sha256"] + files["decoder"]["sha256"]).encode()).hexdigest()[:12]
        manifest = {
            "id": "indic-conformer-600m-multilingual-ctc-int8",
            "version": version,
            "source": f"https://huggingface.co/{REPO}",
            "license": "MIT (AI4Bharat)",
            "files": files,
            "io": io,
            "features": f,
            "languages": langs,
        }
        (stage / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        (stage / "NOTICE.txt").write_text(
            f"IndicConformer 600M multilingual by AI4Bharat, {manifest['source']}\n"
            "Released under the MIT License. Quantised to int8 for RideSaathi (CTC decoder only).\n",
            encoding="utf-8",
        )
        args.out.mkdir(parents=True, exist_ok=True)
        for item in stage.iterdir():
            shutil.copy2(item, args.out / item.name)
    total = sum(v["bytes"] for v in files.values())
    print(f"Done: model {version}, {total / 1e6:.0f} MB download, {len(langs)} languages: {', '.join(langs)}")


if __name__ == "__main__":
    main()
