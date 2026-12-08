import { useEffect, useSyncExternalStore } from "react";
import { acquireEngine, getEngineState, getModelState, installedLangs, subscribe, transcribe } from "../offline/stt/store";
import { modelLang } from "../offline/stt/core";
import { langByCode } from "../utils/languages";
import type { LangCode } from "../api/types";

/**
 * On-device speech-to-text (IndicConformer). `keepLoaded` loads the model now and keeps it in
 * memory while true, so the first sentence isn't slowed by a 10–30 s model load.
 */
export function useOfflineStt(keepLoaded = false) {
  const model = useSyncExternalStore(subscribe, getModelState);
  const engine = useSyncExternalStore(subscribe, getEngineState);
  const installed = model.status === "installed";

  useEffect(() => (keepLoaded && installed ? acquireEngine() : undefined), [keepLoaded, installed]);

  /** The model language for one of ours, or null if the installed model can't hear it. */
  const langFor = (code: LangCode): LangCode | null => {
    const m = modelLang(code, langByCode(code).fallback);
    return m && installedLangs().includes(m) ? m : null;
  };

  return { model, engine, installed, langFor, transcribe };
}
