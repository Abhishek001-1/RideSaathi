import type { LangCode } from "../api/types";
import { LANGUAGES, OTHER, normalize } from "./languages";

/**
 * The voice guide that talks the passenger through first-launch setup: what it says, and how
 * it understands spoken answers. It starts in English (the passenger's language isn't known
 * yet) and switches to their language once they pick it.
 */

type Line =
  | "askLang"
  | "notCaughtLang"
  | "gotLang"
  | "gotLangEnglish"
  | "askDriver"
  | "driverGuess"
  | "driverSame"
  | "driverGot"
  | "notCaught"
  | "askName"
  | "confirm"
  | "sayAgain"
  | "askPhone"
  | "badPhone"
  | "heard"
  | "badStart"
  | "askContact"
  | "askContactPhone"
  | "ownNumber"
  | "askSafe"
  | "askNewSafe"
  | "safeShort"
  | "testSafe"
  | "needThis"
  | "pageDone"
  | "askVoice"
  | "bye"
  | "metYou"
  | "thanks"
  | "safeSet"
  | "notCaught2"
  | "noProblem";

/** Lines the guide needs only in English: it says them before the passenger has picked a language. */
type EnglishOnly = "askLang" | "notCaughtLang" | "gotLangEnglish";

const EN: Record<Line, string> = {
  askLang: "Hi! Which language do you speak? Just say it, like Hindi, Tamil or English. Or tap it below.",
  notCaughtLang: "Sorry, I didn't catch that. Say your language, like Hindi or Kannada.",
  gotLang: "Got it! I'll talk to you in English.",
  gotLangEnglish: "Got it, {lang}! The screens will be in {lang}, and I'll keep talking in English.",
  askDriver: "Which language does your driver speak? Say it, or tap it.",
  driverGuess: "You're near {city}, so your driver probably speaks {lang}. Say yes, or say another language.",
  driverSame: "That's your own language. Which language does your driver speak?",
  driverGot: "Okay! Your driver speaks {lang}.",
  notCaught: "Sorry, I didn't catch that. Please say it again.",
  askName: "What's your name?",
  confirm: "{value}. Is that right?",
  sayAgain: "Okay, please say it again.",
  askPhone: "What's your mobile number? Say the digits.",
  badPhone: "I need a 10-digit mobile number. Please say it again, slowly.",
  heard: "I heard {digits}.",
  badStart: "Indian mobile numbers start with 6, 7, 8 or 9. Please say it again.",
  askContact: "Who should I alert if you're ever in trouble? Say their name, or say skip.",
  askContactPhone: "What's {name}'s mobile number?",
  ownNumber: "That's your own number. Please say {name}'s number.",
  askSafe:
    "Your safe word is {word}. If you say it during a ride, I'll quietly send your location. Say yes to keep it, or say a new one.",
  askNewSafe: "Okay, say your new safe word. Use two words or more.",
  safeShort: "A safe word needs two words or more. Please say another.",
  testSafe: "Last thing: tap “{button}” and say your safe word, so I learn how you say it. Or just say done.",
  needThis: "I still need this one. You can say it, or type it.",
  pageDone: "This page is done. Say next.",
  askVoice:
    "Last step! Tap the mic and talk for about 8 seconds, so I can tell your voice from the driver's. Then say done.",
  bye: "All set! Have a safe ride.",
  metYou: "Nice to meet you, {name}!",
  thanks: "Thanks, {name}!",
  safeSet: "Done! Your safe word is now {word}.",
  notCaught2: "Hmm, I didn't quite get that. One more time?",
  noProblem: "No problem!",
};

type Lines = Record<Exclude<Line, EnglishOnly>, string>;

