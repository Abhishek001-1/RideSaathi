/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where the offline speech model is hosted (folder with manifest.json). Default: /models/indic-conformer/ */
  readonly VITE_OFFLINE_STT_URL?: string;
}
