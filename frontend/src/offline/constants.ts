/** Where the on-device models live, shared by the page and the worker. */
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

/**
 * The three distilled IndicTrans2 models, each exported to its own folder by
 * tools/offline-mt/export_indictrans2.py (keep ids and folders in step with its MODELS).
 */
export type ModelId = "indic-indic" | "en-indic" | "indic-en";
export const MODEL_FOLDERS: Record<ModelId, string> = {
  "indic-indic": "indictrans2-indic-indic-320M-int8",
  "en-indic": "indictrans2-en-indic-200M-int8",
  "indic-en": "indictrans2-indic-en-200M-int8",
};

/** What Settings offers: Indian languages among themselves, and English both ways. */
export type PackId = "indic" | "english";
export const PACKS: Record<PackId, ModelId[]> = {
  indic: ["indic-indic"],
  english: ["en-indic", "indic-en"],
};

/** The folder holding the model folders (VITE_OFFLINE_MODEL_URL to host them elsewhere). */
const configured = import.meta.env.VITE_OFFLINE_MODEL_URL || "/models/";
export const MODELS_BASE = new URL(configured.endsWith("/") ? configured : `${configured}/`, location.origin).href;
export const modelBase = (id: ModelId) => `${MODELS_BASE}${MODEL_FOLDERS[id]}/`;
export const manifestUrl = (id: ModelId) => `${modelBase(id)}manifest.json`;
export const fileUrl = (id: ModelId, f: ModelFile) => new URL(f.path, modelBase(id)).href;

/** One cache per model, so each can be removed alone; rs-offline-* survives service worker updates. */
export const modelCache = (id: ModelId) => `rs-offline-${id}-v1`;
/** The WebAssembly runtime and the worker script, shared by all models. */
export const RUNTIME_CACHE = "rs-offline-runtime-v1";
export const WASM_URL = new URL(wasmUrl, location.origin).href;

export interface ModelFile {
  path: string;
  bytes: number;
  sha256: string;
}

export interface ModelManifest {
  format: number;
  id: ModelId;
  model: string;
  revision: string;
  sources: string[];
  targets: string[];
  config: {
    decoderLayers: number;
    heads: number;
    headDim: number;
    bosId: number;
    padId: number;
    eosId: number;
    unkId: number;
    decoderStartId: number;
    maxSourceTokens: number;
  };
  files: Record<"encoder" | "decoder" | "srcSpm" | "srcVocab" | "tgtVocab", ModelFile>;
}
