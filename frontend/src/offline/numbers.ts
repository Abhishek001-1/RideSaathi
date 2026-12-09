/**
 * The backend's number guard (backend/app/services/text_analysis.py): every number in the
 * source must survive translation, or the message is flagged for checking. A wrong fare,
 * time or platform number is the costliest mistake a translator can make.
 */

// Zero of each digit block the backend maps: Devanagari, Bengali, Gurmukhi, Gujarati,
// Odia, Tamil, Telugu, Kannada, Malayalam, Arabic-Indic, Extended Arabic-Indic,
// Meetei Mayek, Ol Chiki.
const DIGIT_ZEROS = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0660, 0x06f0, 0xabf0, 0x1c50];
const DIGITS = new Map<string, string>();
for (const zero of DIGIT_ZEROS) for (let i = 0; i < 10; i++) DIGITS.set(String.fromCodePoint(zero + i), String(i));

export const normalizeDigits = (text: string): string => Array.from(text, (c) => DIGITS.get(c) ?? c).join("");

export const extractNumbers = (text: string): string[] =>
  (normalizeDigits(text).match(/[0-9]+(?:[.,][0-9]+)?/g) ?? []).map((n) => n.replace(/,/g, ""));

export function numbersPreserved(source: string, translation: string): boolean {
  const kept = new Set(extractNumbers(translation));
  return extractNumbers(source).every((n) => kept.has(n));
}

export const NUMBER_CHANGED_NOTICE = "A number may have changed. Please check.";
