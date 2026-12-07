export type LangCode =
  | "hi"
  | "en"
  | "kn"
  | "ta"
  | "te"
  | "bn"
  | "mr"
  | "gu"
  | "ml"
  | "pa"
  | "or"
  | "ur"
  | "as"
  | "ne"
  | "kok"
  | "mai"
  | "sa"
  | "sd"
  | "ks"
  | "doi"
  | "brx"
  | "mni"
  | "sat"
  | "bho"
  | "raj"
  | "bgc"
  | "hne"
  | "mag"
  | "awa"
  | "bns"
  | "gbm"
  | "kfy"
  | "tcy"
  | "kfa"
  | "kha"
  | "grt"
  | "lus"
  | "trp"
  | "bhb"
  | "gon"
  | "hoc"
  | "unr"
  | "kru"
  | "xx";
export type Speaker = "passenger" | "driver";
export type OutputMode = "voice" | "text";
export type SosTrigger = "safe_word" | "long_press" | "test";

export interface Language {
  code: LangCode;
  name: string;
  native: string;
  speech_locale: string;
  /** First-draft text, not yet checked by a native speaker. */
  beta?: boolean;
  /** AI-only language: the official language used for screens, offline phrases and speech. */
  fallback?: LangCode;
}

export interface AppStatus {
  app: string;
  version: string;
  translation_provider: string;
  llm_enabled: boolean;
  stt_enabled: boolean;
  /** Regional languages (Chhattisgarhi…) are recorded and written down by the server. */
  regional_stt_enabled?: boolean;
  notices: string[];
}

export interface Locale {
  city: string | null;
  driver_lang: LangCode | null;
  distance_km: number | null;
}

export interface QuickPhrase {
  key: string;
  label: string;
  text: string;
  passenger_text: string;
}

export interface Contact {
  name: string;
  phone: string;
}

export interface Profile {
  device_id?: string;
  passenger_lang: LangCode;
  driver_lang: LangCode;
  /** Typed language names, used when the language is "xx" (not listed). */
  passenger_lang_name?: string;
  driver_lang_name?: string;
  output_mode: OutputMode;
  safe_word: string;
  /** The passenger, so contacts know who an alert is about. */
  passenger_name?: string;
  passenger_phone?: string;
  /** Trusted contacts in priority order (at most 3). */
  contacts?: Contact[];
  /** The first contact, kept in step with `contacts` (older versions use only these). */
  contact_name: string;
  contact_phone: string;
  /** From the server: contacts already told they were added (phones). */
  notified_contacts?: string[];
  /** How speech recognition wrote the safe word when the passenger said it aloud. */
  safe_word_variants?: string[];
  /** In Text mode, still speak the passenger's own words to the driver. Default true. */
  speak_to_driver?: boolean;
  /** Screens in English while the passenger still speaks passenger_lang. */
  english_screens?: boolean;
}

export interface TranslateResult {
  translation: string | null;
  source_lang: LangCode;
  target_lang: LangCode;
  detected_lang: LangCode | null;
  confidence: number;
  low_confidence: boolean;
  provider: string;
  unclear: boolean;
  landmarks: string[];
  amounts: number[];
  notice: string | null;
}

export interface Ride {
  id: string;
  passenger_lang: LangCode;
  driver_lang: LangCode;
  passenger_lang_name?: string;
  driver_lang_name?: string;
  output_mode: OutputMode;
  destination_text: string;
  destination_translation: string;
  status: "active" | "ended";
  started_at: string;
  ended_at: string | null;
}

/** A reply the passenger can tap after the driver speaks. */
export interface ReplySuggestion {
  /** Phrasebook key when it comes from the phrasebook (sent as a quick phrase). */
  key: string | null;
  passenger_text: string;
  /** Ready to speak to the driver. */
  driver_text: string;
}

export interface Message {
  id: string;
  seq: number;
  speaker: Speaker;
  kind: "speech" | "quick_phrase" | "destination" | "nav" | "reply";
  phrase_key: string | null;
  original_text: string;
  source_lang: LangCode;
  translation: string | null;
  target_lang: LangCode;
  confidence: number;
  low_confidence: boolean;
  provider: string;
  unclear: boolean;
  overlapping: boolean;
  amounts: number[];
  amount_confirmed: boolean | null;
  notice: string | null;
  suggestions: ReplySuggestion[];
  created_at: string;
}

export interface RideDetail extends Ride {
  messages: Message[];
}

export interface MessageInput {
  speaker: Speaker;
  text?: string;
  lang?: LangCode;
  kind?: Message["kind"];
  phrase_key?: string;
  stt_confidence?: number;
  overlapping?: boolean;
  translation?: string;
  lat?: number;
  lng?: number;
}

export interface MessageResult {
  message: Message | null;
  sos_triggered: boolean;
  /** The alert the safe word raised (older servers leave it out). */
  sos_id?: string | null;
  ride_ended: boolean;
  speak_text: string | null;
  speak_lang: LangCode | null;
  repeat_prompt: string | null;
}

export interface LearnedPhrase {
  key: string;
  passenger_text: string;
  driver_text: string;
}

export interface RideSummary {
  ride: Ride;
  message_count: number;
  /** Still to learn: this ride's lines, then ones needed often, then everyday phrases. */
  learned_phrases: LearnedPhrase[];
  /** Phrases the passenger now says themselves in the driver's language. */
  known_phrases: LearnedPhrase[];
}

/** One message or call to one contact about an alert. */
export interface SosDelivery {
  /** "alert" when raised, "safe" when the passenger marked themselves safe. */
  purpose: "alert" | "safe";
  channel: "sms" | "whatsapp" | "call";
  contact_index: number;
  contact_name: string;
  phone: string;
  attempt: number;
  /** sent | simulated | failed, or for calls Twilio's status (ringing, completed, no-answer…), or confirmed. */
  status: string;
  confirmed: boolean;
  created_at: string;
}

/** What a trusted contact sees on the live-location page. */
export interface TrackInfo {
  status: "active" | "safe" | "expired";
  passenger_name: string;
  passenger_phone: string;
  is_test: boolean;
  started_at: string;
  /** Only while active. */
  lat: number | null;
  lng: number | null;
  updated_at: string | null;
  destination: string;
}

export interface SosEvent {
  deliveries?: SosDelivery[];
  /** Public live-location page, e.g. "/track/abc…" ("" for old alerts). */
  track_path?: string;
  id: string;
  ride_id: string | null;
  trigger: SosTrigger;
  lat: number | null;
  lng: number | null;
  share_url: string;
  contact_name: string;
  contact_phone: string;
  /**
   * The whole alert: no_contact · sending · simulated · sent · delivered · confirmed · failed
   * ("failed": nothing reached anyone, the passenger must get help another way).
   */
  delivery: string;
  created_at: string;
  location_updated_at: string | null;
  cancelled_at: string | null;
}

export interface RouteStep {
  maneuver: string;
  road: string;
  distance_m: number;
  driver_text: string;
  passenger_text: string;
}

export interface NavRoute {
  id: string;
  origin: string;
  destination: string;
  total_distance_m: number;
  steps: RouteStep[];
  announce_ahead_m: number;
}
