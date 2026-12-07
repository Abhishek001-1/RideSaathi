/** localStorage wrapper that never throws (private mode, blocked storage). */
export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable: settings live for this session only */
    }
  },
  remove(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

export const KEYS = {
  deviceId: "rs.deviceId",
  profile: "rs.profile",
  phrases: (p: string, d: string, s = "") => `rs.phrases.${p}.${d}${s ? `.${s}` : ""}`,
  /** The owner's voiceprint. Kept on this device only; never sent to the server. */
  voiceprint: "rs.voiceprint",
  /** Which voice the app speaks with (female, male or one picked by hand). */
  voice: "rs.voice",
} as const;

// Older versions saved the last destination card here; the feature is gone, so
// don't leave the passenger's last destination lying on the phone.
storage.remove("rs.lastDriverCard");