const LINES: Partial<Record<LangCode, Lines>> = {
  hi: {
    gotLang: "बढ़िया! अब मैं आपसे हिन्दी में बात करूँगी।",
    askDriver: "आपका ड्राइवर कौन-सी भाषा बोलता है? बोलकर बताइए, या नीचे चुनिए।",
    driverGuess: "आप {city} के पास हैं, तो ड्राइवर शायद {lang} बोलते होंगे। हाँ बोलिए, या कोई और भाषा बताइए।",
    driverSame: "यह तो आपकी अपनी भाषा है। ड्राइवर कौन-सी भाषा बोलता है?",
    driverGot: "ठीक है! ड्राइवर {lang} बोलते हैं।",
    notCaught: "माफ़ कीजिए, मैं समझ नहीं पाई। एक बार फिर बोलिए।",
    askName: "आपका नाम क्या है?",
    confirm: "{value}. सही है?",
    sayAgain: "ठीक है, फिर से बोलिए।",
    askPhone: "आपका मोबाइल नंबर क्या है? एक-एक अंक बोलिए।",
    badPhone: "मुझे 10 अंकों का मोबाइल नंबर चाहिए। धीरे-धीरे फिर से बोलिए।",
    heard: "मैंने सुना {digits}।",
    badStart: "भारत के मोबाइल नंबर 6, 7, 8 या 9 से शुरू होते हैं। फिर से बोलिए।",
    askContact: "मुसीबत में मैं किसे खबर करूँ? उनका नाम बोलिए, या स्किप बोलिए।",
    askContactPhone: "{name} का मोबाइल नंबर क्या है?",
    ownNumber: "यह तो आपका अपना नंबर है। {name} का नंबर बोलिए।",
    askSafe:
      "आपका सेफ़ वर्ड है {word}। सफ़र में इसे बोलते ही मैं चुपचाप आपकी लोकेशन भेज दूँगी। यही रखना है तो हाँ बोलिए, या नया सेफ़ वर्ड बोलिए।",
    askNewSafe: "ठीक है, नया सेफ़ वर्ड बोलिए। कम से कम दो शब्द।",
    safeShort: "सेफ़ वर्ड में कम से कम दो शब्द होने चाहिए। कोई और बोलिए।",
    testSafe: "आखिरी बात: “{button}” दबाकर अपना सेफ़ वर्ड बोलिए, ताकि मैं उसे पहचान सकूँ। या बस हो गया बोलिए।",
    needThis: "यह अभी बाकी है। बोलकर बताइए, या टाइप कीजिए।",
    pageDone: "यह पेज पूरा हो गया। आगे बोलिए।",
    askVoice:
      "आखिरी कदम! माइक दबाइए और करीब 8 सेकंड बात कीजिए, ताकि मैं आपकी आवाज़ ड्राइवर से अलग पहचान सकूँ। फिर हो गया बोलिए।",
    bye: "सब तैयार है! आपका सफ़र सुरक्षित रहे।",
    metYou: "आपसे मिलकर अच्छा लगा, {name}!",
    thanks: "शुक्रिया, {name}!",
    safeSet: "हो गया! अब आपका सेफ़ वर्ड है {word}।",
    notCaught2: "हम्म, ठीक से समझ नहीं आया। एक बार और बोलिए?",
    noProblem: "कोई बात नहीं!",
  },
  kn: {
    gotLang: "ಸರಿ! ಇನ್ನು ಮುಂದೆ ನಾನು ನಿಮ್ಮೊಂದಿಗೆ ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ.",
    askDriver: "ನಿಮ್ಮ ಡ್ರೈವರ್ ಯಾವ ಭಾಷೆ ಮಾತನಾಡುತ್ತಾರೆ? ಹೇಳಿ, ಅಥವಾ ಕೆಳಗೆ ಆರಿಸಿ.",
    driverGuess: "ನೀವು {city} ಹತ್ತಿರ ಇದ್ದೀರಿ, ಹಾಗಾಗಿ ಡ್ರೈವರ್ ಬಹುಶಃ {lang} ಮಾತನಾಡುತ್ತಾರೆ. ಹೌದು ಎನ್ನಿ, ಅಥವಾ ಬೇರೆ ಭಾಷೆ ಹೇಳಿ.",
    driverSame: "ಅದು ನಿಮ್ಮದೇ ಭಾಷೆ. ಡ್ರೈವರ್ ಯಾವ ಭಾಷೆ ಮಾತನಾಡುತ್ತಾರೆ?",
    driverGot: "ಸರಿ! ಡ್ರೈವರ್ {lang} ಮಾತನಾಡುತ್ತಾರೆ.",
    notCaught: "ಕ್ಷಮಿಸಿ, ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
    askName: "ನಿಮ್ಮ ಹೆಸರೇನು?",
    confirm: "{value}. ಸರಿಯೇ?",
    sayAgain: "ಸರಿ, ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
    askPhone: "ನಿಮ್ಮ ಮೊಬೈಲ್ ನಂಬರ್ ಏನು? ಅಂಕಿಗಳನ್ನು ಹೇಳಿ.",
    badPhone: "ನನಗೆ 10 ಅಂಕಿಯ ಮೊಬೈಲ್ ನಂಬರ್ ಬೇಕು. ನಿಧಾನವಾಗಿ ಮತ್ತೆ ಹೇಳಿ.",
    heard: "ನಾನು ಕೇಳಿದ್ದು {digits}.",
    badStart: "ಭಾರತದ ಮೊಬೈಲ್ ನಂಬರ್‌ಗಳು 6, 7, 8 ಅಥವಾ 9 ರಿಂದ ಶುರುವಾಗುತ್ತವೆ. ಮತ್ತೆ ಹೇಳಿ.",
    askContact: "ತೊಂದರೆಯಾದರೆ ನಾನು ಯಾರಿಗೆ ತಿಳಿಸಲಿ? ಅವರ ಹೆಸರು ಹೇಳಿ, ಅಥವಾ ಸ್ಕಿಪ್ ಎನ್ನಿ.",
    askContactPhone: "{name} ಅವರ ಮೊಬೈಲ್ ನಂಬರ್ ಏನು?",
    ownNumber: "ಅದು ನಿಮ್ಮದೇ ನಂಬರ್. ದಯವಿಟ್ಟು {name} ಅವರ ನಂಬರ್ ಹೇಳಿ.",
    askSafe:
      "ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದ {word}. ಪ್ರಯಾಣದಲ್ಲಿ ಇದನ್ನು ಹೇಳಿದರೆ, ನಾನು ಸದ್ದಿಲ್ಲದೆ ನಿಮ್ಮ ಸ್ಥಳ ಕಳುಹಿಸುತ್ತೇನೆ. ಇದನ್ನೇ ಇಡಲು ಹೌದು ಎನ್ನಿ, ಅಥವಾ ಹೊಸದನ್ನು ಹೇಳಿ.",
    askNewSafe: "ಸರಿ, ಹೊಸ ಸುರಕ್ಷಾ ಪದ ಹೇಳಿ. ಕನಿಷ್ಠ ಎರಡು ಪದಗಳು.",
    safeShort: "ಸುರಕ್ಷಾ ಪದದಲ್ಲಿ ಕನಿಷ್ಠ ಎರಡು ಪದಗಳು ಇರಬೇಕು. ಬೇರೆಯದನ್ನು ಹೇಳಿ.",
    testSafe: "ಕೊನೆಯದಾಗಿ: “{button}” ಒತ್ತಿ ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದ ಹೇಳಿ, ನಾನು ಅದನ್ನು ಗುರುತಿಸಲು. ಇಲ್ಲವೇ ಮುಗಿಯಿತು ಎನ್ನಿ.",
    needThis: "ಇದು ಇನ್ನೂ ಬೇಕು. ಹೇಳಬಹುದು, ಅಥವಾ ಟೈಪ್ ಮಾಡಬಹುದು.",
    pageDone: "ಈ ಪುಟ ಮುಗಿಯಿತು. ಮುಂದೆ ಎನ್ನಿ.",
    askVoice:
      "ಕೊನೆಯ ಹಂತ! ಮೈಕ್ ಒತ್ತಿ ಸುಮಾರು 8 ಸೆಕೆಂಡ್ ಮಾತನಾಡಿ, ಆಗ ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು ಡ್ರೈವರ್‌ನಿಂದ ಬೇರೆಯಾಗಿ ಗುರುತಿಸುತ್ತೇನೆ. ನಂತರ ಮುಗಿಯಿತು ಎನ್ನಿ.",
    bye: "ಎಲ್ಲಾ ಸಿದ್ಧ! ಸುರಕ್ಷಿತ ಪ್ರಯಾಣ.",
    metYou: "ನಿಮ್ಮನ್ನು ಭೇಟಿಯಾಗಿ ಖುಷಿಯಾಯಿತು, {name}!",
    thanks: "ಧನ್ಯವಾದ, {name}!",
    safeSet: "ಆಯಿತು! ಈಗ ನಿಮ್ಮ ಸುರಕ್ಷಾ ಪದ {word}.",
    notCaught2: "ಹ್ಮ್, ಸರಿಯಾಗಿ ಅರ್ಥವಾಗಲಿಲ್ಲ. ಇನ್ನೊಮ್ಮೆ ಹೇಳುತ್ತೀರಾ?",
    noProblem: "ಪರವಾಗಿಲ್ಲ!",
  },
  ta: {
    gotLang: "சரி! இனி நான் உங்களிடம் தமிழில் பேசுவேன்.",
    askDriver: "உங்கள் டிரைவர் எந்த மொழி பேசுவார்? சொல்லுங்கள், அல்லது கீழே தேர்ந்தெடுங்கள்.",
    driverGuess:
      "நீங்கள் {city} அருகில் இருக்கிறீர்கள், அதனால் டிரைவர் பெரும்பாலும் {lang} பேசுவார். ஆம் என்று சொல்லுங்கள், அல்லது வேறு மொழியைச் சொல்லுங்கள்.",
    driverSame: "அது உங்கள் மொழியே. டிரைவர் எந்த மொழி பேசுவார்?",
    driverGot: "சரி! டிரைவர் {lang} பேசுவார்.",
    notCaught: "மன்னிக்கவும், எனக்குப் புரியவில்லை. மீண்டும் சொல்லுங்கள்.",
    askName: "உங்கள் பெயர் என்ன?",
    confirm: "{value}. சரியா?",
    sayAgain: "சரி, மீண்டும் சொல்லுங்கள்.",
    askPhone: "உங்கள் மொபைல் எண் என்ன? எண்களைச் சொல்லுங்கள்.",
    badPhone: "எனக்கு 10 இலக்க மொபைல் எண் வேண்டும். மெதுவாக மீண்டும் சொல்லுங்கள்.",
    heard: "நான் கேட்டது {digits}.",
    badStart: "இந்திய மொபைல் எண்கள் 6, 7, 8 அல்லது 9 இல் தொடங்கும். மீண்டும் சொல்லுங்கள்.",
    askContact: "ஆபத்து என்றால் நான் யாருக்குத் தெரிவிக்க வேண்டும்? அவர் பெயரைச் சொல்லுங்கள், அல்லது ஸ்கிப் என்று சொல்லுங்கள்.",
    askContactPhone: "{name} அவர்களின் மொபைல் எண் என்ன?",
    ownNumber: "அது உங்கள் சொந்த எண். {name} அவர்களின் எண்ணைச் சொல்லுங்கள்.",
    askSafe:
      "உங்கள் ரகசியச் சொல் {word}. பயணத்தின்போது இதைச் சொன்னால், நான் அமைதியாக உங்கள் இருப்பிடத்தை அனுப்புவேன். இதையே வைக்க ஆம் என்று சொல்லுங்கள், அல்லது புதியதைச் சொல்லுங்கள்.",
    askNewSafe: "சரி, புதிய ரகசியச் சொல்லைச் சொல்லுங்கள். குறைந்தது இரண்டு வார்த்தைகள்.",
    safeShort: "ரகசியச் சொல்லில் குறைந்தது இரண்டு வார்த்தைகள் வேண்டும். வேறொன்றைச் சொல்லுங்கள்.",
    testSafe: "கடைசியாக: “{button}” அழுத்தி உங்கள் ரகசியச் சொல்லைச் சொல்லுங்கள், நான் அதை அடையாளம் காண. அல்லது முடிந்தது என்று சொல்லுங்கள்.",
    needThis: "இது இன்னும் தேவை. சொல்லலாம், அல்லது டைப் செய்யலாம்.",
    pageDone: "இந்தப் பக்கம் முடிந்தது. அடுத்து என்று சொல்லுங்கள்.",
    askVoice:
      "கடைசிப் படி! மைக்கை அழுத்தி சுமார் 8 வினாடிகள் பேசுங்கள், அப்போது உங்கள் குரலை டிரைவரிடமிருந்து பிரித்து அறிவேன். பிறகு முடிந்தது என்று சொல்லுங்கள்.",
    bye: "எல்லாம் தயார்! பாதுகாப்பான பயணம்.",
    metYou: "உங்களைச் சந்தித்ததில் மகிழ்ச்சி, {name}!",
    thanks: "நன்றி, {name}!",
    safeSet: "சரி! இப்போது உங்கள் ரகசியச் சொல் {word}.",
    notCaught2: "ம்ம், சரியாகப் புரியவில்லை. இன்னொரு முறை சொல்வீர்களா?",
    noProblem: "பரவாயில்லை!",
  },
  te: {
    gotLang: "సరే! ఇక నుంచి నేను మీతో తెలుగులో మాట్లాడతాను.",
    askDriver: "మీ డ్రైవర్ ఏ భాష మాట్లాడతారు? చెప్పండి, లేదా కింద ఎంచుకోండి.",
    driverGuess: "మీరు {city} దగ్గర ఉన్నారు, కాబట్టి డ్రైవర్ బహుశా {lang} మాట్లాడతారు. అవును అనండి, లేదా వేరే భాష చెప్పండి.",
    driverSame: "అది మీ భాషే. డ్రైవర్ ఏ భాష మాట్లాడతారు?",
    driverGot: "సరే! డ్రైవర్ {lang} మాట్లాడతారు.",
    notCaught: "క్షమించండి, నాకు అర్థం కాలేదు. మళ్ళీ చెప్పండి.",
    askName: "మీ పేరు ఏమిటి?",
    confirm: "{value}. సరేనా?",
    sayAgain: "సరే, మళ్ళీ చెప్పండి.",
    askPhone: "మీ మొబైల్ నంబర్ ఏమిటి? అంకెలు చెప్పండి.",
    badPhone: "నాకు 10 అంకెల మొబైల్ నంబర్ కావాలి. నెమ్మదిగా మళ్ళీ చెప్పండి.",
    heard: "నేను విన్నది {digits}.",
    badStart: "భారత మొబైల్ నంబర్లు 6, 7, 8 లేదా 9తో మొదలవుతాయి. మళ్ళీ చెప్పండి.",
    askContact: "ఇబ్బంది వస్తే నేను ఎవరికి తెలియజేయాలి? వారి పేరు చెప్పండి, లేదా స్కిప్ అనండి.",
    askContactPhone: "{name} గారి మొబైల్ నంబర్ ఏమిటి?",
    ownNumber: "అది మీ సొంత నంబర్. {name} గారి నంబర్ చెప్పండి.",
    askSafe:
      "మీ సేఫ్ వర్డ్ {word}. ప్రయాణంలో దీన్ని చెబితే, నేను నిశ్శబ్దంగా మీ లొకేషన్ పంపుతాను. దీన్నే ఉంచాలంటే అవును అనండి, లేదా కొత్తది చెప్పండి.",
    askNewSafe: "సరే, కొత్త సేఫ్ వర్డ్ చెప్పండి. కనీసం రెండు పదాలు.",
    safeShort: "సేఫ్ వర్డ్‌లో కనీసం రెండు పదాలు ఉండాలి. వేరేది చెప్పండి.",
    testSafe: "చివరగా: “{button}” నొక్కి మీ సేఫ్ వర్డ్ చెప్పండి, నేను దాన్ని గుర్తుపట్టేలా. లేదా అయిపోయింది అనండి.",
    needThis: "ఇది ఇంకా కావాలి. చెప్పవచ్చు, లేదా టైప్ చేయవచ్చు.",
    pageDone: "ఈ పేజీ పూర్తయింది. తదుపరి అనండి.",
    askVoice:
      "చివరి దశ! మైక్ నొక్కి సుమారు 8 సెకన్లు మాట్లాడండి, అప్పుడు మీ గొంతును డ్రైవర్ నుంచి వేరుగా గుర్తిస్తాను. తర్వాత అయిపోయింది అనండి.",
    bye: "అంతా సిద్ధం! సురక్షితమైన ప్రయాణం.",
    metYou: "మిమ్మల్ని కలవడం సంతోషంగా ఉంది, {name}!",
    thanks: "ధన్యవాదాలు, {name}!",
    safeSet: "అయిపోయింది! ఇప్పుడు మీ సేఫ్ వర్డ్ {word}.",
    notCaught2: "హ్మ్, సరిగ్గా అర్థం కాలేదు. ఇంకోసారి చెబుతారా?",
    noProblem: "పర్వాలేదు!",
  },
  bn: {
    gotLang: "ঠিক আছে! এখন থেকে আমি আপনার সঙ্গে বাংলায় কথা বলব।",
    askDriver: "আপনার ড্রাইভার কোন ভাষায় কথা বলেন? বলুন, বা নিচে বেছে নিন।",
    driverGuess: "আপনি {city}-এর কাছে আছেন, তাই ড্রাইভার সম্ভবত {lang} বলেন। হ্যাঁ বলুন, বা অন্য ভাষা বলুন।",
    driverSame: "এটা তো আপনার নিজের ভাষা। ড্রাইভার কোন ভাষায় কথা বলেন?",
    driverGot: "ঠিক আছে! ড্রাইভার {lang} বলেন।",
    notCaught: "দুঃখিত, বুঝতে পারিনি। আবার বলুন।",
    askName: "আপনার নাম কী?",
    confirm: "{value}. ঠিক আছে?",
    sayAgain: "ঠিক আছে, আবার বলুন।",
    askPhone: "আপনার মোবাইল নম্বর কত? সংখ্যাগুলো বলুন।",
    badPhone: "আমার 10 সংখ্যার মোবাইল নম্বর দরকার। ধীরে ধীরে আবার বলুন।",
    heard: "আমি শুনলাম {digits}।",
    badStart: "ভারতের মোবাইল নম্বর 6, 7, 8 বা 9 দিয়ে শুরু হয়। আবার বলুন।",
    askContact: "বিপদে পড়লে আমি কাকে জানাব? তাঁর নাম বলুন, বা স্কিপ বলুন।",
    askContactPhone: "{name}-এর মোবাইল নম্বর কত?",
    ownNumber: "এটা আপনার নিজের নম্বর। {name}-এর নম্বর বলুন।",
    askSafe:
      "আপনার সেফ ওয়ার্ড হল {word}। যাত্রার সময় এটা বললে, আমি চুপচাপ আপনার লোকেশন পাঠিয়ে দেব। এটাই রাখতে হ্যাঁ বলুন, বা নতুন একটা বলুন।",
    askNewSafe: "ঠিক আছে, নতুন সেফ ওয়ার্ড বলুন। অন্তত দুটো শব্দ।",
    safeShort: "সেফ ওয়ার্ডে অন্তত দুটো শব্দ লাগবে। অন্য একটা বলুন।",
    testSafe: "শেষ কথা: “{button}” চেপে আপনার সেফ ওয়ার্ড বলুন, যাতে আমি সেটা চিনতে পারি। নয়তো হয়ে গেছে বলুন।",
    needThis: "এটা এখনও লাগবে। বলতে পারেন, বা টাইপ করতে পারেন।",
    pageDone: "এই পাতা শেষ। পরের বলুন।",
    askVoice:
      "শেষ ধাপ! মাইক চেপে প্রায় 8 সেকেন্ড কথা বলুন, যাতে আপনার গলা ড্রাইভারের থেকে আলাদা চিনতে পারি। তারপর হয়ে গেছে বলুন।",
    bye: "সব তৈরি! নিরাপদে যাত্রা করুন।",
    metYou: "আপনার সঙ্গে আলাপ করে ভালো লাগল, {name}!",
    thanks: "ধন্যবাদ, {name}!",
    safeSet: "হয়ে গেছে! এখন আপনার সেফ ওয়ার্ড {word}।",
    notCaught2: "হুম, ঠিক বুঝতে পারলাম না। আরেকবার বলবেন?",
    noProblem: "কোনো সমস্যা নেই!",
  },
  mr: {
    gotLang: "छान! आता मी तुमच्याशी मराठीत बोलेन.",
    askDriver: "तुमचा ड्रायव्हर कोणती भाषा बोलतो? सांगा, किंवा खाली निवडा.",
    driverGuess: "तुम्ही {city} जवळ आहात, म्हणून ड्रायव्हर बहुधा {lang} बोलत असेल. हो म्हणा, किंवा दुसरी भाषा सांगा.",
    driverSame: "ही तर तुमचीच भाषा आहे. ड्रायव्हर कोणती भाषा बोलतो?",
    driverGot: "ठीक आहे! ड्रायव्हर {lang} बोलतो.",
    notCaught: "माफ करा, मला समजलं नाही. पुन्हा सांगा.",
    askName: "तुमचं नाव काय?",
    confirm: "{value}. बरोबर आहे का?",
    sayAgain: "ठीक आहे, पुन्हा सांगा.",
    askPhone: "तुमचा मोबाईल नंबर काय आहे? अंक सांगा.",
    badPhone: "मला 10 अंकी मोबाईल नंबर हवा आहे. हळू हळू पुन्हा सांगा.",
    heard: "मी ऐकलं {digits}.",
    badStart: "भारतातले मोबाईल नंबर 6, 7, 8 किंवा 9 ने सुरू होतात. पुन्हा सांगा.",
    askContact: "संकटात मी कोणाला कळवू? त्यांचं नाव सांगा, किंवा स्किप म्हणा.",
    askContactPhone: "{name} यांचा मोबाईल नंबर काय आहे?",
    ownNumber: "हा तर तुमचाच नंबर आहे. {name} यांचा नंबर सांगा.",
    askSafe:
      "तुमचा सेफ वर्ड आहे {word}. प्रवासात हा बोललात, तर मी शांतपणे तुमचं लोकेशन पाठवेन. हाच ठेवायचा असेल तर हो म्हणा, किंवा नवीन सांगा.",
    askNewSafe: "ठीक आहे, नवीन सेफ वर्ड सांगा. किमान दोन शब्द.",
    safeShort: "सेफ वर्डमध्ये किमान दोन शब्द हवेत. दुसरा सांगा.",
    testSafe: "शेवटचं: “{button}” दाबून तुमचा सेफ वर्ड बोला, म्हणजे मी तो ओळखू शकेन. किंवा फक्त झालं म्हणा.",
    needThis: "हे अजून बाकी आहे. बोलून सांगा, किंवा टाइप करा.",
    pageDone: "हे पान पूर्ण झालं. पुढे म्हणा.",
    askVoice:
      "शेवटची पायरी! माइक दाबा आणि सुमारे 8 सेकंद बोला, म्हणजे मी तुमचा आवाज ड्रायव्हरपेक्षा वेगळा ओळखेन. मग झालं म्हणा.",
    bye: "सगळं तयार! सुरक्षित प्रवास करा.",
    metYou: "तुम्हाला भेटून आनंद झाला, {name}!",
    thanks: "धन्यवाद, {name}!",
    safeSet: "झालं! आता तुमचा सेफ वर्ड आहे {word}.",
    notCaught2: "हम्म, नीट समजलं नाही. पुन्हा एकदा सांगाल?",
    noProblem: "काही हरकत नाही!",
  },
  gu: {
    gotLang: "સરસ! હવે હું તમારી સાથે ગુજરાતીમાં વાત કરીશ.",
    askDriver: "તમારો ડ્રાઇવર કઈ ભાષા બોલે છે? બોલો, અથવા નીચે પસંદ કરો.",
    driverGuess: "તમે {city} પાસે છો, એટલે ડ્રાઇવર કદાચ {lang} બોલતા હશે. હા કહો, અથવા બીજી ભાષા કહો.",
    driverSame: "એ તો તમારી પોતાની ભાષા છે. ડ્રાઇવર કઈ ભાષા બોલે છે?",
    driverGot: "બરાબર! ડ્રાઇવર {lang} બોલે છે.",
    notCaught: "માફ કરજો, હું સમજી નહીં. ફરીથી કહો.",
    askName: "તમારું નામ શું છે?",
    confirm: "{value}. બરાબર છે?",
    sayAgain: "બરાબર, ફરીથી કહો.",
    askPhone: "તમારો મોબાઇલ નંબર શું છે? અંકો બોલો.",
    badPhone: "મને 10 અંકનો મોબાઇલ નંબર જોઈએ. ધીમે ધીમે ફરીથી કહો.",
    heard: "મેં સાંભળ્યું {digits}.",
    badStart: "ભારતના મોબાઇલ નંબર 6, 7, 8 કે 9 થી શરૂ થાય છે. ફરીથી કહો.",
    askContact: "મુશ્કેલીમાં હું કોને જાણ કરું? તેમનું નામ કહો, અથવા સ્કિપ કહો.",
    askContactPhone: "{name}નો મોબાઇલ નંબર શું છે?",
    ownNumber: "આ તો તમારો પોતાનો નંબર છે. {name}નો નંબર કહો.",
    askSafe:
      "તમારો સેફ વર્ડ છે {word}. સફરમાં આ બોલશો, તો હું ચૂપચાપ તમારું લોકેશન મોકલી દઈશ. આ જ રાખવો હોય તો હા કહો, અથવા નવો કહો.",
    askNewSafe: "બરાબર, નવો સેફ વર્ડ કહો. ઓછામાં ઓછા બે શબ્દ.",
    safeShort: "સેફ વર્ડમાં ઓછામાં ઓછા બે શબ્દ જોઈએ. બીજો કહો.",
    testSafe: "છેલ્લી વાત: “{button}” દબાવીને તમારો સેફ વર્ડ બોલો, જેથી હું તેને ઓળખી શકું. અથવા બસ થઈ ગયું કહો.",
    needThis: "આ હજુ બાકી છે. બોલીને કહો, અથવા ટાઇપ કરો.",
    pageDone: "આ પાનું પૂરું થયું. આગળ કહો.",
    askVoice:
      "છેલ્લું પગલું! માઇક દબાવો અને લગભગ 8 સેકન્ડ બોલો, જેથી હું તમારો અવાજ ડ્રાઇવરથી અલગ ઓળખી શકું. પછી થઈ ગયું કહો.",
    bye: "બધું તૈયાર! સલામત મુસાફરી.",
    metYou: "તમને મળીને આનંદ થયો, {name}!",
    thanks: "આભાર, {name}!",
    safeSet: "થઈ ગયું! હવે તમારો સેફ વર્ડ છે {word}.",
    notCaught2: "હમ્મ, બરાબર સમજાયું નહીં. ફરી એક વાર કહેશો?",
    noProblem: "કોઈ વાંધો નહીં!",
  },
  ml: {
    gotLang: "ശരി! ഇനി ഞാൻ നിങ്ങളോട് മലയാളത്തിൽ സംസാരിക്കാം.",
    askDriver: "നിങ്ങളുടെ ഡ്രൈവർ ഏത് ഭാഷയാണ് സംസാരിക്കുന്നത്? പറയൂ, അല്ലെങ്കിൽ താഴെ തിരഞ്ഞെടുക്കൂ.",
    driverGuess:
      "നിങ്ങൾ {city} അടുത്താണ്, അതിനാൽ ഡ്രൈവർ മിക്കവാറും {lang} സംസാരിക്കും. അതെ എന്ന് പറയൂ, അല്ലെങ്കിൽ മറ്റൊരു ഭാഷ പറയൂ.",
    driverSame: "അത് നിങ്ങളുടെ സ്വന്തം ഭാഷയാണ്. ഡ്രൈവർ ഏത് ഭാഷയാണ് സംസാരിക്കുന്നത്?",
    driverGot: "ശരി! ഡ്രൈവർ {lang} സംസാരിക്കും.",
    notCaught: "ക്ഷമിക്കണം, എനിക്ക് മനസ്സിലായില്ല. വീണ്ടും പറയൂ.",
    askName: "നിങ്ങളുടെ പേര് എന്താണ്?",
    confirm: "{value}. ശരിയാണോ?",
    sayAgain: "ശരി, വീണ്ടും പറയൂ.",
    askPhone: "നിങ്ങളുടെ മൊബൈൽ നമ്പർ എന്താണ്? അക്കങ്ങൾ പറയൂ.",
    badPhone: "എനിക്ക് 10 അക്ക മൊബൈൽ നമ്പർ വേണം. പതുക്കെ വീണ്ടും പറയൂ.",
    heard: "ഞാൻ കേട്ടത് {digits}.",
    badStart: "ഇന്ത്യൻ മൊബൈൽ നമ്പറുകൾ 6, 7, 8 അല്ലെങ്കിൽ 9 ൽ തുടങ്ങും. വീണ്ടും പറയൂ.",
    askContact: "പ്രശ്നമുണ്ടായാൽ ഞാൻ ആരെ അറിയിക്കണം? അവരുടെ പേര് പറയൂ, അല്ലെങ്കിൽ സ്കിപ്പ് എന്ന് പറയൂ.",
    askContactPhone: "{name}-ന്റെ മൊബൈൽ നമ്പർ എന്താണ്?",
    ownNumber: "അത് നിങ്ങളുടെ സ്വന്തം നമ്പറാണ്. {name}-ന്റെ നമ്പർ പറയൂ.",
    askSafe:
      "നിങ്ങളുടെ സേഫ് വേഡ് {word} ആണ്. യാത്രയ്ക്കിടെ ഇത് പറഞ്ഞാൽ, ഞാൻ നിശ്ശബ്ദമായി നിങ്ങളുടെ ലൊക്കേഷൻ അയയ്ക്കും. ഇത് തന്നെ വേണമെങ്കിൽ അതെ എന്ന് പറയൂ, അല്ലെങ്കിൽ പുതിയത് പറയൂ.",
    askNewSafe: "ശരി, പുതിയ സേഫ് വേഡ് പറയൂ. കുറഞ്ഞത് രണ്ട് വാക്കുകൾ.",
    safeShort: "സേഫ് വേഡിൽ കുറഞ്ഞത് രണ്ട് വാക്കുകൾ വേണം. മറ്റൊന്ന് പറയൂ.",
    testSafe: "അവസാനമായി: “{button}” അമർത്തി നിങ്ങളുടെ സേഫ് വേഡ് പറയൂ, ഞാൻ അത് തിരിച്ചറിയാൻ. അല്ലെങ്കിൽ കഴിഞ്ഞു എന്ന് പറയൂ.",
    needThis: "ഇത് ഇനിയും വേണം. പറയാം, അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യാം.",
    pageDone: "ഈ പേജ് കഴിഞ്ഞു. അടുത്തത് എന്ന് പറയൂ.",
    askVoice:
      "അവസാന ഘട്ടം! മൈക്ക് അമർത്തി ഏകദേശം 8 സെക്കൻഡ് സംസാരിക്കൂ, അപ്പോൾ നിങ്ങളുടെ ശബ്ദം ഡ്രൈവറിൽ നിന്ന് വേർതിരിച്ചറിയാം. പിന്നെ കഴിഞ്ഞു എന്ന് പറയൂ.",
    bye: "എല്ലാം തയ്യാർ! സുരക്ഷിത യാത്ര.",
    metYou: "പരിചയപ്പെട്ടതിൽ സന്തോഷം, {name}!",
    thanks: "നന്ദി, {name}!",
    safeSet: "ശരി! ഇനി നിങ്ങളുടെ സേഫ് വേഡ് {word} ആണ്.",
    notCaught2: "ഹ്മ്, ശരിക്ക് മനസ്സിലായില്ല. ഒരിക്കൽ കൂടി പറയാമോ?",
    noProblem: "സാരമില്ല!",
  },
  pa: {
    gotLang: "ਵਧੀਆ! ਹੁਣ ਮੈਂ ਤੁਹਾਡੇ ਨਾਲ ਪੰਜਾਬੀ ਵਿੱਚ ਗੱਲ ਕਰਾਂਗੀ।",
    askDriver: "ਤੁਹਾਡਾ ਡਰਾਈਵਰ ਕਿਹੜੀ ਭਾਸ਼ਾ ਬੋਲਦਾ ਹੈ? ਬੋਲ ਕੇ ਦੱਸੋ, ਜਾਂ ਹੇਠਾਂ ਚੁਣੋ।",
    driverGuess: "ਤੁਸੀਂ {city} ਦੇ ਨੇੜੇ ਹੋ, ਇਸ ਲਈ ਡਰਾਈਵਰ ਸ਼ਾਇਦ {lang} ਬੋਲਦਾ ਹੈ। ਹਾਂ ਕਹੋ, ਜਾਂ ਕੋਈ ਹੋਰ ਭਾਸ਼ਾ ਦੱਸੋ।",
    driverSame: "ਇਹ ਤਾਂ ਤੁਹਾਡੀ ਆਪਣੀ ਭਾਸ਼ਾ ਹੈ। ਡਰਾਈਵਰ ਕਿਹੜੀ ਭਾਸ਼ਾ ਬੋਲਦਾ ਹੈ?",
    driverGot: "ਠੀਕ ਹੈ! ਡਰਾਈਵਰ {lang} ਬੋਲਦਾ ਹੈ।",
    notCaught: "ਮਾਫ਼ ਕਰਨਾ, ਮੈਂ ਸਮਝ ਨਹੀਂ ਸਕੀ। ਦੁਬਾਰਾ ਬੋਲੋ।",
    askName: "ਤੁਹਾਡਾ ਨਾਮ ਕੀ ਹੈ?",
    confirm: "{value}. ਠੀਕ ਹੈ?",
    sayAgain: "ਠੀਕ ਹੈ, ਦੁਬਾਰਾ ਬੋਲੋ।",
    askPhone: "ਤੁਹਾਡਾ ਮੋਬਾਈਲ ਨੰਬਰ ਕੀ ਹੈ? ਅੰਕ ਬੋਲੋ।",
    badPhone: "ਮੈਨੂੰ 10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਚਾਹੀਦਾ ਹੈ। ਹੌਲੀ ਹੌਲੀ ਦੁਬਾਰਾ ਬੋਲੋ।",
    heard: "ਮੈਂ ਸੁਣਿਆ {digits}।",
    badStart: "ਭਾਰਤ ਦੇ ਮੋਬਾਈਲ ਨੰਬਰ 6, 7, 8 ਜਾਂ 9 ਨਾਲ ਸ਼ੁਰੂ ਹੁੰਦੇ ਹਨ। ਦੁਬਾਰਾ ਬੋਲੋ।",
    askContact: "ਮੁਸੀਬਤ ਵਿੱਚ ਮੈਂ ਕਿਸ ਨੂੰ ਖ਼ਬਰ ਕਰਾਂ? ਉਨ੍ਹਾਂ ਦਾ ਨਾਮ ਦੱਸੋ, ਜਾਂ ਸਕਿੱਪ ਕਹੋ।",
    askContactPhone: "{name} ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਕੀ ਹੈ?",
    ownNumber: "ਇਹ ਤਾਂ ਤੁਹਾਡਾ ਆਪਣਾ ਨੰਬਰ ਹੈ। {name} ਦਾ ਨੰਬਰ ਦੱਸੋ।",
    askSafe:
      "ਤੁਹਾਡਾ ਸੇਫ਼ ਵਰਡ ਹੈ {word}। ਸਫ਼ਰ ਦੌਰਾਨ ਇਹ ਬੋਲਣ 'ਤੇ ਮੈਂ ਚੁੱਪਚਾਪ ਤੁਹਾਡੀ ਲੋਕੇਸ਼ਨ ਭੇਜ ਦਿਆਂਗੀ। ਇਹੀ ਰੱਖਣਾ ਹੈ ਤਾਂ ਹਾਂ ਕਹੋ, ਜਾਂ ਨਵਾਂ ਦੱਸੋ।",
    askNewSafe: "ਠੀਕ ਹੈ, ਨਵਾਂ ਸੇਫ਼ ਵਰਡ ਬੋਲੋ। ਘੱਟੋ-ਘੱਟ ਦੋ ਸ਼ਬਦ।",
    safeShort: "ਸੇਫ਼ ਵਰਡ ਵਿੱਚ ਘੱਟੋ-ਘੱਟ ਦੋ ਸ਼ਬਦ ਹੋਣੇ ਚਾਹੀਦੇ ਹਨ। ਕੋਈ ਹੋਰ ਦੱਸੋ।",
    testSafe: "ਆਖ਼ਰੀ ਗੱਲ: “{button}” ਦਬਾ ਕੇ ਆਪਣਾ ਸੇਫ਼ ਵਰਡ ਬੋਲੋ, ਤਾਂ ਜੋ ਮੈਂ ਉਸਨੂੰ ਪਛਾਣ ਸਕਾਂ। ਜਾਂ ਬੱਸ ਹੋ ਗਿਆ ਕਹੋ।",
    needThis: "ਇਹ ਅਜੇ ਬਾਕੀ ਹੈ। ਬੋਲ ਕੇ ਦੱਸੋ, ਜਾਂ ਟਾਈਪ ਕਰੋ।",
    pageDone: "ਇਹ ਪੰਨਾ ਪੂਰਾ ਹੋ ਗਿਆ। ਅੱਗੇ ਕਹੋ।",
    askVoice:
      "ਆਖ਼ਰੀ ਕਦਮ! ਮਾਈਕ ਦਬਾਓ ਅਤੇ ਲਗਭਗ 8 ਸਕਿੰਟ ਗੱਲ ਕਰੋ, ਤਾਂ ਜੋ ਮੈਂ ਤੁਹਾਡੀ ਆਵਾਜ਼ ਡਰਾਈਵਰ ਤੋਂ ਵੱਖਰੀ ਪਛਾਣ ਸਕਾਂ। ਫਿਰ ਹੋ ਗਿਆ ਕਹੋ।",
    bye: "ਸਭ ਤਿਆਰ ਹੈ! ਸਫ਼ਰ ਸੁਰੱਖਿਅਤ ਰਹੇ।",
    metYou: "ਤੁਹਾਨੂੰ ਮਿਲ ਕੇ ਚੰਗਾ ਲੱਗਾ, {name}!",
    thanks: "ਸ਼ੁਕਰੀਆ, {name}!",
    safeSet: "ਹੋ ਗਿਆ! ਹੁਣ ਤੁਹਾਡਾ ਸੇਫ਼ ਵਰਡ ਹੈ {word}।",
    notCaught2: "ਹੰਮ, ਠੀਕ ਤਰ੍ਹਾਂ ਸਮਝ ਨਹੀਂ ਆਇਆ। ਇੱਕ ਵਾਰ ਹੋਰ ਦੱਸੋਗੇ?",
    noProblem: "ਕੋਈ ਗੱਲ ਨਹੀਂ!",
  },
  ur: {
    gotLang: "بہت خوب! اب میں آپ سے اردو میں بات کروں گی۔",
    askDriver: "آپ کا ڈرائیور کون سی زبان بولتا ہے؟ بول کر بتائیے، یا نیچے چنیے۔",
    driverGuess: "آپ {city} کے پاس ہیں، تو ڈرائیور شاید {lang} بولتے ہوں گے۔ ہاں کہیے، یا کوئی اور زبان بتائیے۔",
    driverSame: "یہ تو آپ کی اپنی زبان ہے۔ ڈرائیور کون سی زبان بولتا ہے؟",
    driverGot: "ٹھیک ہے! ڈرائیور {lang} بولتے ہیں۔",
    notCaught: "معاف کیجیے، میں سمجھ نہیں پائی۔ ایک بار پھر بولیے۔",
    askName: "آپ کا نام کیا ہے؟",
    confirm: "{value}۔ صحیح ہے؟",
    sayAgain: "ٹھیک ہے، پھر سے بولیے۔",
    askPhone: "آپ کا موبائل نمبر کیا ہے؟ ایک ایک ہندسہ بولیے۔",
    badPhone: "مجھے 10 ہندسوں کا موبائل نمبر چاہیے۔ آہستہ آہستہ پھر سے بولیے۔",
    heard: "میں نے سنا {digits}۔",
    badStart: "بھارت کے موبائل نمبر 6، 7، 8 یا 9 سے شروع ہوتے ہیں۔ پھر سے بولیے۔",
    askContact: "مشکل میں میں کسے خبر کروں؟ ان کا نام بولیے، یا اسکِپ کہیے۔",
    askContactPhone: "{name} کا موبائل نمبر کیا ہے؟",
    ownNumber: "یہ تو آپ کا اپنا نمبر ہے۔ {name} کا نمبر بولیے۔",
    askSafe:
      "آپ کا سیف ورڈ ہے {word}۔ سفر میں اسے بولتے ہی میں خاموشی سے آپ کی لوکیشن بھیج دوں گی۔ یہی رکھنا ہے تو ہاں کہیے، یا نیا سیف ورڈ بولیے۔",
    askNewSafe: "ٹھیک ہے، نیا سیف ورڈ بولیے۔ کم از کم دو لفظ۔",
    safeShort: "سیف ورڈ میں کم از کم دو لفظ ہونے چاہییں۔ کوئی اور بولیے۔",
    testSafe: "آخری بات: “{button}” دبا کر اپنا سیف ورڈ بولیے، تاکہ میں اسے پہچان سکوں۔ یا بس ہو گیا کہیے۔",
    needThis: "یہ ابھی باقی ہے۔ بول کر بتائیے، یا ٹائپ کیجیے۔",
    pageDone: "یہ صفحہ مکمل ہو گیا۔ آگے کہیے۔",
    askVoice:
      "آخری قدم! مائیک دبائیے اور تقریباً 8 سیکنڈ بات کیجیے، تاکہ میں آپ کی آواز ڈرائیور سے الگ پہچان سکوں۔ پھر ہو گیا کہیے۔",
    bye: "سب تیار ہے! آپ کا سفر محفوظ رہے۔",
    metYou: "آپ سے مل کر خوشی ہوئی، {name}!",
    thanks: "شکریہ، {name}!",
    safeSet: "ہو گیا! اب آپ کا سیف ورڈ ہے {word}۔",
    notCaught2: "ہمم، ٹھیک سے سمجھ نہیں آیا۔ ایک بار اور بتائیں گے؟",
    noProblem: "کوئی بات نہیں!",
  },
};

