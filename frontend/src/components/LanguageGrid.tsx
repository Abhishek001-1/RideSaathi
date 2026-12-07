import type { LangCode, Language } from "../api/types";
import { LANGUAGES, OTHER } from "../utils/languages";

interface Props {
  value: LangCode | null;
  onChange: (code: LangCode) => void;
  exclude?: LangCode;
  /** The typed name when "Other" (not listed) is chosen. Without onOtherName, "Other" is hidden. */
  otherName?: string;
  onOtherName?: (name: string) => void;
}

/** Large buttons, each written in its own script. Regional (AI-only) languages come after the official ones. */
export function LanguageGrid({ value, onChange, exclude, otherName = "", onOtherName }: Props) {
  const shown = LANGUAGES.filter((l) => l.code !== exclude && (l.code !== OTHER || onOtherName));
  const official = shown.filter((l) => !l.fallback);
  const regional = shown.filter((l) => l.fallback);

  const button = (lang: Language) => (
    <button
      key={lang.code}
      type="button"
      role="radio"
      aria-checked={value === lang.code}
      className={`lang-btn ${value === lang.code ? "selected" : ""}`}
      onClick={() => onChange(lang.code)}
      lang={lang.code === OTHER ? undefined : lang.code}
    >
      <span className="lang-native">{lang.native}</span>
      <span className="lang-name">
        {lang.name}
        {lang.beta && <span className="lang-beta">Beta</span>}
      </span>
    </button>
  );

  return (
    <div role="radiogroup">
      <div className="lang-grid">{official.map(button)}</div>
      {regional.length > 0 && (
        <>
          <h2 className="lang-group">Regional languages</h2>
          <p className="muted small">Translated by AI, so they need internet. Screens use the closest official language.</p>
          <div className="lang-grid">{regional.map(button)}</div>
        </>
      )}
      {value === OTHER && onOtherName && (
        <label className="field lang-other">
          <span>Which language?</span>
          <input
            type="text"
            value={otherName}
            maxLength={40}
            placeholder="e.g. Lepcha, Nagamese, Kinnauri"
            autoFocus
            onChange={(e) => onOtherName(e.target.value)}
          />
        </label>
      )}
    </div>
  );
}
