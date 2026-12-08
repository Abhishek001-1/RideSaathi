import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useOnline } from "./useOnline";

const CHECK_MS = 15_000;

/**
 * True when the RideSaathi server can actually be reached. `navigator.onLine` alone says yes on
 * Wi-Fi with no internet or a dead mobile connection, so while `watch` is on the server is also
 * pinged every 15 s (and at once when the phone reports it is back online).
 */
export function useConnectivity(watch = true): boolean {
  const online = useOnline();
  const [reachable, setReachable] = useState(true);

  useEffect(() => {
    if (!watch || !online) return;
    let stop = false;
    const check = () =>
      api.health().then(
        () => !stop && setReachable(true),
        () => !stop && setReachable(false),
      );
    void check();
    const timer = window.setInterval(check, CHECK_MS);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [watch, online]);

  return online && reachable;
}
