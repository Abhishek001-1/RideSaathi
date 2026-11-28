import type { LangCode } from "../api/types";
import { LANGUAGES } from "../utils/languages";

interface Props {
  value: LangCode | null;
  onChange: (code: LangCode) => void;
  exclude?: LangCode;
}

/** Large buttons, each written in its own script. */
export function LanguageGrid({ value, onChange, exclude }: Props) {
  return (
    <div className="lang-grid" role="radiogroup">
      {LANGUAGES.filter((l) => l.code !== exclude).map((lang) => (
        <button
          key={lang.code}
          type="button"
          role="radio"
          aria-checked={value === lang.code}
          className={`lang-btn ${value === lang.code ? "selected" : ""}`}
          onClick={() => onChange(lang.code)}
          lang={lang.code}
        >
          <span className="lang-native">{lang.native}</span>
          <span className="lang-name">{lang.name}</span>
        </button>
      ))}
    </div>
  );
}
