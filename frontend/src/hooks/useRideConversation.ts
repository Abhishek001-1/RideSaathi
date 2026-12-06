import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, NetworkError, api } from "../api/client";
import type { LangCode, Message, MessageInput, MessageResult, QuickPhrase, RideDetail } from "../api/types";
import { usesEnglishScreens } from "../utils/languages";
import { KEYS, storage } from "../utils/storage";

/** Ride state plus actions. Quick phrases keep working offline from a local cache. */
export function useRideConversation(rideId: string) {
  const [ride, setRide] = useState<RideDetail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [phrases, setPhrases] = useState<QuickPhrase[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [ended, setEnded] = useState(false);
  /** The ride ended during this visit (e.g. "Stop here"), so it can be undone. */
  const [endedNow, setEndedNow] = useState(false);
  const localSeq = useRef(100_000);

  useEffect(() => {
    let cancelled = false;
    api
      .getRide(rideId)
      .then(async (r) => {
        if (cancelled) return;
        setRide(r);
        setMessages(r.messages);
        setEnded(r.status === "ended");
        const screen = usesEnglishScreens() ? "en" : undefined;
        const cacheKey = KEYS.phrases(r.passenger_lang, r.driver_lang, screen);
        setPhrases(storage.get<QuickPhrase[]>(cacheKey, []));
        try {
          const fresh = await api.phrases(r.passenger_lang, r.driver_lang, screen);
          if (cancelled) return;
          setPhrases(fresh);
          storage.set(cacheKey, fresh);
        } catch {
          /* keep cached phrases */
        }
      })
      .catch((e) => !cancelled && setLoadError(e instanceof ApiError && e.status === 404 ? "Ride not found." : "Can't load this ride."));
    return () => {
      cancelled = true;
    };
  }, [rideId]);

  const upsert = useCallback((m: Message) => {
    setMessages((list) => {
      const i = list.findIndex((x) => x.id === m.id);
      if (i === -1) return [...list, m];
      const copy = [...list];
      copy[i] = m;
      return copy;
    });
  }, []);

  const send = useCallback(
    async (input: MessageInput): Promise<MessageResult | null> => {
      setSending(true);
      try {
        const result = await api.postMessage(rideId, input);
        if (result.message) upsert(result.message);
        if (result.ride_ended) {
          setEnded(true);
          setEndedNow(true);
        }
        return result;
      } catch (e) {
        if (e instanceof ApiError && e.code === "ride_ended") setEnded(true);
        throw e;
      } finally {
        setSending(false);
      }
    },
    [rideId, upsert],
  );

  /** Quick phrase: server first, local phrasebook copy if offline. */
  const sendPhrase = useCallback(
    async (phrase: QuickPhrase): Promise<{ text: string; lang: LangCode } | null> => {
      if (!ride) return null;
      try {
        const r = await send({ speaker: "passenger", kind: "quick_phrase", phrase_key: phrase.key });
        return r?.speak_text ? { text: r.speak_text, lang: ride.driver_lang } : null;
      } catch (e) {
        if (!(e instanceof NetworkError)) throw e;
        localSeq.current += 1;
        upsert({
          id: `local-${localSeq.current}`,
          seq: localSeq.current,
          speaker: "passenger",
          kind: "quick_phrase",
          phrase_key: phrase.key,
          original_text: phrase.passenger_text,
          source_lang: ride.passenger_lang,
          translation: phrase.text,
          target_lang: ride.driver_lang,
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
        });
        return { text: phrase.text, lang: ride.driver_lang };
      }
    },
    [ride, send, upsert],
  );

  const retranslate = useCallback(
    async (m: Message, lang: LangCode) => upsert(await api.retranslate(rideId, m.id, lang)),
    [rideId, upsert],
  );

  const confirmAmount = useCallback(
    async (m: Message, ok: boolean) => upsert(await api.confirmAmount(rideId, m.id, ok)),
    [rideId, upsert],
  );

  const end = useCallback(async () => {
    await api.endRide(rideId).catch(() => undefined);
    setEnded(true);
  }, [rideId]);

  const resume = useCallback(async () => {
    await api.resumeRide(rideId);
    setEnded(false);
    setEndedNow(false);
  }, [rideId]);

  return {
    ride,
    messages,
    phrases,
    loadError,
    sending,
    ended,
    endedNow,
    send,
    sendPhrase,
    retranslate,
    confirmAmount,
    end,
    resume,
  };
}
