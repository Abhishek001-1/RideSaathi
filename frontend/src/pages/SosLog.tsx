import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { SosDelivery, SosEvent } from "../api/types";
import { Icon, type IconName } from "../components/Icon";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { useApp } from "../state/AppContext";
import { t, type UIKey } from "../utils/languages";
import { formatPhone } from "../utils/phone";
import { isActiveAlert } from "../utils/sos";

const TRIGGER: Record<string, { label: UIKey; icon: IconName }> = {
  safe_word: { label: "safeWord", icon: "mic" },
  long_press: { label: "triggerShield", icon: "shield" },
  test: { label: "triggerTest", icon: "info" },
};

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const CALLING = new Set(["queued", "ringing", "in-progress"]);

/** A word for what happened to one message or call. */
function statusKey(d: SosDelivery): UIKey {
  if (d.confirmed || d.status === "confirmed") return "dConfirmed";
  if (d.status === "read") return "dRead";
  if (d.status === "delivered") return "dDelivered";
  if (d.status === "sent" || d.status === "queued" || d.status === "accepted" || d.status === "sending") {
    return d.channel === "call" ? "dCalling" : "dSent";
  }
  if (d.status === "simulated") return "dLogged";
  if (d.status === "completed") return "dAnswered";
  if (CALLING.has(d.status)) return "dCalling";
  if (d.status === "no-answer" || d.status === "busy" || d.status === "canceled") return "dNoAnswer";
  return "dFailed";
}

/** ✓ accepted · ✓✓ reached the contact · ✗ didn't · … still going · ○ only recorded (no SMS key). */
const TICK: Partial<Record<UIKey, { mark: string; tone: string }>> = {
  dSent: { mark: "✓", tone: "tick-sent" },
  dDelivered: { mark: "✓✓", tone: "tick-ok" },
  dRead: { mark: "✓✓", tone: "tick-ok" },
  dAnswered: { mark: "✓✓", tone: "tick-ok" },
  dConfirmed: { mark: "✓✓", tone: "tick-ok" },
  dCalling: { mark: "…", tone: "tick-sent" },
  dLogged: { mark: "○", tone: "tick-sent" },
  dNoAnswer: { mark: "✗", tone: "tick-bad" },
  dFailed: { mark: "✗", tone: "tick-bad" },
};

function Tick({ d, label, ui, suffix = "" }: { d: SosDelivery; label: string; ui: (k: UIKey) => string; suffix?: string }) {
  const key = statusKey(d);
  const tick = TICK[key] ?? { mark: "", tone: "" };
  return (
    <span className={`tick ${tick.tone}`}>
      <span aria-hidden="true">{tick.mark}</span> {label}: {ui(key)}
      {suffix}
    </span>
  );
}

/** Per contact: the latest SMS, WhatsApp and call result for the alert. */
function byContact(deliveries: SosDelivery[]) {
  const contacts = new Map<number, { name: string; phone: string; last: Partial<Record<SosDelivery["channel"], SosDelivery>>; calls: number }>();
  for (const d of deliveries) {
    if (d.purpose !== "alert") continue;
    const c = contacts.get(d.contact_index) ?? { name: d.contact_name, phone: d.phone, last: {}, calls: 0 };
    c.last[d.channel] = d; // Oldest first, so the last one wins.
    if (d.channel === "call") c.calls += 1;
    contacts.set(d.contact_index, c);
  }
  return [...contacts.entries()].sort(([a], [b]) => a - b).map(([, c]) => c);
}

const inProgress = (e: SosEvent) =>
  !e.cancelled_at &&
  (e.delivery === "sending" ||
    e.delivery === "sent" ||
    (e.deliveries ?? []).some((d) => CALLING.has(d.status) || d.status === "sent"));

/** Every alert, and what reached each contact (or was only recorded, without an SMS key). */
export function SosLog() {
  const { profile, notify } = useApp();
  const lang = profile?.passenger_lang ?? "en";
  const ui = (key: UIKey, vars?: Record<string, string>) => t(key, lang, vars);
  const [events, setEvents] = useState<SosEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.sosLog().then(setEvents).catch(() => setError(t("noConnection", lang)));
  }, [lang]);

  const markSafe = async (id: string) => {
    try {
      const updated = await api.cancelSos(id);
      setEvents((list) => list?.map((e) => (e.id === id ? { ...e, ...updated } : e)) ?? null);
      notify(ui("alertCancelled"));
      // The "you're safe" messages go out in the background; show them shortly.
      window.setTimeout(() => api.sosLog().then(setEvents).catch(() => undefined), 2000);
    } catch {
      notify(ui("couldntSend"), "error");
    }
  };

  // While calls are still going on, refresh so the passenger sees who picked up.
  const busy = events?.some(inProgress) ?? false;
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => api.sosLog().then(setEvents).catch(() => undefined), 5000);
    return () => window.clearInterval(id);
  }, [busy]);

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
              {e.deliveries?.length ? (
                <ul className="sos-contacts">
                  {byContact(e.deliveries).map((c) => (
                    <li key={c.phone} className="small">
                      <strong>{c.name || formatPhone(c.phone)}</strong>
                      {c.name && <span className="muted"> {formatPhone(c.phone)}</span>}
                      <div className="sos-channels">
                        {c.last.sms && <Tick d={c.last.sms} label="SMS" ui={ui} />}
                        {c.last.whatsapp && <Tick d={c.last.whatsapp} label="WhatsApp" ui={ui} />}
                        {c.last.call && (
                          <Tick d={c.last.call} label={ui("callLabel")} ui={ui} suffix={c.calls > 1 ? ` (×${c.calls})` : ""} />
                        )}
                      </div>
                      {c.last.call?.confirmed && (
                        <span className="pill pill-safe">
                          <Icon name="check" size={14} /> {ui("contactConfirmed", { name: c.name || formatPhone(c.phone) })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="small">
                  {ui("sentTo")}: {e.contact_name || "—"} {e.contact_phone && `(${formatPhone(e.contact_phone)})`}
                </div>
              )}
              {e.track_path || e.share_url ? (
                <a href={e.track_path || e.share_url} target="_blank" rel="noreferrer" className="small sos-link">
                  <Icon name="pin" size={16} /> {ui("liveLocation")}
                  {e.location_updated_at && (
                    <span className="muted"> · {ui("locationUpdated", { time: time(e.location_updated_at) })}</span>
                  )}
                </a>
              ) : (
                <span className="small muted">{ui("locationOff")}</span>
              )}
              {isActiveAlert(e) && (e.delivery === "failed" || e.delivery === "no_contact") && (
                <>
                  <Notice tone="error">{ui(e.delivery === "failed" ? "helpFailed" : "helpNoContact")}</Notice>
                  <a className="btn btn-danger btn-call112" href="tel:112">
                    📞 {ui("call112")}
                  </a>
                </>
              )}
              {isActiveAlert(e) && (
                <button type="button" className="btn btn-small btn-primary" onClick={() => void markSafe(e.id)}>
                  <Icon name="check" size={16} /> {ui("imSafeShort")}
                </button>
              )}
              {e.cancelled_at && (
                <span className="pill pill-safe">
                  <Icon name="check" size={14} /> {ui("markedSafe")} · {time(e.cancelled_at)}
                  {e.deliveries?.some((d) => d.purpose === "safe") && ` · ${ui("toldSafe")}`}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
