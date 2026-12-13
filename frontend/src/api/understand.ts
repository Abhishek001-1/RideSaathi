import type { LangCode } from "./types";
import { getDeviceId } from "../utils/device";

/** What Ana is waiting to hear: mirrors the guide's questions. */
export type AskKind = "passengerLang" | "driverLang" | "driverGuess" | "field" | "confirm" | "next";
export type AskField = "name" | "phone" | "contactName" | "contactPhone" | "safeWord";

/** What the passenger meant, as the server's AI understood it (backend/app/services/guide_ai.py). */
export interface Understanding {
  intent: "answer" | "yes" | "no" | "command" | "offtopic" | "unclear";
  command: "" | "next" | "back" | "repeat" | "skip" | "start_ride";
  /** Every value said: name, phone, contactName, contactPhone, safeWord, passengerLang, driverLang. */
  values: Partial<Record<AskField | "passengerLang" | "driverLang", string>>;
  /** For off-topic or unclear answers: what Ana says back, in her language. */
  reply: string;
  provider: string;
}

/** Past this the app understands the answer itself: the conversation must never stall. */
const TIMEOUT_MS = 2800;

/**
 * Ask the server what the passenger meant. Null when it can't say in time (no key, offline,
 * busy): the caller falls back to its own understanding. Not through api/client: a missing AI
 * is not the server being down, and mustn't switch the app to offline mode.
 */
export async function understand(
  text: string,
  ask: { kind: AskKind; field?: AskField },
  question: string,
  lang: LangCode,
): Promise<Understanding | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch("/api/guide/understand", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-Id": getDeviceId() },
      body: JSON.stringify({ text, ask: ask.kind, field: ask.field ?? null, question, lang }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as Understanding;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
