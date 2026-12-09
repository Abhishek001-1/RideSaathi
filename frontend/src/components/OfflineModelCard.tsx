import { useEffect, useReducer } from "react";
import type { LangCode } from "../api/types";
import {
  cancelDownload,
  deletePack,
  downloadPack,
  getPackStatus,
  isDownloading,
  refreshModelStatus,
  subscribeModelStatus,
  type PackId,
} from "../offline/modelStore";
import { t } from "../utils/languages";
import { Icon } from "./Icon";
import { Notice } from "./Notice";

const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
type Ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => string;

function Pack({ pack, title, ui }: { pack: PackId; title: string; ui: Ui }) {
  const status = getPackStatus(pack);
  return (
    <div className="offline-pack">
      <h3 className="settings-subtitle">{title}</h3>
      {status.state === "checking" && <p className="muted small">…</p>}
      {status.state === "unavailable" && <p className="muted small">{status.message}</p>}
      {status.state === "error" && <Notice tone="error">{status.message}</Notice>}
      {(status.state === "absent" || status.state === "error") && (
        <button
          type="button"
          className="btn btn-primary btn-small"
          disabled={!navigator.onLine || isDownloading()}
          onClick={() => void downloadPack(pack).catch(() => undefined)}
        >
          {ui("offlineDownload", { size: status.state === "absent" && status.bytes ? mb(status.bytes) : "…" })}
        </button>
      )}
      {status.state === "downloading" && (
        <>
          <p className="small" aria-live="polite">
            {ui("offlineDownloading", { pct: String(Math.floor((100 * status.loaded) / Math.max(1, status.total))) })}
          </p>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={status.total} aria-valuenow={status.loaded}>
            <div style={{ width: `${(100 * status.loaded) / Math.max(1, status.total)}%` }} />
          </div>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => cancelDownload(pack)}>
            {ui("cancel")}
          </button>
        </>
      )}
      {status.state === "ready" && (
        <>
          <p className="small">
            <Icon name="check" size={16} /> {ui("offlineReady", { size: mb(status.bytes) })}
          </p>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void deletePack(pack)}>
            <Icon name="trash" size={16} /> {ui("offlineRemove")}
          </button>
        </>
      )}
    </div>
  );
}

/** Settings: download, progress and removal of the on-device translation models. */
export function OfflineModelCard({ lang }: { lang: LangCode }) {
  const ui: Ui = (key, vars) => t(key, lang, vars);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const unsubscribe = subscribeModelStatus(rerender);
    void refreshModelStatus();
    return unsubscribe;
  }, []);

  const someAbsent = getPackStatus("indic").state === "absent" || getPackStatus("english").state === "absent";
  return (
    <div className="settings-pad">
      <p className="muted small">{ui("offlineModelHint")}</p>
      <Pack pack="indic" title={ui("offlinePackIndic")} ui={ui} />
      <Pack pack="english" title={ui("offlinePackEnglish")} ui={ui} />
      {someAbsent && <p className="muted small">{ui("offlineWifiHint")}</p>}
    </div>
  );
}
