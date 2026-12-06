"""Supported languages and the cities that pre-select a driver language."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    code: str
    name: str  # English name
    native: str  # Name written in its own script
    speech_locale: str  # BCP-47 tag for browser STT/TTS
    address: str  # Polite local form of address for a driver
    # Unicode block used to recognise the script; None for Latin. Several languages
    # share a script (Devanagari, Bengali, Perso-Arabic): text_analysis tells them apart.
    script_range: tuple[int, int] | None
    # Text not yet checked by a native speaker and less sure than the rest.
    beta: bool = False
    # Set for languages only the AI translates: the official language used for screens,
    # offline phrases and speech recognition.
    fallback: str | None = None


# Code of the "my language isn't listed" choice; the name is typed by the passenger.
OTHER = "xx"


LANGUAGES: dict[str, Language] = {
    lang.code: lang
    for lang in [
        Language("hi", "Hindi", "हिन्दी", "hi-IN", "bhaiya", (0x0900, 0x097F)),
        Language("en", "English", "English", "en-IN", "", None),
        Language("kn", "Kannada", "ಕನ್ನಡ", "kn-IN", "anna", (0x0C80, 0x0CFF)),
        Language("ta", "Tamil", "தமிழ்", "ta-IN", "anna", (0x0B80, 0x0BFF)),
        Language("te", "Telugu", "తెలుగు", "te-IN", "anna", (0x0C00, 0x0C7F)),
        Language("bn", "Bengali", "বাংলা", "bn-IN", "dada", (0x0980, 0x09FF)),
        Language("mr", "Marathi", "मराठी", "mr-IN", "dada", (0x0900, 0x097F)),
        Language("gu", "Gujarati", "ગુજરાતી", "gu-IN", "bhai", (0x0A80, 0x0AFF)),
        Language("ml", "Malayalam", "മലയാളം", "ml-IN", "chetta", (0x0D00, 0x0D7F)),
        Language("pa", "Punjabi", "ਪੰਜਾਬੀ", "pa-IN", "paaji", (0x0A00, 0x0A7F)),
        Language("or", "Odia", "ଓଡ଼ିଆ", "or-IN", "bhai", (0x0B00, 0x0B7F)),
        Language("ur", "Urdu", "اردو", "ur-IN", "bhai", (0x0600, 0x06FF)),
        Language("as", "Assamese", "অসমীয়া", "as-IN", "dada", (0x0980, 0x09FF)),
        Language("ne", "Nepali", "नेपाली", "ne-NP", "dai", (0x0900, 0x097F)),
        Language("kok", "Konkani", "कोंकणी", "kok-IN", "bhava", (0x0900, 0x097F)),
        Language("mai", "Maithili", "मैथिली", "mai-IN", "bhaiya", (0x0900, 0x097F)),
        Language("sa", "Sanskrit", "संस्कृतम्", "sa-IN", "bhratah", (0x0900, 0x097F)),
        Language("sd", "Sindhi", "سنڌي", "sd-IN", "ada", (0x0600, 0x06FF)),
        Language("ks", "Kashmiri", "کٲشُر", "ks-IN", "bhai", (0x0600, 0x06FF), beta=True),
        Language("doi", "Dogri", "डोगरी", "doi-IN", "bhai ji", (0x0900, 0x097F), beta=True),
        Language("brx", "Bodo", "बड़ो", "brx-IN", "ada", (0x0900, 0x097F), beta=True),
        Language("mni", "Manipuri", "ꯃꯩꯇꯩꯂꯣꯟ", "mni-IN", "ibungo", (0xABC0, 0xABFF), beta=True),
        Language("sat", "Santali", "ᱥᱟᱱᱛᱟᱲᱤ", "sat-IN", "dada", (0x1C50, 0x1C7F), beta=True),
        # Regional languages: translated by the AI only. Screens, offline phrases and speech
        # recognition use the closest official language (`fallback`).
        Language("bho", "Bhojpuri", "भोजपुरी", "hi-IN", "bhaiya", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("raj", "Rajasthani", "राजस्थानी", "hi-IN", "bhai sa", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("bgc", "Haryanvi", "हरियाणवी", "hi-IN", "bhai", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("hne", "Chhattisgarhi", "छत्तीसगढ़ी", "hi-IN", "bhaiya", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("mag", "Magahi", "मगही", "hi-IN", "bhaiya", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("awa", "Awadhi", "अवधी", "hi-IN", "bhaiya", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("bns", "Bundeli", "बुंदेली", "hi-IN", "bhaiya", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("gbm", "Garhwali", "गढ़वाली", "hi-IN", "bhaiji", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("kfy", "Kumaoni", "कुमाऊँनी", "hi-IN", "dajyu", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("tcy", "Tulu", "ತುಳು", "kn-IN", "anna", (0x0C80, 0x0CFF), beta=True, fallback="kn"),
        Language("kfa", "Kodava", "ಕೊಡವ", "kn-IN", "anna", (0x0C80, 0x0CFF), beta=True, fallback="kn"),
        Language("kha", "Khasi", "Khasi", "en-IN", "bah", None, beta=True, fallback="en"),
        Language("grt", "Garo", "A·chik", "en-IN", "", None, beta=True, fallback="en"),
        Language("lus", "Mizo", "Mizo ṭawng", "en-IN", "pu", None, beta=True, fallback="en"),
        Language("trp", "Kokborok", "Kokborok", "bn-IN", "", None, beta=True, fallback="bn"),
        Language("bhb", "Bhili", "भीली", "hi-IN", "bhai", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("gon", "Gondi", "गोंडी", "hi-IN", "dada", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("hoc", "Ho", "हो", "hi-IN", "dada", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("unr", "Mundari", "मुंडारी", "hi-IN", "dada", (0x0900, 0x097F), beta=True, fallback="hi"),
        Language("kru", "Kurukh", "कुड़ुख़", "hi-IN", "dada", (0x0900, 0x097F), beta=True, fallback="hi"),
        # "Not listed": the passenger types the language's name; the AI translates into it.
        Language(OTHER, "Not listed", "Other", "en-IN", "", None, beta=True, fallback="en"),
    ]
}

LANGUAGE_CODES = tuple(LANGUAGES.keys())


@dataclass(frozen=True)
class City:
    name: str
    lat: float
    lng: float
    language: str


# Major cities with their predominant street language. The nearest city to the
# passenger's GPS position pre-selects the driver language (passenger can change it).
CITIES: list[City] = [
    City("Bengaluru", 12.9716, 77.5946, "kn"),
    City("Mysuru", 12.2958, 76.6394, "kn"),
    City("Mangaluru", 12.9141, 74.8560, "kn"),
    City("Chennai", 13.0827, 80.2707, "ta"),
    City("Coimbatore", 11.0168, 76.9558, "ta"),
    City("Madurai", 9.9252, 78.1198, "ta"),
    City("Hyderabad", 17.3850, 78.4867, "te"),
    City("Visakhapatnam", 17.6868, 83.2185, "te"),
    City("Vijayawada", 16.5062, 80.6480, "te"),
    City("Kolkata", 22.5726, 88.3639, "bn"),
    City("Siliguri", 26.7271, 88.3953, "bn"),
    City("Delhi", 28.6139, 77.2090, "hi"),
    City("Noida", 28.5355, 77.3910, "hi"),
    City("Gurugram", 28.4595, 77.0266, "hi"),
    City("Jaipur", 26.9124, 75.7873, "hi"),
    City("Lucknow", 26.8467, 80.9462, "hi"),
    City("Patna", 25.5941, 85.1376, "hi"),
    City("Bhopal", 23.2599, 77.4126, "hi"),
    City("Mumbai", 19.0760, 72.8777, "mr"),
    City("Pune", 18.5204, 73.8567, "mr"),
    City("Nagpur", 21.1458, 79.0882, "mr"),
    City("Nashik", 19.9975, 73.7898, "mr"),
    City("Ahmedabad", 23.0225, 72.5714, "gu"),
    City("Surat", 21.1702, 72.8311, "gu"),
    City("Vadodara", 22.3072, 73.1812, "gu"),
    City("Rajkot", 22.3039, 70.8022, "gu"),
    City("Kochi", 9.9312, 76.2673, "ml"),
    City("Thiruvananthapuram", 8.5241, 76.9366, "ml"),
    City("Kozhikode", 11.2588, 75.7804, "ml"),
    City("Amritsar", 31.6340, 74.8723, "pa"),
    City("Ludhiana", 30.9010, 75.8573, "pa"),
    City("Jalandhar", 31.3260, 75.5762, "pa"),
    City("Chandigarh", 30.7333, 76.7794, "pa"),
    City("Bhubaneswar", 20.2961, 85.8245, "or"),
    City("Cuttack", 20.4625, 85.8830, "or"),
    City("Guwahati", 26.1445, 91.7362, "as"),
    City("Dibrugarh", 27.4728, 94.9120, "as"),
    City("Gangtok", 27.3389, 88.6065, "ne"),
    City("Darjeeling", 27.0410, 88.2663, "ne"),
    City("Panaji", 15.4909, 73.8278, "kok"),
    City("Margao", 15.2832, 73.9862, "kok"),
    City("Darbhanga", 26.1542, 85.8918, "mai"),
    City("Srinagar", 34.0837, 74.7973, "ks"),
    City("Jammu", 32.7266, 74.8570, "doi"),
    City("Kokrajhar", 26.4014, 90.2716, "brx"),
    City("Imphal", 24.8170, 93.9368, "mni"),
    City("Dumka", 24.2676, 87.2497, "sat"),
    City("Shillong", 25.5788, 91.8933, "kha"),
    City("Tura", 25.5138, 90.2036, "grt"),
    City("Aizawl", 23.7271, 92.7176, "lus"),
    City("Agartala", 23.8315, 91.2868, "bn"),
    # Urdu, Sanskrit, Sindhi and the other regional languages have no city here: they are
    # picked by hand (where an official language is also spoken, it is the safer default).
]
