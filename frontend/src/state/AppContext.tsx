import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { API_UNREACHABLE_EVENT, api } from "../api/client";
import type { AppStatus, Profile } from "../api/types";
import { applyDocumentLanguage, setEnglishScreens } from "../utils/languages";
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

/**
 * Profiles saved before multiple contacts had one contact in `contact_name/phone`.
 * Also keeps those two fields in step with the first contact.
 */
export function upgradeProfile(p: Profile): Profile {
  const contacts = p.contacts ?? (p.contact_phone?.trim() ? [{ name: p.contact_name ?? "", phone: p.contact_phone }] : []);
  const first = contacts[0];
  return {
    ...p,
    passenger_name: p.passenger_name ?? "",
    passenger_phone: p.passenger_phone ?? "",
    contacts,
    contact_name: first?.name ?? "",
    contact_phone: first?.phone ?? "",
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  // The local copy makes the app usable offline; the server copy backs up SOS contacts.
  const [profile, setProfile] = useState<Profile | null>(() => {
    const saved = storage.get<Profile | null>(KEYS.profile, null);
    return saved && upgradeProfile(saved);
  });
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [apiReachable, setApiReachable] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  // Set before children render, so every screen's t() call sees it on this pass.
  setEnglishScreens(profile?.english_screens ?? false);
  useEffect(() => applyDocumentLanguage(profile?.passenger_lang), [profile?.passenger_lang, profile?.english_screens]);

  // A sleeping host (Render's free tier) can take longer to wake than one request waits, and the
  // phone may come back online later: keep checking while the server is out of reach, so the app
  // doesn't stay in offline mode for the whole session.
  useEffect(() => {
    let stop = false;
    let timer = 0;
    const check = () => {
      window.clearTimeout(timer);
      api
        .status()
        .then((s) => {
          if (stop) return;
          setStatus(s);
          setApiReachable(true);
        })
        .catch(() => {
          if (stop) return;
          setApiReachable(false);
          window.clearTimeout(timer);
          timer = window.setTimeout(check, 15_000);
        });
    };
    // Any request that can't reach the server (it went down, or Wi-Fi has no internet, which
    // navigator.onLine doesn't notice) switches to offline mode until a check gets through.
    const onUnreachable = () => {
      if (stop) return;
      setApiReachable(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 15_000);
    };
    check();
    window.addEventListener("online", check);
    window.addEventListener(API_UNREACHABLE_EVENT, onUnreachable);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", check);
      window.removeEventListener(API_UNREACHABLE_EVENT, onUnreachable);
    };
  }, []);

  // Re-sync a locally saved profile to the server (e.g. after the DB was reset).
  useEffect(() => {
    if (profile && apiReachable) api.saveProfile(profile).then(mergeServerFlags).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReachable]);

  /** Keep what only the server knows (which contacts were told) in the local copy. */
  const mergeServerFlags = useCallback((server: Profile) => {
    setProfile((current) => {
      if (!current) return current;
      const next = { ...current, notified_contacts: server.notified_contacts };
      storage.set(KEYS.profile, next);
      return next;
    });
  }, []);

  const saveProfile = useCallback(
    async (p: Profile) => {
      const withContacts = upgradeProfile(p);
      storage.set(KEYS.profile, withContacts);
      setProfile(withContacts);
      try {
        mergeServerFlags(await api.saveProfile(withContacts));
      } catch {
        /* stored locally; synced on next start */
      }
    },
    [mergeServerFlags],
  );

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
