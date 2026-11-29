import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Ride } from "../api/types";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { Icon } from "../components/Icon";
import { useApp } from "../state/AppContext";
import { nativeName, t } from "../utils/languages";

export function History() {
  const [rides, setRides] = useState<Ride[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { profile } = useApp();
  const lang = profile?.passenger_lang ?? "en";

  useEffect(() => {
    api.listRides().then(setRides).catch(() => setError("Can't load your rides."));
  }, []);

  return (
    <main className="page">
      <TopBar
        back
        title={t("yourRides", lang)}
        right={
          <Link to="/sos" className="link">
            {t("sosLog", lang)}
          </Link>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {rides?.length === 0 && (
        <div className="empty">
          <span className="chat-empty-icon">
            <Icon name="history" size={28} />
          </span>
          <p className="muted">{t("noRides", lang)}</p>
        </div>
      )}
      <ul className="list">
        {rides?.map((r) => (
          <li key={r.id}>
            <Link to={r.status === "ended" ? `/summary/${r.id}` : `/ride/${r.id}`} className="card card-link">
              <div className="row-between">
                <strong>{r.destination_text || t("conversation", lang)}</strong>
                <span className={`pill ${r.is_demo ? "demo" : r.status}`}>
                  {r.is_demo ? "demo" : t(r.status === "active" ? "ongoing" : "endedPill", lang)}
                </span>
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
