import { getDeviceId } from "../utils/device";
import type {
  AppStatus,
  LangCode,
  Language,
  Locale,
  Message,
  MessageInput,
  MessageResult,
  NavRoute,
  Profile,
  QuickPhrase,
  Ride,
  RideDetail,
  RideSummary,
  SosEvent,
  SosTrigger,
  TrackInfo,
  TranslateResult,
} from "./types";

const BASE = "/api";
const DEFAULT_TIMEOUT_MS = 25_000;

/** The server answered with an error. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The server could not be reached (offline, timeout). */
export class NetworkError extends Error {}

/** No server, and the offline translation models for these languages aren't downloaded. */
export class OfflineModelMissing extends NetworkError {
  constructor(
    /** The Settings pack that would make it work: English ↔ Indian, or between Indian languages. */
    public pack: "english" | "indic",
    public src: LangCode,
    public tgt: LangCode,
  ) {
    super(`Offline translation ${src} → ${tgt} isn't downloaded (${pack} pack)`);
  }
}

/** Fired on window when a request can't reach the server, so the app can switch to offline mode. */
export const API_UNREACHABLE_EVENT = "ridesaathi:api-unreachable";
const reportUnreachable = () => window.dispatchEvent(new Event(API_UNREACHABLE_EVENT));

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const headers = new Headers(init.headers);
  headers.set("X-Device-Id", getDeviceId());
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(BASE + path, { ...init, headers, signal: controller.signal });
  } catch {
    reportUnreachable();
    throw new NetworkError("Can't reach RideSaathi. Check your internet.");
  } finally {
    window.clearTimeout(timer);
  }

  if (!response.ok) {
    // A gateway/proxy answering for a server that is down or asleep.
    if (response.status === 502 || response.status === 503 || response.status === 504) reportUnreachable();
    let code = "http_error";
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.error) ({ code, message } = body.error);
      else if (typeof body?.detail === "string") message = body.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(response.status, code, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  /** Quick reachability check (connectivity switching). */
  health: () => request<{ status: string }>("/health", {}, 4_000),
  status: () => request<AppStatus>("/status"),
  languages: () => request<Language[]>("/languages"),
  locale: (lat: number, lng: number) => request<Locale>(`/locale?lat=${lat}&lng=${lng}`),
  /** `screen`: the language the button labels are in (English screens), if not the passenger's. */
  phrases: (passenger: LangCode, driver: LangCode, screen?: LangCode) =>
    request<QuickPhrase[]>(`/phrases?passenger=${passenger}&driver=${driver}${screen ? `&screen=${screen}` : ""}`),

  translate: (body: {
    text: string;
    source_lang: LangCode;
    target_lang: LangCode;
    context?: "destination" | "conversation" | "phrase";
    speaker?: "passenger" | "driver";
    source_name?: string;
    target_name?: string;
  }) => request<TranslateResult>("/translate", { method: "POST", body: json(body) }),

  stt: (audio: Blob, lang?: LangCode) => {
    const form = new FormData();
    form.append("audio", audio, audio.type.includes("wav") ? "clip.wav" : "clip.webm");
    if (lang) form.append("lang", lang);
    return request<{ text: string; lang: LangCode | null }>("/stt", { method: "POST", body: form }, 40_000);
  },

  getProfile: () => request<Profile>("/profile"),
  saveProfile: (profile: Profile) => request<Profile>("/profile", { method: "PUT", body: json(profile) }),

  createRide: (body: Partial<Ride> & Pick<Ride, "passenger_lang" | "driver_lang">) =>
    request<Ride>("/rides", { method: "POST", body: json(body) }),
  listRides: () => request<Ride[]>("/rides"),
  getRide: (id: string) => request<RideDetail>(`/rides/${id}`),
  postMessage: (rideId: string, body: MessageInput) =>
    request<MessageResult>(`/rides/${rideId}/messages`, { method: "POST", body: json(body) }),
  retranslate: (rideId: string, messageId: string, sourceLang: LangCode) =>
    request<Message>(`/rides/${rideId}/messages/${messageId}/retranslate`, {
      method: "POST",
      body: json({ source_lang: sourceLang }),
    }),
  confirmAmount: (rideId: string, messageId: string, confirmed: boolean) =>
    request<Message>(`/rides/${rideId}/messages/${messageId}/amount`, {
      method: "POST",
      body: json({ confirmed }),
    }),
  endRide: (rideId: string) => request<Ride>(`/rides/${rideId}/end`, { method: "POST" }),
  resumeRide: (rideId: string) => request<Ride>(`/rides/${rideId}/resume`, { method: "POST" }),
  deleteRide: (rideId: string) => request<void>(`/rides/${rideId}`, { method: "DELETE" }),
  deleteAllRides: () => request<void>("/rides", { method: "DELETE" }),
  summary: (rideId: string) => request<RideSummary>(`/rides/${rideId}/summary`),

  raiseSos: (body: { trigger: SosTrigger; ride_id?: string; lat?: number; lng?: number }) =>
    request<SosEvent>("/sos", { method: "POST", body: json(body) }),
  sosLog: () => request<SosEvent[]>("/sos"),
  getSos: (id: string) => request<SosEvent>(`/sos/${id}`),
  updateSosLocation: (id: string, lat: number, lng: number) =>
    request<SosEvent>(`/sos/${id}/location`, { method: "POST", body: json({ lat, lng }) }),
  cancelSos: (id: string) => request<SosEvent>(`/sos/${id}/cancel`, { method: "POST" }),
  track: (token: string) => request<TrackInfo>(`/track/${encodeURIComponent(token)}`, {}, 10_000),

  route: (driver: LangCode, passenger: LangCode) =>
    request<NavRoute>(`/navigation/route?driver=${driver}&passenger=${passenger}`),
};