/** Can the guide talk in this (screen) language? Otherwise it stays in English. */
export const guideSpeaks = (lang: LangCode): boolean => lang === "en" || lang in LINES;

/** A guide line in `lang` (English when that language has no lines). */
export function guideLine(key: Line, lang: LangCode, vars: Record<string, string> = {}): string {
  const own = LINES[lang] as Partial<Record<Line, string>> | undefined;
  let s = own?.[key] ?? EN[key];
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}

/** Lines with nothing filled in, worth fetching in the cute voice before they're needed. */
const FIXED: Line[] = [
  "askDriver", "notCaught", "askName", "sayAgain", "askPhone", "badPhone", "badStart", "askContact",
  "askNewSafe", "safeShort", "needThis", "pageDone", "bye", "notCaught2", "noProblem",
];

/** The fixed lines in `lang` (the first-step English lines too, for English). */
export function fixedLines(lang: LangCode): string[] {
  const keys: Line[] = lang === "en" ? ["askLang", "notCaughtLang", ...FIXED] : FIXED;
  return keys.map((key) => guideLine(key, lang));
}

/** "Got it, I'll talk in X now", in each language the guide speaks: said the moment one is picked. */
export const gotLangLines = (): [LangCode, string][] =>
  (Object.keys(LINES) as LangCode[]).map((lang) => [lang, guideLine("gotLang", lang)]);

