import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Ride } from "../api/types";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { nativeName } from "../utils/languages";

export function History() {
  const [rides, setRides] = useState<Ride[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listRides().then(setRides).catch(() => setError("Can't load your rides."));
  }, []);

  return (
    <main className="page">
      <TopBar
        title="Your rides"
        right={
          <Link to="/sos" className="link">
            SOS log
          </Link>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {rides?.length === 0 && <p className="muted">No rides yet.</p>}
      <ul className="list">
        {rides?.map((r) => (
          <li key={r.id}>
            <Link to={r.status === "ended" ? `/summary/${r.id}` : `/ride/${r.id}`} className="card card-link">
              <div className="row-between">
                <strong>{r.destination_text || "Conversation"}</strong>
                <span className={`pill ${r.status}`}>{r.is_demo ? "demo" : r.status}</span>
              </div>
              <div className="small muted">
                {nativeName(r.passenger_lang)} ⇄ {nativeName(r.driver_lang)} · {new Date(r.started_at).toLocaleString()}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
