# Offline speech-to-text model

RideSaathi understands speech with no internet using **IndicConformer 600M multilingual** by AI4Bharat
(MIT license) for the 22 scheduled Indian languages. Regional languages use their official fallback
(Chhattisgarhi → Hindi). English is not covered.

The model runs in the browser (onnxruntime-web, in a worker). This folder turns AI4Bharat's release into
the files the app downloads: an int8 encoder (about 600 MB), an int8 CTC decoder and `manifest.json`.

## 1. Build the model files (once per model update)

Needs Python 3.11+, about 6 GB free RAM (close Chrome and other big apps) and 6 GB of disk.

1. Accept the terms on <https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual> (sign in first).
2. Install and log in:
   ```
   python -m venv .venv-stt
   .venv-stt\Scripts\pip install -r tools/offline-stt/requirements.txt
   .venv-stt\Scripts\hf auth login
   ```
3. Record 2–3 short real clips (16-bit WAV, e.g. a Hindi and a Kannada ride sentence), then:
   ```
   .venv-stt\Scripts\python tools/offline-stt/prepare_model.py --out frontend/public/models/indic-conformer ^
       --test hi:clips/hi.wav --test kn:clips/kn.wav
   ```
   The script checks the browser's log-mel features against the model's own preprocessor and the int8
   transcripts against the original. If a check fails it writes nothing.

## 2. Host the files

The `--out` folder must be served next to `manifest.json`. `frontend/public/models/` is git-ignored.

| Setup | What to do |
|---|---|
| Local dev / docker-compose | Leave it in `frontend/public/models/indic-conformer`: served at `/models/indic-conformer/` (the default) |
| Render or any production host | Upload the folder to storage with CORS (e.g. your own **public Hugging Face model repo**, Cloudflare R2, S3) and build with `VITE_OFFLINE_STT_URL=https://…/` |

Example with Hugging Face: create a public model repo, upload the three files plus `NOTICE.txt`, then set
`VITE_OFFLINE_STT_URL=https://huggingface.co/<you>/ridesaathi-indic-conformer-int8/resolve/main/` as an
environment variable on Render (it is passed to the Docker build).

## 3. Use it

Settings → **Offline speech** → Download (Wi-Fi), then **Try it**. During a ride, when the server can't be
reached, every turn in a supported language is written down on the phone.

## Notes

- Multi-threading needs cross-origin isolation: `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: credentialless` are set in nginx, FastAPI (`web.py`) and Vite. Without them
  (e.g. Safari) it still works, single-threaded and slower.
- A new `--out` build has a new `version` in `manifest.json`. Phones keep the old model (still working offline)
  and Settings shows **Update** until the user downloads the new one.