// --- Understanding answers -----------------------------------------------------------------

const tokens = (text: string) => normalize(text).split(" ").filter(Boolean);

/** Does the utterance contain one of these words or phrases (whole words only)? */
function has(text: string, words: readonly string[]): boolean {
  const padded = ` ${normalize(text)} `;
  return words.some((w) => padded.includes(` ${normalize(w)} `));
}

const YES = [
  "yes", "yeah", "yep", "yup", "ok", "okay", "correct", "right", "sure", "keep", "haan", "han", "haa", "ha", "ji", "theek", "sahi",
  "हाँ", "हां", "हा", "जी", "ठीक", "सही", "ओके", "येस", "होय", "हो", "रखो",
  "ಹೌದು", "ಹೂಂ", "ಸರಿ", "ஆம்", "ஆமாம்", "ஆமா", "சரி", "అవును", "సరే", "హా",
  "হ্যাঁ", "হাঁ", "ঠিক", "હા", "બરાબર", "അതെ", "ശരി", "ഉവ്വ്", "ਹਾਂ", "ਜੀ", "ਠੀਕ", "ہاں", "جی", "ٹھیک", "صحیح",
];
const NO = [
  "no", "nope", "wrong", "change", "nahi", "nahin", "galat",
  "नहीं", "नही", "ना", "नको", "नाही", "गलत", "ग़लत",
  "ಇಲ್ಲ", "ಬೇಡ", "இல்லை", "வேண்டாம்", "కాదు", "లేదు", "వద్దు", "না", "ના", "નહીં", "ഇല്ല", "വേണ്ട", "ਨਹੀਂ", "نہیں", "غلط",
];
const NEXT = [
  "next", "continue", "done", "finish", "finished", "start", "get started", "lets go", "let's go", "aage", "agla", "ho gaya",
  "आगे", "अगला", "नेक्स्ट", "हो गया", "पुढे", "झालं", "झाले",
  "ಮುಂದೆ", "ಮುಂದಿನ", "ಮುಗಿಯಿತು", "அடுத்து", "அடுத்தது", "முடிந்தது", "తదుపరి", "తర్వాత", "అయిపోయింది",
  "পরের", "পরবর্তী", "হয়ে গেছে", "આગળ", "થઈ ગયું", "അടുത്തത്", "കഴിഞ്ഞു", "ਅੱਗੇ", "ਹੋ ਗਿਆ", "آگے", "ہو گیا",
];
const BACK = [
  "back", "go back", "previous", "peeche", "wapas",
  "पीछे", "वापस", "बैक", "मागे", "ಹಿಂದೆ", "பின்", "பின்னால்", "వెనక్కి", "వెనుకకు", "পিছনে", "ফিরে",
  "પાછળ", "പിന്നോട്ട്", "ਪਿੱਛੇ", "پیچھے", "واپس",
];
const REPEAT = [
  "repeat", "again", "say again", "say that again", "dobara", "phir se",
  "दोबारा", "फिर से", "फिरसे", "पुन्हा", "ಮತ್ತೆ", "ಮತ್ತೊಮ್ಮೆ", "மீண்டும்", "మళ్ళీ", "మళ్లీ", "আবার",
  "ફરીથી", "ફરી", "വീണ്ടും", "ਦੁਬਾਰਾ", "دوبارہ",
];
const SKIP = [
  "skip", "later", "chhodo", "स्किप", "छोड़ो", "छोड़िए", "बाद में", "ಸ್ಕಿಪ್", "ಬಿಡಿ", "ஸ்கிப்", "விடுங்கள்",
  "స్కిప్", "వదిలేయండి", "স্কিপ", "বাদ দিন", "વગળા", "છોડો", "സ്കിപ്പ്", "ഒഴിവാക്കൂ", "ਸਕਿੱਪ", "ਛੱਡੋ", "اسکِپ", "اسکپ", "چھوڑو",
];
/**
 * "Ana", the way speech recognisers write it: misspellings and near-misses in English, and the
 * name in the scripts of the languages the guide talks in.
 */
