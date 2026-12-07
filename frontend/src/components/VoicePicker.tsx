import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { LangCode } from "../api/types";
import {
  loadVoicePref,
  saveVoicePref,
  useSpeechSynthesis,
  voiceGender,
  type VoicePref,
  type VoiceStyle,
} from "../hooks/useSpeechSynthesis";
import { localeOf, nativeName, t } from "../utils/languages";
import { Icon } from "./Icon";

interface Props {
  /** Screen language. */
  lang: LangCode;
  passengerLang: LangCode;
  driverLang: LangCode;
}

/**
 * Female, male or a voice picked by hand, for what the app says aloud. Saved at once on this
 * device (every phone has its own voices), so it is not part of the Settings save bar.
 */
export function VoicePicker({ lang, passengerLang, driverLang }: Props) {
  const tts = useSpeechSynthesis();
  const [pref, setPref] = useState<VoicePref>(loadVoicePref);
  const [sample, setSample] = useState<string>(nativeName(driverLang));
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, lang, vars);

  const locale = localeOf(driverLang);
  const base = locale.toLowerCase().split("-")[0];
  const voices = tts.voicesFor(locale);
  const chosen = pref.chosen[base] ?? "";
  const noMatch =
    !chosen && pref.style !== "auto" && voices.length > 0 && !voices.some((v) => voiceGender(v) === pref.style);

  useEffect(() => {
    let live = true;
    api
      .phrases(passengerLang, driverLang)
      .then((list) => {
        const p = list.find((x) => x.key === "stop_here") ?? list[0];
        if (live && p) setSample(p.text);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [passengerLang, driverLang]);

  const update = (next: VoicePref, preview = true) => {
    setPref(next);
    saveVoicePref(next);
    if (preview) tts.speak(sample, locale, { pref: next });
  };

  const setStyle = (style: VoiceStyle) => {
    // A style replaces a voice picked by hand for this language.
    const { [base]: _dropped, ...rest } = pref.chosen;
    update({ style, chosen: rest });
  };

  const setChosen = (uri: string) => {
    const { [base]: _dropped, ...rest } = pref.chosen;
    update({ ...pref, chosen: uri ? { ...rest, [base]: uri } : rest });
  };

  const label = (v: SpeechSynthesisVoice) => {
    const g = voiceGender(v);
    return g ? `${v.name} · ${ui(g === "female" ? "voiceFemale" : "voiceMale")}` : v.name;
  };

  return (
    <div className="voice-picker">
      <div className="seg" role="radiogroup" aria-label={ui("voiceTitle")}>
        {(["auto", "female", "male"] as const).map((style) => {
          const on = !chosen && pref.style === style;
          return (
            <button
              key={style}
              type="button"
              role="radio"
              aria-checked={on}
              className={on ? "on" : ""}
              onClick={() => setStyle(style)}
            >
              {ui(style === "auto" ? "voiceAuto" : style === "female" ? "voiceFemale" : "voiceMale")}
            </button>
          );
        })}
      </div>
      {noMatch && <p className="muted small">{ui("voicePitchNote", { lang: nativeName(driverLang) })}</p>}
      {voices.length > 1 && (
        <label className="voice-which">
          <span>{ui("voiceWhich", { lang: nativeName(driverLang) })}</span>
          <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
            <option value="">{ui("voiceAuto")}</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {label(v)}
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="button" className="btn" onClick={() => tts.speak(sample, locale, { pref })}>
        <Icon name="play" size={18} />
        {ui("voiceTry")}
      </button>
    </div>
  );
}
