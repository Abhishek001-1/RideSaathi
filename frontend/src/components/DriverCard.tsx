import type { LangCode } from "../api/types";

interface Props {
  text: string;
  lang: LangCode;
  subtitle?: string;
  onReplay?: () => void;
  onClose: () => void;
  closeLabel?: string;
}

/** Full-screen card in the driver's script, to show the phone to the driver. */
export function DriverCard({ text, lang, subtitle, onReplay, onClose, closeLabel = "Start conversation" }: Props) {
  return (
    <div className="driver-card" role="dialog" aria-modal="true" aria-label="Message for the driver">
      <div className="driver-card-text" lang={lang}>
        {text}
      </div>
      {subtitle && <div className="driver-card-sub">{subtitle}</div>}
      <div className="driver-card-actions">
        {onReplay && (
          <button type="button" className="btn btn-light" onClick={onReplay}>
            🔊 Play again
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </div>
  );
}
