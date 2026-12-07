import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { RideSummary } from "../api/types";
import { Icon } from "../components/Icon";
import { Notice } from "../components/Notice";
import { TopBar } from "../components/TopBar";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useApp } from "../state/AppContext";
import { localeOf, nativeName, t } from "../utils/languages";

/** After a ride: what to learn next in the driver's language, and what you already say yourself. */
export function Summary() {
  const { id = "" } = useParams();
  const { profile } = useApp();
  const [summary, setSummary] = useState<RideSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tts = useSpeechSynthesis();
  const lang = summary?.ride.passenger_lang ?? profile?.passenger_lang ?? "en";
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, lang, vars);

  useEffect(() => {
    api.summary(id).then(setSummary).catch(() => setError(t("noConnection", profile?.passenger_lang ?? "en")));
  }, [id, profile?.passenger_lang]);

  return (
    <main className="page">
      <TopBar />
      {error && <Notice tone="error">{error}</Notice>}
      {summary && (
        <>
          <div className="summary-head">
            <span className="chat-empty-icon">
              <Icon name="check" size={30} />
            </span>
            <h1>{ui("rideComplete")}</h1>
          </div>
          <p className="muted">
            {ui("messagesTranslated", { n: String(summary.message_count) })}{" "}
            {summary.learned_phrases.length > 0 && ui("learnThese", { lang: nativeName(summary.ride.driver_lang) })}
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
                  <Icon name="play" size={18} />
                </button>
              </li>
            ))}
          </ul>
          {summary.known_phrases.length > 0 && (
            <>
              <p className="muted">{ui("knownThese", { lang: nativeName(summary.ride.driver_lang) })}</p>
              <ul className="known">
                {summary.known_phrases.map((p) => (
                  <li key={p.key} lang={summary.ride.driver_lang}>
                    <Icon name="check" size={16} />
                    {p.driver_text}
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="row">
            <Link to={`/ride/${id}`} className="btn">
              {ui("viewConversation")}
            </Link>
            <Link to="/" className="btn btn-primary">
              {ui("newRide")}
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
