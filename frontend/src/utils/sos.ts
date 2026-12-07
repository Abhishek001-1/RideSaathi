import type { SosEvent } from "../api/types";

/** Matches the server: the live-map link ends 12 hours after an alert at the latest. */
const ALERT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Still sharing the location: not marked safe, and recent enough to matter. */
export function isActiveAlert(e: SosEvent): boolean {
  return !e.cancelled_at && Date.now() - new Date(e.created_at).getTime() < ALERT_MAX_AGE_MS;
}
