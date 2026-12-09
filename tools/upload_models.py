"""Publish the offline models to a public Hugging Face repo, so any deployment (Render) and any
phone can download them: frontend/public/models/ is not in git, so the deployed app has none.

    hf auth login                      # a token with WRITE access
    python tools/upload_models.py --repo <user>/ridesaathi-offline-models

Then build the frontend with (Render: the service's environment variables):
    VITE_OFFLINE_MODEL_URL=https://huggingface.co/<repo>/resolve/main/
    VITE_OFFLINE_STT_URL=https://huggingface.co/<repo>/resolve/main/indic-conformer/

Re-run after rebuilding a model: unchanged files are skipped.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

MODELS = Path(__file__).resolve().parent.parent / "frontend" / "public" / "models"
FOLDERS = [
    "indictrans2-indic-indic-320M-int8",
    "indictrans2-en-indic-200M-int8",
    "indictrans2-indic-en-200M-int8",
    "indic-conformer",
]

CARD = """---
license: other
license_name: mixed-mit-and-cc-by-4.0
tags: [onnx, translation, automatic-speech-recognition, indic, offline]
---

# RideSaathi offline models

int8 ONNX copies of open models, prepared for on-device use in the RideSaathi web app
(onnxruntime-web). Each folder has a `manifest.json` with file sizes and SHA-256 sums.

| Folder | Model | Licence |
|---|---|---|
| `indictrans2-indic-indic-320M-int8` | [AI4Bharat IndicTrans2 Indic-Indic distilled 320M](https://huggingface.co/ai4bharat/indictrans2-indic-indic-dist-320M) | MIT |
| `indictrans2-en-indic-200M-int8` | [AI4Bharat IndicTrans2 En-Indic distilled 200M](https://huggingface.co/ai4bharat/indictrans2-en-indic-dist-200M) | MIT |
| `indictrans2-indic-en-200M-int8` | [AI4Bharat IndicTrans2 Indic-En distilled 200M](https://huggingface.co/ai4bharat/indictrans2-indic-en-dist-200M) | MIT |
| `indic-conformer` (encoder, CTC decoder) | [AI4Bharat IndicConformer 600M multilingual](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) | MIT |
| `indic-conformer/parakeet-…onnx` (English) | [NVIDIA Parakeet TDT-CTC 110M](https://catalog.ngc.nvidia.com/orgs/nvidia/teams/nemo/models/parakeet-tdt_ctc-110m), CTC branch exported by [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | CC-BY-4.0 |

Changes from the originals: converted to ONNX and quantised to int8; nothing was retrained.
The conversion scripts are `tools/offline-mt` and `tools/offline-stt` in the RideSaathi repository.
"""


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", required=True, help="<user>/<name>, created public if missing")
    args = ap.parse_args()
    from huggingface_hub import HfApi

    missing = [f for f in FOLDERS if not (MODELS / f / "manifest.json").exists()]
    if missing:
        raise SystemExit(f"Build these first: {', '.join(missing)}")
    stt = json.loads((MODELS / "indic-conformer" / "manifest.json").read_text(encoding="utf-8"))
    if "english" not in stt.get("files", {}):
        raise SystemExit("indic-conformer has no English yet: run tools/offline-stt/add_english.py first")

    api = HfApi()
    api.create_repo(args.repo, repo_type="model", private=False, exist_ok=True)
    api.upload_file(path_or_fileobj=CARD.encode(), path_in_repo="README.md", repo_id=args.repo, commit_message="Model card")
    for folder in FOLDERS:
        print(f"Uploading {folder} …", flush=True)
        api.upload_folder(
            repo_id=args.repo,
            folder_path=MODELS / folder,
            path_in_repo=folder,
            commit_message=f"Upload {folder}",
        )
    base = f"https://huggingface.co/{args.repo}/resolve/main/"
    print("Done. Build the frontend with:")
    print(f"  VITE_OFFLINE_MODEL_URL={base}")
    print(f"  VITE_OFFLINE_STT_URL={base}indic-conformer/")


if __name__ == "__main__":
    main()
