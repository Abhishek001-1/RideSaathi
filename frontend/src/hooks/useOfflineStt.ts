import { useEffect, useSyncExternalStore } from "react";
import { acquireEngine, getEngineState, getModelState, installedLangs, prepareLang, subscribe, transcribe, warmEngine } from "../offline/stt/store";
import { modelLang } from "../offline/stt/core";
import { langByCode } from "../utils/languages";
import type { LangCode } from "../api/types";

/**
 * On-device speech-to-text (IndicConformer). `keepLoaded` loads the model now and keeps it in
 * memory while true, so the first sentence isn't slowed by a 10–30 s model load. `keepWarm` starts
 * only the runtime (no model), while online, so the model can still start once the connection drops.
 */
export function useOfflineStt(keepLoaded = false, keepWarm = false, langs: LangCode[] = []) {
  const model = useSyncExternalStore(subscribe, getModelState);
  const engine = useSyncExternalStore(subscribe, getEngineState);
  const installed = model.status === "installed";

  useEffect(() => (keepWarm && installed ? warmEngine() : undefined), [keepWarm, installed]);
  useEffect(() => (keepLoaded && installed ? acquireEngine() : undefined), [keepLoaded, installed]);
  // Languages this screen will hear: load their parts (English) with the model, not on the first sentence.
  const langKey = langs.join(",");
  useEffect(() => {
    if (!keepLoaded || !installed || (engine !== "loading" && engine !== "ready")) return;
    for (const code of langKey.split(",")) {
      const m = code ? modelLang(code as LangCode, langByCode(code as LangCode).fallback) : null;
      if (m && installedLangs().includes(m)) prepareLang(m);
    }
  }, [keepLoaded, installed, engine, langKey]);

  /** The model language for one of ours, or null if the installed model can't hear it. */
  const langFor = (code: LangCode): LangCode | null => {
    const m = modelLang(code, langByCode(code).fallback);
    return m && installedLangs().includes(m) ? m : null;
  };

  return { model, engine, installed, langFor, transcribe };
}
