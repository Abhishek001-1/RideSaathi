import { useState } from "react";
import type { LangCode, Message } from "../api/types";
import { LANGUAGES, nativeName, t } from "../utils/languages";
import { Icon } from "./Icon";

interface Props {
  message: Message;
  passengerLang: LangCode;
  onPlay: (m: Message) => void;
  /** Show the passenger's translated line full-screen to the driver. */
  onShowDriver: (m: Message) => void;
  onAskRepeat: (m: Message) => void;
  onRetranslate: (m: Message, lang: LangCode) => void;
  onConfirmAmount: (m: Message, ok: boolean) => void;
}

const formatAmount = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

export function ChatBubble({
  message: m,
  passengerLang,
  onPlay,
  onShowDriver,
  onAskRepeat,
  onRetranslate,
  onConfirmAmount,
}: Props) {
  const [menu, setMenu] = useState(false);
  const mine = m.speaker === "passenger";
  const who = mine ? t("you", passengerLang) : t("driver", passengerLang);
  const askAmount = m.speaker === "driver" && m.amounts.length > 0 && m.amount_confirmed === null;
  // Tapping your own translated line is the common action: show it to the driver.
  const canShowDriver = mine && !!m.translation;

  if (m.unclear) {
    return (
      <div className={`bubble-row ${mine ? "mine" : "theirs"}`}>
        <div className="bubble bubble-unclear">
          <div className="bubble-who">{who}</div>
          <div className="bubble-main">⚠️ {t("cantHear", passengerLang)}</div>
          {m.original_text && <div className="bubble-orig">{m.original_text}</div>}
          {m.notice && m.notice !== "Couldn't hear clearly" && <div className="bubble-notice">{m.notice}</div>}
          <button type="button" className="btn btn-small" onClick={() => onAskRepeat(m)}>
            <Icon name="repeat" size={16} /> {t("askRepeat", passengerLang)}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`bubble-row ${mine ? "mine" : "theirs"}`}>
      <div
        className={`bubble ${canShowDriver ? "bubble-tappable" : ""} ${m.low_confidence ? "bubble-amber" : ""} ${!m.translation ? "bubble-untranslated" : ""}`}
        onClick={canShowDriver ? () => onShowDriver(m) : undefined}
      >
        <div className="bubble-who">
          {who}
          {m.kind === "quick_phrase" && <span aria-hidden="true">⚡</span>}
          {m.kind === "destination" && <span aria-hidden="true">📍</span>}
          {m.overlapping && <span className="tag tag-warn">{t("overlapping", passengerLang)}</span>}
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
        {m.notice && !(m.overlapping && m.notice === "Overlapping speech") && (
          <div className="bubble-notice">{m.notice}</div>
        )}

        {/* Both spoke at once: only the clearer voice was kept, so offer a repeat. */}
        {m.overlapping && (
          <div className="bubble-overlap" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="btn btn-small" onClick={() => onAskRepeat(m)}>
              <Icon name="repeat" size={16} /> {t("askRepeat", passengerLang)}
            </button>
          </div>
        )}

        {/* An amount the passenger said, in large digits so the driver can read it too. */}
        {mine && m.amounts.length > 0 && (
          <div className="amount-badge" aria-label={`Amount ${formatAmount(m.amounts[0])}`}>
            {formatAmount(m.amounts[0])}
          </div>
        )}

        {askAmount && (
          <div className="amount" onClick={(e) => e.stopPropagation()}>
            <div className="amount-big">{formatAmount(m.amounts[0])}</div>
            <div className="amount-q">{t("driverSaidAmount", passengerLang, { amount: formatAmount(m.amounts[0]) })}</div>
            <div className="row">
              <button type="button" className="btn btn-small btn-primary" onClick={() => onConfirmAmount(m, true)}>
                ✓ {t("yes", passengerLang)}
              </button>
              <button type="button" className="btn btn-small" onClick={() => onConfirmAmount(m, false)}>
                ✗ {t("noAskAgain", passengerLang)}
              </button>
            </div>
          </div>
        )}
        {m.amounts.length > 0 && m.amount_confirmed !== null && (
          <div className={`amount-done ${m.amount_confirmed ? "ok" : "no"}`}>
            {formatAmount(m.amounts[0])} {t(m.amount_confirmed ? "confirmed" : "notConfirmed", passengerLang)}
          </div>
        )}

        <div className="bubble-actions" onClick={(e) => e.stopPropagation()}>
          {canShowDriver && (
            <button
              type="button"
              className="bubble-btn"
              aria-label={t("showDriver", passengerLang)}
              title={t("showDriver", passengerLang)}
              onClick={() => onShowDriver(m)}
            >
              <Icon name="expand" size={18} />
            </button>
          )}
          {m.translation && (
            <button type="button" className="bubble-btn" aria-label="Play aloud" title="Play aloud" onClick={() => onPlay(m)}>
              <Icon name="play" size={18} />
            </button>
          )}
          {m.original_text && (
            <button
              type="button"
              className="bubble-btn"
              aria-label="More: re-translate"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              <Icon name="more" size={18} />
            </button>
          )}
        </div>

        {menu && (
          <div className="retranslate" onClick={(e) => e.stopPropagation()}>
            <div className="retranslate-title">{t("wrongLang", passengerLang)}</div>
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
