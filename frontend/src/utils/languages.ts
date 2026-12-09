import type { LangCode, Language } from "../api/types";
import { MORE_UI } from "./uiMore";

/** Code of the "my language isn't listed" choice; its name is typed by the passenger. */
export const OTHER: LangCode = "xx";

/** Bundled copy so language buttons render even before the API answers. */
export const LANGUAGES: Language[] = [
  { code: "hi", name: "Hindi", native: "हिन्दी", speech_locale: "hi-IN" },
  { code: "en", name: "English", native: "English", speech_locale: "en-IN" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", speech_locale: "kn-IN" },
  { code: "ta", name: "Tamil", native: "தமிழ்", speech_locale: "ta-IN" },
  { code: "te", name: "Telugu", native: "తెలుగు", speech_locale: "te-IN" },
  { code: "bn", name: "Bengali", native: "বাংলা", speech_locale: "bn-IN" },
  { code: "mr", name: "Marathi", native: "मराठी", speech_locale: "mr-IN" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી", speech_locale: "gu-IN" },
  { code: "ml", name: "Malayalam", native: "മലയാളം", speech_locale: "ml-IN" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ", speech_locale: "pa-IN" },
  { code: "or", name: "Odia", native: "ଓଡ଼ିଆ", speech_locale: "or-IN" },
  { code: "ur", name: "Urdu", native: "اردو", speech_locale: "ur-IN" },
  { code: "as", name: "Assamese", native: "অসমীয়া", speech_locale: "as-IN" },
  { code: "ne", name: "Nepali", native: "नेपाली", speech_locale: "ne-NP" },
  { code: "kok", name: "Konkani", native: "कोंकणी", speech_locale: "kok-IN" },
  { code: "mai", name: "Maithili", native: "मैथिली", speech_locale: "mai-IN" },
  { code: "sa", name: "Sanskrit", native: "संस्कृतम्", speech_locale: "sa-IN" },
  { code: "sd", name: "Sindhi", native: "سنڌي", speech_locale: "sd-IN" },
  { code: "ks", name: "Kashmiri", native: "کٲشُر", speech_locale: "ks-IN", beta: true },
  { code: "doi", name: "Dogri", native: "डोगरी", speech_locale: "doi-IN", beta: true },
  { code: "brx", name: "Bodo", native: "बड़ो", speech_locale: "brx-IN", beta: true },
  { code: "mni", name: "Manipuri", native: "ꯃꯩꯇꯩꯂꯣꯟ", speech_locale: "mni-IN", beta: true },
  { code: "sat", name: "Santali", native: "ᱥᱟᱱᱛᱟᱲᱤ", speech_locale: "sat-IN", beta: true },
  // Regional languages: translated by the AI only (needs internet). Screens, offline phrases and
  // speech recognition use the closest official language (`fallback`).
  { code: "bho", name: "Bhojpuri", native: "भोजपुरी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "raj", name: "Rajasthani", native: "राजस्थानी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "bgc", name: "Haryanvi", native: "हरियाणवी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "hne", name: "Chhattisgarhi", native: "छत्तीसगढ़ी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "mag", name: "Magahi", native: "मगही", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "awa", name: "Awadhi", native: "अवधी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "bns", name: "Bundeli", native: "बुंदेली", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "gbm", name: "Garhwali", native: "गढ़वाली", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "kfy", name: "Kumaoni", native: "कुमाऊँनी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "tcy", name: "Tulu", native: "ತುಳು", speech_locale: "kn-IN", beta: true, fallback: "kn" },
  { code: "kfa", name: "Kodava", native: "ಕೊಡವ", speech_locale: "kn-IN", beta: true, fallback: "kn" },
  { code: "kha", name: "Khasi", native: "Khasi", speech_locale: "en-IN", beta: true, fallback: "en" },
  { code: "grt", name: "Garo", native: "A·chik", speech_locale: "en-IN", beta: true, fallback: "en" },
  { code: "lus", name: "Mizo", native: "Mizo ṭawng", speech_locale: "en-IN", beta: true, fallback: "en" },
  { code: "trp", name: "Kokborok", native: "Kokborok", speech_locale: "bn-IN", beta: true, fallback: "bn" },
  { code: "bhb", name: "Bhili", native: "भीली", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "gon", name: "Gondi", native: "गोंडी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "hoc", name: "Ho", native: "हो", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "unr", name: "Mundari", native: "मुंडारी", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  { code: "kru", name: "Kurukh", native: "कुड़ुख़", speech_locale: "hi-IN", beta: true, fallback: "hi" },
  // "Not listed": the passenger types the language's name.
  { code: "xx", name: "Not listed", native: "Other", speech_locale: "en-IN", beta: true, fallback: "en" },
];

/** The language screens and scripts follow: the language itself, or its official fallback. */
export const uiLang = (code: LangCode): LangCode => (englishScreens ? "en" : (langByCode(code).fallback ?? code));

/**
 * "Show screens in English": the passenger still speaks (and is translated from) their own
 * language, but every screen label reads in English. Set from the saved profile.
 */
let englishScreens = false;
export const setEnglishScreens = (on: boolean): void => {
  englishScreens = on;
};
export const usesEnglishScreens = (): boolean => englishScreens;
/** The language the screens are written in, for a passenger language. */
export const screenLang = (code: LangCode): LangCode => uiLang(code);

/** Label for the English-screens option. Always in English: it is for people who read English. */
export const ENGLISH_SCREENS_LABEL = "Show screens in English";
export const ENGLISH_SCREENS_HINT = "I'll still speak my own language; only the app's text is in English.";

/** Urdu, Sindhi and Kashmiri are written right to left. */
export const isRtl = (code: LangCode | null | undefined): boolean => code === "ur" || code === "sd" || code === "ks";

/** Set the page's language and direction to the passenger's, so Urdu screens read right to left. */
export function applyDocumentLanguage(code: LangCode | null | undefined): void {
  const root = document.documentElement;
  const english = !code || code === OTHER || englishScreens;
  root.lang = english ? "en" : code;
  root.dir = !english && isRtl(code) ? "rtl" : "ltr";
}

export const langByCode = (code: LangCode): Language => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[1];
/** A regional language no browser recognises: its speech goes to the server instead. */
export const isRegional = (code: LangCode): boolean => code !== OTHER && Boolean(langByCode(code).fallback);
export const localeOf = (code: LangCode): string => langByCode(code).speech_locale;
/** A language's own name; for "not listed", the name the passenger typed. */
export const nativeName = (code: LangCode, typedName?: string): string =>
  code === OTHER && typedName?.trim() ? typedName.trim() : langByCode(code).native;

/** Lowercase, strip punctuation: used for the on-device safe-word check. */
export function normalize(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when the safe word's words appear next to each other, in order. Mirrors the server
 * check: "Blue, umbrella!" matches, "the blue car has an umbrella" must not phone anyone.
 */
export function containsSafeWord(text: string, safeWord: string): boolean {
  const needle = normalize(safeWord).split(" ").filter(Boolean);
  if (!needle.length) return false;
  const hay = normalize(text).split(" ").filter(Boolean);
  for (let i = 0; i + needle.length <= hay.length; i += 1) {
    if (needle.every((w, j) => hay[i + j] === w)) return true;
  }
  return false;
}

const letters = (text: string) => normalize(text).replace(/\s/g, "").length;

/**
 * Is a recorded transcript of the safe word safe to match on? Speech recognition sometimes
 * catches only part of it ("umbrella" for "blue umbrella"), which would fire on ordinary
 * speech. Mirrors the server's `usable_variant`.
 */
export function usableVariant(variant: string, safeWord: string): boolean {
  const words = normalize(variant).split(" ").filter(Boolean);
  if (!words.length) return false;
  const own = new Set(normalize(safeWord).split(" ").filter(Boolean));
  if (words.every((w) => own.has(w))) return false;
  return letters(variant) >= Math.max(6, 0.75 * letters(safeWord));
}

/** A safe word needs 2 or more words: a single word ("help", "stop") comes up in ordinary ride talk. */
export function safeWordStrong(safeWord: string): boolean {
  return normalize(safeWord).split(" ").filter(Boolean).length >= 2;
}

/**
 * Simple UI strings in the passenger's language. English is the fallback.
 * Marathi, Gujarati, Malayalam, Punjabi, Odia and Urdu live in uiMore.ts.
 */
const UI = {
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

  // --- Shared buttons ---
  next: { en: "Next", hi: "आगे", kn: "ಮುಂದೆ", ta: "அடுத்து", te: "తదుపరి", bn: "পরবর্তী" },
  back: { en: "Back", hi: "पीछे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు", bn: "পিছনে" },
  start: { en: "Start", hi: "शुरू करें", kn: "ಪ್ರಾರಂಭಿಸಿ", ta: "தொடங்கு", te: "ప్రారంభించండి", bn: "শুরু করুন" },
  save: { en: "Save", hi: "सेव करें", kn: "ಉಳಿಸಿ", ta: "சேமி", te: "సేవ్ చేయండి", bn: "সেভ করুন" },
  cancel: { en: "Cancel", hi: "रद्द करें", kn: "ರದ್ದುಮಾಡಿ", ta: "ரத்து", te: "రద్దు", bn: "বাতিল" },
  close: { en: "Close", hi: "बंद करें", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి", bn: "বন্ধ করুন" },
  yes: { en: "Yes", hi: "हाँ", kn: "ಹೌದು", ta: "ஆம்", te: "అవును", bn: "হ্যাঁ" },
  tryAgain: { en: "Try again", hi: "फिर से कोशिश करें", kn: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", ta: "மீண்டும் முயல்", te: "మళ్ళీ ప్రయత్నించండి", bn: "আবার চেষ্টা করুন" },
  history: { en: "History", hi: "इतिहास", kn: "ಇತಿಹಾಸ", ta: "வரலாறு", te: "చరిత్ర", bn: "ইতিহাস" },

  // --- Onboarding ---
  yourLanguage: { en: "Your language", hi: "आपकी भाषा", kn: "ನಿಮ್ಮ ಭಾಷೆ", ta: "உங்கள் மொழி", te: "మీ భాష", bn: "আপনার ভাষা" },
  yourLanguageHint: {
    en: "The language you speak and read.",
    hi: "जो भाषा आप बोलते और पढ़ते हैं।",
    kn: "ನೀವು ಮಾತನಾಡುವ ಮತ್ತು ಓದುವ ಭಾಷೆ.",
    ta: "நீங்கள் பேசும், படிக்கும் மொழி.",
    te: "మీరు మాట్లాడే, చదివే భాష.",
    bn: "যে ভাষায় আপনি কথা বলেন ও পড়েন।",
  },
  driverLanguage: { en: "Driver's language", hi: "ड्राइवर की भाषा", kn: "ಚಾಲಕರ ಭಾಷೆ", ta: "ஓட்டுநரின் மொழி", te: "డ్రైవర్ భాష", bn: "চালকের ভাষা" },
  findingCity: {
    en: "Finding your city…",
    hi: "आपका शहर ढूँढ रहे हैं…",
    kn: "ನಿಮ್ಮ ನಗರವನ್ನು ಹುಡುಕುತ್ತಿದೆ…",
    ta: "உங்கள் நகரத்தைத் தேடுகிறது…",
    te: "మీ నగరాన్ని వెతుకుతోంది…",
    bn: "আপনার শহর খোঁজা হচ্ছে…",
  },
  pickDriverLang: {
    en: "Pick the language drivers speak where you are.",
    hi: "आप जहाँ हैं, वहाँ के ड्राइवर जो भाषा बोलते हैं, वह चुनें।",
    kn: "ನೀವು ಇರುವಲ್ಲಿ ಚಾಲಕರು ಮಾತನಾಡುವ ಭಾಷೆಯನ್ನು ಆರಿಸಿ.",
    ta: "நீங்கள் இருக்கும் இடத்தில் ஓட்டுநர்கள் பேசும் மொழியைத் தேர்ந்தெடுங்கள்.",
    te: "మీరు ఉన్న చోట డ్రైవర్లు మాట్లాడే భాషను ఎంచుకోండి.",
    bn: "আপনি যেখানে আছেন, সেখানকার চালকরা যে ভাষায় কথা বলেন তা বেছে নিন।",
  },
  nearCity: {
    en: "You're near {city}. We picked {lang}. Change it if needed.",
    hi: "आप {city} के पास हैं। हमने {lang} चुनी है। ज़रूरत हो तो बदलें।",
    kn: "ನೀವು {city} ಹತ್ತಿರ ಇದ್ದೀರಿ. ನಾವು {lang} ಆರಿಸಿದ್ದೇವೆ. ಬೇಕಿದ್ದರೆ ಬದಲಾಯಿಸಿ.",
    ta: "நீங்கள் {city} அருகில் இருக்கிறீர்கள். {lang} தேர்ந்தெடுத்துள்ளோம். தேவைப்பட்டால் மாற்றுங்கள்.",
    te: "మీరు {city} దగ్గర ఉన్నారు. మేము {lang} ఎంచుకున్నాము. అవసరమైతే మార్చండి.",
    bn: "আপনি {city}-এর কাছে আছেন। আমরা {lang} বেছে নিয়েছি। দরকার হলে বদলান।",
  },
  useMyLocation: { en: "Use my location", hi: "मेरी लोकेशन से चुनें", kn: "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ", ta: "என் இருப்பிடத்தைப் பயன்படுத்து", te: "నా లొకేషన్ వాడండి", bn: "আমার লোকেশন ব্যবহার করুন" },
  noVoiceWarn: {
    en: "This phone has no {lang} voice. You'll show the screen to the driver instead.",
    hi: "इस फ़ोन में {lang} आवाज़ नहीं है। ड्राइवर को स्क्रीन दिखानी होगी।",
    kn: "ಈ ಫೋನ್‌ನಲ್ಲಿ {lang} ಧ್ವನಿ ಇಲ್ಲ. ಚಾಲಕರಿಗೆ ಪರದೆಯನ್ನು ತೋರಿಸಬೇಕಾಗುತ್ತದೆ.",
    ta: "இந்த போனில் {lang} குரல் இல்லை. ஓட்டுநருக்குத் திரையைக் காட்ட வேண்டும்.",
    te: "ఈ ఫోన్‌లో {lang} వాయిస్ లేదు. డ్రైవర్‌కు స్క్రీన్ చూపించాలి.",
    bn: "এই ফোনে {lang} ভয়েস নেই। চালককে স্ক্রিন দেখাতে হবে।",
  },
  safety: { en: "Safety", hi: "सुरक्षा", kn: "ಸುರಕ್ಷತೆ", ta: "பாதுகாப்பு", te: "భద్రత", bn: "নিরাপত্তা" },
  safetyHint: {
    en: "If you feel unsafe, say your safe word or hold the shield for 2 seconds. We quietly share your location with this person. The safe word is never translated to the driver.",
    hi: "असुरक्षित लगे तो अपना सेफ़ वर्ड बोलें या शील्ड को 2 सेकंड दबाए रखें। हम चुपचाप आपकी लोकेशन इस व्यक्ति को भेज देंगे। सेफ़ वर्ड का ड्राइवर के लिए कभी अनुवाद नहीं होता।",
    kn: "ಅಸುರಕ್ಷಿತ ಅನಿಸಿದರೆ ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದವನ್ನು ಹೇಳಿ ಅಥವಾ ಶೀಲ್ಡ್ ಅನ್ನು 2 ಸೆಕೆಂಡು ಒತ್ತಿ ಹಿಡಿಯಿರಿ. ನಾವು ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಈ ವ್ಯಕ್ತಿಗೆ ಸದ್ದಿಲ್ಲದೆ ಕಳುಹಿಸುತ್ತೇವೆ. ಸುರಕ್ಷಾ ಪದವನ್ನು ಚಾಲಕರಿಗೆ ಎಂದಿಗೂ ಅನುವಾದಿಸುವುದಿಲ್ಲ.",
    ta: "பாதுகாப்பற்றதாக உணர்ந்தால் உங்கள் ரகசியச் சொல்லைச் சொல்லுங்கள் அல்லது கவசத்தை 2 விநாடிகள் அழுத்திப் பிடியுங்கள். உங்கள் இருப்பிடத்தை இவருக்கு அமைதியாகப் பகிர்வோம். ரகசியச் சொல் ஓட்டுநருக்கு ஒருபோதும் மொழிபெயர்க்கப்படாது.",
    te: "అసురక్షితంగా అనిపిస్తే మీ సేఫ్ వర్డ్ చెప్పండి లేదా షీల్డ్‌ను 2 సెకన్లు నొక్కి పట్టుకోండి. మీ లొకేషన్‌ను ఈ వ్యక్తికి నిశ్శబ్దంగా పంపుతాము. సేఫ్ వర్డ్‌ను డ్రైవర్‌కు ఎప్పుడూ అనువదించము.",
    bn: "অনিরাপদ মনে হলে আপনার সেফ ওয়ার্ড বলুন বা শিল্ডটি ২ সেকেন্ড চেপে ধরুন। আমরা চুপচাপ আপনার লোকেশন এই ব্যক্তিকে পাঠাব। সেফ ওয়ার্ড কখনও চালকের জন্য অনুবাদ হয় না।",
  },
  aboutYou: { en: "About you", hi: "आपके बारे में", kn: "ನಿಮ್ಮ ಬಗ್ಗೆ", ta: "உங்களைப் பற்றி", te: "మీ గురించి", bn: "আপনার সম্পর্কে" },
  aboutYouHint: {
    en: "Your trusted contacts see your name and number in an alert, so they know it's you.",
    hi: "अलर्ट में आपके भरोसेमंद लोग आपका नाम और नंबर देखेंगे, ताकि उन्हें पता रहे कि यह आप हैं।",
    kn: "ಎಚ್ಚರಿಕೆಯಲ್ಲಿ ನಿಮ್ಮ ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಗಳು ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಸಂಖ್ಯೆಯನ್ನು ನೋಡುತ್ತಾರೆ, ಇದರಿಂದ ಅದು ನೀವೇ ಎಂದು ಅವರಿಗೆ ತಿಳಿಯುತ್ತದೆ.",
    ta: "எச்சரிக்கையில் உங்கள் நம்பகமானவர்கள் உங்கள் பெயரையும் எண்ணையும் பார்ப்பார்கள், அது நீங்கள்தான் என்று அவர்களுக்குத் தெரியும்.",
    te: "అలర్ట్‌లో మీ నమ్మకమైన వ్యక్తులు మీ పేరు, నంబర్ చూస్తారు, అది మీరేనని వారికి తెలుస్తుంది.",
    bn: "সতর্কবার্তায় আপনার বিশ্বস্ত লোকেরা আপনার নাম ও নম্বর দেখবেন, যাতে তাঁরা জানেন এটা আপনি।",
  },
  yourName: { en: "Your name", hi: "आपका नाम", kn: "ನಿಮ್ಮ ಹೆಸರು", ta: "உங்கள் பெயர்", te: "మీ పేరు", bn: "আপনার নাম" },
  yourPhone: { en: "Your phone number", hi: "आपका फ़ोन नंबर", kn: "ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆ", ta: "உங்கள் தொலைபேசி எண்", te: "మీ ఫోన్ నంబర్", bn: "আপনার ফোন নম্বর" },
  invalidPhone: {
    en: "Enter a 10-digit mobile number, e.g. 98765 43210",
    hi: "पूरा फ़ोन नंबर लिखें, जैसे 98765 43210",
    kn: "ಪೂರ್ಣ ಫೋನ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ, ಉದಾ. 98765 43210",
    ta: "முழு தொலைபேசி எண்ணை உள்ளிடுங்கள், எ.கா. 98765 43210",
    te: "పూర్తి ఫోన్ నంబర్ ఇవ్వండి, ఉదా. 98765 43210",
    bn: "পুরো ফোন নম্বর লিখুন, যেমন 98765 43210",
  },
  duplicatePhone: {
    en: "This number is already added",
    hi: "यह नंबर पहले से जुड़ा है",
    kn: "ಈ ಸಂಖ್ಯೆ ಈಗಾಗಲೇ ಸೇರಿದೆ",
    ta: "இந்த எண் ஏற்கனவே சேர்க்கப்பட்டுள்ளது",
    te: "ఈ నంబర్ ఇప్పటికే జోడించబడింది",
    bn: "এই নম্বর আগেই যোগ করা আছে",
  },
  ownPhone: {
    en: "This is your own number",
    hi: "यह आपका अपना नंबर है",
    kn: "ಇದು ನಿಮ್ಮದೇ ಸಂಖ್ಯೆ",
    ta: "இது உங்கள் சொந்த எண்",
    te: "ఇది మీ సొంత నంబర్",
    bn: "এটি আপনার নিজের নম্বর",
  },
  trustedContacts: { en: "Trusted contacts", hi: "भरोसेमंद लोग", kn: "ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಗಳು", ta: "நம்பகமானவர்கள்", te: "నమ్మకమైన వ్యక్తులు", bn: "বিশ্বস্ত ব্যক্তিরা" },
  contactsHint: {
    en: "Up to 3 people. In an emergency we reach them in this order. Each new contact gets one message saying you added them.",
    hi: "अधिकतम 3 लोग। आपात स्थिति में हम इसी क्रम में उनसे संपर्क करेंगे। हर नए व्यक्ति को एक संदेश जाएगा कि आपने उन्हें जोड़ा है।",
    kn: "ಗರಿಷ್ಠ 3 ಜನ. ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ ಇದೇ ಕ್ರಮದಲ್ಲಿ ಅವರನ್ನು ಸಂಪರ್ಕಿಸುತ್ತೇವೆ. ಪ್ರತಿ ಹೊಸ ವ್ಯಕ್ತಿಗೆ ನೀವು ಅವರನ್ನು ಸೇರಿಸಿದ್ದೀರಿ ಎಂಬ ಒಂದು ಸಂದೇಶ ಹೋಗುತ್ತದೆ.",
    ta: "அதிகபட்சம் 3 பேர். அவசரத்தில் இந்த வரிசையில் அவர்களைத் தொடர்புகொள்வோம். ஒவ்வொரு புதியவருக்கும் நீங்கள் சேர்த்ததாக ஒரு செய்தி அனுப்பப்படும்.",
    te: "గరిష్ఠంగా 3 మంది. అత్యవసరంలో ఇదే క్రమంలో వారిని సంప్రదిస్తాము. ప్రతి కొత్త వ్యక్తికి మీరు వారిని జోడించారని ఒక సందేశం వెళ్తుంది.",
    bn: "সর্বোচ্চ ৩ জন। জরুরি অবস্থায় এই ক্রমে তাঁদের সাথে যোগাযোগ করব। প্রত্যেক নতুন ব্যক্তি একটি বার্তা পাবেন যে আপনি তাঁদের যোগ করেছেন।",
  },
  addContact: { en: "Add a contact", hi: "व्यक्ति जोड़ें", kn: "ವ್ಯಕ್ತಿಯನ್ನು ಸೇರಿಸಿ", ta: "ஒருவரைச் சேர்", te: "వ్యక్తిని జోడించండి", bn: "একজনকে যোগ করুন" },
  name: { en: "Name", hi: "नाम", kn: "ಹೆಸರು", ta: "பெயர்", te: "పేరు", bn: "নাম" },
  remove: { en: "Remove", hi: "हटाएँ", kn: "ತೆಗೆದುಹಾಕಿ", ta: "நீக்கு", te: "తొలగించండి", bn: "সরান" },
  moveUp: { en: "Move up", hi: "ऊपर करें", kn: "ಮೇಲೆ ಸರಿಸಿ", ta: "மேலே நகர்த்து", te: "పైకి జరపండి", bn: "উপরে সরান" },
  contactInformed: { en: "Informed", hi: "सूचित", kn: "ತಿಳಿಸಲಾಗಿದೆ", ta: "தெரிவிக்கப்பட்டது", te: "తెలియజేశాము", bn: "জানানো হয়েছে" },
  contactName: { en: "Trusted contact name", hi: "भरोसेमंद व्यक्ति का नाम", kn: "ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಯ ಹೆಸರು", ta: "நம்பகமான நபரின் பெயர்", te: "నమ్మకమైన వ్యక్తి పేరు", bn: "বিশ্বস্ত ব্যক্তির নাম" },
  phone: { en: "Phone number", hi: "फ़ोन नंबर", kn: "ಫೋನ್ ಸಂಖ್ಯೆ", ta: "தொலைபேசி எண்", te: "ఫోన్ నంబర్", bn: "ফোন নম্বর" },
  safeWord: { en: "Safe word", hi: "सेफ़ वर्ड", kn: "ಸುರಕ್ಷಾ ಪದ", ta: "ரகசியச் சொல்", te: "సేఫ్ వర్డ్", bn: "সেফ ওয়ার্ড" },
  noContactWarn: {
    en: "Without a contact, SOS alerts are only saved in the SOS log.",
    hi: "किसी संपर्क के बिना SOS अलर्ट सिर्फ़ SOS लॉग में सेव होंगे।",
    kn: "ಸಂಪರ್ಕ ಇಲ್ಲದಿದ್ದರೆ SOS ಎಚ್ಚರಿಕೆಗಳು SOS ಲಾಗ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಯುತ್ತವೆ.",
    ta: "தொடர்பு இல்லாமல், SOS எச்சரிக்கைகள் SOS பதிவில் மட்டுமே சேமிக்கப்படும்.",
    te: "కాంటాక్ట్ లేకుంటే SOS అలర్ట్‌లు SOS లాగ్‌లో మాత్రమే సేవ్ అవుతాయి.",
    bn: "কোনো কন্টাক্ট ছাড়া SOS সতর্কবার্তা শুধু SOS লগে সেভ হবে।",
  },
  testSafeWord: {
    en: "Say your safe word once to test it",
    hi: "जाँचने के लिए अपना सेफ़ वर्ड एक बार बोलें",
    kn: "ಪರೀಕ್ಷಿಸಲು ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದವನ್ನು ಒಮ್ಮೆ ಹೇಳಿ",
    ta: "சோதிக்க உங்கள் ரகசியச் சொல்லை ஒருமுறை சொல்லுங்கள்",
    te: "పరీక్షించడానికి మీ సేఫ్ వర్డ్‌ను ఒకసారి చెప్పండి",
    bn: "পরীক্ষা করতে আপনার সেফ ওয়ার্ড একবার বলুন",
  },
  testSafeWordAgain: {
    en: "Once more, so we also catch it while listening in {lang}",
    hi: "एक बार और, ताकि {lang} में सुनते समय भी पहचान सकें",
    kn: "{lang} ನಲ್ಲಿ ಕೇಳುವಾಗಲೂ ಗುರುತಿಸಲು ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ",
    ta: "{lang} மொழியில் கேட்கும்போதும் அடையாளம் காண, இன்னொரு முறை சொல்லுங்கள்",
    te: "{lang}లో వింటున్నప్పుడు కూడా గుర్తించడానికి, మరొక్కసారి చెప్పండి",
    bn: "{lang}-এ শোনার সময়ও চিনতে, আরেকবার বলুন",
  },
  weHeard: { en: "We heard", hi: "हमने सुना", kn: "ನಾವು ಕೇಳಿದ್ದು", ta: "நாங்கள் கேட்டது", te: "మేము విన్నది", bn: "আমরা শুনলাম" },
  safeWordLearned: {
    en: "Got it. We'll recognise your safe word.",
    hi: "ठीक है। हम आपका सेफ़ वर्ड पहचान लेंगे।",
    kn: "ಸರಿ. ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದವನ್ನು ನಾವು ಗುರುತಿಸುತ್ತೇವೆ.",
    ta: "சரி. உங்கள் ரகசியச் சொல்லை அடையாளம் காண்போம்.",
    te: "సరే. మీ సేఫ్ వర్డ్‌ను గుర్తిస్తాము.",
    bn: "ঠিক আছে। আমরা আপনার সেফ ওয়ার্ড চিনতে পারব।",
  },
  sendTestAlert: { en: "Send a test alert", hi: "टेस्ट अलर्ट भेजें", kn: "ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿ", ta: "சோதனை எச்சரிக்கை அனுப்பு", te: "టెస్ట్ అలర్ట్ పంపండి", bn: "টেস্ট সতর্কবার্তা পাঠান" },
  testAlertSent: {
    en: "Test alert sent. See it in the SOS log.",
    hi: "टेस्ट अलर्ट भेजा गया। SOS लॉग में देखें।",
    kn: "ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಲಾಗಿದೆ. SOS ಲಾಗ್‌ನಲ್ಲಿ ನೋಡಿ.",
    ta: "சோதனை எச்சரிக்கை அனுப்பப்பட்டது. SOS பதிவில் பாருங்கள்.",
    te: "టెస్ట్ అలర్ట్ పంపబడింది. SOS లాగ్‌లో చూడండి.",
    bn: "টেস্ট সতর্কবার্তা পাঠানো হয়েছে। SOS লগে দেখুন।",
  },
  howTalk: { en: "How should we talk to you?", hi: "हम आपसे कैसे बात करें?", kn: "ನಾವು ನಿಮ್ಮೊಂದಿಗೆ ಹೇಗೆ ಮಾತನಾಡಬೇಕು?", ta: "உங்களிடம் எப்படிப் பேச வேண்டும்?", te: "మేము మీతో ఎలా మాట్లాడాలి?", bn: "আমরা আপনার সাথে কীভাবে কথা বলব?" },
  voiceModeHint: {
    en: "Voice: translations are spoken. Use earphones so the driver's words reach only you.",
    hi: "आवाज़: अनुवाद बोलकर सुनाए जाते हैं। ईयरफ़ोन लगाएँ ताकि ड्राइवर की बात सिर्फ़ आप सुनें।",
    kn: "ಧ್ವನಿ: ಅನುವಾದಗಳನ್ನು ಓದಿ ಹೇಳಲಾಗುತ್ತದೆ. ಚಾಲಕರ ಮಾತು ನಿಮಗೆ ಮಾತ್ರ ಕೇಳಲು ಇಯರ್‌ಫೋನ್ ಬಳಸಿ.",
    ta: "குரல்: மொழிபெயர்ப்புகள் பேசப்படும். ஓட்டுநரின் பேச்சு உங்களுக்கு மட்டும் கேட்க இயர்போன் பயன்படுத்துங்கள்.",
    te: "వాయిస్: అనువాదాలు వినిపిస్తాయి. డ్రైవర్ మాటలు మీకు మాత్రమే వినిపించేలా ఇయర్‌ఫోన్‌లు వాడండి.",
    bn: "ভয়েস: অনুবাদ বলে শোনানো হয়। চালকের কথা শুধু আপনি শুনতে ইয়ারফোন ব্যবহার করুন।",
  },
  textModeHint: {
    en: "Text: read the driver's words on screen. Tap ▶ on any message to hear it.",
    hi: "टेक्स्ट: ड्राइवर की बात स्क्रीन पर पढ़ें। सुनने के लिए किसी भी संदेश पर ▶ दबाएँ।",
    kn: "ಪಠ್ಯ: ಚಾಲಕರ ಮಾತನ್ನು ಪರದೆಯಲ್ಲಿ ಓದಿ. ಕೇಳಲು ಯಾವುದೇ ಸಂದೇಶದ ▶ ಒತ್ತಿ.",
    ta: "உரை: ஓட்டுநரின் பேச்சைத் திரையில் படியுங்கள். கேட்க எந்தச் செய்தியிலும் ▶ தட்டுங்கள்.",
    te: "టెక్స్ట్: డ్రైవర్ మాటలను స్క్రీన్‌పై చదవండి. వినడానికి ఏ సందేశంపైనైనా ▶ నొక్కండి.",
    bn: "টেক্সট: চালকের কথা স্ক্রিনে পড়ুন। শুনতে যেকোনো মেসেজে ▶ চাপুন।",
  },
  speakToDriverOpt: {
    en: "Speak my words to the driver aloud",
    hi: "मेरी बात ड्राइवर को बोलकर सुनाएँ",
    kn: "ನನ್ನ ಮಾತನ್ನು ಚಾಲಕರಿಗೆ ಜೋರಾಗಿ ಹೇಳಿ",
    ta: "என் பேச்சை ஓட்டுநருக்குச் சத்தமாகச் சொல்",
    te: "నా మాటలను డ్రైవర్‌కు గట్టిగా వినిపించు",
    bn: "আমার কথা চালককে জোরে শোনান",
  },
  switchAnytime: {
    en: "You can switch any time during a ride.",
    hi: "सफ़र के दौरान कभी भी बदल सकते हैं।",
    kn: "ಸವಾರಿಯ ಸಮಯದಲ್ಲಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಬದಲಾಯಿಸಬಹುದು.",
    ta: "பயணத்தின்போது எப்போது வேண்டுமானாலும் மாற்றலாம்.",
    te: "ప్రయాణంలో ఎప్పుడైనా మార్చవచ్చు.",
    bn: "যাত্রার সময় যেকোনো সময় বদলাতে পারেন।",
  },

  // --- Home ---
  typeHint: {
    en: "…or type where you're going",
    hi: "…या लिखें कहाँ जाना है",
    kn: "…ಅಥವಾ ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು ಎಂದು ಬರೆಯಿರಿ",
    ta: "…அல்லது எங்கே போக வேண்டும் என்று எழுதுங்கள்",
    te: "…లేదా ఎక్కడికి వెళ్ళాలో టైప్ చేయండి",
    bn: "…অথবা লিখুন কোথায় যাবেন",
  },
  translate: { en: "Translate", hi: "अनुवाद करें", kn: "ಅನುವಾದಿಸಿ", ta: "மொழிபெயர்", te: "అనువదించు", bn: "অনুবাদ করুন" },
  translating: { en: "Translating", hi: "अनुवाद हो रहा है", kn: "ಅನುವಾದಿಸುತ್ತಿದೆ", ta: "மொழிபெயர்க்கிறது", te: "అనువదిస్తోంది", bn: "অনুবাদ হচ্ছে" },
  startNoDest: {
    en: "Start talking without a destination",
    hi: "बिना जगह बताए बात शुरू करें",
    kn: "ಸ್ಥಳ ಹೇಳದೆ ಮಾತು ಪ್ರಾರಂಭಿಸಿ",
    ta: "இடம் சொல்லாமல் பேசத் தொடங்கு",
    te: "గమ్యం చెప్పకుండా మాట్లాడటం ప్రారంభించండి",
    bn: "গন্তব্য ছাড়াই কথা শুরু করুন",
  },
  offlinePhrases: {
    en: "Offline. Tap a phrase to show it and play it to the driver.",
    hi: "ऑफ़लाइन। ड्राइवर को दिखाने और सुनाने के लिए कोई वाक्य दबाएँ।",
    kn: "ಆಫ್‌ಲೈನ್. ಚಾಲಕರಿಗೆ ತೋರಿಸಲು ಮತ್ತು ಕೇಳಿಸಲು ವಾಕ್ಯವನ್ನು ಒತ್ತಿ.",
    ta: "ஆஃப்லைன். ஓட்டுநருக்குக் காட்டி ஒலிக்க ஒரு வாக்கியத்தைத் தட்டுங்கள்.",
    te: "ఆఫ్‌లైన్. డ్రైవర్‌కు చూపించి వినిపించడానికి ఒక వాక్యాన్ని నొక్కండి.",
    bn: "অফলাইন। চালককে দেখাতে ও শোনাতে একটি বাক্য চাপুন।",
  },

  // --- Driver card ---
  playAgain: { en: "Play again", hi: "फिर से सुनाएँ", kn: "ಮತ್ತೆ ಕೇಳಿಸಿ", ta: "மீண்டும் ஒலிக்க", te: "మళ్ళీ వినిపించు", bn: "আবার শোনান" },
  startConversation: { en: "Start conversation", hi: "बातचीत शुरू करें", kn: "ಮಾತುಕತೆ ಪ್ರಾರಂಭಿಸಿ", ta: "உரையாடலைத் தொடங்கு", te: "సంభాషణ ప్రారంభించండి", bn: "কথোপকথন শুরু করুন" },
  showDriver: { en: "Show driver", hi: "ड्राइवर को दिखाएँ", kn: "ಚಾಲಕರಿಗೆ ತೋರಿಸಿ", ta: "ஓட்டுநருக்குக் காட்டு", te: "డ్రైవర్‌కు చూపించు", bn: "চালককে দেখান" },

  // --- Ride ---
  endRide: { en: "End ride", hi: "सफ़र खत्म करें", kn: "ಸವಾರಿ ಮುಗಿಸಿ", ta: "பயணத்தை முடி", te: "ప్రయాణం ముగించు", bn: "যাত্রা শেষ করুন" },
  endRideQ: { en: "End this ride?", hi: "यह सफ़र खत्म करें?", kn: "ಈ ಸವಾರಿ ಮುಗಿಸುವುದೇ?", ta: "இந்தப் பயணத்தை முடிக்கவா?", te: "ఈ ప్రయాణం ముగించాలా?", bn: "এই যাত্রা শেষ করবেন?" },
  keepRiding: { en: "Keep riding", hi: "सफ़र जारी रखें", kn: "ಸವಾರಿ ಮುಂದುವರಿಸಿ", ta: "பயணத்தைத் தொடர்", te: "ప్రయాణం కొనసాగించు", bn: "যাত্রা চালিয়ে যান" },
  leaveOpen: {
    en: "Go home, keep the ride open",
    hi: "होम पर जाएँ, सफ़र खुला रखें",
    kn: "ಮುಖಪುಟಕ್ಕೆ ಹೋಗಿ, ಸವಾರಿ ತೆರೆದಿರಲಿ",
    ta: "முகப்புக்குச் செல், பயணம் திறந்திருக்கட்டும்",
    te: "హోమ్‌కు వెళ్ళు, ప్రయాణం తెరిచి ఉంచు",
    bn: "হোমে যান, যাত্রা খোলা থাকুক",
  },
  rideEnded: { en: "Ride ended", hi: "सफ़र खत्म", kn: "ಸವಾರಿ ಮುಗಿಯಿತು", ta: "பயணம் முடிந்தது", te: "ప్రయాణం ముగిసింది", bn: "যাত্রা শেষ" },
  undo: { en: "Undo", hi: "वापस लें", kn: "ರದ್ದುಗೊಳಿಸಿ", ta: "செயல்தவிர்", te: "రద్దు చేయి", bn: "ফিরিয়ে নিন" },
  seePhrases: {
    en: "See phrases you used",
    hi: "इस्तेमाल किए वाक्य देखें",
    kn: "ನೀವು ಬಳಸಿದ ವಾಕ್ಯಗಳನ್ನು ನೋಡಿ",
    ta: "நீங்கள் பயன்படுத்திய வாக்கியங்களைப் பாருங்கள்",
    te: "మీరు వాడిన వాక్యాలు చూడండి",
    bn: "আপনার ব্যবহার করা বাক্যগুলো দেখুন",
  },
  paused: { en: "Paused · tap the mic", hi: "रुका है · माइक दबाएँ", kn: "ನಿಲ್ಲಿಸಲಾಗಿದೆ · ಮೈಕ್ ಒತ್ತಿ", ta: "இடைநிறுத்தம் · மைக்கைத் தட்டுங்கள்", te: "ఆపబడింది · మైక్ నొక్కండి", bn: "থামানো · মাইক চাপুন" },
  speaking: { en: "Speaking", hi: "बोल रहे हैं", kn: "ಹೇಳುತ್ತಿದೆ", ta: "பேசுகிறது", te: "మాట్లాడుతోంది", bn: "বলছে" },
  whoSpeaks: { en: "Who is speaking?", hi: "कौन बोल रहा है?", kn: "ಯಾರು ಮಾತನಾಡುತ್ತಿದ್ದಾರೆ?", ta: "யார் பேசுகிறார்?", te: "ఎవరు మాట్లాడుతున్నారు?", bn: "কে কথা বলছেন?" },
  emptyChat: {
    en: "Just talk. A short pause sends each sentence.",
    hi: "बस बोलिए। थोड़ा रुकते ही वाक्य भेज दिया जाता है।",
    kn: "ಸುಮ್ಮನೆ ಮಾತನಾಡಿ. ಸ್ವಲ್ಪ ನಿಲ್ಲಿಸಿದಾಗ ವಾಕ್ಯ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.",
    ta: "பேசுங்கள். சிறு இடைவெளியில் ஒவ்வொரு வாக்கியமும் அனுப்பப்படும்.",
    te: "మాట్లాడండి. కొంచెం ఆగగానే వాక్యం పంపబడుతుంది.",
    bn: "শুধু কথা বলুন। একটু থামলেই বাক্যটি পাঠানো হয়।",
  },
  tapMicToStart: {
    en: "Tap the mic to start listening.",
    hi: "सुनना शुरू करने के लिए माइक दबाएँ।",
    kn: "ಕೇಳಲು ಪ್ರಾರಂಭಿಸಲು ಮೈಕ್ ಒತ್ತಿ.",
    ta: "கேட்கத் தொடங்க மைக்கைத் தட்டுங்கள்.",
    te: "వినడం ప్రారంభించడానికి మైక్ నొక్కండి.",
    bn: "শোনা শুরু করতে মাইক চাপুন।",
  },
  driverSaidAmount: {
    en: "Driver said {amount}. Correct?",
    hi: "ड्राइवर ने {amount} कहा। सही है?",
    kn: "ಚಾಲಕರು {amount} ಎಂದರು. ಸರಿಯೇ?",
    ta: "ஓட்டுநர் {amount} என்றார். சரியா?",
    te: "డ్రైవర్ {amount} అన్నారు. సరేనా?",
    bn: "চালক {amount} বললেন। ঠিক?",
  },
  noAskAgain: { en: "No, ask again", hi: "नहीं, फिर पूछें", kn: "ಇಲ್ಲ, ಮತ್ತೆ ಕೇಳಿ", ta: "இல்லை, மீண்டும் கேள்", te: "కాదు, మళ్ళీ అడుగు", bn: "না, আবার জিজ্ঞেস করুন" },
  confirmed: { en: "confirmed", hi: "पक्का", kn: "ಖಚಿತ", ta: "உறுதி", te: "నిర్ధారించబడింది", bn: "নিশ্চিত" },
  notConfirmed: { en: "not confirmed", hi: "पक्का नहीं", kn: "ಖಚಿತವಿಲ್ಲ", ta: "உறுதியில்லை", te: "నిర్ధారించలేదు", bn: "নিশ্চিত নয়" },
  overlapping: { en: "overlapping speech", hi: "एक साथ बोले", kn: "ಒಟ್ಟಿಗೆ ಮಾತು", ta: "ஒரே நேரத்தில் பேச்சு", te: "ఒకేసారి మాటలు", bn: "একসাথে কথা" },
  wrongLang: {
    en: "Wrong language? Re-translate as…",
    hi: "भाषा गलत है? इस भाषा से दोबारा अनुवाद करें…",
    kn: "ಭಾಷೆ ತಪ್ಪೇ? ಈ ಭಾಷೆಯಿಂದ ಮತ್ತೆ ಅನುವಾದಿಸಿ…",
    ta: "மொழி தவறா? இந்த மொழியாக மீண்டும் மொழிபெயர்…",
    te: "భాష తప్పా? ఈ భాషగా మళ్ళీ అనువదించు…",
    bn: "ভাষা ভুল? এই ভাষা হিসেবে আবার অনুবাদ করুন…",
  },
  tapBubbleHint: {
    en: "Tap your message to show it to the driver.",
    hi: "ड्राइवर को दिखाने के लिए अपने संदेश पर टैप करें।",
    kn: "ಚಾಲಕರಿಗೆ ತೋರಿಸಲು ನಿಮ್ಮ ಸಂದೇಶದ ಮೇಲೆ ಟ್ಯಾಪ್ ಮಾಡಿ.",
    ta: "ஓட்டுநருக்குக் காட்ட உங்கள் செய்தியைத் தட்டுங்கள்.",
    te: "డ్రైవర్‌కు చూపించడానికి మీ సందేశంపై నొక్కండి.",
    bn: "চালককে দেখাতে আপনার মেসেজে ট্যাপ করুন।",
  },
  // --- Voice ID ---
  yourVoice: { en: "Your voice", hi: "आपकी आवाज़", kn: "ನಿಮ್ಮ ಧ್ವನಿ", ta: "உங்கள் குரல்", te: "మీ గొంతు", bn: "আপনার কণ্ঠস্বর" },
  voiceIntro: {
    en: "Teach RideSaathi your voice, so on this phone it knows when you are speaking and when it's the driver. Your voice stays on this phone.",
    hi: "RideSaathi को अपनी आवाज़ सिखाइए, ताकि इस फ़ोन पर उसे पता रहे कि कब आप बोल रहे हैं और कब ड्राइवर। आपकी आवाज़ इसी फ़ोन में रहती है।",
    kn: "RideSaathi ಗೆ ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು ಕಲಿಸಿ, ಆಗ ಈ ಫೋನ್‌ನಲ್ಲಿ ನೀವು ಮಾತನಾಡುತ್ತಿದ್ದೀರಾ ಅಥವಾ ಚಾಲಕರೇ ಎಂದು ಅದಕ್ಕೆ ತಿಳಿಯುತ್ತದೆ. ನಿಮ್ಮ ಧ್ವನಿ ಈ ಫೋನ್‌ನಲ್ಲೇ ಉಳಿಯುತ್ತದೆ.",
    ta: "RideSaathi-க்கு உங்கள் குரலைக் கற்றுக்கொடுங்கள்; அப்போது இந்த போனில் நீங்கள் பேசுகிறீர்களா, ஓட்டுநரா என்று அதற்குத் தெரியும். உங்கள் குரல் இந்த போனிலேயே இருக்கும்.",
    te: "RideSaathiకి మీ గొంతు నేర్పండి, అప్పుడు ఈ ఫోన్‌లో మీరు మాట్లాడుతున్నారా లేదా డ్రైవరా అని దానికి తెలుస్తుంది. మీ గొంతు ఈ ఫోన్‌లోనే ఉంటుంది.",
    bn: "RideSaathi-কে আপনার কণ্ঠস্বর শেখান, তাহলে এই ফোনে কখন আপনি বলছেন আর কখন চালক, তা বুঝতে পারবে। আপনার কণ্ঠস্বর এই ফোনেই থাকে।",
  },
  voiceSpeak: {
    en: "Tap and speak naturally for about 8 seconds, for example about where you usually travel.",
    hi: "टैप करें और लगभग 8 सेकंड आराम से बोलें, जैसे आप आमतौर पर कहाँ जाते हैं।",
    kn: "ಟ್ಯಾಪ್ ಮಾಡಿ ಸುಮಾರು 8 ಸೆಕೆಂಡು ಸಹಜವಾಗಿ ಮಾತನಾಡಿ, ಉದಾಹರಣೆಗೆ ನೀವು ಸಾಮಾನ್ಯವಾಗಿ ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀರಿ ಎಂದು.",
    ta: "தட்டி, சுமார் 8 விநாடிகள் இயல்பாகப் பேசுங்கள், உதாரணமாக நீங்கள் வழக்கமாக எங்கே போவீர்கள் என்று.",
    te: "నొక్కి, సుమారు 8 సెకన్లు మామూలుగా మాట్లాడండి, ఉదాహరణకు మీరు సాధారణంగా ఎక్కడికి వెళ్తారో.",
    bn: "ট্যাপ করে প্রায় 8 সেকেন্ড স্বাভাবিকভাবে কথা বলুন, যেমন আপনি সাধারণত কোথায় যান।",
  },
  voiceKeepTalking: { en: "Keep talking…", hi: "बोलते रहिए…", kn: "ಮಾತನಾಡುತ್ತಿರಿ…", ta: "பேசிக்கொண்டே இருங்கள்…", te: "మాట్లాడుతూ ఉండండి…", bn: "বলতে থাকুন…" },
  voiceSaved: {
    en: "Voice saved. RideSaathi will recognise you.",
    hi: "आवाज़ सेव हो गई। RideSaathi आपको पहचान लेगा।",
    kn: "ಧ್ವನಿ ಉಳಿಸಲಾಗಿದೆ. RideSaathi ನಿಮ್ಮನ್ನು ಗುರುತಿಸುತ್ತದೆ.",
    ta: "குரல் சேமிக்கப்பட்டது. RideSaathi உங்களை அடையாளம் காணும்.",
    te: "గొంతు సేవ్ అయింది. RideSaathi మిమ్మల్ని గుర్తిస్తుంది.",
    bn: "কণ্ঠস্বর সেভ হয়েছে। RideSaathi আপনাকে চিনতে পারবে।",
  },
  voiceRedo: { en: "Record again", hi: "फिर से रिकॉर्ड करें", kn: "ಮತ್ತೆ ರೆಕಾರ್ಡ್ ಮಾಡಿ", ta: "மீண்டும் பதிவு செய்", te: "మళ్ళీ రికార్డ్ చేయండి", bn: "আবার রেকর্ড করুন" },
  voiceDelete: { en: "Delete my voice", hi: "मेरी आवाज़ मिटाएँ", kn: "ನನ್ನ ಧ್ವನಿ ಅಳಿಸಿ", ta: "என் குரலை நீக்கு", te: "నా గొంతు తొలగించు", bn: "আমার কণ্ঠস্বর মুছুন" },
  voiceTooQuiet: {
    en: "Couldn't hear enough speech. Try again somewhere a little quieter.",
    hi: "पर्याप्त आवाज़ नहीं सुनाई दी। थोड़ी शांत जगह पर फिर कोशिश करें।",
    kn: "ಸಾಕಷ್ಟು ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಶಾಂತವಾದ ಜಾಗದಲ್ಲಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    ta: "போதுமான பேச்சு கேட்கவில்லை. சற்று அமைதியான இடத்தில் மீண்டும் முயலுங்கள்.",
    te: "సరిపడా మాట వినిపించలేదు. కొంచెం నిశ్శబ్దమైన చోట మళ్ళీ ప్రయత్నించండి.",
    bn: "যথেষ্ট কথা শোনা যায়নি। একটু শান্ত জায়গায় আবার চেষ্টা করুন।",
  },
  voiceMicFailed: { en: "Couldn't open the microphone.", hi: "माइक्रोफ़ोन नहीं खुल सका।", kn: "ಮೈಕ್ರೋಫೋನ್ ತೆರೆಯಲು ಆಗಲಿಲ್ಲ.", ta: "மைக்ரோஃபோனைத் திறக்க முடியவில்லை.", te: "మైక్రోఫోన్ తెరవలేకపోయాం.", bn: "মাইক্রোফোন খোলা গেল না।" },
  voiceIdOn: { en: "voice ID on", hi: "आवाज़ पहचान चालू", kn: "ಧ್ವನಿ ಗುರುತು ಆನ್", ta: "குரல் அடையாளம் இயக்கத்தில்", te: "గొంతు గుర్తింపు ఆన్", bn: "কণ্ঠ শনাক্তকরণ চালু" },
  voiceConflict: {
    en: "Voice ID is off for this ride: this phone can't share the microphone with speech recognition.",
    hi: "इस सफ़र में आवाज़ पहचान बंद है: यह फ़ोन माइक्रोफ़ोन को आवाज़ पहचानने वाले सिस्टम के साथ साझा नहीं कर सकता।",
    kn: "ಈ ಸವಾರಿಗೆ ಧ್ವನಿ ಗುರುತು ಆಫ್ ಆಗಿದೆ: ಈ ಫೋನ್ ಮೈಕ್ರೋಫೋನ್ ಅನ್ನು ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಲು ಆಗದು.",
    ta: "இந்தப் பயணத்தில் குரல் அடையாளம் முடக்கப்பட்டது: இந்த போன் மைக்ரோஃபோனைப் பேச்சு அறிதலுடன் பகிர முடியாது.",
    te: "ఈ ప్రయాణంలో గొంతు గుర్తింపు ఆఫ్: ఈ ఫోన్ మైక్రోఫోన్‌ను మాట గుర్తింపుతో పంచుకోలేదు.",
    bn: "এই যাত্রায় কণ্ঠ শনাক্তকরণ বন্ধ: এই ফোন মাইক্রোফোন কথা চেনার সাথে ভাগ করতে পারে না।",
  },
  youSpokeRepeat: {
    en: "That sounded like you. Please say it again.",
    hi: "यह आपकी आवाज़ लगी। कृपया फिर से बोलें।",
    kn: "ಇದು ನಿಮ್ಮ ಧ್ವನಿಯಂತೆ ಇತ್ತು. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
    ta: "இது உங்கள் குரல் போல இருந்தது. மீண்டும் சொல்லுங்கள்.",
    te: "ఇది మీ గొంతులా అనిపించింది. దయచేసి మళ్ళీ చెప్పండి.",
    bn: "এটা আপনার কণ্ঠস্বরের মতো শোনাল। আবার বলুন।",
  },

  // --- SOS: send it yourself ---
  sosAlsoSend: { en: "Also send it yourself:", hi: "खुद भी भेजें:", kn: "ನೀವೂ ಕಳುಹಿಸಿ:", ta: "நீங்களும் அனுப்புங்கள்:", te: "మీరు కూడా పంపండి:", bn: "নিজেও পাঠান:" },
  shareSms: { en: "Send by SMS", hi: "SMS से भेजें", kn: "SMS ಮೂಲಕ ಕಳುಹಿಸಿ", ta: "SMS மூலம் அனுப்பு", te: "SMS ద్వారా పంపండి", bn: "SMS-এ পাঠান" },
  shareWhatsApp: { en: "Send on WhatsApp", hi: "WhatsApp पर भेजें", kn: "WhatsApp ನಲ್ಲಿ ಕಳುಹಿಸಿ", ta: "WhatsApp-இல் அனுப்பு", te: "WhatsAppలో పంపండి", bn: "WhatsApp-এ পাঠান" },
  sosMessage: {
    en: "I may need help. My location: {link}",
    hi: "मुझे मदद की ज़रूरत हो सकती है। मेरी लोकेशन: {link}",
    kn: "ನನಗೆ ಸಹಾಯ ಬೇಕಾಗಬಹುದು. ನನ್ನ ಸ್ಥಳ: {link}",
    ta: "எனக்கு உதவி தேவைப்படலாம். என் இருப்பிடம்: {link}",
    te: "నాకు సహాయం అవసరం కావచ్చు. నా లొకేషన్: {link}",
    bn: "আমার সাহায্য লাগতে পারে। আমার লোকেশন: {link}",
  },

  typeMessage: { en: "Type a message…", hi: "संदेश लिखें…", kn: "ಸಂದೇಶ ಟೈಪ್ ಮಾಡಿ…", ta: "செய்தியைத் தட்டச்சு செய்யுங்கள்…", te: "సందేశం టైప్ చేయండి…", bn: "বার্তা লিখুন…" },
  send: { en: "Send", hi: "भेजें", kn: "ಕಳುಹಿಸಿ", ta: "அனுப்பு", te: "పంపండి", bn: "পাঠান" },
  suggestedReplies: { en: "Reply", hi: "जवाब दें", kn: "ಉತ್ತರಿಸಿ", ta: "பதில்", te: "జవాబు", bn: "উত্তর দিন" },
  conversation: { en: "Conversation", hi: "बातचीत", kn: "ಮಾತುಕತೆ", ta: "உரையாடல்", te: "సంభాషణ", bn: "কথোপকথন" },
  voice: { en: "Voice", hi: "आवाज़", kn: "ಧ್ವನಿ", ta: "குரல்", te: "వాయిస్", bn: "ভয়েস" },
  text: { en: "Text", hi: "टेक्स्ट", kn: "ಪಠ್ಯ", ta: "உரை", te: "టెక్స్ట్", bn: "টেক্সট" },

  // --- Settings / lists ---
  settings: { en: "Settings", hi: "सेटिंग्स", kn: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "அமைப்புகள்", te: "సెట్టింగ్‌లు", bn: "সেটিংস" },
  languages: { en: "Languages", hi: "भाषाएँ", kn: "ಭಾಷೆಗಳು", ta: "மொழிகள்", te: "భాషలు", bn: "ভাষা" },
  outputSection: { en: "Voice or text", hi: "आवाज़ या टेक्स्ट", kn: "ಧ್ವನಿ ಅಥವಾ ಪಠ್ಯ", ta: "குரல் அல்லது உரை", te: "వాయిస్ లేదా టెక్స్ట్", bn: "ভয়েস বা টেক্সট" },
  more: { en: "More", hi: "और", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని", bn: "আরও" },
  sosLog: { en: "SOS log", hi: "SOS लॉग", kn: "SOS ಲಾಗ್", ta: "SOS பதிவு", te: "SOS లాగ్", bn: "SOS লগ" },
  rideHistory: { en: "Ride history", hi: "सफ़र का इतिहास", kn: "ಸವಾರಿ ಇತಿಹಾಸ", ta: "பயண வரலாறு", te: "ప్రయాణ చరిత్ర", bn: "যাত্রার ইতিহাস" },
  appStatus: { en: "App status", hi: "ऐप की स्थिति", kn: "ಆ್ಯಪ್ ಸ್ಥಿತಿ", ta: "ஆப் நிலை", te: "యాప్ స్థితి", bn: "অ্যাপের অবস্থা" },
  allWorking: {
    en: "All features are available.",
    hi: "सभी सुविधाएँ उपलब्ध हैं।",
    kn: "ಎಲ್ಲಾ ಸೌಲಭ್ಯಗಳು ಲಭ್ಯವಿವೆ.",
    ta: "அனைத்து வசதிகளும் கிடைக்கின்றன.",
    te: "అన్ని ఫీచర్లు అందుబాటులో ఉన్నాయి.",
    bn: "সব সুবিধা পাওয়া যাচ্ছে।",
  },
  // --- Offline translation (on-device model) ---
  offlineTranslation: { en: "Offline translation", hi: "बिना इंटरनेट अनुवाद", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಅನುವಾದ", ta: "இணையம் இல்லாமல் மொழிபெயர்ப்பு", te: "ఇంటర్నెట్ లేకుండా అనువాదం", bn: "ইন্টারনেট ছাড়া অনুবাদ" },
  offlineModelHint: {
    en: "Download translators to this phone, and conversations are translated even with no internet.",
    hi: "अनुवादक इस फ़ोन में डाउनलोड करें, फिर बातचीत का अनुवाद बिना इंटरनेट भी होगा।",
    kn: "ಅನುವಾದಕಗಳನ್ನು ಈ ಫೋನ್‌ಗೆ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ, ಆಗ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದರೂ ಮಾತು ಅನುವಾದವಾಗುತ್ತದೆ.",
    ta: "மொழிபெயர்ப்பிகளை இந்த ஃபோனில் பதிவிறக்குங்கள், பிறகு இணையம் இல்லாமலும் பேச்சு மொழிபெயர்க்கப்படும்.",
    te: "అనువాదకాలను ఈ ఫోన్‌లో డౌన్‌లోడ్ చేయండి, అప్పుడు ఇంటర్నెట్ లేకపోయినా మాటలు అనువాదమవుతాయి.",
    bn: "অনুবাদক এই ফোনে ডাউনলোড করুন, তাহলে ইন্টারনেট ছাড়াও কথার অনুবাদ হবে।",
  },
  offlinePackIndic: { en: "Between Indian languages", hi: "भारतीय भाषाओं के बीच", kn: "ಭಾರತೀಯ ಭಾಷೆಗಳ ನಡುವೆ", ta: "இந்திய மொழிகளுக்கு இடையே", te: "భారతీయ భాషల మధ్య", bn: "ভারতীয় ভাষাগুলির মধ্যে" },
  offlinePackEnglish: { en: "English ↔ Indian languages", hi: "अंग्रेज़ी ↔ भारतीय भाषाएँ", kn: "ಇಂಗ್ಲಿಷ್ ↔ ಭಾರತೀಯ ಭಾಷೆಗಳು", ta: "ஆங்கிலம் ↔ இந்திய மொழிகள்", te: "ఇంగ్లీష్ ↔ భారతీయ భాషలు", bn: "ইংরেজি ↔ ভারতীয় ভাষা" },
  offlineDownload: { en: "Download ({size})", hi: "डाउनलोड करें ({size})", kn: "ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ ({size})", ta: "பதிவிறக்கு ({size})", te: "డౌన్‌లోడ్ చేయండి ({size})", bn: "ডাউনলোড করুন ({size})" },
  offlineDownloading: { en: "Downloading… {pct}%", hi: "डाउनलोड हो रहा है… {pct}%", kn: "ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ… {pct}%", ta: "பதிவிறக்குகிறது… {pct}%", te: "డౌన్‌లోడ్ అవుతోంది… {pct}%", bn: "ডাউনলোড হচ্ছে… {pct}%" },
  offlineReady: { en: "Ready on this phone ({size})", hi: "इस फ़ोन में तैयार ({size})", kn: "ಈ ಫೋನ್‌ನಲ್ಲಿ ಸಿದ್ಧ ({size})", ta: "இந்த ஃபோனில் தயார் ({size})", te: "ఈ ఫోన్‌లో సిద్ధం ({size})", bn: "এই ফোনে প্রস্তুত ({size})" },
  offlineRemove: { en: "Remove from this phone", hi: "इस फ़ोन से हटाएँ", kn: "ಈ ಫೋನ್‌ನಿಂದ ತೆಗೆದುಹಾಕಿ", ta: "இந்த ஃபோனிலிருந்து நீக்கு", te: "ఈ ఫోన్ నుండి తీసివేయండి", bn: "এই ফোন থেকে সরান" },
  offlineWifiHint: { en: "Large download: use Wi-Fi if you can.", hi: "बड़ी फ़ाइल है: हो सके तो Wi-Fi पर डाउनलोड करें।", kn: "ದೊಡ್ಡ ಫೈಲ್: ಸಾಧ್ಯವಾದರೆ Wi-Fi ಬಳಸಿ.", ta: "பெரிய கோப்பு: முடிந்தால் Wi-Fi பயன்படுத்துங்கள்.", te: "పెద్ద ఫైల్: వీలైతే Wi-Fi వాడండి.", bn: "বড় ফাইল: পারলে Wi-Fi ব্যবহার করুন।" },
  saved: { en: "Saved", hi: "सेव हो गया", kn: "ಉಳಿಸಲಾಗಿದೆ", ta: "சேமிக்கப்பட்டது", te: "సేవ్ అయింది", bn: "সেভ হয়েছে" },
  unsaved: {
    en: "Unsaved changes",
    hi: "बदलाव अभी सेव नहीं हुए",
    kn: "ಬದಲಾವಣೆಗಳನ್ನು ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ",
    ta: "மாற்றங்கள் சேமிக்கப்படவில்லை",
    te: "మార్పులు సేవ్ కాలేదు",
    bn: "পরিবর্তন সেভ হয়নি",
  },
  yourRides: { en: "Your rides", hi: "आपके सफ़र", kn: "ನಿಮ್ಮ ಸವಾರಿಗಳು", ta: "உங்கள் பயணங்கள்", te: "మీ ప్రయాణాలు", bn: "আপনার যাত্রা" },
  noRides: { en: "No rides yet.", hi: "अभी कोई सफ़र नहीं।", kn: "ಇನ್ನೂ ಯಾವುದೇ ಸವಾರಿ ಇಲ್ಲ.", ta: "இன்னும் பயணங்கள் இல்லை.", te: "ఇంకా ప్రయాణాలు లేవు.", bn: "এখনও কোনো যাত্রা নেই।" },
  ongoing: { en: "ongoing", hi: "चालू", kn: "ನಡೆಯುತ್ತಿದೆ", ta: "நடைபெறுகிறது", te: "కొనసాగుతోంది", bn: "চলছে" },
  endedPill: { en: "ended", hi: "खत्म", kn: "ಮುಗಿದಿದೆ", ta: "முடிந்தது", te: "ముగిసింది", bn: "শেষ" },

  // --- Errors ---
  noConnection: {
    en: "No connection. Use the quick phrases.",
    hi: "इंटरनेट नहीं है। क्विक वाक्य इस्तेमाल करें।",
    kn: "ಸಂಪರ್ಕ ಇಲ್ಲ. ತ್ವರಿತ ವಾಕ್ಯಗಳನ್ನು ಬಳಸಿ.",
    ta: "இணைப்பு இல்லை. விரைவு வாக்கியங்களைப் பயன்படுத்துங்கள்.",
    te: "కనెక్షన్ లేదు. త్వరిత వాక్యాలు వాడండి.",
    bn: "সংযোগ নেই। দ্রুত বাক্যগুলো ব্যবহার করুন।",
  },
  couldntSend: {
    en: "Couldn't send. Try again.",
    hi: "भेजा नहीं जा सका। फिर कोशिश करें।",
    kn: "ಕಳುಹಿಸಲು ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    ta: "அனுப்ப முடியவில்லை. மீண்டும் முயலுங்கள்.",
    te: "పంపలేకపోయాం. మళ్ళీ ప్రయత్నించండి.",
    bn: "পাঠানো গেল না। আবার চেষ্টা করুন।",
  },
  micBlocked: {
    en: "Microphone is blocked. Allow it in your browser settings.",
    hi: "माइक्रोफ़ोन बंद है। ब्राउज़र सेटिंग्स में इसकी अनुमति दें।",
    kn: "ಮೈಕ್ರೋಫೋನ್ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅನುಮತಿಸಿ.",
    ta: "மைக்ரோஃபோன் தடுக்கப்பட்டுள்ளது. உலாவி அமைப்புகளில் அனுமதியுங்கள்.",
    te: "మైక్రోఫోన్ బ్లాక్ అయింది. బ్రౌజర్ సెట్టింగ్‌లలో అనుమతించండి.",
    bn: "মাইক্রোফোন বন্ধ আছে। ব্রাউজার সেটিংসে অনুমতি দিন।",
  },
  speechNeedsNet: {
    en: "Speech recognition needs internet. Quick phrases still work.",
    hi: "आवाज़ पहचानने के लिए इंटरनेट चाहिए। क्विक वाक्य फिर भी काम करेंगे।",
    kn: "ಧ್ವನಿ ಗುರುತಿಸಲು ಇಂಟರ್ನೆಟ್ ಬೇಕು. ತ್ವರಿತ ವಾಕ್ಯಗಳು ಈಗಲೂ ಕೆಲಸ ಮಾಡುತ್ತವೆ.",
    ta: "பேச்சை அறிய இணையம் தேவை. விரைவு வாக்கியங்கள் இன்னும் வேலை செய்யும்.",
    te: "మాట గుర్తింపుకు ఇంటర్నెట్ కావాలి. త్వరిత వాక్యాలు పనిచేస్తాయి.",
    bn: "কথা চিনতে ইন্টারনেট লাগবে। দ্রুত বাক্যগুলো তবুও কাজ করবে।",
  },
  noVoiceToast: {
    en: "No {lang} voice on this phone. Show the screen to the driver.",
    hi: "इस फ़ोन में {lang} आवाज़ नहीं है। ड्राइवर को स्क्रीन दिखाएँ।",
    kn: "ಈ ಫೋನ್‌ನಲ್ಲಿ {lang} ಧ್ವನಿ ಇಲ್ಲ. ಚಾಲಕರಿಗೆ ಪರದೆ ತೋರಿಸಿ.",
    ta: "இந்த போனில் {lang} குரல் இல்லை. ஓட்டுநருக்குத் திரையைக் காட்டுங்கள்.",
    te: "ఈ ఫోన్‌లో {lang} వాయిస్ లేదు. డ్రైవర్‌కు స్క్రీన్ చూపించండి.",
    bn: "এই ফোনে {lang} ভয়েস নেই। চালককে স্ক্রিন দেখান।",
  },
  couldntHear: {
    en: "Couldn't hear clearly. Please say it again.",
    hi: "साफ़ सुनाई नहीं दिया। कृपया फिर से बोलें।",
    kn: "ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
    ta: "தெளிவாகக் கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.",
    te: "స్పష్టంగా వినిపించలేదు. దయచేసి మళ్ళీ చెప్పండి.",
    bn: "স্পষ্ট শোনা যায়নি। আবার বলুন।",
  },
  noSpeechSupport: {
    en: "This browser can't recognise speech. Use Chrome or Edge, or type and use the quick phrases.",
    hi: "यह ब्राउज़र आवाज़ नहीं पहचानता। Chrome या Edge इस्तेमाल करें, या लिखें और क्विक वाक्य चुनें।",
    kn: "ಈ ಬ್ರೌಸರ್ ಧ್ವನಿ ಗುರುತಿಸುವುದಿಲ್ಲ. Chrome ಅಥವಾ Edge ಬಳಸಿ, ಅಥವಾ ಟೈಪ್ ಮಾಡಿ ಮತ್ತು ತ್ವರಿತ ವಾಕ್ಯಗಳನ್ನು ಬಳಸಿ.",
    ta: "இந்த உலாவி பேச்சை அறியாது. Chrome அல்லது Edge பயன்படுத்துங்கள், அல்லது தட்டச்சு செய்து விரைவு வாக்கியங்களைப் பயன்படுத்துங்கள்.",
    te: "ఈ బ్రౌజర్ మాటను గుర్తించదు. Chrome లేదా Edge వాడండి, లేదా టైప్ చేసి త్వరిత వాక్యాలు వాడండి.",
    bn: "এই ব্রাউজার কথা চিনতে পারে না। Chrome বা Edge ব্যবহার করুন, বা টাইপ করে দ্রুত বাক্য ব্যবহার করুন।",
  },
  cantStartOffline: {
    en: "Can't start a ride offline. Use the quick phrases.",
    hi: "ऑफ़लाइन सफ़र शुरू नहीं हो सकता। क्विक वाक्य इस्तेमाल करें।",
    kn: "ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಸವಾರಿ ಪ್ರಾರಂಭಿಸಲು ಆಗದು. ತ್ವರಿತ ವಾಕ್ಯಗಳನ್ನು ಬಳಸಿ.",
    ta: "ஆஃப்லைனில் பயணத்தைத் தொடங்க முடியாது. விரைவு வாக்கியங்களைப் பயன்படுத்துங்கள்.",
    te: "ఆఫ్‌లైన్‌లో ప్రయాణం ప్రారంభించలేము. త్వరిత వాక్యాలు వాడండి.",
    bn: "অফলাইনে যাত্রা শুরু করা যাবে না। দ্রুত বাক্য ব্যবহার করুন।",
  },

  // --- Driver introduction ---
  introduceDriver: {
    en: "Introduce yourself to the driver",
    hi: "ड्राइवर को अपना परिचय दें",
    kn: "ಚಾಲಕರಿಗೆ ನಿಮ್ಮ ಪರಿಚಯ ಮಾಡಿಕೊಡಿ",
    ta: "ஓட்டுநரிடம் உங்களை அறிமுகம் செய்யுங்கள்",
    te: "డ్రైవర్‌కు మీ పరిచయం చేయండి",
    bn: "চালককে আপনার পরিচয় দিন",
  },

  // --- SOS while riding ---
  sosSent: { en: "Alert sent", hi: "अलर्ट भेजा गया", kn: "ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಲಾಗಿದೆ", ta: "எச்சரிக்கை அனுப்பப்பட்டது", te: "అలర్ట్ పంపబడింది", bn: "সতর্কবার্তা পাঠানো হয়েছে" },
  sosLive: {
    en: "{name} has your location. It updates every 10 seconds until you end the ride.",
    hi: "{name} को आपकी लोकेशन मिल गई है। सफ़र खत्म होने तक यह हर 10 सेकंड में अपडेट होगी।",
    kn: "{name} ಅವರಿಗೆ ನಿಮ್ಮ ಸ್ಥಳ ಸಿಕ್ಕಿದೆ. ಸವಾರಿ ಮುಗಿಯುವವರೆಗೆ ಇದು ಪ್ರತಿ 10 ಸೆಕೆಂಡಿಗೆ ನವೀಕರಿಸುತ್ತದೆ.",
    ta: "{name} உங்கள் இருப்பிடத்தைப் பெற்றுள்ளார். பயணம் முடியும் வரை ஒவ்வொரு 10 விநாடிக்கும் புதுப்பிக்கப்படும்.",
    te: "{name}కు మీ లొకేషన్ చేరింది. ప్రయాణం ముగిసే వరకు ప్రతి 10 సెకన్లకు అప్‌డేట్ అవుతుంది.",
    bn: "{name} আপনার লোকেশন পেয়েছেন। যাত্রা শেষ না হওয়া পর্যন্ত প্রতি 10 সেকেন্ডে আপডেট হবে।",
  },
  sosLiveNoContact: {
    en: "Your location is saved in the SOS log and updates every 10 seconds.",
    hi: "आपकी लोकेशन SOS लॉग में सेव है और हर 10 सेकंड में अपडेट होती है।",
    kn: "ನಿಮ್ಮ ಸ್ಥಳ SOS ಲಾಗ್‌ನಲ್ಲಿ ಉಳಿದಿದೆ ಮತ್ತು ಪ್ರತಿ 10 ಸೆಕೆಂಡಿಗೆ ನವೀಕರಿಸುತ್ತದೆ.",
    ta: "உங்கள் இருப்பிடம் SOS பதிவில் சேமிக்கப்பட்டு ஒவ்வொரு 10 விநாடிக்கும் புதுப்பிக்கப்படும்.",
    te: "మీ లొకేషన్ SOS లాగ్‌లో సేవ్ అయింది, ప్రతి 10 సెకన్లకు అప్‌డేట్ అవుతుంది.",
    bn: "আপনার লোকেশন SOS লগে সেভ আছে এবং প্রতি 10 সেকেন্ডে আপডেট হয়।",
  },
  imSafe: {
    en: "I'm safe. Cancel the alert",
    hi: "मैं सुरक्षित हूँ। अलर्ट रद्द करें",
    kn: "ನಾನು ಸುರಕ್ಷಿತ. ಎಚ್ಚರಿಕೆ ರದ್ದುಮಾಡಿ",
    ta: "நான் பாதுகாப்பாக இருக்கிறேன். எச்சரிக்கையை ரத்து செய்",
    te: "నేను సురక్షితం. అలర్ట్ రద్దు చేయి",
    bn: "আমি নিরাপদ। সতর্কবার্তা বাতিল করুন",
  },
  alertCancelled: {
    en: "Alert cancelled. Your contacts are told you're safe.",
    hi: "अलर्ट रद्द हुआ। आपके भरोसेमंद लोगों को बताया गया कि आप सुरक्षित हैं।",
    kn: "ಎಚ್ಚರಿಕೆ ರದ್ದಾಗಿದೆ. ನೀವು ಸುರಕ್ಷಿತ ಎಂದು ನಿಮ್ಮ ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಗಳಿಗೆ ತಿಳಿಸಲಾಗಿದೆ.",
    ta: "எச்சரிக்கை ரத்து. நீங்கள் பாதுகாப்பாக இருப்பதாக உங்கள் நம்பகமானவர்களுக்குத் தெரிவிக்கப்பட்டது.",
    te: "అలర్ట్ రద్దయింది. మీరు సురక్షితంగా ఉన్నారని మీ నమ్మకమైన వ్యక్తులకు తెలిపాము.",
    bn: "সতর্কবার্তা বাতিল। আপনার বিশ্বস্ত ব্যক্তিদের জানানো হয়েছে আপনি নিরাপদ।",
  },
  yourSafeWord: { en: "Your safe word", hi: "आपका सेफ़ वर्ड", kn: "ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದ", ta: "உங்கள் ரகசியச் சொல்", te: "మీ సేఫ్ వర్డ్", bn: "আপনার সেফ ওয়ার্ড" },
  showSafeWord: {
    en: "Show my safe word for a few seconds",
    hi: "मेरा सेफ़ वर्ड कुछ सेकंड के लिए दिखाएँ",
    kn: "ನನ್ನ ಸುರಕ್ಷಾ ಪದವನ್ನು ಕೆಲವು ಸೆಕೆಂಡು ತೋರಿಸಿ",
    ta: "என் ரகசியச் சொல்லைச் சில விநாடிகள் காட்டு",
    te: "నా సేఫ్ వర్డ్‌ను కొన్ని సెకన్లు చూపించు",
    bn: "আমার সেফ ওয়ার্ড কয়েক সেকেন্ড দেখান",
  },
  call112: { en: "Call 112 (emergency)", hi: "112 पर कॉल करें (आपातकाल)", kn: "112 ಗೆ ಕರೆ ಮಾಡಿ (ತುರ್ತು)", ta: "112 ஐ அழையுங்கள் (அவசரம்)", te: "112కు కాల్ చేయండి (అత్యవసరం)", bn: "112-এ কল করুন (জরুরি)" },
  helpNoContactTitle: { en: "No one to alert", hi: "अलर्ट भेजने के लिए कोई नहीं", kn: "ಎಚ್ಚರಿಸಲು ಯಾರೂ ಇಲ್ಲ", ta: "எச்சரிக்க யாரும் இல்லை", te: "అలర్ట్ పంపడానికి ఎవరూ లేరు", bn: "সতর্ক করার কেউ নেই" },
  helpNoContact: {
    en: "You haven't added a trusted contact, so nobody was told. If you need help, call 112 now.",
    hi: "आपने कोई भरोसेमंद व्यक्ति नहीं जोड़ा है, इसलिए किसी को सूचना नहीं गई। मदद चाहिए तो अभी 112 पर कॉल करें।",
    kn: "ನೀವು ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಯನ್ನು ಸೇರಿಸಿಲ್ಲ, ಆದ್ದರಿಂದ ಯಾರಿಗೂ ತಿಳಿಸಲಾಗಿಲ್ಲ. ಸಹಾಯ ಬೇಕಿದ್ದರೆ ಈಗಲೇ 112 ಗೆ ಕರೆ ಮಾಡಿ.",
    ta: "நீங்கள் நம்பகமான நபரைச் சேர்க்கவில்லை, எனவே யாருக்கும் தெரிவிக்கப்படவில்லை. உதவி தேவையெனில் இப்போதே 112 ஐ அழையுங்கள்.",
    te: "మీరు నమ్మకమైన వ్యక్తిని జోడించలేదు, కాబట్టి ఎవరికీ తెలియజేయలేదు. సహాయం కావాలంటే ఇప్పుడే 112కు కాల్ చేయండి.",
    bn: "আপনি কোনো বিশ্বস্ত ব্যক্তি যোগ করেননি, তাই কাউকে জানানো হয়নি। সাহায্য দরকার হলে এখনই 112-এ কল করুন।",
  },
  helpFailedTitle: { en: "Couldn't reach your contacts", hi: "आपके भरोसेमंद लोगों तक नहीं पहुँच पाए", kn: "ನಿಮ್ಮ ವ್ಯಕ್ತಿಗಳನ್ನು ತಲುಪಲಾಗಲಿಲ್ಲ", ta: "உங்கள் நம்பகமானவர்களை அடைய முடியவில்லை", te: "మీ వ్యక్తులను చేరుకోలేకపోయాము", bn: "আপনার বিশ্বস্ত ব্যক্তিদের কাছে পৌঁছানো গেল না" },
  helpFailed: {
    en: "The messages and calls didn't get through. If you need help, call 112 now. We keep trying your contacts.",
    hi: "संदेश और कॉल नहीं पहुँचे। मदद चाहिए तो अभी 112 पर कॉल करें। हम आपके लोगों से संपर्क की कोशिश जारी रखेंगे।",
    kn: "ಸಂದೇಶಗಳು ಮತ್ತು ಕರೆಗಳು ತಲುಪಲಿಲ್ಲ. ಸಹಾಯ ಬೇಕಿದ್ದರೆ ಈಗಲೇ 112 ಗೆ ಕರೆ ಮಾಡಿ. ನಾವು ನಿಮ್ಮ ವ್ಯಕ್ತಿಗಳನ್ನು ಸಂಪರ್ಕಿಸಲು ಪ್ರಯತ್ನಿಸುತ್ತಲೇ ಇರುತ್ತೇವೆ.",
    ta: "செய்திகளும் அழைப்புகளும் சென்றடையவில்லை. உதவி தேவையெனில் இப்போதே 112 ஐ அழையுங்கள். உங்கள் நம்பகமானவர்களைத் தொடர்ந்து முயல்கிறோம்.",
    te: "సందేశాలు, కాల్స్ చేరలేదు. సహాయం కావాలంటే ఇప్పుడే 112కు కాల్ చేయండి. మేము మీ వ్యక్తులను సంప్రదించే ప్రయత్నం కొనసాగిస్తాము.",
    bn: "বার্তা ও কল পৌঁছায়নি। সাহায্য দরকার হলে এখনই 112-এ কল করুন। আমরা আপনার লোকেদের সাথে যোগাযোগের চেষ্টা চালিয়ে যাচ্ছি।",
  },
  helpNotSentTitle: { en: "Alert not sent", hi: "अलर्ट नहीं भेजा जा सका", kn: "ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ", ta: "எச்சரிக்கை அனுப்பப்படவில்லை", te: "అలర్ట్ పంపలేకపోయాము", bn: "সতর্কবার্তা পাঠানো যায়নি" },
  helpNotSent: {
    en: "Your phone couldn't reach RideSaathi, so nobody was told. If you need help, call 112 now.",
    hi: "आपका फ़ोन RideSaathi से नहीं जुड़ पाया, इसलिए किसी को सूचना नहीं गई। मदद चाहिए तो अभी 112 पर कॉल करें।",
    kn: "ನಿಮ್ಮ ಫೋನ್ RideSaathi ಅನ್ನು ತಲುಪಲಾಗಲಿಲ್ಲ, ಆದ್ದರಿಂದ ಯಾರಿಗೂ ತಿಳಿಸಲಾಗಿಲ್ಲ. ಸಹಾಯ ಬೇಕಿದ್ದರೆ ಈಗಲೇ 112 ಗೆ ಕರೆ ಮಾಡಿ.",
    ta: "உங்கள் போன் RideSaathi ஐ அடைய முடியவில்லை, எனவே யாருக்கும் தெரிவிக்கப்படவில்லை. உதவி தேவையெனில் இப்போதே 112 ஐ அழையுங்கள்.",
    te: "మీ ఫోన్ RideSaathiని చేరుకోలేకపోయింది, కాబట్టి ఎవరికీ తెలియజేయలేదు. సహాయం కావాలంటే ఇప్పుడే 112కు కాల్ చేయండి.",
    bn: "আপনার ফোন RideSaathi-এর সাথে যুক্ত হতে পারেনি, তাই কাউকে জানানো হয়নি। সাহায্য দরকার হলে এখনই 112-এ কল করুন।",
  },
  dDelivered: { en: "delivered", hi: "पहुँच गया", kn: "ತಲುಪಿದೆ", ta: "சென்றடைந்தது", te: "చేరింది", bn: "পৌঁছেছে" },
  dRead: { en: "read", hi: "पढ़ लिया", kn: "ಓದಿದ್ದಾರೆ", ta: "படித்தார்", te: "చదివారు", bn: "পড়েছেন" },
  contactConfirmed: {
    en: "{name} confirmed they got the alert",
    hi: "{name} ने अलर्ट मिलने की पुष्टि की",
    kn: "{name} ಎಚ್ಚರಿಕೆ ತಲುಪಿದೆ ಎಂದು ದೃಢಪಡಿಸಿದರು",
    ta: "{name} எச்சரிக்கை கிடைத்ததை உறுதிப்படுத்தினார்",
    te: "{name} అలర్ట్ అందిందని నిర్ధారించారు",
    bn: "{name} সতর্কবার্তা পেয়েছেন বলে নিশ্চিত করেছেন",
  },
  imSafeShort: { en: "I'm safe", hi: "मैं सुरक्षित हूँ", kn: "ನಾನು ಸುರಕ್ಷಿತ", ta: "நான் பாதுகாப்பாக இருக்கிறேன்", te: "నేను సురక్షితం", bn: "আমি নিরাপদ" },
  alertActive: {
    en: "Your location is being shared with your trusted contacts.",
    hi: "आपकी लोकेशन आपके भरोसेमंद लोगों के साथ शेयर हो रही है।",
    kn: "ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ನಿಮ್ಮ ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಗಳೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಲಾಗುತ್ತಿದೆ.",
    ta: "உங்கள் இருப்பிடம் உங்கள் நம்பகமானவர்களுடன் பகிரப்படுகிறது.",
    te: "మీ లొకేషన్ మీ నమ్మకమైన వ్యక్తులతో షేర్ అవుతోంది.",
    bn: "আপনার লোকেশন আপনার বিশ্বস্ত ব্যক্তিদের সাথে শেয়ার হচ্ছে।",
  },
  safeWordTwoWords: {
    en: "Use 2 or more words you'd never say during a ride, like \"blue umbrella\". A single word like \"help\" could raise an alert by mistake.",
    hi: "2 या ज़्यादा शब्द चुनें जो आप सफ़र में कभी न बोलें, जैसे \"blue umbrella\"। \"help\" जैसा एक शब्द गलती से अलर्ट भेज सकता है।",
    kn: "ಪ್ರಯಾಣದಲ್ಲಿ ಎಂದಿಗೂ ಹೇಳದ 2 ಅಥವಾ ಹೆಚ್ಚು ಪದಗಳನ್ನು ಬಳಸಿ, ಉದಾ. \"blue umbrella\". \"help\" ನಂತಹ ಒಂದೇ ಪದ ತಪ್ಪಾಗಿ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಬಹುದು.",
    ta: "பயணத்தில் ஒருபோதும் சொல்லாத 2 அல்லது அதற்கு மேற்பட்ட சொற்களைப் பயன்படுத்துங்கள், எ.கா. \"blue umbrella\". \"help\" போன்ற ஒற்றைச் சொல் தவறாக எச்சரிக்கை அனுப்பலாம்.",
    te: "ప్రయాణంలో ఎప్పుడూ అనని 2 లేదా ఎక్కువ పదాలు వాడండి, ఉదా. \"blue umbrella\". \"help\" లాంటి ఒక్క పదం పొరపాటున అలర్ట్ పంపవచ్చు.",
    bn: "যাত্রায় কখনও বলবেন না এমন 2 বা তার বেশি শব্দ ব্যবহার করুন, যেমন \"blue umbrella\"। \"help\"-এর মতো একটি শব্দ ভুল করে সতর্কবার্তা পাঠাতে পারে।",
  },
  keepSharing: { en: "Keep sharing", hi: "शेयर करते रहें", kn: "ಹಂಚಿಕೊಳ್ಳುತ್ತಿರಿ", ta: "பகிர்வைத் தொடர்", te: "షేర్ చేస్తూ ఉండు", bn: "শেয়ার চালিয়ে যান" },

  // --- Privacy ---
  privacy: { en: "Privacy", hi: "गोपनीयता", kn: "ಗೌಪ್ಯತೆ", ta: "தனியுரிமை", te: "గోప్యత", bn: "গোপনীয়তা" },
  privacyNote: {
    en: "Rides and conversations are saved so you can look back at them. Only this phone can see them. Delete them any time.",
    hi: "सफ़र और बातचीत सेव होती हैं ताकि आप बाद में देख सकें। इन्हें सिर्फ़ यही फ़ोन देख सकता है। जब चाहें मिटा दें।",
    kn: "ಸವಾರಿಗಳು ಮತ್ತು ಮಾತುಕತೆಗಳನ್ನು ನಂತರ ನೋಡಲು ಉಳಿಸಲಾಗುತ್ತದೆ. ಈ ಫೋನ್ ಮಾತ್ರ ಅವುಗಳನ್ನು ನೋಡಬಹುದು. ಯಾವಾಗ ಬೇಕಾದರೂ ಅಳಿಸಿ.",
    ta: "பயணங்களும் உரையாடல்களும் பின்னர் பார்க்கச் சேமிக்கப்படுகின்றன. இந்த போன் மட்டுமே அவற்றைப் பார்க்க முடியும். எப்போது வேண்டுமானாலும் நீக்கலாம்.",
    te: "ప్రయాణాలు, సంభాషణలు తర్వాత చూడటానికి సేవ్ అవుతాయి. ఈ ఫోన్ మాత్రమే వాటిని చూడగలదు. ఎప్పుడైనా తొలగించవచ్చు.",
    bn: "যাত্রা ও কথোপকথন পরে দেখার জন্য সেভ করা হয়। শুধু এই ফোন সেগুলো দেখতে পারে। যেকোনো সময় মুছে ফেলুন।",
  },
  clearHistory: { en: "Delete all ride history", hi: "सफ़र का पूरा इतिहास मिटाएँ", kn: "ಎಲ್ಲಾ ಸವಾರಿ ಇತಿಹಾಸ ಅಳಿಸಿ", ta: "அனைத்து பயண வரலாற்றையும் நீக்கு", te: "మొత్తం ప్రయాణ చరిత్ర తొలగించు", bn: "সব যাত্রার ইতিহাস মুছুন" },
  clearHistoryQ: {
    en: "Delete all rides and conversations? This can't be undone.",
    hi: "सभी सफ़र और बातचीत मिटाएँ? यह वापस नहीं होगा।",
    kn: "ಎಲ್ಲಾ ಸವಾರಿಗಳು ಮತ್ತು ಮಾತುಕತೆಗಳನ್ನು ಅಳಿಸುವುದೇ? ಇದನ್ನು ಹಿಂಪಡೆಯಲು ಆಗದು.",
    ta: "அனைத்து பயணங்களையும் உரையாடல்களையும் நீக்கவா? இதைத் திரும்பப் பெற முடியாது.",
    te: "అన్ని ప్రయాణాలు, సంభాషణలు తొలగించాలా? దీన్ని రద్దు చేయలేరు.",
    bn: "সব যাত্রা ও কথোপকথন মুছবেন? এটা ফেরানো যাবে না।",
  },
  deleteRideQ: {
    en: "Delete this ride and its conversation?",
    hi: "यह सफ़र और इसकी बातचीत मिटाएँ?",
    kn: "ಈ ಸವಾರಿ ಮತ್ತು ಅದರ ಮಾತುಕತೆಯನ್ನು ಅಳಿಸುವುದೇ?",
    ta: "இந்தப் பயணத்தையும் அதன் உரையாடலையும் நீக்கவா?",
    te: "ఈ ప్రయాణం, దాని సంభాషణ తొలగించాలా?",
    bn: "এই যাত্রা ও এর কথোপকথন মুছবেন?",
  },
  delete: { en: "Delete", hi: "मिटाएँ", kn: "ಅಳಿಸಿ", ta: "நீக்கு", te: "తొలగించు", bn: "মুছুন" },
  deleted: { en: "Deleted", hi: "मिटा दिया गया", kn: "ಅಳಿಸಲಾಗಿದೆ", ta: "நீக்கப்பட்டது", te: "తొలగించబడింది", bn: "মুছে ফেলা হয়েছে" },
  safeWordRetest: {
    en: "Driver language changed. Test your safe word again in Settings so it's caught in {lang} too.",
    hi: "ड्राइवर की भाषा बदल गई। सेटिंग्स में सेफ़ वर्ड फिर से जाँचें ताकि {lang} में भी पहचाना जाए।",
    kn: "ಚಾಲಕರ ಭಾಷೆ ಬದಲಾಗಿದೆ. {lang} ನಲ್ಲೂ ಗುರುತಿಸಲು ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಸುರಕ್ಷಾ ಪದವನ್ನು ಮತ್ತೆ ಪರೀಕ್ಷಿಸಿ.",
    ta: "ஓட்டுநர் மொழி மாறியது. {lang} மொழியிலும் அடையாளம் காண, அமைப்புகளில் ரகசியச் சொல்லை மீண்டும் சோதியுங்கள்.",
    te: "డ్రైవర్ భాష మారింది. {lang}లో కూడా గుర్తించేలా సెట్టింగ్‌లలో సేఫ్ వర్డ్‌ను మళ్ళీ పరీక్షించండి.",
    bn: "চালকের ভাষা বদলেছে। {lang}-এও চিনতে সেটিংসে সেফ ওয়ার্ড আবার পরীক্ষা করুন।",
  },

  // --- Summary ---
  rideComplete: { en: "Ride complete", hi: "सफ़र पूरा हुआ", kn: "ಸವಾರಿ ಪೂರ್ಣಗೊಂಡಿದೆ", ta: "பயணம் நிறைவடைந்தது", te: "ప్రయాణం పూర్తయింది", bn: "যাত্রা সম্পূর্ণ" },
  messagesTranslated: {
    en: "{n} messages translated.",
    hi: "{n} संदेशों का अनुवाद हुआ।",
    kn: "{n} ಸಂದೇಶಗಳನ್ನು ಅನುವಾದಿಸಲಾಗಿದೆ.",
    ta: "{n} செய்திகள் மொழிபெயர்க்கப்பட்டன.",
    te: "{n} సందేశాలు అనువదించబడ్డాయి.",
    bn: "{n}টি মেসেজ অনুবাদ হয়েছে।",
  },
  learnThese: {
    en: "Learn these {lang} phrases for next time:",
    hi: "अगली बार के लिए ये {lang} वाक्य सीखें:",
    kn: "ಮುಂದಿನ ಬಾರಿಗಾಗಿ ಈ {lang} ವಾಕ್ಯಗಳನ್ನು ಕಲಿಯಿರಿ:",
    ta: "அடுத்த முறைக்கு இந்த {lang} வாக்கியங்களைக் கற்றுக்கொள்ளுங்கள்:",
    te: "తర్వాతి సారి కోసం ఈ {lang} వాక్యాలు నేర్చుకోండి:",
    bn: "পরের বারের জন্য এই {lang} বাক্যগুলো শিখুন:",
  },
  knownThese: {
    en: "You now say these in {lang} yourself:",
    hi: "ये {lang} वाक्य अब आप खुद बोलते हैं:",
    kn: "ಈ {lang} ವಾಕ್ಯಗಳನ್ನು ಈಗ ನೀವೇ ಹೇಳುತ್ತೀರಿ:",
    ta: "இந்த {lang} வாக்கியங்களை இப்போது நீங்களே சொல்கிறீர்கள்:",
    te: "ఈ {lang} వాక్యాలు ఇప్పుడు మీరే చెబుతున్నారు:",
    bn: "এই {lang} বাক্যগুলো এখন আপনি নিজেই বলেন:",
  },
  voiceTitle: {
    en: "Voice",
    hi: "आवाज़",
    kn: "ಧ್ವನಿ",
    ta: "குரல்",
    te: "స్వరం",
    bn: "কণ্ঠ",
  },
  voiceAuto: {
    en: "Default",
    hi: "डिफ़ॉल्ट",
    kn: "ಡೀಫಾಲ್ಟ್",
    ta: "இயல்புநிலை",
    te: "డిఫాల్ట్",
    bn: "ডিফল্ট",
  },
  voiceFemale: {
    en: "Female",
    hi: "महिला",
    kn: "ಮಹಿಳೆ",
    ta: "பெண்",
    te: "స్త్రీ",
    bn: "মহিলা",
  },
  voiceMale: {
    en: "Male",
    hi: "पुरुष",
    kn: "ಪುರುಷ",
    ta: "ஆண்",
    te: "పురుషుడు",
    bn: "পুরুষ",
  },
  voiceWhich: {
    en: "{lang} voice",
    hi: "{lang} आवाज़",
    kn: "{lang} ಧ್ವನಿ",
    ta: "{lang} குரல்",
    te: "{lang} స్వరం",
    bn: "{lang} কণ্ঠ",
  },
  voiceTry: {
    en: "Try it",
    hi: "सुनकर देखें",
    kn: "ಕೇಳಿ ನೋಡಿ",
    ta: "கேட்டுப் பாருங்கள்",
    te: "విని చూడండి",
    bn: "শুনে দেখুন",
  },
  voicePitchNote: {
    en: "This phone has no such voice for {lang}, so the default voice is changed to sound closer.",
    hi: "इस फ़ोन पर {lang} में ऐसी आवाज़ नहीं है, इसलिए डिफ़ॉल्ट आवाज़ को उसके जैसा बदला गया है।",
    kn: "ಈ ಫೋನ್‌ನಲ್ಲಿ {lang} ಭಾಷೆಗೆ ಅಂತಹ ಧ್ವನಿ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಡೀಫಾಲ್ಟ್ ಧ್ವನಿಯನ್ನು ಅದರಂತೆ ಬದಲಾಯಿಸಲಾಗಿದೆ.",
    ta: "இந்த ஃபோனில் {lang} மொழிக்கு அப்படிப்பட்ட குரல் இல்லை, அதனால் இயல்புநிலை குரல் அதைப் போல மாற்றப்பட்டது.",
    te: "ఈ ఫోన్‌లో {lang}కి అలాంటి స్వరం లేదు, కాబట్టి డిఫాల్ట్ స్వరాన్ని దానిలా మార్చాం.",
    bn: "এই ফোনে {lang}-এর জন্য এমন কণ্ঠ নেই, তাই ডিফল্ট কণ্ঠটি সেরকম করে বদলানো হয়েছে।",
  },
  viewConversation: { en: "View conversation", hi: "बातचीत देखें", kn: "ಮಾತುಕತೆ ನೋಡಿ", ta: "உரையாடலைப் பார்", te: "సంభాషణ చూడండి", bn: "কথোপকথন দেখুন" },
  newRide: { en: "New ride", hi: "नया सफ़र", kn: "ಹೊಸ ಸವಾರಿ", ta: "புதிய பயணம்", te: "కొత్త ప్రయాణం", bn: "নতুন যাত্রা" },

  // --- SOS log ---
  sosPrototypeNote: {
    en: "Every alert is listed here with what reached each contact. Without an SMS key on the server, messages and calls are only recorded, not sent.",
    hi: "हर अलर्ट यहाँ दिखता है, और हर व्यक्ति तक क्या पहुँचा। सर्वर पर SMS की चाबी न हो तो संदेश और कॉल सिर्फ़ दर्ज होते हैं, भेजे नहीं जाते।",
    kn: "ಪ್ರತಿ ಎಚ್ಚರಿಕೆ ಮತ್ತು ಪ್ರತಿ ವ್ಯಕ್ತಿಗೆ ಏನು ತಲುಪಿತು ಎಂಬುದು ಇಲ್ಲಿ ಕಾಣುತ್ತದೆ. ಸರ್ವರ್‌ನಲ್ಲಿ SMS ಕೀ ಇಲ್ಲದಿದ್ದರೆ ಸಂದೇಶ ಮತ್ತು ಕರೆಗಳನ್ನು ದಾಖಲಿಸಲಾಗುತ್ತದೆ ಮಾತ್ರ, ಕಳುಹಿಸುವುದಿಲ್ಲ.",
    ta: "ஒவ்வொரு எச்சரிக்கையும், ஒவ்வொருவருக்கும் என்ன சென்றது என்பதும் இங்கே தெரியும். சர்வரில் SMS சாவி இல்லையெனில் செய்திகளும் அழைப்புகளும் பதிவு மட்டுமே செய்யப்படும், அனுப்பப்படாது.",
    te: "ప్రతి అలర్ట్, ప్రతి వ్యక్తికి ఏం చేరిందో ఇక్కడ కనిపిస్తుంది. సర్వర్‌లో SMS కీ లేకపోతే సందేశాలు, కాల్స్ నమోదు మాత్రమే అవుతాయి, పంపబడవు.",
    bn: "প্রতিটি সতর্কবার্তা এবং প্রত্যেকের কাছে কী পৌঁছল তা এখানে দেখা যায়। সার্ভারে SMS কী না থাকলে বার্তা ও কল শুধু রেকর্ড হয়, পাঠানো হয় না।",
  },
  callLabel: { en: "Call", hi: "कॉल", kn: "ಕರೆ", ta: "அழைப்பு", te: "కాల్", bn: "কল" },
  dSent: { en: "sent", hi: "भेजा", kn: "ಕಳುಹಿಸಲಾಗಿದೆ", ta: "அனுப்பப்பட்டது", te: "పంపారు", bn: "পাঠানো হয়েছে" },
  dLogged: { en: "recorded only", hi: "सिर्फ़ दर्ज", kn: "ದಾಖಲು ಮಾತ್ರ", ta: "பதிவு மட்டும்", te: "నమోదు మాత్రమే", bn: "শুধু রেকর্ড" },
  dFailed: { en: "failed", hi: "नहीं पहुँचा", kn: "ವಿಫಲ", ta: "தோல்வி", te: "విఫలం", bn: "ব্যর্থ" },
  dCalling: { en: "calling…", hi: "कॉल हो रहा है…", kn: "ಕರೆ ಮಾಡಲಾಗುತ್ತಿದೆ…", ta: "அழைக்கிறது…", te: "కాల్ చేస్తోంది…", bn: "কল হচ্ছে…" },
  dAnswered: { en: "answered", hi: "उठाया", kn: "ಸ್ವೀಕರಿಸಿದರು", ta: "எடுத்தார்", te: "ఎత్తారు", bn: "ধরেছেন" },
  dConfirmed: { en: "confirmed", hi: "पुष्टि की", kn: "ದೃಢಪಡಿಸಿದರು", ta: "உறுதிப்படுத்தினார்", te: "నిర్ధారించారు", bn: "নিশ্চিত করেছেন" },
  dNoAnswer: { en: "no answer", hi: "नहीं उठाया", kn: "ಉತ್ತರವಿಲ್ಲ", ta: "பதில் இல்லை", te: "ఎత్తలేదు", bn: "ধরেননি" },
  toldSafe: {
    en: "Told you're safe",
    hi: "आपके सुरक्षित होने की सूचना दी",
    kn: "ನೀವು ಸುರಕ್ಷಿತ ಎಂದು ತಿಳಿಸಲಾಗಿದೆ",
    ta: "நீங்கள் பாதுகாப்பாக இருப்பதைத் தெரிவித்தோம்",
    te: "మీరు సురక్షితంగా ఉన్నారని తెలియజేశాము",
    bn: "আপনি নিরাপদ বলে জানানো হয়েছে",
  },
  noAlerts: { en: "No alerts yet.", hi: "अभी कोई अलर्ट नहीं।", kn: "ಇನ್ನೂ ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಇಲ್ಲ.", ta: "இன்னும் எச்சரிக்கைகள் இல்லை.", te: "ఇంకా అలర్ట్‌లు లేవు.", bn: "এখনও কোনো সতর্কবার্তা নেই।" },
  liveLocation: { en: "Location", hi: "लोकेशन", kn: "ಸ್ಥಳ", ta: "இருப்பிடம்", te: "లొకేషన్", bn: "লোকেশন" },
  locationOff: {
    en: "Location unavailable (permission off)",
    hi: "लोकेशन उपलब्ध नहीं (अनुमति बंद)",
    kn: "ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ (ಅನುಮತಿ ಆಫ್)",
    ta: "இருப்பிடம் கிடைக்கவில்லை (அனுமதி இல்லை)",
    te: "లొకేషన్ అందుబాటులో లేదు (అనుమతి ఆఫ్)",
    bn: "লোকেশন পাওয়া যায়নি (অনুমতি বন্ধ)",
  },
  sentTo: { en: "To", hi: "किसे", kn: "ಯಾರಿಗೆ", ta: "யாருக்கு", te: "ఎవరికి", bn: "কাকে" },
  triggerShield: { en: "Shield held", hi: "शील्ड दबाई", kn: "ಶೀಲ್ಡ್ ಒತ್ತಲಾಗಿದೆ", ta: "கவசம் அழுத்தப்பட்டது", te: "షీల్డ్ నొక్కారు", bn: "শিল্ড চাপা হয়েছে" },
  triggerTest: { en: "Test alert", hi: "टेस्ट अलर्ट", kn: "ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ", ta: "சோதனை எச்சரிக்கை", te: "టెస్ట్ అలర్ట్", bn: "টেস্ট সতর্কবার্তা" },
  markedSafe: { en: "Marked safe", hi: "सुरक्षित बताया", kn: "ಸುರಕ್ಷಿತ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ", ta: "பாதுகாப்பு எனக் குறிக்கப்பட்டது", te: "సురక్షితం అని గుర్తించారు", bn: "নিরাপদ চিহ্নিত" },
  locationUpdated: { en: "updated {time}", hi: "{time} पर अपडेट", kn: "{time} ಕ್ಕೆ ನವೀಕರಿಸಲಾಗಿದೆ", ta: "{time} அன்று புதுப்பிக்கப்பட்டது", te: "{time}కి అప్‌డేట్", bn: "{time}-এ আপডেট" },
} satisfies Record<string, Partial<Record<LangCode, string>>>;

export type UIKey = keyof typeof UI;

export function t(key: UIKey, code: LangCode, vars?: Record<string, string>): string {
  const lang = uiLang(code);
  const entry: Partial<Record<LangCode, string>> = UI[key];
  let s = entry[lang] ?? MORE_UI[lang]?.[key] ?? entry.en ?? String(key);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}

const SCRIPT_RANGES: Partial<Record<LangCode, [number, number]>> = {
  hi: [0x0900, 0x097f],
  bn: [0x0980, 0x09ff],
  ta: [0x0b80, 0x0bff],
  te: [0x0c00, 0x0c7f],
  kn: [0x0c80, 0x0cff],
  mr: [0x0900, 0x097f], // Devanagari, like Hindi
  gu: [0x0a80, 0x0aff],
  ml: [0x0d00, 0x0d7f],
  pa: [0x0a00, 0x0a7f],
  or: [0x0b00, 0x0b7f],
  ur: [0x0600, 0x06ff],
  as: [0x0980, 0x09ff], // Bengali script
  ne: [0x0900, 0x097f], // Devanagari
  kok: [0x0900, 0x097f],
  mai: [0x0900, 0x097f],
  sa: [0x0900, 0x097f],
  doi: [0x0900, 0x097f],
  brx: [0x0900, 0x097f],
  sd: [0x0600, 0x06ff], // Perso-Arabic
  ks: [0x0600, 0x06ff],
  mni: [0xabc0, 0xabff], // Meetei Mayek
  sat: [0x1c50, 0x1c7f], // Ol Chiki
};

/**
 * Does this transcript look like it was written in `lang`? Used when the voice says
 * the other person spoke: a transcript in the wrong script was recognised in the wrong
 * language and must not be translated as if it made sense.
 */
export function textInLanguage(text: string, code: LangCode): boolean {
  const lang = uiLang(code); // Regional languages are written like their official fallback.
  let latin = 0;
  let target = 0;
  let otherIndic = 0;
  const range = SCRIPT_RANGES[lang];
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (/[a-z]/i.test(ch)) latin += 1;
    else if (range && cp >= range[0] && cp <= range[1]) target += 1;
    else if (Object.values(SCRIPT_RANGES).some(([lo, hi]) => cp >= lo && cp <= hi)) otherIndic += 1;
  }
  if (lang === "en") return latin > 0 && otherIndic === 0;
  if (target > 0) return target >= otherIndic;
  // Some recognisers return Hindi romanised (Hinglish).
  return lang === "hi" && latin > 0 && otherIndic === 0;
}

/** The typed safe word, plus how speech recognition wrote it when the passenger said it aloud. */
export function containsAnySafeWord(text: string, safeWord: string, variants: string[] = []): boolean {
  if (!safeWord.trim()) return false;
  return (
    containsSafeWord(text, safeWord) ||
    variants.some((v) => usableVariant(v, safeWord) && containsSafeWord(text, v))
  );
}
