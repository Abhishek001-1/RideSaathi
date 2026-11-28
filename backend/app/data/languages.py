"""Supported languages and the cities that pre-select a driver language."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    code: str
    name: str  # English name
    native: str  # Name written in its own script
    speech_locale: str  # BCP-47 tag for browser STT/TTS
    address: str  # Polite local form of address for a driver
    # Unicode block used to recognise the script; None for Latin.
    script_range: tuple[int, int] | None


LANGUAGES: dict[str, Language] = {
    lang.code: lang
    for lang in [
        Language("hi", "Hindi", "हिन्दी", "hi-IN", "bhaiya", (0x0900, 0x097F)),
        Language("en", "English", "English", "en-IN", "", None),
        Language("kn", "Kannada", "ಕನ್ನಡ", "kn-IN", "anna", (0x0C80, 0x0CFF)),
        Language("ta", "Tamil", "தமிழ்", "ta-IN", "anna", (0x0B80, 0x0BFF)),
        Language("te", "Telugu", "తెలుగు", "te-IN", "anna", (0x0C00, 0x0C7F)),
        Language("bn", "Bengali", "বাংলা", "bn-IN", "dada", (0x0980, 0x09FF)),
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
]
