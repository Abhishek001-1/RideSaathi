import { useEffect } from "react";

interface Sentinel {
  release(): Promise<void>;
}
type WakeLockNav = Navigator & { wakeLock?: { request(type: "screen"): Promise<Sentinel> } };

/** Keeps the screen on while `active` (Driver Card, live ride). Silently does nothing where unsupported. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const wl = (navigator as WakeLockNav).wakeLock;
    if (!active || !wl) return;
    let sentinel: Sentinel | null = null;
    let cancelled = false;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      wl.request("screen")
        .then((s) => {
          if (cancelled) void s.release();
          else sentinel = s;
        })
        .catch(() => undefined);
    };
    acquire();
    // The browser drops the lock when the tab is hidden; take it again on return.
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void sentinel?.release().catch(() => undefined);
    };
  }, [active]);
}
