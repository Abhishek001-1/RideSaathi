import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, NetworkError, api } from "../api/client";
import type { LangCode, Message, MessageInput, MessageResult, QuickPhrase, RideDetail } from "../api/types";
import { canTranslateOffline, translateOffline } from "../offline";
import { usesEnglishScreens } from "../utils/languages";
import { KEYS, storage } from "../utils/storage";

/**
 * Ride state plus actions. Without internet, quick phrases come from a local cache and
 * spoken or typed messages are translated on the device (if the offline model is downloaded).
 */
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

  const localMessage = useCallback(
    (fields: Pick<Message, "speaker" | "kind" | "phrase_key" | "original_text" | "source_lang" | "translation" | "target_lang"> &
      Partial<Message>): Message => {
      localSeq.current += 1;
      const message: Message = {
        id: `local-${localSeq.current}`,
        seq: localSeq.current,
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
      upsert(message);
      return message;
    },
    [upsert],
  );

  /** A spoken or typed message translated on the device. Null if that isn't possible. */
  const sendOffline = useCallback(
    async (input: MessageInput): Promise<MessageResult | null> => {
      const text = input.text?.trim();
      if (!ride || !text || (input.kind && input.kind !== "speech")) return null;
      const passenger = input.speaker === "passenger";
      const src = input.lang ?? (passenger ? ride.passenger_lang : ride.driver_lang);
      const tgt = passenger ? ride.driver_lang : ride.passenger_lang;
      if (!(await canTranslateOffline(src, tgt))) return null;
      const r = await translateOffline(text, src, tgt);
      const message = localMessage({
        speaker: input.speaker,
        kind: "speech",
        phrase_key: null,
        original_text: text,
        source_lang: src,
        translation: r.translation,
        target_lang: tgt,
        confidence: r.confidence,
        low_confidence: r.low_confidence,
        provider: r.provider,
        unclear: r.unclear,
        overlapping: Boolean(input.overlapping),
        notice: r.notice,
      });
      return {
        message,
        sos_triggered: false,
        ride_ended: false,
        speak_text: r.unclear ? null : r.translation,
        speak_lang: tgt,
        repeat_prompt: null,
      };
    },
    [localMessage, ride],
  );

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
        if (e instanceof NetworkError) {
          const local = await sendOffline(input);
          if (local) return local;
        }
        throw e;
      } finally {
        setSending(false);
      }
    },
    [rideId, sendOffline, upsert],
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
        localMessage({
          speaker: "passenger",
          kind: "quick_phrase",
          phrase_key: phrase.key,
          original_text: phrase.passenger_text,
          source_lang: ride.passenger_lang,
          translation: phrase.text,
          target_lang: ride.driver_lang,
        });
        return { text: phrase.text, lang: ride.driver_lang };
      }
    },
    [localMessage, ride, send],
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
