# Offline translation models

RideSaathi can translate with no internet, between English and the 22 scheduled languages of
India. It uses three of AI4Bharat's distilled **IndicTrans2** models
([MIT](https://github.com/AI4Bharat/IndicTrans2)), quantised to int8 and run on the phone by ONNX
Runtime. The app uses them only as a fallback, when the server can't be reached; online
translation is unchanged.

| Model | Translates | In the app |
|---|---|---|
| `indictrans2-indic-indic-dist-320M` | between Indian languages | Settings pack **Between Indian languages** |
| `indictrans2-en-indic-dist-200M` | English → Indian languages | Settings pack **English ↔ Indian languages** |
| `indictrans2-indic-en-dist-200M` | Indian languages → English | (same pack) |

A phone with only the English pack still translates between Indian languages, through English
(two models in a row, so a little less accurate; the app gives it lower confidence).

This folder turns the Hugging Face models into the files the app downloads, and makes the test
data that proves the app's JavaScript copy of the pipeline gives the same results as Python.

## Make the model files

The models are gated. While logged in to Hugging Face, open each one and accept its terms:

- https://huggingface.co/ai4bharat/indictrans2-indic-indic-dist-320M
- https://huggingface.co/ai4bharat/indictrans2-en-indic-dist-200M
- https://huggingface.co/ai4bharat/indictrans2-indic-en-dist-200M

Then:

```bash
cd tools/offline-mt
python -m venv .venv && .venv/Scripts/activate   # or: source .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
hf auth login                                    # paste a read token
python export_indictrans2.py --self-test         # optional, a few minutes, no download
python export_indictrans2.py                     # all three; or --model en-indic (or indic-en, indic-indic)
cd ../../frontend && npm test                    # now also replays each model's parity.json
```

Each export downloads the model (the 320M one is about 1.3 GB as float32), checks and converts
it; allow 10-30 minutes per model on a laptop. Each model gets its own folder in
`frontend/public/models/` (not committed), e.g. `indictrans2-en-indic-200M-int8/`:

| File | What it is |
|---|---|
| `encoder.ort`, `decoder.ort` | The model, int8, in ONNX Runtime's mobile (ORT) format |
| `src_spm.json`, `src_vocab.json`, `tgt_vocab.json` | Tokenizer: SentencePiece model and the model's dictionaries |
| `manifest.json` | Model settings, file sizes and SHA-256 sums, quality figures. The app reads this first |
| `parity.json` | Python's translations of the phrasebook, replayed by `npm test` |
| `required_operators.config` | Operator list, for building a reduced ONNX Runtime Mobile for a native app |

To host the files elsewhere (a CDN), build the frontend with `VITE_OFFLINE_MODEL_URL=https://…/`
pointing at the folder that holds the three model folders. That server must send CORS headers.

## How it runs on the phone

1. **Settings → Offline translation** offers the two packs. Download stores the files in the
   browser's Cache Storage (one cache per model). Each file is checked against the manifest's
   SHA-256, and the browser is asked to keep the storage (`navigator.storage.persist`).
2. When a request to the server fails (no network, server down), Home's destination and the
   ride conversation translate on the phone instead, with the model for that direction. The text
   goes through the same steps as IndicTransToolkit: `IndicProcessor.preprocess`, tokenizer,
   greedy decoding, decode, `postprocess`. This runs in a Web Worker with `onnxruntime-web`
   (WebAssembly); at most two models are in memory at once (an English ride needs both
   directions).
3. The result is labelled **Offline** and goes through the server's number check: if a number in
   the source is missing from the translation, the bubble gets the amber warning.

The `.ort` files are ONNX Runtime Mobile's format. `onnxruntime-web` reads the same files, so a
native Android/iOS build could use them with ONNX Runtime Mobile (`required_operators.config`
gives the operator list for a reduced build).

## What is checked, and how

| Check | Where |
|---|---|
| ONNX graphs (float32) give the same tokens as PyTorch `generate()`; logits within 1e-4 | `export_indictrans2.py` (fails the export) |
| int8 stays close to float32 (chrF ≥ 80 by default; the figure is in `manifest.json`) | `export_indictrans2.py` (fails the export) |
| The app's decoding loop in `onnxruntime-web` gives the same tokens as Python ONNX Runtime | `frontend/src/offline/engine.test.ts` (tiny random model) |
| Text processing (`indicProcessor.ts`) matches the Python reference on 418 sentences (English and all 22 languages), both directions | `indicProcessor.test.ts`, vectors from `gen_test_vectors.py` |
| English steps (`moses.ts`) match sacremoses on 674 sentences: normalise, tokenise, detokenise | `moses.test.ts`, vectors from `gen_moses_vectors.py` |
| The Python reference matches IndicTransToolkit, apart from the two fork bugs below | `gen_test_vectors.py --impl toolkit` (see below) |
| SentencePiece (`sentencepiece.ts`) matches the C++ library on 822 cases | `sentencepiece.test.ts`, vectors from `gen_spm_vectors.py` |
| The whole pipeline on each real model reproduces Python's translations | `offline.test.ts` (runs for each model folder that exists) |

## Decisions worth knowing

- **7-bit weights (`reduce_range`).** On x86 PCs without VNNI, ONNX Runtime's int8 kernels can
  saturate with full 8-bit weights. Python on a PC would then compute, and score, different
  numbers from what phones and browsers run. We saw this on the self-test model. With 7-bit
  weights every platform computes the same integers.
- **Greedy decoding**, not beam search: about 5× less work on a phone. Ride messages are short.
- **English text processing is sacremoses 0.2.0** (Moses punctuation normaliser, tokenizer and
  detokenizer), as IndicTransToolkit uses it. It is pinned in `requirements.txt`; a new version
  means running `gen_moses_vectors.py` again and fixing `moses.ts` until `npm test` passes.
- **Script normalisation follows the upstream Indic NLP Library**, not IndicTransToolkit's fork,
  which has two bugs: it writes `\1` into text that has a visarga after a digit (`9:30` becomes
  `\1ः30`), and it leaves the nukta normalisation as literal text. These are the only differences
  from the toolkit; `indic_processor_ref.py` explains them.
- **Kashmiri (Arabic script), Santali, Manipuri** are supported by the models; quality for these is
  lower than for the large languages (see the IndicTrans2 paper).
- **Regional languages** use their official fallback (Bhojpuri → Hindi, Khasi → English).

## Comparing with IndicTransToolkit

The toolkit is Cython with no Windows wheel, so the comparison runs it in Docker (from this
folder; the repository root is mounted because the corpus comes from the backend phrasebook):

```bash
python gen_test_vectors.py --out ref.json                      # this folder's reference
docker run --rm -v "$PWD/../..":/w -w /w/tools/offline-mt python:3.12-slim sh -c \
  "pip install -q IndicTransToolkit==1.1.1 'transformers<5' regex && python gen_test_vectors.py --impl toolkit --out toolkit.json"
# then diff ref.json and toolkit.json: only the two fork bugs above differ
pip install --no-deps --target ./upstream indic-nlp-library==0.92
python check_normalizers.py ./upstream                          # normalisers vs upstream: all equal
```

## Other scripts here

| Script | Makes |
|---|---|
| `indic_processor_ref.py` | Pure-Python IndicProcessor (the toolkit's is Cython, with no Windows wheel) |
| `gen_test_vectors.py` | `frontend/src/offline/__fixtures__/indic-processor.json` (runs the toolkit in Docker to compare) |
| `gen_moses_vectors.py` | `frontend/src/offline/mosesTables.json` and `__fixtures__/moses.json`, from sacremoses |
| `gen_indic_tables.py` | `frontend/src/offline/indicTables.json`: Python's `\s`, `\w`, `strip()`, punctuation sets |
| `check_normalizers.py` | Compares the reference's script normalisers with the upstream library |
| `gen_spm_vectors.py`, `spm_json.py` | SentencePiece test models and vectors; the JSON model format the app reads |