const ANA = new Set([
  "ana", "anna", "aana", "anaa", "annah", "ahna", "anah", "ena", "enna", "hana", "hanna", "hannah",
  "अना", "आना", "एना", "अन्ना", "अनाह", "ऐना",
  "ಅನಾ", "ಆನಾ", "ಅನ್ನಾ", "அனா", "ஆனா", "அன்னா", "అనా", "ఆనా", "అన్నా", "আনা", "অনা", "আন্না",
  "અના", "આના", "અન્ના", "അന", "അനാ", "ആന", "അന്ന", "ਅਨਾ", "ਆਨਾ", "ਅੰਨਾ", "انا", "آنا", "اینا", "انّا",
]);
/** Two-word mishearings of "Ana" ("and a hold"). */
const ANA_PAIRS = new Set(["and a", "an a", "on a", "ah na", "a na"]);
/** "Ana hold": she goes quiet and only listens for "Ana start". */
const HOLD = [
  "hold", "hold on", "wait", "pause", "ruko", "होल्ड", "रुको", "रुकिए", "रुक जाओ", "ठहरो",
  "ಹೋಲ್ಡ್", "ನಿಲ್ಲಿಸು", "ஹோல்ட்", "நிறுத்து", "హోల్డ్", "ఆగు", "ఆపు", "হোল্ড", "থামো",
  "હોલ્ડ", "થોભો", "ഹോൾഡ്", "നിർത്തൂ", "ਹੋਲਡ", "ਰੁਕੋ", "ہولڈ", "رکو",
];
/** "Ana start": she wakes up and carries on. */
const RESUME = [
  "start", "resume", "wake up", "continue", "come back", "स्टार्ट", "शुरू", "चालू",
  "ಸ್ಟಾರ್ಟ್", "ஸ்டார்ட்", "స్టార్ట్", "স্টার্ট", "સ્ટાર્ટ", "സ്റ്റാർട്ട്", "ਸਟਾਰਟ", "اسٹارٹ", "سٹارٹ",
];
/** Recognisers often write "Ana hold" as "on hold". */
const ON_HOLD = ["on hold", "ऑन होल्ड", "आन होल्ड"];
const START_RIDE = [
  "start ride", "start the ride", "start a ride", "start my ride", "ride start", "begin ride", "ride shuru", "ride shuru karo",
  "राइड शुरू", "राइड शुरू करो", "राइड स्टार्ट", "स्टार्ट राइड", "सफ़र शुरू", "सफर शुरू", "सवारी शुरू",
];

