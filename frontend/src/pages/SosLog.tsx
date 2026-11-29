import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { SosEvent } from "../api/types";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";

const TRIGGER_LABEL: Record<string, string> = {
  safe_word: "🗣 Safe word",
  long_press: "🛡 Shield held",
  test: "🧪 Test alert",
};

/** Prototype SOS delivery is simulated: every alert is recorded here. */
export function SosLog() {
  const [events, setEvents] = useState<SosEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.sosLog().then(setEvents).catch(() => setError("Can't load the SOS log."));
  }, []);

  return (
    <main className="page">
      <TopBar back title="SOS log" />
      <Notice>
        Prototype: alerts are logged here instead of sent by SMS. In the full app your trusted contact gets this
        link.
      </Notice>
      {error && <Notice tone="error">{error}</Notice>}
      {events?.length === 0 && <p className="muted">No alerts yet.</p>}
      <ul className="list">
        {events?.map((e) => (
          <li key={e.id} className="card">
            <div className="row-between">
              <strong>{TRIGGER_LABEL[e.trigger] ?? e.trigger}</strong>
              <span className="muted small">{new Date(e.created_at).toLocaleString()}</span>
            </div>
            <div className="small">
              To: {e.contact_name || "—"} {e.contact_phone && `(${e.contact_phone})`} · delivery: {e.delivery}
            </div>
            {e.share_url ? (
              <a href={e.share_url} target="_blank" rel="noreferrer" className="small">
                📍 Live location
              </a>
            ) : (
              <span className="small muted">Location unavailable (permission off)</span>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
