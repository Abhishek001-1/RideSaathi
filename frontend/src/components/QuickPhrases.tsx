import type { QuickPhrase } from "../api/types";

export function QuickPhrases({
  phrases,
  onPick,
  disabled,
}: {
  phrases: QuickPhrase[];
  onPick: (p: QuickPhrase) => void;
  disabled?: boolean;
}) {
  return (
    <div className="quick" role="toolbar" aria-label="Quick phrases">
      {phrases.map((p) => (
        <button
          key={p.key}
          type="button"
          className={`quick-btn ${p.key === "stop_here" ? "quick-stop" : ""}`}
          onClick={() => onPick(p)}
          disabled={disabled}
          title={p.text}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
