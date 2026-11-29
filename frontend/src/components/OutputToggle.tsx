import type { LangCode, OutputMode } from "../api/types";
import { t } from "../utils/languages";
import { Icon } from "./Icon";

interface Props {
  value: OutputMode;
  onChange: (m: OutputMode) => void;
  lang: LangCode;
}

export function OutputToggle({ value, onChange, lang }: Props) {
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
          <Icon name={mode === "voice" ? "headphones" : "message"} size={18} />
          {t(mode, lang)}
        </button>
      ))}
    </div>
  );
}
