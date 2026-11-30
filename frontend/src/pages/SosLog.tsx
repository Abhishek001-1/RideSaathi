import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { SosEvent } from "../api/types";
import { Icon, type IconName } from "../components/Icon";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { useApp } from "../state/AppContext";
import { t, type UIKey } from "../utils/languages";

const TRIGGER: Record<string, { label: UIKey; icon: IconName }> = {
  safe_word: { label: "safeWord", icon: "mic" },
  long_press: { label: "triggerShield", icon: "shield" },
  test: { label: "triggerTest", icon: "info" },
};

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Prototype SOS delivery is simulated: every alert is recorded here. */
export function SosLog() {
  const { profile } = useApp();
  const lang = profile?.passenger_lang ?? "en";
  const ui = (key: UIKey, vars?: Record<string, string>) => t(key, lang, vars);
  const [events, setEvents] = useState<SosEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.sosLog().then(setEvents).catch(() => setError(t("noConnection", lang)));
  }, [lang]);

  return (
    <main className="page">
      <TopBar back title={ui("sosLog")} />
      <Notice>{ui("sosPrototypeNote")}</Notice>
      {error && <Notice tone="error">{error}</Notice>}
      {events?.length === 0 && (
        <div className="empty">
          <span className="chat-empty-icon">
            <Icon name="shield" size={28} />
          </span>
          <p className="muted">{ui("noAlerts")}</p>
        </div>
      )}
      <ul className="list">
        {events?.map((e) => {
          const kind = TRIGGER[e.trigger] ?? { label: "triggerShield" as UIKey, icon: "shield" as IconName };
          return (
            <li key={e.id} className="card">
              <div className="row-between">
                <strong className="sos-kind">
                  <Icon name={kind.icon} size={18} /> {ui(kind.label)}
                </strong>
                <span className="muted small">{new Date(e.created_at).toLocaleString()}</span>
              </div>
              <div className="small">
                {ui("sentTo")}: {e.contact_name || "—"} {e.contact_phone && `(${e.contact_phone})`} · {e.delivery}
              </div>
              {e.share_url ? (
                <a href={e.share_url} target="_blank" rel="noreferrer" className="small sos-link">
                  <Icon name="pin" size={16} /> {ui("liveLocation")}
                  {e.location_updated_at && (
                    <span className="muted"> · {ui("locationUpdated", { time: time(e.location_updated_at) })}</span>
                  )}
                </a>
              ) : (
                <span className="small muted">{ui("locationOff")}</span>
              )}
              {e.cancelled_at && (
                <span className="pill pill-safe">
                  <Icon name="check" size={14} /> {ui("markedSafe")} · {time(e.cancelled_at)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