export type Command = "next" | "back" | "repeat" | "skip" | "startRide";

/** "Start ride" in a short sentence ("please start the ride"), anywhere in the app. */
export const isStartRide = (text: string): boolean => tokens(text).length <= 5 && has(text, START_RIDE);

/**
 * "Ana hold" / "Ana start", anywhere in what was heard: while Ana talks, the microphone hears her
 * too, so the sentence can be long. Her name must come just before the word ("Ana, please hold"),
 * so a "start" or "wait" said to anyone else doesn't count. "Ana, start the ride" is not "Ana start".
 */
export function anaCommandIn(text: string): "hold" | "start" | null {
  const words = tokens(text);
  for (let i = 0; i < words.length; i += 1) {
    let after = -1;
    if (ANA.has(words[i])) after = i + 1;
    else if (i + 1 < words.length && ANA_PAIRS.has(`${words[i]} ${words[i + 1]}`)) after = i + 2;
    if (after < 0) continue;
    const next = words.slice(after, after + 3).join(" ");
    if (has(next, HOLD)) return "hold";
    if (has(next, RESUME) && !has(text, START_RIDE)) return "start";
  }
  if (words.length <= 3 && has(text, ON_HOLD)) return "hold";
  return null;
}

export type RideCommand = "hold" | "resume" | "voice" | "text" | "end";

