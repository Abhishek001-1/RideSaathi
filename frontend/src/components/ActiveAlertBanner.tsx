import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { LangCode, SosEvent } from "../api/types";
import { useApp } from "../state/AppContext";
import { t } from "../utils/languages";
import { isActiveAlert } from "../utils/sos";
import { Icon } from "./Icon";

/**
 * Shown outside the ride screen while an alert is still sharing the location (e.g. after a
 * test alert, or once the ride screen was closed), so "I'm safe" is always one tap away.
 */
export function ActiveAlertBanner({ lang }: { lang: LangCode }) {
  const { notify } = useApp();
  const [active, setActive] = useState<SosEvent | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .sosLog()
      .then((log) => setActive(log.find(isActiveAlert) ?? null))
      .catch(() => undefined);
  }, []);

  if (!active) return null;

  const markSafe = async () => {
    setBusy(true);
    try {
      await api.cancelSos(active.id);
      setActive(null);
      notify(t("alertCancelled", lang));
    } catch {
      notify(t("couldntSend", lang), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="alert-banner" role="status">
      <span className="sos-dot sos-dot-inline" aria-hidden="true" />
      <span className="small">{t("alertActive", lang)}</span>
      <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={() => void markSafe()}>
        <Icon name="check" size={16} /> {t("imSafeShort", lang)}
      </button>
      {(active.delivery === "failed" || active.delivery === "no_contact") && (
        <a className="btn btn-danger btn-call112" href="tel:112">
          📞 {t("call112", lang)}
        </a>
      )}
    </div>
  );
}
