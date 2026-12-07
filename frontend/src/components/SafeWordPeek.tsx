import { useEffect, useState } from "react";

const SHOW_MS = 4000;

/**
 * A small key button that shows the safe word for a few seconds, so a frightened passenger
 * can check it quickly. It never stays on screen: in Text mode the driver often looks at
 * this phone, and a driver who learns the safe word makes the silent alert useless.
 */
export function SafeWordPeek({ safeWord, label, showLabel }: { safeWord: string; label: string; showLabel: string }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(false), SHOW_MS);
    // Hide at once if the app goes to the background (e.g. the phone is handed over).
    const hide = () => document.hidden && setShown(false);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [shown]);

  if (!safeWord.trim()) return null;

  return (
    <div className="safeword-peek">
      <button
        type="button"
        className="icon-btn icon-btn-ghost"
        aria-label={showLabel}
        title={showLabel}
        aria-expanded={shown}
        onClick={() => setShown((s) => !s)}
      >
        <span aria-hidden="true">🔑</span>
      </button>
      <div className="safeword-bubble" role="status" aria-live="polite" hidden={!shown}>
        {shown && (
          <>
            <span className="small muted">{label}</span>
            <strong>{safeWord}</strong>
          </>
        )}
      </div>
    </div>
  );
}
