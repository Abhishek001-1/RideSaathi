import type { OutputMode } from "../api/types";

export function OutputToggle({ value, onChange }: { value: OutputMode; onChange: (m: OutputMode) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label="Output mode">
      {(["voice", "text"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={value === mode}
          className={value === mode ? "on" : ""}
          onClick={() => onChange(mode)}
        >
          {mode === "voice" ? "🎧 Voice" : "💬 Text"}
        </button>
      ))}
    </div>
  );
}