const RIDE_COMMANDS: [RideCommand, readonly string[]][] = [
  ["end", [
    "end", "stop", "finish", "end ride", "stop ride", "end the ride", "stop the ride",
    "khatam", "khatm", "band", "bas", "samapt", "खत्म", "ख़त्म", "खतम", "बंद", "बस", "समाप्त",
  ]],
  ["hold", [
    "hold", "hold on", "wait", "pause",
    "ruko", "ruk", "ruk jao", "rukiye", "thehro", "theher", "रुको", "रुक", "रुक जाओ", "रुकिए", "ठहरो", "होल्ड",
  ]],
  ["resume", [
    "resume", "start", "continue", "unpause", "wake up", "come back",
    "chalu", "chaalu", "shuru", "suru", "chalo", "suno", "चालू", "शुरू", "चलो", "सुनो", "स्टार्ट", "रिज़्यूम", "रिज्यूम",
  ]],
  ["voice", ["voice", "voice mode", "speak mode", "awaaz", "awaz", "aawaz", "bolo", "आवाज़", "आवाज", "वॉइस", "वॉयस", "वाइस", "बोलो"]],
  ["text", ["text", "text mode", "silent mode", "likho", "likh", "टेक्स्ट", "लिखो", "लिख"]],
];
const RIDE_FILLER = new Set([
  "switch", "switch to", "go", "go to", "to", "please", "turn", "on", "mode", "the", "change", "ride",
  "karo", "kar", "kar do", "do", "dijiye", "pe", "par", "mein", "safar", "ab", "zara",
  "करो", "कर", "दो", "दीजिए", "पे", "पर", "में", "मोड", "राइड", "सफ़र", "सफर", "अब", "ज़रा", "स्विच",
]);

/** Ride commands (English and Hindi), always spoken after "Ana": "Ana hold", "Ana ruko", "Ana voice mode pe karo". */
export function rideCommandIn(text: string): RideCommand | null {
  const words = tokens(text);
  for (let i = 0; i < words.length; i += 1) {
    let after = -1;
    if (ANA.has(words[i])) after = i + 1;
    else if (i + 1 < words.length && ANA_PAIRS.has(`${words[i]} ${words[i + 1]}`)) after = i + 2;
    if (after < 0) continue;
    const rest = words.slice(after, after + 5).filter((w) => !RIDE_FILLER.has(w));
    const next = rest.slice(0, 3).join(" ");
    const first = rest[0] ?? "";
    for (const [cmd, phrases] of RIDE_COMMANDS) {
      if (has(first, phrases) || phrases.some((p) => p.includes(" ") && has(next, [p]))) return cmd;
    }
  }
  return null;
}

// --- Ana's own voice in the microphone -------------------------------------------------------

/** At most one letter apart (a recogniser's spelling of the same word), for words of 4+ letters. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  // One letter changed, added or dropped at i: the rest must match.
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

/** Two letters apart at most: close enough once a run of her words has begun ("naam" for "name"). */
function closeWord(a: string, b: string): boolean {
  if (sameWord(a, b)) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length] <= 2;
}

/**
 * What was heard, without Ana's own line coming back through the speakers: every run of two or
 * more words that follows her line word for word is taken out ("what's your name nidhi" while she
 * asked "What's your name?" → "nidhi"). Single words stay, so a "yes" said over "Say yes to keep
 * it" still counts. The passenger's own words are kept as they were said.
 */
export function withoutEcho(heard: string, spoken: string): string {
  const raw = heard.trim().split(/\s+/).filter(Boolean);
  const h = raw.map((w) => normalize(w));
  const s = spoken.split(/\s+/).map((w) => normalize(w)).filter(Boolean);
  const drop = h.map((w) => !w); // punctuation on its own goes too
  for (let i = 0; i < h.length; ) {
    if (!h[i]) {
      i += 1;
      continue;
    }
    let best = 0;
    for (let j = 0; j < s.length; j += 1) {
      let k = 0;
      // A run starts on two near-exact words; once begun, a roughly heard word carries it on.
      while (i + k < h.length && j + k < s.length && (k < 2 ? sameWord : closeWord)(h[i + k], s[j + k])) k += 1;
      best = Math.max(best, k);
    }
    if (best >= 2) {
      for (let k = 0; k < best; k += 1) drop[i + k] = true;
      i += best;
    } else i += 1;
  }
  return raw.filter((_, i) => !drop[i]).join(" ");
}

/**
 * Heard while Ana talks (her own words already taken out): is it the passenger talking over her?
 * Two words or more, or one that is clearly an answer (a language, yes/no, a digit, a command).
 */
export function talksOver(rest: string): boolean {
  const words = tokens(rest);
  if (words.length >= 2) return true;
  if (!words.length) return false;
  return !!(languageIn(rest) || yesNo(rest) || commandIn(rest) || /\p{N}/u.test(rest));
}

/** A short spoken command ("next", "आगे", "ಮತ್ತೆ"…), or null. Longer sentences are answers, not commands. */
export function commandIn(text: string): Command | null {
  if (isStartRide(text)) return "startRide";
  if (tokens(text).length > 3) return null;
  if (has(text, REPEAT)) return "repeat";
  if (has(text, BACK)) return "back";
  if (has(text, SKIP)) return "skip";
  if (has(text, NEXT)) return "next";
  return null;
}

/** "yes" / "no" for a short answer ("haan sahi hai", "no it's wrong"), else null. */
export function yesNo(text: string): "yes" | "no" | null {
  const words = tokens(text);
  if (!words.length || words.length > 4) return null;
  // The first word decides: "नहीं, सही नहीं" is a no.
  for (let i = 1; i <= words.length; i += 1) {
    const head = words.slice(0, i).join(" ");
    if (has(head, NO)) return "no";
    if (has(head, YES)) return "yes";
  }
  return null;
}

// Language names. Said in any language, so they arrive in any script ("Kannada", "कन्नड़",
// "கன்னடம்"). Each word is reduced to a rough consonant outline that reads the same across
// scripts (K-N-T for all three), and compared with the outlines of each language's names.

/** Devanagari consonant (and the same position in the other Indic scripts) → sound class. */
const INDIC_CLASS: Record<number, string> = {};
const setRange = (from: number, to: number, cls: string) => {
  for (let i = from; i <= to; i += 1) INDIC_CLASS[i] = cls;
};
setRange(0x15, 0x18, "K"); // k kh g gh
INDIC_CLASS[0x19] = "N";
setRange(0x1a, 0x1d, "C"); // c ch j jh
INDIC_CLASS[0x1e] = "N";
setRange(0x1f, 0x22, "T"); // retroflex t d
INDIC_CLASS[0x23] = "N";
setRange(0x24, 0x27, "T"); // dental t d
setRange(0x28, 0x29, "N");
setRange(0x2a, 0x2d, "P"); // p ph b bh
INDIC_CLASS[0x2e] = "M";
INDIC_CLASS[0x2f] = "Y";
setRange(0x30, 0x31, "R");
setRange(0x32, 0x34, "L");
INDIC_CLASS[0x35] = "V";
setRange(0x36, 0x38, "S");
INDIC_CLASS[0x39] = "H";
INDIC_CLASS[0x4e] = "T"; // Bengali khanda ta
setRange(0x58, 0x5a, "K"); // q, kh, gh with nukta
INDIC_CLASS[0x5b] = "C"; // z
setRange(0x5c, 0x5d, "T"); // ड़ ढ़
INDIC_CLASS[0x5e] = "P"; // f
INDIC_CLASS[0x5f] = "Y";
INDIC_CLASS[0x70] = "N"; // Gurmukhi tippi
setRange(0x7a, 0x7b, "N"); // Malayalam chillu nn, n
INDIC_CLASS[0x7c] = "R";
setRange(0x7d, 0x7e, "L");

