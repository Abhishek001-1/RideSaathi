import type { Message, Ride, RideDetail } from "../api/types";
import { storage } from "../utils/storage";

/**
 * Rides started with no server: kept on this phone only (localStorage) and never sent anywhere.
 * Their id says so (`local-ride-…`), and every screen that would call the server for a ride checks
 * isLocalRide() first. Ended local rides are removed when the next one starts, so a past
 * destination isn't left lying on the phone.
 */
const ID_PREFIX = "local-ride-";
const KEY_PREFIX = "rs.localRide.";

export const isLocalRide = (id: string) => id.startsWith(ID_PREFIX);

export const loadLocalRide = (id: string) => storage.get<RideDetail | null>(KEY_PREFIX + id, null);

export const saveLocalRide = (ride: RideDetail) => storage.set(KEY_PREFIX + ride.id, ride);

/** Ids of local messages start well above the server's, so they never clash. */
export const LOCAL_SEQ_START = 100_000;

export function makeLocalMessage(
  seq: number,
  fields: Pick<Message, "speaker" | "kind" | "phrase_key" | "original_text" | "source_lang" | "translation" | "target_lang"> &
    Partial<Message>,
): Message {
  return {
    id: `local-${seq}`,
    seq,
    confidence: 1,
    low_confidence: false,
    provider: "offline-cache",
    unclear: false,
    overlapping: false,
    amounts: [],
    amount_confirmed: null,
    notice: "Offline",
    suggestions: [],
    created_at: new Date().toISOString(),
    ...fields,
  };
}

function pruneEndedRides() {
  try {
    const stale: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(KEY_PREFIX) && storage.get<RideDetail | null>(key, null)?.status !== "active") stale.push(key);
    }
    stale.forEach((key) => storage.remove(key));
  } catch {
    /* storage unavailable */
  }
}

export function createLocalRide(
  fields: Pick<Ride, "passenger_lang" | "driver_lang" | "output_mode"> & Partial<Ride>,
  messages: Message[] = [],
): RideDetail {
  pruneEndedRides();
  const ride: RideDetail = {
    id: ID_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    destination_text: "",
    destination_translation: "",
    status: "active",
    started_at: new Date().toISOString(),
    ended_at: null,
    ...fields,
    messages,
  };
  saveLocalRide(ride);
  return ride;
}
