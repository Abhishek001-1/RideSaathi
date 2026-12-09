import { useEffect, useState } from "react";
import type { LangCode } from "../api/types";
import { useClipListener } from "../hooks/useClipListener";
import { useOfflineStt } from "../hooks/useOfflineStt";
import { cancelDownload, downloadModel, remoteVersion, removeModel } from "../offline/stt/store";
import { nativeName, uiLang } from "../utils/languages";
import { Icon } from "./Icon";

const TEXT = {
  en: {
    title: "Offline speech",
    intro: "Understand speech with no internet, in English and 22 Indian languages. One-time download of about {mb} MB: use Wi-Fi.",
    download: "Download",
    cancel: "Cancel",
    ready: "Ready on this phone ({mb} MB)",
    loading: "Starting… (can take up to 30 s)",
    failed: "This phone couldn't run offline speech. It may not have enough memory.",
    tryIt: "Try it",
    listening: "Say a sentence in {lang}…",
    heard: "Heard ({s} s):",
    nothing: "Nothing heard. Try again, a little louder.",
    remove: "Remove",
    update: "Update",
    unsupported: "Offline speech doesn't support {lang}.",
    weakPhone: "This phone has little memory, so offline speech may be slow or not work.",
    notDownloaded: "No internet. To keep talking offline, download Offline speech in Settings. Typing and quick phrases still work.",
    langNotOffline: "No internet, and {lang} can't be understood offline. Use typing or quick phrases.",
    translateNotDownloaded: "No internet, and {from} → {to} can't be translated on this phone yet. In Settings → Offline translation, download “{pack}”. Quick phrases still work.",
    translateFailed: "Couldn't translate on this phone: {why}",
  },
  hi: {
    title: "ऑफ़लाइन आवाज़",
    intro: "बिना इंटरनेट के अंग्रेज़ी और 22 भारतीय भाषाओं में बोली समझें। एक बार लगभग {mb} MB डाउनलोड: Wi-Fi इस्तेमाल करें।",
    download: "डाउनलोड करें",
    cancel: "रद्द करें",
    ready: "इस फ़ोन पर तैयार ({mb} MB)",
    loading: "शुरू हो रहा है… (30 सेकंड तक लग सकते हैं)",
    failed: "यह फ़ोन ऑफ़लाइन आवाज़ नहीं चला सका। शायद मेमोरी कम है।",
    tryIt: "आज़माएँ",
    listening: "{lang} में एक वाक्य बोलें…",
    heard: "सुना ({s} सेकंड):",
    nothing: "कुछ सुनाई नहीं दिया। फिर से, थोड़ा ज़ोर से बोलें।",
    remove: "हटाएँ",
    update: "अपडेट करें",
    unsupported: "ऑफ़लाइन आवाज़ {lang} नहीं समझती।",
    weakPhone: "इस फ़ोन में मेमोरी कम है, इसलिए ऑफ़लाइन आवाज़ धीमी हो सकती है या न चले।",
    notDownloaded: "इंटरनेट नहीं है। बिना इंटरनेट बात करने के लिए Settings में ऑफ़लाइन आवाज़ डाउनलोड करें। टाइप करना और झटपट वाक्य अब भी चलते हैं।",
    langNotOffline: "इंटरनेट नहीं है, और {lang} ऑफ़लाइन नहीं समझी जाती। टाइप करें या झटपट वाक्य इस्तेमाल करें।",
    translateNotDownloaded: "इंटरनेट नहीं है, और इस फ़ोन पर अभी {from} → {to} अनुवाद नहीं हो सकता। Settings → बिना इंटरनेट अनुवाद में “{pack}” डाउनलोड करें। झटपट वाक्य अब भी चलते हैं।",
    translateFailed: "इस फ़ोन पर अनुवाद नहीं हो सका: {why}",
  },
} as const;
type Key = keyof (typeof TEXT)["en"];

/** English and Hindi for now (Hindi-script regional languages use Hindi); others fall back to English. */
export function offlineText(lang: LangCode, key: Key, vars: Record<string, string> = {}): string {
  const text: string = (uiLang(lang) === "hi" ? TEXT.hi : TEXT.en)[key];
  return Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(v), text);
}
export const offlineSpeechTitle = (lang: LangCode) => offlineText(lang, "title");

