import { KEYS, storage } from "./storage";

let cached: string | null = null;

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().replace(/-/g, "");
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

/** Anonymous identifier for this install. Rides and settings are scoped to it. */
export function getDeviceId(): string {
  if (cached) return cached;
  let id = storage.get<string | null>(KEYS.deviceId, null);
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    id = randomId();
    storage.set(KEYS.deviceId, id);
  }
  cached = id;
  return id;
}
