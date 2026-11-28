import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/client";
import type { AppStatus, Profile } from "../api/types";
import { KEYS, storage } from "../utils/storage";

interface Toast {
  id: number;
  text: string;
  tone: "info" | "warn" | "error";
}

interface AppState {
  profile: Profile | null;
  saveProfile: (p: Profile) => Promise<void>;
  status: AppStatus | null;
  /** False when the API could not be reached at startup. */
  apiReachable: boolean;
  toasts: Toast[];
  notify: (text: string, tone?: Toast["tone"]) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  // The local copy makes the app usable offline; the server copy backs up SOS contacts.
  const [profile, setProfile] = useState<Profile | null>(() => storage.get<Profile | null>(KEYS.profile, null));
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [apiReachable, setApiReachable] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  useEffect(() => {
    api
      .status()
      .then((s) => {
        setStatus(s);
        setApiReachable(true);
      })
      .catch(() => setApiReachable(false));
  }, []);

  // Re-sync a locally saved profile to the server (e.g. after the DB was reset).
  useEffect(() => {
    if (profile && apiReachable) api.saveProfile(profile).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReachable]);

  const saveProfile = useCallback(async (p: Profile) => {
    storage.set(KEYS.profile, p);
    setProfile(p);
    try {
      await api.saveProfile(p);
    } catch {
      /* stored locally; synced on next start */
    }
  }, []);

  const value = useMemo(
    () => ({ profile, saveProfile, status, apiReachable, toasts, notify }),
    [profile, saveProfile, status, apiReachable, toasts, notify],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
