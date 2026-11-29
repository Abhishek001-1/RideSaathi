import type { LangCode } from "../api/types";
import { useWakeLock } from "../hooks/useWakeLock";
import { t } from "../utils/languages";
import { Icon } from "./Icon";

interface Props {
  text: string;
  lang: LangCode;
  /** Language of the buttons (the passenger's). */
  uiLang: LangCode;
  subtitle?: string;
  onReplay?: () => void;
  onClose: () => void;
  closeLabel?: string;
}

/** Full-screen card in the driver's script, to show the phone to the driver. Keeps the screen on. */
export function DriverCard({ text, lang, uiLang, subtitle, onReplay, onClose, closeLabel }: Props) {
  useWakeLock(true);
  return (
    <div className="driver-card" role="dialog" aria-modal="true" aria-label="Message for the driver">
      <div className="driver-card-body">
        <div className="driver-card-text" lang={lang}>
          {text}
        </div>
        {subtitle && <div className="driver-card-sub">{subtitle}</div>}
      </div>
      <div className="driver-card-actions">
        {onReplay && (
          <button type="button" className="btn btn-light" onClick={onReplay}>
            <Icon name="volume" size={18} /> {t("playAgain", uiLang)}
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {closeLabel ?? t("close", uiLang)}
        </button>
      </div>
    </div>
  );
}
