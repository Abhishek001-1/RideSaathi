"""Converts a SentencePiece .model file to the JSON read by frontend/src/offline/sentencepiece.ts."""

from __future__ import annotations

import base64
from pathlib import Path

from sentencepiece import sentencepiece_model_pb2 as pb

MODEL_TYPES = {1: "unigram", 2: "bpe", 3: "word", 4: "char"}


def spm_to_json(path: Path) -> dict:
    proto = pb.ModelProto()
    proto.ParseFromString(Path(path).read_bytes())
    model_type = MODEL_TYPES[proto.trainer_spec.model_type]
    if model_type not in ("unigram", "bpe"):
        raise ValueError(f"{path}: {model_type} models are not supported")
    norm = proto.normalizer_spec
    if proto.trainer_spec.treat_whitespace_as_suffix:
        raise ValueError(f"{path}: treat_whitespace_as_suffix is not supported")
    return {
        "type": model_type,
        "byteFallback": proto.trainer_spec.byte_fallback,
        "unkId": proto.trainer_spec.unk_id,
        # [piece, score, type]: 1 normal, 2 unknown, 3 control, 4 user-defined, 5 unused, 6 byte
        "pieces": [[p.piece, p.score, p.type] for p in proto.pieces],
        "normalizer": {
            "name": norm.name,
            "addDummyPrefix": norm.add_dummy_prefix,
            "removeExtraWhitespaces": norm.remove_extra_whitespaces,
            "escapeWhitespaces": norm.escape_whitespaces,
            "charsmap": base64.b64encode(norm.precompiled_charsmap).decode("ascii"),
        },
    }
