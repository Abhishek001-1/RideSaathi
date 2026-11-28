import { useEffect, useRef, useState } from "react";

export interface Position {
  lat: number;
  lng: number;
}

/** One-off position lookup. */
export function getPosition(timeoutMs = 8000): Promise<Position | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

/** Keeps the latest position during a ride, used only if an SOS is raised. */
export function useWatchPosition(enabled: boolean) {
  const ref = useRef<Position | null>(null);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!enabled || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        ref.current = { lat: p.coords.latitude, lng: p.coords.longitude };
        setAvailable(true);
      },
      () => setAvailable(false),
      { enableHighAccuracy: true, maximumAge: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  return { positionRef: ref, available };
}
