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
  showLastCard: { en: "Show last Driver Card", hi: "पिछला ड्राइवर कार्ड दिखाएँ", kn: "ಕೊನೆಯ ಚಾಲಕ ಕಾರ್ಡ್ ತೋರಿಸಿ", ta: "கடைசி ஓட்டுநர் அட்டையைக் காட்டு", te: "చివరి డ్రైవర్ కార్డ్ చూపించు", bn: "শেষ ড্রাইভার কার্ড দেখান" },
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
};

export type UIKey = keyof typeof UI;

export function t(key: UIKey, lang: LangCode, vars?: Record<string, string>): string {
  let s = UI[key][lang] ?? UI[key].en ?? String(key);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}

/** The typed safe word, plus how speech recognition wrote it when the passenger said it aloud. */
export function containsAnySafeWord(text: string, safeWord: string, variants: string[] = []): boolean {
  return [safeWord, ...variants].some((w) => containsSafeWord(text, w));
}
