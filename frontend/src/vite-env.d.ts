/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where the offline speech model is hosted (folder with manifest.json). Default: /models/indic-conformer/ */
  readonly VITE_OFFLINE_STT_URL?: string;
  /** Where the offline translation models are hosted (one folder per model). Default: /models/ */
  readonly VITE_OFFLINE_MODEL_URL?: string;
}
