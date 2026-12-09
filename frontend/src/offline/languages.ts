import type { LangCode } from "../api/types";
import { OTHER, langByCode } from "../utils/languages";
import type { ModelId } from "./constants";

/**
 * App language -> the models' FLORES-200 tag: the 22 scheduled languages and English.
 * Keep in step with APP_TO_FLORES in tools/offline-mt/gen_test_vectors.py.
 */
export const FLORES: Partial<Record<LangCode, string>> = {
  en: "eng_Latn",
  as: "asm_Beng", bn: "ben_Beng", brx: "brx_Deva", doi: "doi_Deva", gu: "guj_Gujr",
  hi: "hin_Deva", kn: "kan_Knda", ks: "kas_Arab", kok: "gom_Deva", mai: "mai_Deva",
  ml: "mal_Mlym", mni: "mni_Mtei", mr: "mar_Deva", ne: "npi_Deva", or: "ory_Orya",
  pa: "pan_Guru", sa: "san_Deva", sat: "sat_Olck", sd: "snd_Arab", ta: "tam_Taml",
  te: "tel_Telu", ur: "urd_Arab",
};
const ENGLISH = "eng_Latn";

/**
 * The language the offline models use for `code`: the language itself, or for a regional
 * language its official fallback (Bhojpuri as Hindi, Khasi as English). Null for "Other",
 * whose language only its typed name tells.
 */
export function offlineLang(code: LangCode): LangCode | null {
  if (code === OTHER) return null;
  if (FLORES[code]) return code;
  const lang = langByCode(code);
  return lang.code === code && lang.fallback && FLORES[lang.fallback] ? lang.fallback : null;
}

export const floresTag = (code: LangCode): string | null => {
  const lang = offlineLang(code);
  return lang ? FLORES[lang]! : null;
};

/** One model run: FLORES tags in and out. */
export interface Step {
  model: ModelId;
  src: string;
  tgt: string;
}

/** The model for a direction: English -> Indian, Indian -> English, or between Indian languages. */
const directModel = (src: string, tgt: string): ModelId =>
  src === ENGLISH ? "en-indic" : tgt === ENGLISH ? "indic-en" : "indic-indic";

/**
 * How to translate `src` -> `tgt` with the models in `ready`: no steps for the same
 * language, one model directly, or (Indian -> Indian with only the English pack) through
 * English. Null when it can't be done.
 */
export function offlineRoute(src: LangCode, tgt: LangCode, ready: Set<ModelId>): Step[] | null {
  const s = floresTag(src);
  const t = floresTag(tgt);
  if (!s || !t) return null;
  if (s === t) return [];
  const direct = directModel(s, t);
  if (ready.has(direct)) return [{ model: direct, src: s, tgt: t }];
  if (direct === "indic-indic" && ready.has("indic-en") && ready.has("en-indic")) {
    return [
      { model: "indic-en", src: s, tgt: ENGLISH },
      { model: "en-indic", src: ENGLISH, tgt: t },
    ];
  }
  return null;
}

/** Whether some download can make `src` -> `tgt` work offline. */
export const offlineSupports = (src: LangCode, tgt: LangCode): boolean =>
  floresTag(src) !== null && floresTag(tgt) !== null;
