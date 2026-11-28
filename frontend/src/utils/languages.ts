import type { LangCode, Language } from "../api/types";

/** Bundled copy so language buttons render even before the API answers. */
export const LANGUAGES: Language[] = [
  { code: "hi", name: "Hindi", native: "हिन्दी", speech_locale: "hi-IN" },
  { code: "en", name: "English", native: "English", speech_locale: "en-IN" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", speech_locale: "kn-IN" },
  { code: "ta", name: "Tamil", native: "தமிழ்", speech_locale: "ta-IN" },
  { code: "te", name: "Telugu", native: "తెలుగు", speech_locale: "te-IN" },
  { code: "bn", name: "Bengali", native: "বাংলা", speech_locale: "bn-IN" },
];

export const langByCode = (code: LangCode): Language => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[1];
export const localeOf = (code: LangCode): string => langByCode(code).speech_locale;
export const nativeName = (code: LangCode): string => langByCode(code).native;

/** Lowercase, strip punctuation: used for the on-device safe-word check. */
export function normalize(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when every word of the safe word appears in order. Mirrors the server check. */
export function containsSafeWord(text: string, safeWord: string): boolean {
  const needle = normalize(safeWord).split(" ").filter(Boolean);
  if (!needle.length) return false;
  const hay = normalize(text).split(" ");
  let i = 0;
  for (const word of hay) {
    if (word === needle[i]) i += 1;
    if (i === needle.length) return true;
  }
  return false;
}

/** Simple UI strings in the passenger's language. English is the fallback. */
const UI: Record<string, Partial<Record<LangCode, string>>> = {
  tapToSpeak: {
    en: "Tap and say where you're going",
    hi: "टैप करें और बताइए कहाँ जाना है",
    kn: "ಟ್ಯಾಪ್ ಮಾಡಿ, ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು ಹೇಳಿ",
    ta: "தட்டி, எங்கே போக வேண்டும் என்று சொல்லுங்கள்",
    te: "నొక్కి, ఎక్కడికి వెళ్ళాలో చెప్పండి",
    bn: "ট্যাপ করে বলুন কোথায় যাবেন",
  },
  youSaid: { en: "You said", hi: "आपने कहा", kn: "ನೀವು ಹೇಳಿದ್ದು", ta: "நீங்கள் சொன்னது", te: "మీరు చెప్పింది", bn: "আপনি বললেন" },
  driverHears: {
    en: "Driver will hear",
    hi: "ड्राइवर सुनेगा",
    kn: "ಚಾಲಕರು ಕೇಳುವುದು",
    ta: "ஓட்டுநர் கேட்பது",
    te: "డ్రైవర్ వినేది",
    bn: "চালক শুনবেন",
  },
  speak: { en: "Speak", hi: "बोलिए", kn: "ಹೇಳಿ", ta: "பேசு", te: "చెప్పండి", bn: "বলুন" },
  sayAgain: { en: "Say again", hi: "फिर से बोलें", kn: "ಮತ್ತೆ ಹೇಳಿ", ta: "மீண்டும் சொல்", te: "మళ్ళీ చెప్పండి", bn: "আবার বলুন" },
  you: { en: "You", hi: "आप", kn: "ನೀವು", ta: "நீங்கள்", te: "మీరు", bn: "আপনি" },
  driver: { en: "Driver", hi: "ड्राइवर", kn: "ಚಾಲಕ", ta: "ஓட்டுநர்", te: "డ్రైవర్", bn: "চালক" },
  cantHear: {
    en: "Couldn't hear clearly",
    hi: "साफ़ सुनाई नहीं दिया",
    kn: "ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ",
    ta: "தெளிவாகக் கேட்கவில்லை",
    te: "స్పష్టంగా వినిపించలేదు",
    bn: "স্পষ্ট শোনা যায়নি",
  },
  askRepeat: { en: "Ask to repeat", hi: "दोबारा बोलने को कहें", kn: "ಮತ್ತೆ ಹೇಳಲು ಕೇಳಿ", ta: "மீண்டும் சொல்லக் கேள்", te: "మళ్ళీ చెప్పమనండి", bn: "আবার বলতে বলুন" },
  listening: { en: "Listening", hi: "सुन रहे हैं", kn: "ಕೇಳುತ್ತಿದೆ", ta: "கேட்கிறது", te: "వింటోంది", bn: "শুনছে" },
};

export function t(key: keyof typeof UI, lang: LangCode): string {
  return UI[key][lang] ?? UI[key].en ?? String(key);
}
