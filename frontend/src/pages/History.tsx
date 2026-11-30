import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Ride } from "../api/types";
import { Icon } from "../components/Icon";
import { Notice } from "../components/Notice";
import { Sheet } from "../components/Sheet";
import { TopBar } from "../components/TopBar";
import { useApp } from "../state/AppContext";
import { nativeName, t } from "../utils/languages";

/** Past rides, with delete for one ride or the whole history (privacy). */
export function History() {
  const { profile, notify } = useApp();
  const lang = profile?.passenger_lang ?? "en";
  const ui = (key: Parameters<typeof t>[0]) => t(key, lang);
  const [rides, setRides] = useState<Ride[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ ride: Ride | null } | null>(null);

  useEffect(() => {
    api.listRides().then(setRides).catch(() => setError(ui("noConnection")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doDelete = async () => {
    const target = confirm?.ride ?? null;
    setConfirm(null);
    try {
      if (target) {
        await api.deleteRide(target.id);
        setRides((list) => list?.filter((r) => r.id !== target.id) ?? null);
      } else {
        await api.deleteAllRides();
        setRides([]);
      }
      notify(ui("deleted"));
    } catch {
      notify(ui("couldntSend"), "error");
    }
  };

  return (
    <main className="page">
      <TopBar
        back
        title={ui("yourRides")}
        right={
          <Link to="/sos" className="link">
            {ui("sosLog")}
          </Link>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {rides?.length === 0 && (
        <div className="empty">
          <span className="chat-empty-icon">
            <Icon name="history" size={28} />
          </span>
          <p className="muted">{ui("noRides")}</p>
        </div>
      )}
      <ul className="list">
        {rides?.map((r) => (
          <li key={r.id} className="history-item">
            <Link to={r.status === "ended" ? `/summary/${r.id}` : `/ride/${r.id}`} className="card card-link">
              <div className="row-between">
                <strong>{r.destination_text || ui("conversation")}</strong>
                <span className={`pill ${r.is_demo ? "demo" : r.status}`}>
                  {r.is_demo ? "demo" : ui(r.status === "active" ? "ongoing" : "endedPill")}
                </span>
              </div>
              <div className="small muted">
                {nativeName(r.passenger_lang)} ⇄ {nativeName(r.driver_lang)} · {new Date(r.started_at).toLocaleString()}
              </div>
            </Link>
            <button
              type="button"
              className="icon-btn icon-btn-ghost history-delete"
              aria-label={`${ui("delete")}: ${r.destination_text || ui("conversation")}`}
              onClick={() => setConfirm({ ride: r })}
            >
              <Icon name="trash" size={18} />
            </button>
          </li>
        ))}
      </ul>
      {!!rides?.length && (
        <button type="button" className="btn btn-ghost btn-danger-text" onClick={() => setConfirm({ ride: null })}>
          <Icon name="trash" size={18} /> {ui("clearHistory")}
        </button>
      )}

      {confirm && (
        <Sheet title={ui(confirm.ride ? "deleteRideQ" : "clearHistoryQ")} onClose={() => setConfirm(null)}>
          <button type="button" className="btn btn-danger" onClick={() => void doDelete()}>
            <Icon name="trash" size={18} /> {ui("delete")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)}>
            {ui("cancel")}
          </button>
        </Sheet>
      )}
    </main>
  );
}
