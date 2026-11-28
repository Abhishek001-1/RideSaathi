import { useState } from "react";
import type { LangCode, Message } from "../api/types";
import { LANGUAGES, nativeName, t } from "../utils/languages";

interface Props {
  message: Message;
  passengerLang: LangCode;
  onPlay: (m: Message) => void;
  onAskRepeat: (m: Message) => void;
  onRetranslate: (m: Message, lang: LangCode) => void;
  onConfirmAmount: (m: Message, ok: boolean) => void;
}

const formatAmount = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

export function ChatBubble({ message: m, passengerLang, onPlay, onAskRepeat, onRetranslate, onConfirmAmount }: Props) {
  const [menu, setMenu] = useState(false);
  const mine = m.speaker === "passenger";
  const who = mine ? t("you", passengerLang) : t("driver", passengerLang);
  const askAmount = m.speaker === "driver" && m.amounts.length > 0 && m.amount_confirmed === null;

  if (m.unclear) {
    return (
      <div className={`bubble-row ${mine ? "mine" : "theirs"}`}>
        <div className="bubble bubble-unclear">
          <div className="bubble-who">{who}</div>
          <div className="bubble-main">⚠️ {t("cantHear", passengerLang)}</div>
          {m.original_text && <div className="bubble-orig">{m.original_text}</div>}
          {m.notice && m.notice !== "Couldn't hear clearly" && <div className="bubble-notice">{m.notice}</div>}
          <button type="button" className="btn btn-small" onClick={() => onAskRepeat(m)}>
            🔁 {t("askRepeat", passengerLang)}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`bubble-row ${mine ? "mine" : "theirs"}`}>
      <div
        className={`bubble ${m.low_confidence ? "bubble-amber" : ""} ${!m.translation ? "bubble-untranslated" : ""}`}
        onClick={() => m.original_text && setMenu((v) => !v)}
      >
        <div className="bubble-who">
          {who}
          {m.kind === "quick_phrase" && <span className="tag">quick</span>}
          {m.kind === "destination" && <span className="tag">destination</span>}
          {m.overlapping && <span className="tag tag-warn">overlapping speech</span>}
        </div>

        {/* Large text: what the reader of this bubble needs. The passenger reads the
            driver's words translated, and sees their own words as the driver heard them. */}
        <div className="bubble-main" lang={m.target_lang}>
          {m.translation ?? m.original_text}
        </div>
        {m.translation && (
          <div className="bubble-orig" lang={m.source_lang}>
            {m.original_text}
          </div>
        )}
        {m.notice && <div className="bubble-notice">{m.notice}</div>}

        {askAmount && (
          <div className="amount" onClick={(e) => e.stopPropagation()}>
            <div className="amount-big">{formatAmount(m.amounts[0])}</div>
            <div className="amount-q">Driver said {formatAmount(m.amounts[0])}. Correct?</div>
            <div className="row">
              <button type="button" className="btn btn-small btn-primary" onClick={() => onConfirmAmount(m, true)}>
                ✓ Yes
              </button>
              <button type="button" className="btn btn-small" onClick={() => onConfirmAmount(m, false)}>
                ✗ No, ask again
              </button>
            </div>
          </div>
        )}
        {m.amounts.length > 0 && m.amount_confirmed !== null && (
          <div className={`amount-done ${m.amount_confirmed ? "ok" : "no"}`}>
            {formatAmount(m.amounts[0])} {m.amount_confirmed ? "confirmed" : "not confirmed"}
          </div>
        )}

        <div className="bubble-actions" onClick={(e) => e.stopPropagation()}>
          {m.translation && (
            <button type="button" className="icon-btn" aria-label="Play aloud" onClick={() => onPlay(m)}>
              ▶︎
            </button>
          )}
        </div>

        {menu && (
          <div className="retranslate" onClick={(e) => e.stopPropagation()}>
            <div className="retranslate-title">Wrong language? Re-translate as…</div>
            <div className="chips">
              {LANGUAGES.filter((l) => l.code !== m.source_lang).map((l) => (
                <button
                  type="button"
                  key={l.code}
                  className="chip"
                  onClick={() => {
                    setMenu(false);
                    onRetranslate(m, l.code);
                  }}
                >
                  {nativeName(l.code)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
