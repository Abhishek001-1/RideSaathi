"""Exports AI4Bharat's distilled IndicTrans2 models for on-device translation:

    indic-indic   indictrans2-indic-indic-dist-320M   between the 22 scheduled languages
    en-indic      indictrans2-en-indic-dist-200M      English -> those languages
    indic-en      indictrans2-indic-en-dist-200M      those languages -> English

    hf auth login            # once; accept each model's terms on huggingface.co first
    python export_indictrans2.py                     # all three
    python export_indictrans2.py --model en-indic    # one
    python export_indictrans2.py --self-test         # no download: small random models

Produces, for each model, a folder in --out (default frontend/public/models/), e.g.
indictrans2-en-indic-200M-int8/, holding:

    encoder.ort, decoder.ort   int8 (dynamic quantisation), ONNX Runtime (Mobile) format
    src_spm.json               the source SentencePiece model, for sentencepiece.ts
    src_vocab.json, tgt_vocab.json   the model's dictionaries (dict.SRC/TGT.json)
    parity.json                reference translations the app's tests replay
    manifest.json              file sizes and hashes, model shape, quality numbers
    required_operators.config  operator list, for a reduced ONNX Runtime Mobile build

Graphs. The encoder graph returns, for every decoder layer, the cross-attention keys and
values of the source sentence, so they are computed once per sentence. The decoder graph
runs one step: the last token and the self-attention cache in, logits and the grown cache
out. It is written against the model's own modules (layer norms, projections, positions),
so it does not depend on transformers' cache classes.

Checks: ONNX greedy decoding (float32) must reproduce PyTorch's generate() token for
token, and the int8 model must stay close to float32 (chrF floor, --min-chrf); either
failure stops the export. parity.json then lets the app's tests (npm test) check that the
JavaScript tokenizer, text processing and onnxruntime-web reproduce these translations.
"""

from __future__ import annotations

import argparse
from itertools import zip_longest
import hashlib
import importlib
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))

MODELS_DIR = ROOT / "frontend" / "public" / "models"
OPSET = 17
# Public copies of the model's code, used only by --self-test (the model repo is gated).
CODE_URL = "https://raw.githubusercontent.com/AI4Bharat/IndicTrans2/main/huggingface_interface/{}"

# The 22 scheduled languages, in the scripts the app uses.
LANGUAGES = [
    "asm_Beng", "ben_Beng", "brx_Deva", "doi_Deva", "gom_Deva", "guj_Gujr", "hin_Deva", "kan_Knda",
    "kas_Arab", "mai_Deva", "mal_Mlym", "mar_Deva", "mni_Mtei", "npi_Deva", "ory_Orya", "pan_Guru",
    "san_Deva", "sat_Olck", "snd_Arab", "tam_Taml", "tel_Telu", "urd_Arab",
]
ENGLISH = "eng_Latn"

# The three distilled IndicTrans2 models: id -> (Hugging Face repo, output folder, sources,
# targets). The ids and folders must match frontend/src/offline/constants.ts.
MODELS = {
    "indic-indic": ("ai4bharat/indictrans2-indic-indic-dist-320M", "indictrans2-indic-indic-320M-int8", LANGUAGES, LANGUAGES),
    "en-indic": ("ai4bharat/indictrans2-en-indic-dist-200M", "indictrans2-en-indic-200M-int8", [ENGLISH], LANGUAGES),
    "indic-en": ("ai4bharat/indictrans2-indic-en-dist-200M", "indictrans2-indic-en-200M-int8", LANGUAGES, [ENGLISH]),
}


# --- Graph wrappers -----------------------------------------------------------------


