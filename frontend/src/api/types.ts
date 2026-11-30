export type LangCode = "hi" | "en" | "kn" | "ta" | "te" | "bn";
export type Speaker = "passenger" | "driver";
export type OutputMode = "voice" | "text";
export type SosTrigger = "safe_word" | "long_press" | "test";

export interface Language {
  code: LangCode;
  name: string;
  native: string;
  speech_locale: string;
}

export interface AppStatus {
  app: string;
  version: string;
  translation_provider: string;
  llm_enabled: boolean;
  stt_enabled: boolean;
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

export interface Profile {
  device_id?: string;
  passenger_lang: LangCode;
  driver_lang: LangCode;
  output_mode: OutputMode;
  safe_word: string;
  contact_name: string;
  contact_phone: string;
  /** How speech recognition wrote the safe word when the passenger said it aloud. */
  safe_word_variants?: string[];
  /** In Text mode, still speak the passenger's own words to the driver. Default true. */
  speak_to_driver?: boolean;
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
  output_mode: OutputMode;
  destination_text: string;
  destination_translation: string;
  status: "active" | "ended";
  is_demo: boolean;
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
  learned_phrases: LearnedPhrase[];
}

export interface SosEvent {
  id: string;
  ride_id: string | null;
  trigger: SosTrigger;
  lat: number | null;
  lng: number | null;
  share_url: string;
  contact_name: string;
  contact_phone: string;
  delivery: string;
  created_at: string;
  location_updated_at: string | null;
  cancelled_at: string | null;
}

export interface DemoLine {
  /** Both people spoke at once (the clearer voice is kept). */
  overlapping?: boolean;
  speaker: Speaker;
  lang: LangCode;
  text?: string;
  translation?: string;
  kind: "destination" | "speech" | "unclear" | "quick_phrase";
  phrase_key?: string;
  amount?: number;
  pause_ms?: number;
}

export interface DemoScript {
  city: string;
  passenger_lang: LangCode;
  driver_lang: LangCode;
  destination: string;
  lines: DemoLine[];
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
