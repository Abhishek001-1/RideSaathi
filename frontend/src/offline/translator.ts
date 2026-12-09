/**
 * The whole on-device pipeline, as IndicTransToolkit runs it:
 * IndicProcessor.preprocess -> tokenizer -> greedy decoding -> decode -> postprocess.
 * No browser APIs here, so the worker and the tests share it.
 */
import type { LangCode, TranslateResult } from "../api/types";
import { postprocess, preprocess } from "./indicProcessor";
import { NUMBER_CHANGED_NOTICE, numbersPreserved } from "./numbers";
import type { IndicTransTokenizer } from "./tokenizer";

export interface Generator {
  generate(inputIds: number[], maxNew?: number, signal?: AbortSignal): Promise<number[]>;
}

/**
 * Translates one or more lines; each line is one model input, as in the toolkit.
 * `srcTag` and `tgtTag` are FLORES tags (see languages.ts).
 */
export async function translateWith(
  model: { tokenizer: IndicTransTokenizer; engine: Generator },
  text: string,
  srcTag: string,
  tgtTag: string,
  signal?: AbortSignal,
): Promise<string> {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (srcTag === tgtTag) {
      out.push(line.trim());
      continue;
    }
    const prepared = preprocess(line, srcTag, tgtTag);
    const ids = await model.engine.generate(model.tokenizer.encode(prepared.text), undefined, signal);
    out.push(postprocess(model.tokenizer.decode(ids), tgtTag, prepared.entities));
  }
  return out.join("\n");
}

/** Confidence the app gives an on-device translation: below the online models, above the amber line. */
export const OFFLINE_CONFIDENCE = 0.8;
/** Through English (two models in a row): errors can add up. */
export const PIVOT_CONFIDENCE = 0.7;
/** The backend's settings.low_confidence_threshold. */
const LOW_CONFIDENCE = 0.6;

/** Shapes an on-device translation like the server's /translate answer, number guard included. */
export function offlineResult(text: string, src: LangCode, tgt: LangCode, translation: string, steps = 1): TranslateResult {
  const numbersOk = numbersPreserved(text, translation);
  const base = steps > 1 ? PIVOT_CONFIDENCE : OFFLINE_CONFIDENCE;
  const confidence = numbersOk ? base : Math.min(base, 0.4);
  return {
    translation,
    source_lang: src,
    target_lang: tgt,
    detected_lang: null,
    confidence,
    low_confidence: confidence < LOW_CONFIDENCE,
    provider: "on-device",
    unclear: !translation.trim(),
    landmarks: [],
    amounts: [],
    notice: numbersOk ? "Offline" : NUMBER_CHANGED_NOTICE,
  };
}