const LATIN_CLASS: Record<string, string> = {
  k: "K", g: "K", q: "K", c: "K", j: "C", z: "C", t: "T", d: "T", p: "P", b: "P", f: "P",
  v: "V", w: "V", m: "M", n: "N", y: "Y", r: "R", l: "L", s: "S", x: "S", h: "H",
};

/** "Kannada" / "कन्नड़" / "கன்னடம்" → "KNT". */
export function outline(word: string): string {
  const s = word.normalize("NFC").toLowerCase();
  let out = "";
  const push = (c: string) => {
    if (c && out[out.length - 1] !== c) out += c;
  };
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x0900 && cp <= 0x0d7f) {
      const offset = (cp - 0x0900) % 0x80;
      if (offset === 0x02) push(i === s.length - 1 ? "M" : "N"); // anusvara: m at the end of a word
      else push(INDIC_CLASS[offset] ?? "");
    } else if (/[a-z]/.test(ch)) {
      const next = s[i + 1];
      const prevConsonant = i > 0 && /[bcdfgjklmnpqrstvwxyz]/.test(s[i - 1]);
      if (ch === "h" && prevConsonant) continue; // kh, th, bh…: same class as the bare letter
      if (ch === "c" && next === "h") push("C");
      else if (ch === "s" && next === "h") push("S");
      else push(LATIN_CLASS[ch] ?? "");
    }
  }
  // Tamil and Malayalam add an -m ending ("கன்னடம்", "മലയാളം").
  return out.length > 3 && out.endsWith("M") ? out.slice(0, -1) : out;
}

/** Other common ways of saying each language's name. */
const ALIASES: Partial<Record<LangCode, string[]>> = {
  hi: ["hindi", "hindustani", "हिंदी", "हिन्दी", "இந்தி", "ಹಿಂದಿ", "హిందీ", "হিন্দি", "ہندی"],
  en: ["english", "angrezi", "inglish", "अंग्रेज़ी", "अंग्रेजी", "इंग्लिश", "ಇಂಗ್ಲಿಷ್", "ஆங்கிலம்", "ఇంగ్లీష్", "ইংরেজি", "انگریزی"],
  kn: ["kannada", "kannad", "कन्नड़", "कन्नड", "கன்னடம்", "కన్నడ", "കന്നഡ"],
  ta: ["tamil", "तमिल", "ತಮಿಳು", "తమిళం", "তামিল", "തമിഴ്"],
  te: ["telugu", "तेलुगु", "तेलुगू", "ತೆಲುಗು", "தெலுங்கு", "తెలుగు", "তেলুগু", "തെലുങ്ക്"],
  bn: ["bengali", "bangla", "बंगाली", "बांग्ला", "বাংলা", "বাঙালি", "ಬಂಗಾಳಿ", "வங்காளம்", "బెంగాలీ"],
  mr: ["marathi", "मराठी", "ಮರಾಠಿ", "மராத்தி", "మరాఠీ"],
  gu: ["gujarati", "gujrati", "गुजराती", "ગુજરાતી"],
  ml: ["malayalam", "मलयालम", "മലയാളം", "ಮಲಯಾಳಂ", "மலையாளம்", "మలయాళం"],
  pa: ["punjabi", "panjabi", "पंजाबी", "ਪੰਜਾਬੀ", "پنجابی"],
  or: ["odia", "oriya", "odiya", "ओड़िया", "उड़िया", "ଓଡ଼ିଆ"],
  ur: ["urdu", "उर्दू", "اردو", "ಉರ್ದು", "உருது", "ఉర్దూ"],
  as: ["assamese", "asomiya", "असमिया", "অসমীয়া"],
  ne: ["nepali", "नेपाली"],
};

interface NameForm {
  code: LangCode;
  word: string;
  outline: string;
  /** Regional languages are matched by exact name only: their outlines clash with official ones. */
  fuzzy: boolean;
}

const NAME_FORMS: NameForm[] = LANGUAGES.filter((l) => l.code !== OTHER).flatMap((l) =>
  [l.name, l.native, ...(ALIASES[l.code] ?? [])].flatMap((name) =>
    tokens(name).length === 1
      ? [{ code: l.code, word: normalize(name), outline: outline(normalize(name)), fuzzy: !l.fallback }]
      : [],
  ),
);

/**
 * Which language does the passenger name? ("I speak Hindi", "ड्राइवर कन्नड़ बोलता है").
 * The last one named wins ("not Hindi, Kannada"); `exclude` is skipped (the passenger's own).
 */
export function languageIn(text: string, exclude?: LangCode | null): LangCode | null {
  let found: LangCode | null = null;
  for (const word of tokens(text)) {
    const exact = NAME_FORMS.find((f) => f.word === word && f.code !== exclude);
    if (exact) {
      found = exact.code;
      continue;
    }
    const sketch = outline(word);
    if (sketch.length < 3) continue; // too short to tell apart from ordinary words
    const near = NAME_FORMS.find((f) => f.fuzzy && f.outline === sketch && f.code !== exclude);
    if (near) found = near.code;
  }
  return found;
}

// --- Names and numbers ----------------------------------------------------------------------

const NAME_LEADS = [
  "my name is", "my name's", "her name is", "his name is", "their name is", "name is", "i am", "i'm", "im",
  "it's", "its", "this is", "call me", "मेरा नाम", "उसका नाम", "उनका नाम", "नाम",
];
const NAME_TAILS = ["है", "हैं", "हूँ", "हूं", "here"];

/**
 * "My name is aniket sharma" → "Aniket Sharma"; "मेरा नाम अनिकेत है" → "अनिकेत"; "hi so I'm Nidhi and
 * my number is 98…" → "Nidhi" (the name starts after "I'm" wherever it is said, and ends where
 * something else begins).
 */
export function nameIn(text: string): string {
  let s = text.trim().replace(/[.!?।,]+$/u, "").trim();
  const lower = ` ${s.toLowerCase()} `;
  let at = -1;
  let len = 0;
  for (const l of NAME_LEADS) {
    const i = lower.indexOf(` ${l} `);
    if (i >= 0 && (at < 0 || i < at || (i === at && l.length > len))) {
      at = i;
      len = l.length;
    }
  }
  if (at >= 0) s = s.slice(at + len).trim();
  s = s.split(/\s+(?:and|aur|और)\s+|[,،]|\s+(?=\p{N})/u)[0].trim();
  const words = s.split(/\s+/).filter(Boolean);
  while (words.length > 1 && NAME_TAILS.includes(words[words.length - 1].toLowerCase())) words.pop();
  return words
    .slice(0, 4)
    .map((w) => (/^[a-z]/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ")
    .slice(0, 80);
}

const DIGIT_WORDS: Record<string, string> = {
  zero: "0", oh: "0", o: "0", one: "1", two: "2", to: "2", too: "2", three: "3", four: "4", for: "4", five: "5",
  six: "6", seven: "7", eight: "8", nine: "9",
  शून्य: "0", ज़ीरो: "0", जीरो: "0", एक: "1", दो: "2", तीन: "3", चार: "4", पांच: "5", पाँच: "5",
  छह: "6", छः: "6", सात: "7", आठ: "8", नौ: "9",
};

/** Indic and Arabic-script digits → 0-9. */
function asciiDigit(ch: string): string | null {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp >= 0x30 && cp <= 0x39) return ch;
  if (cp >= 0x0900 && cp <= 0x0d7f) {
    const offset = (cp - 0x0900) % 0x80;
    if (offset >= 0x66 && offset <= 0x6f) return String(offset - 0x66);
  }
  if (cp >= 0x0660 && cp <= 0x0669) return String(cp - 0x0660);
  if (cp >= 0x06f0 && cp <= 0x06f9) return String(cp - 0x06f0);
  return null;
}

/**
 * A phone number as spoken: "98765 43210", "९८७६५ ४३२१०", "nine eight seven… double five",
 * "plus 91…". Returns digits (with a leading + when said); validation is normalizePhone's job.
 */
export function phoneIn(text: string): string {
  let out = "";
  let repeat = 1;
  const plus = /^\s*(\+|plus\b|प्लस)/i.test(text);
  for (const raw of text.toLowerCase().split(/[\s,.-]+/).filter(Boolean)) {
    if (raw === "double") {
      repeat = 2;
      continue;
    }
    if (raw === "triple") {
      repeat = 3;
      continue;
    }
    let digits = "";
    if (DIGIT_WORDS[raw]) digits = DIGIT_WORDS[raw];
    else for (const ch of raw) digits += asciiDigit(ch) ?? "";
    if (!digits) continue;
    out += digits[0].repeat(repeat) + digits.slice(1);
    repeat = 1;
  }
  return plus ? `+${out}` : out;
}

/** +919876543210 → "9 8 7 6 5, 4 3 2 1 0" (said digit by digit so it's easy to check). */
export function spokenPhone(phone: string): string {
  const local = phone.startsWith("+91") ? phone.slice(3) : phone.replace(/^\+/, "");
  const spaced = (s: string) => s.split("").join(" ");
  return local.length === 10 ? `${spaced(local.slice(0, 5))}, ${spaced(local.slice(5))}` : spaced(local);
}