const mb = (bytes: number) => String(Math.round(bytes / 1e6));
const APPROX_BYTES = 800e6;

/** Settings: download, test and remove the on-device speech model. */
export function OfflineSpeech({ lang, testLang }: { lang: LangCode; testLang: LangCode }) {
  const s = (key: Key, vars?: Record<string, string>) => offlineText(lang, key, vars);
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);
  // The model is kept in memory only during a test.
  const stt = useOfflineStt(testing || busy);
  const [heard, setHeard] = useState<{ text: string; ms: number } | null>(null);
  const [error, setError] = useState("");
  const modelLang = stt.langFor(testLang);
  const lowMemory = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4;

  const clips = useClipListener(testing && !busy, (wav) => {
    if (!modelLang) return;
    setBusy(true);
    const started = performance.now();
    stt
      .transcribe(wav, modelLang)
      .then((r) => setHeard({ text: r.text, ms: performance.now() - started }))
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        setBusy(false);
        setTesting(false);
      });
  });

  const { model, engine } = stt;
  const installedVersion = model.status === "installed" ? model.version : "";
  const [hasUpdate, setHasUpdate] = useState(false);
  useEffect(() => {
    if (!installedVersion || !navigator.onLine) return;
    let live = true;
    void remoteVersion().then((v) => live && setHasUpdate(Boolean(v && v !== installedVersion)));
    return () => {
      live = false;
    };
  }, [installedVersion]);

  const download = () => {
    setError("");
    downloadModel().catch((e: Error) => setError(e.message));
  };

  return (
    <div className="settings-pad">
      {model.status === "checking" && <p className="muted small">…</p>}

      {(model.status === "absent" || model.status === "error") && (
        <>
          <p className="muted small">{s("intro", { mb: mb(APPROX_BYTES) })}</p>
          {lowMemory && <p className="small">{s("weakPhone")}</p>}
          <button type="button" className="btn btn-outline" onClick={download}>
            <Icon name="mic" size={18} /> {s("download")}
          </button>
        </>
      )}

      {model.status === "downloading" && (
        <>
          <div className="progress" role="progressbar" aria-valuenow={Math.round((model.loaded / model.total) * 100)}>
            <div style={{ width: `${(model.loaded / model.total) * 100}%` }} />
          </div>
          <div className="row">
            <span className="muted small">
              {mb(model.loaded)} / {mb(model.total)} MB
            </span>
            <button type="button" className="btn btn-small" onClick={cancelDownload}>
              {s("cancel")}
            </button>
          </div>
        </>
      )}

      {model.status === "installed" && (
        <>
          <p className="small">
            <Icon name="check" size={16} /> {s("ready", { mb: mb(model.bytes) })}
          </p>
          {engine === "loading" && <p className="muted small">{s("loading")}</p>}
          {engine === "failed" && <p className="small">{s("failed")}</p>}
          {!modelLang && <p className="muted small">{s("unsupported", { lang: nativeName(testLang) })}</p>}
          {testing && <p className="small">{busy ? "…" : s("listening", { lang: nativeName(testLang) })}</p>}
          {heard && (
            <p className="small">
              {heard.text ? `${s("heard", { s: (heard.ms / 1000).toFixed(1) })} “${heard.text}”` : s("nothing")}
            </p>
          )}
          <div className="row">
            <button
              type="button"
              className="btn btn-outline"
              disabled={!modelLang || busy || clips.error !== null}
              onClick={() => {
                setHeard(null);
                setError("");
                setTesting((t) => !t);
              }}
            >
              <Icon name="mic" size={18} /> {testing ? s("cancel") : s("tryIt")}
            </button>
            {hasUpdate && (
              <button type="button" className="btn btn-small" disabled={testing || busy} onClick={download}>
                {s("update")}
              </button>
            )}
            <button type="button" className="btn btn-small" disabled={testing || busy} onClick={() => void removeModel()}>
              <Icon name="trash" size={16} /> {s("remove")}
            </button>
          </div>
        </>
      )}

      {(error || model.status === "error") && <p className="small">{error || (model.status === "error" ? model.message : "")}</p>}
    </div>
  );
}