def _heads(x: torch.Tensor, n_heads: int) -> torch.Tensor:
    b, t, d = x.shape
    return x.view(b, t, n_heads, d // n_heads).transpose(1, 2)


def _attend(q: torch.Tensor, k: torch.Tensor, v: torch.Tensor, mask: torch.Tensor | None) -> torch.Tensor:
    scores = torch.matmul(q, k.transpose(-1, -2))
    if mask is not None:
        scores = scores + mask
    out = torch.matmul(torch.softmax(scores, dim=-1), v)
    b, h, t, dh = out.shape
    return out.transpose(1, 2).reshape(b, t, h * dh)


class EncoderGraph(nn.Module):
    """input_ids, attention_mask -> cross-attention key/value for each decoder layer."""

    def __init__(self, model: nn.Module):
        super().__init__()
        self.encoder = model.model.encoder
        self.layers = model.model.decoder.layers
        self.n_heads = model.config.decoder_attention_heads

    def forward(self, input_ids, attention_mask):
        hidden = self.encoder(input_ids=input_ids, attention_mask=attention_mask, return_dict=True).last_hidden_state
        out = []
        for layer in self.layers:
            out.append(_heads(layer.encoder_attn.k_proj(hidden), self.n_heads))
            out.append(_heads(layer.encoder_attn.v_proj(hidden), self.n_heads))
        return tuple(out)


class DecoderStepGraph(nn.Module):
    """One decoding step with a self-attention cache (IndicTransDecoder.forward, unrolled)."""

    def __init__(self, model: nn.Module):
        super().__init__()
        self.decoder = model.model.decoder
        self.lm_head = model.lm_head
        self.n_heads = model.config.decoder_attention_heads
        self.padding_idx = self.decoder.padding_idx

    def forward(self, input_ids, encoder_attention_mask, *cache):
        dec = self.decoder
        n = len(dec.layers)
        past, cross = cache[: 2 * n], cache[2 * n :]
        # As a tensor, so the traced graph reads the cache length at run time.
        past_len = torch._shape_as_tensor(past[0])[2]

        x = dec.embed_tokens(input_ids) * dec.embed_scale
        # Sinusoidal position of this token: padding_idx + 1 + number of earlier tokens.
        pos = dec.embed_positions.weights.index_select(0, (past_len + self.padding_idx + 1).view(1))
        x = x + pos.unsqueeze(0)
        if dec.layernorm_embedding is not None:
            x = dec.layernorm_embedding(x)

        cross_mask = (1.0 - encoder_attention_mask[:, None, None, :].to(x.dtype)) * torch.finfo(x.dtype).min
        presents = []
        for i, layer in enumerate(dec.layers):
            pre = layer.normalize_before
            # Self-attention over the cache plus this token (no mask needed for one query).
            residual = x
            h = layer.self_attn_layer_norm(x) if pre else x
            sa = layer.self_attn
            k = torch.cat([past[2 * i], _heads(sa.k_proj(h), self.n_heads)], dim=2)
            v = torch.cat([past[2 * i + 1], _heads(sa.v_proj(h), self.n_heads)], dim=2)
            h = sa.out_proj(_attend(_heads(sa.q_proj(h) * sa.scaling, self.n_heads), k, v, None))
            x = residual + h
            if not pre:
                x = layer.self_attn_layer_norm(x)
            presents += [k, v]
            # Cross-attention, keys and values from the encoder graph.
            residual = x
            h = layer.encoder_attn_layer_norm(x) if pre else x
            ca = layer.encoder_attn
            h = ca.out_proj(_attend(_heads(ca.q_proj(h) * ca.scaling, self.n_heads), cross[2 * i], cross[2 * i + 1], cross_mask))
            x = residual + h
            if not pre:
                x = layer.encoder_attn_layer_norm(x)
            # Feed-forward
            residual = x
            h = layer.final_layer_norm(x) if pre else x
            h = layer.fc2(layer.activation_fn(layer.fc1(h)))
            x = residual + h
            if not pre:
                x = layer.final_layer_norm(x)
        if dec.layer_norm is not None:
            x = dec.layer_norm(x)
        logits = self.lm_head(x)[:, -1, :]
        return (logits, *presents)


def export_graphs(model: nn.Module, work: Path) -> tuple[Path, Path]:
    cfg = model.config
    n = cfg.decoder_layers
    h = cfg.decoder_attention_heads
    dh = cfg.decoder_embed_dim // h
    src = torch.tensor([[5, 6, 7, 8, 9, 2]], dtype=torch.long)
    mask = torch.ones_like(src)

    enc_path = work / "encoder.fp32.onnx"
    enc_out = [f"cross_{kind}_{i}" for i in range(n) for kind in ("key", "value")]
    # The wrappers must be in eval mode: export restores each wrapper's mode afterwards,
    # recursively, and a fresh nn.Module is in training mode (dropout on in the shared model).
    torch.onnx.export(
        EncoderGraph(model).eval(), (src, mask), str(enc_path), opset_version=OPSET, dynamo=False,
        input_names=["input_ids", "attention_mask"], output_names=enc_out,
        dynamic_axes={"input_ids": {0: "batch", 1: "src_len"}, "attention_mask": {0: "batch", 1: "src_len"},
                      **{o: {0: "batch", 2: "src_len"} for o in enc_out}},
    )

    dec_path = work / "decoder.fp32.onnx"
    past_names = [f"past_{kind}_{i}" for i in range(n) for kind in ("key", "value")]
    cross_names = [f"cross_{kind}_{i}" for i in range(n) for kind in ("key", "value")]
    present_names = [f"present_{kind}_{i}" for i in range(n) for kind in ("key", "value")]
    past = [torch.zeros(1, h, 3, dh) for _ in past_names]
    cross = [torch.zeros(1, h, src.shape[1], dh) for _ in cross_names]
    torch.onnx.export(
        DecoderStepGraph(model).eval(), (torch.tensor([[7]]), mask, *past, *cross), str(dec_path),
        opset_version=OPSET, dynamo=False,
        input_names=["input_ids", "encoder_attention_mask", *past_names, *cross_names],
        output_names=["logits", *present_names],
        dynamic_axes={
            "input_ids": {0: "batch"}, "encoder_attention_mask": {0: "batch", 1: "src_len"}, "logits": {0: "batch"},
            **{p: {0: "batch", 2: "past_len"} for p in past_names},
            **{c: {0: "batch", 2: "src_len"} for c in cross_names},
            **{p: {0: "batch", 2: "total_len"} for p in present_names},
        },
    )
    model.eval()
    assert not any(m.training for m in model.modules()), "export left the model in training mode"
    return enc_path, dec_path


# --- Decoding -----------------------------------------------------------------------


class OnnxTranslator:
    """Greedy decoding with the two graphs, the same loop as frontend/src/offline/engine.ts."""

    def __init__(self, encoder: Path, decoder: Path, cfg):
        import onnxruntime as ort

        opts = ort.SessionOptions()
        opts.log_severity_level = 3
        self.enc = ort.InferenceSession(str(encoder), opts, providers=["CPUExecutionProvider"])
        self.dec = ort.InferenceSession(str(decoder), opts, providers=["CPUExecutionProvider"])
        self.n = cfg.decoder_layers
        self.h = cfg.decoder_attention_heads
        self.dh = cfg.decoder_embed_dim // self.h
        self.start = cfg.decoder_start_token_id
        self.eos = cfg.eos_token_id
        self.enc_names = [o.name for o in self.enc.get_outputs()]

    def generate(self, input_ids: list[int], max_new: int) -> list[int]:
        ids = np.array([input_ids], dtype=np.int64)
        mask = np.ones_like(ids)
        cross = dict(zip(self.enc_names, self.enc.run(None, {"input_ids": ids, "attention_mask": mask})))
        past = {f"past_{k}_{i}": np.zeros((1, self.h, 0, self.dh), np.float32) for i in range(self.n) for k in ("key", "value")}
        token, out = self.start, []
        for _ in range(max_new):
            res = self.dec.run(None, {"input_ids": np.array([[token]], np.int64), "encoder_attention_mask": mask, **past, **cross})
            token = int(np.argmax(res[0][0]))
            if token == self.eos:
                break
            out.append(token)
            past = {f"past_{k}_{i}": res[1 + 2 * i + j] for i in range(self.n) for j, k in enumerate(("key", "value"))}
        return out


def max_new_tokens(src_len: int) -> int:
    """Keep in step with engine.ts. The position table has max_target_positions + 2 rows."""
    return min(250, int(src_len * 2.5) + 10)


def torch_greedy(model, input_ids: list[int], max_new: int) -> list[int]:
    ids = torch.tensor([input_ids])
    with torch.no_grad():
        out = model.generate(
            input_ids=ids, attention_mask=torch.ones_like(ids), num_beams=1, do_sample=False,
            max_new_tokens=max_new, min_length=0, use_cache=True,
        )[0].tolist()
    cfg = model.config
    if out and out[0] == cfg.decoder_start_token_id:
        out = out[1:]
    if cfg.eos_token_id in out:
        out = out[: out.index(cfg.eos_token_id)]
    return [t for t in out if t != cfg.pad_token_id]


# --- Quantisation and ORT format -----------------------------------------------------


def quantize(src: Path, dst: Path, per_channel: bool) -> None:
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from onnxruntime.quantization.shape_inference import quant_pre_process

    prepped = src.with_suffix(".prep.onnx")
    quant_pre_process(str(src), str(prepped), skip_symbolic_shape=True)
    # reduce_range: 7-bit weights. On x86 without VNNI, ONNX Runtime's u8 x s8 kernels
    # (VPMADDUBSW) can saturate with full-range weights, so Python on a PC would compute
    # (and score) different numbers from the phone/browser runtime. With 7-bit weights no
    # sum can saturate, and every platform computes the same integers.
    quantize_dynamic(
        str(prepped), str(dst), weight_type=QuantType.QInt8, per_channel=per_channel,
        reduce_range=True, op_types_to_quantize=["MatMul", "Gather"],
    )
    prepped.unlink()


def to_ort_format(onnx_dir: Path) -> None:
    """ONNX Runtime (Mobile) format, optimised for portable CPU kernels (ARM and WebAssembly)."""
    subprocess.run(
        [sys.executable, "-m", "onnxruntime.tools.convert_onnx_models_to_ort", str(onnx_dir),
         "--optimization_style", "Fixed", "--target_platform", "arm"],
        check=True,
    )


# --- Helpers ------------------------------------------------------------------------


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def chrf(hyp: str, ref: str) -> float:
    try:
        from sacrebleu.metrics import CHRF

        return CHRF().sentence_score(hyp, [ref]).score
    except ImportError:
        return 100.0 if hyp == ref else 0.0


def load_code_module(snapshot: Path | None):
    """The model's remote code, imported as a package (it uses a relative import)."""
    pkg = Path(tempfile.mkdtemp()) / "it2code"
    pkg.mkdir()
    (pkg / "__init__.py").write_text("")
    for name in ("configuration_indictrans.py", "modeling_indictrans.py"):
        if snapshot is not None:
            shutil.copy(snapshot / name, pkg / name)
        else:
            import urllib.request

            with urllib.request.urlopen(CODE_URL.format(name)) as r:
                (pkg / name).write_bytes(r.read())
    sys.path.insert(0, str(pkg.parent))
    return importlib.import_module("it2code.modeling_indictrans"), importlib.import_module("it2code.configuration_indictrans")


# --- Self-test ----------------------------------------------------------------------


def self_test(work: Path) -> None:
    """Exports random small models in every architecture variant and checks ONNX == PyTorch."""
    from transformers import GenerationMixin

    modeling, configuration = load_code_module(None)

    # AutoModelForSeq2SeqLM adds generate() to remote code; imported directly, add it here.
    class Model(modeling.IndicTransForConditionalGeneration, GenerationMixin):
        pass

    torch.manual_seed(0)
    variants = [
        dict(encoder_normalize_before=True, decoder_normalize_before=True, layernorm_embedding=True, activation_function="gelu"),
        dict(encoder_normalize_before=False, decoder_normalize_before=False, layernorm_embedding=False, activation_function="relu"),
        dict(encoder_normalize_before=True, decoder_normalize_before=True, layernorm_embedding=False,
             activation_function="gelu", share_decoder_input_output_embed=True),
    ]
    for vi, variant in enumerate(variants):
        cfg = configuration.IndicTransConfig(
            encoder_vocab_size=300, decoder_vocab_size=200, encoder_embed_dim=64, decoder_embed_dim=64,
            encoder_layers=2, decoder_layers=3, encoder_attention_heads=4, decoder_attention_heads=4,
            encoder_ffn_dim=128, decoder_ffn_dim=128, max_source_positions=256, max_target_positions=256,
            attn_implementation="eager", **variant,
        )
        model = Model(cfg).eval()
        # Random init gives near-uniform logits; sharpen them so greedy decoding is decisive
        # and an argmax flip would point to a real difference.
        with torch.no_grad():
            model.lm_head.weight.mul_(8.0)
            model.lm_head.weight[cfg.eos_token_id] -= 0.5
        d = work / f"selftest{vi}"
        d.mkdir(parents=True, exist_ok=True)
        enc, dec = export_graphs(model, d)
        onnx = OnnxTranslator(enc, dec, cfg)
        rng = np.random.default_rng(vi)
        checked = 0
        for _ in range(12):
            src = [int(t) for t in rng.integers(4, 300, size=int(rng.integers(3, 30)))] + [cfg.eos_token_id]
            want = torch_greedy(model, src, 40)
            got = onnx.generate(src, 40)
            assert got == want, f"variant {vi}: ONNX {got} != PyTorch {want}"
            checked += len(want)
        # Teacher-forced: every step's logits against the model's own forward pass.
        worst = 0.0
        for _ in range(4):
            src = [int(t) for t in rng.integers(4, 300, size=12)] + [cfg.eos_token_id]
            tgt = [int(t) for t in rng.integers(4, 200, size=15)]
            ids = np.array([src], np.int64)
            mask = np.ones_like(ids)
            cross = dict(zip(onnx.enc_names, onnx.enc.run(None, {"input_ids": ids, "attention_mask": mask})))
            past = {f"past_{k}_{i}": np.zeros((1, onnx.h, 0, onnx.dh), np.float32) for i in range(onnx.n) for k in ("key", "value")}
            with torch.no_grad():
                ref = model(input_ids=torch.tensor([src]), attention_mask=torch.ones(1, len(src), dtype=torch.long),
                            decoder_input_ids=torch.tensor([[cfg.decoder_start_token_id] + tgt[:-1]])).logits[0].numpy()
            for step, token in enumerate([cfg.decoder_start_token_id] + tgt[:-1]):
                res = onnx.dec.run(None, {"input_ids": np.array([[token]], np.int64), "encoder_attention_mask": mask, **past, **cross})
                worst = max(worst, float(np.abs(res[0][0] - ref[step]).max() / (np.abs(ref[step]).max() + 1e-9)))
                past = {f"past_{k}_{i}": res[1 + 2 * i + j] for i in range(onnx.n) for j, k in enumerate(("key", "value"))}
        assert worst < 1e-4, f"variant {vi}: step logits differ by {worst:.2e} (relative)"
        int8 = d / "decoder.int8.onnx"
        quantize(dec, int8, per_channel=True)
        quantize(enc, d / "encoder.int8.onnx", per_channel=True)
        OnnxTranslator(d / "encoder.int8.onnx", int8, cfg).generate(src, 20)  # loads and runs
        print(f"self-test variant {vi} ({variant}): greedy output identical on 12 sentences ({checked} tokens); "
              f"teacher-forced logits within {worst:.1e} (relative)")
        if vi == 0:
            write_tiny_fixture(model, d, rng)
    print("self-test passed")


TINY_FIXTURE = ROOT / "frontend" / "src" / "offline" / "__fixtures__" / "tiny-model"


def write_tiny_fixture(model, work: Path, rng) -> None:
    """A tiny random int8 ORT model and its greedy outputs, for engine.test.ts: the browser
    decoding loop (onnxruntime-web) must give the same tokens as Python ONNX Runtime."""
    cfg = model.config
    d = work / "tiny"
    d.mkdir(exist_ok=True)
    enc32, dec32 = work / "encoder.fp32.onnx", work / "decoder.fp32.onnx"
    quantize(enc32, d / "encoder.onnx", per_channel=True)
    quantize(dec32, d / "decoder.onnx", per_channel=True)
    to_ort_format(d)
    translator = OnnxTranslator(d / "encoder.ort", d / "decoder.ort", cfg)
    cases = []
    for _ in range(6):
        src = [int(t) for t in rng.integers(4, 300, size=int(rng.integers(3, 20)))] + [cfg.eos_token_id]
        cases.append({"input_ids": src, "output_ids": translator.generate(src, max_new_tokens(len(src)))})
    TINY_FIXTURE.mkdir(parents=True, exist_ok=True)
    for name in ("encoder.ort", "decoder.ort"):
        shutil.copy(d / name, TINY_FIXTURE / name)
    config = {
        "decoderLayers": cfg.decoder_layers, "heads": cfg.decoder_attention_heads,
        "headDim": cfg.decoder_embed_dim // cfg.decoder_attention_heads, "eosId": cfg.eos_token_id,
        "padId": cfg.pad_token_id, "bosId": cfg.bos_token_id, "unkId": 3,
        "decoderStartId": cfg.decoder_start_token_id, "maxSourceTokens": 256,
    }
    (TINY_FIXTURE / "expected.json").write_text(json.dumps({"config": config, "cases": cases}, indent=1) + "\n")
    print(f"wrote {TINY_FIXTURE}")


# --- Real export --------------------------------------------------------------------


def corpus_pairs(sources: list[str], targets: list[str]) -> list[tuple[str, str, str]]:
    """(text, src, tgt): every phrasebook line of each source language, into two target
    languages; with one source language (English), into every target; with one target,
    into that. Interleaved, so that --max-sentences still covers every language."""
    from gen_test_vectors import corpus

    if len(sources) == 1:  # English: every sentence into one language, then the next
        lang, sentences = sources[0], corpus().get(sources[0], [])
        return [(sent, lang, targets[(si + hop) % len(targets)]) for hop in range(len(targets)) for si, sent in enumerate(sentences)]
    per_lang = []
    for li, lang in enumerate(sources):
        pairs = []
        for si, sent in enumerate(corpus().get(lang, [])):
            hops = {0} if len(targets) == 1 else {1 + si % 7, 8 + si % 13}
            for hop in sorted(hops):
                tgt = targets[(li + hop) % len(targets)]
                if tgt != lang:
                    pairs.append((sent, lang, tgt))
        per_lang.append(pairs)
    return [p for row in zip_longest(*per_lang) for p in row if p is not None]


def export(args, model_id: str) -> None:
    repo, folder, sources, targets = MODELS[model_id]
    from huggingface_hub import HfApi, snapshot_download
    from huggingface_hub.errors import GatedRepoError
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    import indic_processor_ref as ip
    from spm_json import spm_to_json

    try:
        # Pin the commit first, then download plain files into --downloads. The Hugging Face
        # cache uses symlinks, which Windows refuses without Developer Mode (WinError 1314).
        revision = HfApi().model_info(repo, revision=args.revision).sha
        snapshot = Path(args.downloads) / folder
        snapshot_download(repo, revision=revision, local_dir=snapshot)
    except GatedRepoError:
        sys.exit(
            f"{repo} is gated: open https://huggingface.co/{repo} while logged in, accept the "
            "terms, then run `hf auth login` here."
        )
    print(f"model {repo} @ {revision}")

    tokenizer = AutoTokenizer.from_pretrained(snapshot, trust_remote_code=True)
    model = AutoModelForSeq2SeqLM.from_pretrained(
        snapshot, trust_remote_code=True, attn_implementation="eager", torch_dtype=torch.float32
    ).eval()
    cfg = model.config
    gen_cfg = json.loads((snapshot / "generation_config.json").read_text()) if (snapshot / "generation_config.json").exists() else {}
    unsupported = {k: v for k, v in gen_cfg.items() if k in (
        "repetition_penalty", "no_repeat_ngram_size", "bad_words_ids", "forced_bos_token_id",
        "forced_eos_token_id", "suppress_tokens", "begin_suppress_tokens", "length_penalty") and v not in (None, 1.0, 0, [])}
    if unsupported:
        print(f"WARNING: generation_config sets {unsupported}; the on-device greedy loop does not apply these")

    work = Path(args.work or tempfile.mkdtemp(prefix="it2-export-"))
    work.mkdir(parents=True, exist_ok=True)
    out = Path(args.out) / folder
    out.mkdir(parents=True, exist_ok=True)

    print("exporting float32 graphs ...")
    enc32, dec32 = export_graphs(model, work)

    pairs = corpus_pairs(sources, targets)[: args.max_sentences]
    prepared = []
    for text, src, tgt in pairs:
        p, entities = ip.preprocess(text, src, tgt)
        ids = tokenizer([p], truncation=True, return_attention_mask=False)["input_ids"][0]
        prepared.append((text, src, tgt, p, entities, ids))

    print(f"checking float32 ONNX against PyTorch on {len(prepared)} sentences ...")
    onnx32 = OnnxTranslator(enc32, dec32, cfg)
    fp32_out, mismatches = [], 0
    for text, src, tgt, p, entities, ids in prepared:
        want = torch_greedy(model, ids, max_new_tokens(len(ids)))
        got = onnx32.generate(ids, max_new_tokens(len(ids)))
        if got != want:
            mismatches += 1
            print(f"  float32 mismatch: {text!r}\n    torch {want}\n    onnx  {got}")
        fp32_out.append(want)
    if mismatches > max(1, len(prepared) // 100):
        sys.exit(f"float32 ONNX disagrees with PyTorch on {mismatches}/{len(prepared)} sentences")

    print("quantising to int8 ...")
    int8_dir = work / "int8"
    int8_dir.mkdir(exist_ok=True)
    quantize(enc32, int8_dir / "encoder.onnx", args.per_channel)
    quantize(dec32, int8_dir / "decoder.onnx", args.per_channel)
    print("converting to ORT format ...")
    to_ort_format(int8_dir)

    onnx8 = OnnxTranslator(int8_dir / "encoder.ort", int8_dir / "decoder.ort", cfg)
    records, scores, exact, times = [], [], 0, []
    for (text, src, tgt, p, entities, ids), ref_ids in zip(prepared, fp32_out):
        t0 = time.perf_counter()
        out_ids = onnx8.generate(ids, max_new_tokens(len(ids)))
        times.append(time.perf_counter() - t0)
        decoded = tokenizer.batch_decode([out_ids], skip_special_tokens=True, clean_up_tokenization_spaces=True)[0]
        ref_decoded = tokenizer.batch_decode([ref_ids], skip_special_tokens=True, clean_up_tokenization_spaces=True)[0]
        translation = ip.postprocess(decoded, tgt, entities)
        reference = ip.postprocess(ref_decoded, tgt, entities)
        exact += out_ids == ref_ids
        scores.append(chrf(translation, reference))
        records.append({
            "text": text, "src": src, "tgt": tgt, "prepared": p, "input_ids": ids,
            "output_ids": out_ids, "decoded": decoded, "translation": translation, "float32": reference,
        })
    quality = {
        "sentences": len(records),
        "int8_same_as_float32": round(exact / len(records), 3),
        "int8_chrf_vs_float32": round(float(np.mean(scores)), 1),
        "cpu_seconds_per_sentence": round(float(np.median(times)), 3),
    }
    print(f"int8 quality: {quality}")
    if quality["int8_chrf_vs_float32"] < args.min_chrf:
        sys.exit(f"int8 chrF {quality['int8_chrf_vs_float32']} < {args.min_chrf}: try --per-channel")

    # Files for the app.
    for name in ("encoder.ort", "decoder.ort"):
        shutil.copy(int8_dir / name, out / name)
    for cfg_file in int8_dir.glob("required_operators*.config"):
        shutil.copy(cfg_file, out / "required_operators.config")
    shutil.copy(snapshot / "dict.SRC.json", out / "src_vocab.json")
    shutil.copy(snapshot / "dict.TGT.json", out / "tgt_vocab.json")
    (out / "src_spm.json").write_text(json.dumps(spm_to_json(snapshot / "model.SRC"), ensure_ascii=False), encoding="utf-8")
    (out / "parity.json").write_text(json.dumps(records, ensure_ascii=False, indent=0), encoding="utf-8")

    special = {t: tokenizer.convert_tokens_to_ids(t) for t in ("<s>", "<pad>", "</s>", "<unk>")}
    manifest = {
        "format": 1,
        "id": model_id,
        "model": repo,
        "revision": revision,
        "license": "MIT (AI4Bharat IndicTrans2)",
        "quantization": f"int8 dynamic (7-bit weights), {'per-channel' if args.per_channel else 'per-tensor'}",
        "runtime": "onnxruntime (ORT format)",
        "sources": sources,
        "targets": targets,
        "config": {
            "decoderLayers": cfg.decoder_layers,
            "heads": cfg.decoder_attention_heads,
            "headDim": cfg.decoder_embed_dim // cfg.decoder_attention_heads,
            "bosId": special["<s>"], "padId": special["<pad>"], "eosId": special["</s>"], "unkId": special["<unk>"],
            "decoderStartId": cfg.decoder_start_token_id,
            "maxSourceTokens": int(getattr(tokenizer, "model_max_length", 256) or 256) if getattr(tokenizer, "model_max_length", 0) < 10_000 else 256,
        },
        "quality": quality,
        "files": {},
        "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    for key, name in (("encoder", "encoder.ort"), ("decoder", "decoder.ort"), ("srcSpm", "src_spm.json"),
                      ("srcVocab", "src_vocab.json"), ("tgtVocab", "tgt_vocab.json")):
        path = out / name
        manifest["files"][key] = {"path": name, "bytes": path.stat().st_size, "sha256": sha256(path)}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    total = sum(f["bytes"] for f in manifest["files"].values())
    print(f"done: {out} ({total / 1e6:.0f} MB to download)")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", choices=[*MODELS, "all"], default="all",
                        help="indic-indic, en-indic (English -> Indian), indic-en (Indian -> English), or all")
    parser.add_argument("--revision", default=None, help="model commit to pin (default: latest)")
    parser.add_argument("--out", default=str(MODELS_DIR), help="each model goes in its own folder here")
    parser.add_argument("--work", default=None, help="folder for float32 intermediates (default: temp)")
    parser.add_argument(
        "--downloads", default=str(Path.home() / ".cache" / "ridesaathi-offline-mt"),
        help="where the Hugging Face models are downloaded (outside OneDrive; reused by later runs)",
    )
    parser.add_argument("--max-sentences", type=int, default=400)
    parser.add_argument("--per-channel", action=argparse.BooleanOptionalAction, default=True)
    parser.add_argument("--min-chrf", type=float, default=80.0, help="fail if int8 drifts further from float32")
    parser.add_argument("--self-test", action="store_true", help="random small models; needs no download")
    args = parser.parse_args()
    if args.self_test:
        self_test(Path(args.work or tempfile.mkdtemp(prefix="it2-selftest-")))
    else:
        for model_id in MODELS if args.model == "all" else [args.model]:
            export(args, model_id)


if __name__ == "__main__":
    main()
