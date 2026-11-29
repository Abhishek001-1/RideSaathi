import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { RideSummary } from "../api/types";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { localeOf, nativeName } from "../utils/languages";

/** After a ride: 2–3 local phrases you used, so you slowly need the app less. */
export function Summary() {
  const { id = "" } = useParams();
  const [summary, setSummary] = useState<RideSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tts = useSpeechSynthesis();

  useEffect(() => {
    api.summary(id).then(setSummary).catch(() => setError("Can't load the ride summary."));
  }, [id]);

  return (
    <main className="page">
      <TopBar />
      {error && <Notice tone="error">{error}</Notice>}
      {summary && (
        <>
          <h1>Ride complete 🎉</h1>
          <p className="muted">
            {summary.message_count} messages translated.
            {summary.learned_phrases.length > 0
              ? ` Learn these ${nativeName(summary.ride.driver_lang)} phrases for next time:`
              : " Use a quick phrase next time and we'll help you learn it."}
          </p>
          <ul className="learn">
            {summary.learned_phrases.map((p) => (
              <li key={p.key}>
                <div className="learn-driver" lang={summary.ride.driver_lang}>
                  {p.driver_text}
                </div>
                <div className="muted" lang={summary.ride.passenger_lang}>
                  {p.passenger_text}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Listen"
                  onClick={() => tts.speak(p.driver_text, localeOf(summary.ride.driver_lang), { rate: 0.8 })}
                >
                  ▶︎
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <Link to={`/ride/${id}`} className="btn">
              View conversation
            </Link>
            <Link to="/" className="btn btn-primary">
              New ride
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
