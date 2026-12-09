import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, NetworkError, OfflineModelMissing, api } from "../api/client";
import type { LangCode, Message, MessageInput, MessageResult, QuickPhrase, RideDetail } from "../api/types";
import { canTranslateOffline, translateOffline } from "../offline";
import { floresTag } from "../offline/languages";
import { LOCAL_SEQ_START, isLocalRide, loadLocalRide, makeLocalMessage, saveLocalRide } from "../offline/localRides";
import { usesEnglishScreens } from "../utils/languages";
import { KEYS, storage } from "../utils/storage";

/**
 * Ride state plus actions. Without internet, quick phrases come from a local cache and
 * spoken or typed messages are translated on the device (if the offline model is downloaded).
 * A local ride (started with no server) lives only on this phone and never calls the server.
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
  const localSeq = useRef(LOCAL_SEQ_START);
  const local = isLocalRide(rideId);

  useEffect(() => {
    let cancelled = false;
    if (local) {
      const r = loadLocalRide(rideId);
      if (!r) {
        setLoadError("Ride not found.");
        return;
      }
      setRide(r);
      setMessages(r.messages);
      setEnded(r.status === "ended");
      localSeq.current = Math.max(LOCAL_SEQ_START, ...r.messages.map((m) => m.seq));
      setPhrases(storage.get<QuickPhrase[]>(KEYS.phrases(r.passenger_lang, r.driver_lang, usesEnglishScreens() ? "en" : undefined), []));
      return;
    }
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
  }, [rideId, local]);

  // A local ride is saved on every change, so it survives a reload or the app being closed.
  useEffect(() => {
    if (!local || !ride || ride.id !== rideId) return;
    saveLocalRide({
      ...ride,
      messages,
      status: ended ? "ended" : "active",
      ended_at: ended ? (ride.ended_at ?? new Date().toISOString()) : null,
    });
  }, [local, ride, rideId, messages, ended]);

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
      const message = makeLocalMessage(localSeq.current, fields);
      upsert(message);
      return message;
    },
    [upsert],
  );

  /**
   * A spoken or typed message translated on the device. Null when it isn't a message the device
   * translates (quick phrases); throws OfflineModelMissing when the models aren't downloaded.
   */
  const sendOffline = useCallback(
    async (input: MessageInput): Promise<MessageResult | null> => {
      const text = input.text?.trim();
      if (!ride || !text || (input.kind && input.kind !== "speech")) return null;
      const passenger = input.speaker === "passenger";
      const src = input.lang ?? (passenger ? ride.passenger_lang : ride.driver_lang);
      const tgt = passenger ? ride.driver_lang : ride.passenger_lang;
      if (!(await canTranslateOffline(src, tgt))) {
        const english = floresTag(src) === "eng_Latn" || floresTag(tgt) === "eng_Latn";
        throw new OfflineModelMissing(english ? "english" : "indic", src, tgt);
      }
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
        if (local) {
          // Treated like a lost connection: the callers' offline fallbacks take over.
          const offline = await sendOffline(input);
          if (offline) return offline;
          throw new NetworkError("This ride is on this phone only.");
        }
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
    [local, rideId, sendOffline, upsert],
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
    async (m: Message, lang: LangCode) => {
      if (!local) return upsert(await api.retranslate(rideId, m.id, lang));
      const r = await translateOffline(m.original_text, m.source_lang, lang);
      upsert({ ...m, translation: r.translation, target_lang: lang, confidence: r.confidence, low_confidence: r.low_confidence, notice: r.notice });
    },
    [local, rideId, upsert],
  );

  const confirmAmount = useCallback(
    async (m: Message, ok: boolean) => upsert(local ? { ...m, amount_confirmed: ok } : await api.confirmAmount(rideId, m.id, ok)),
    [local, rideId, upsert],
  );

  const end = useCallback(async () => {
    if (!local) await api.endRide(rideId).catch(() => undefined);
    setEnded(true);
  }, [local, rideId]);

  const resume = useCallback(async () => {
    if (!local) await api.resumeRide(rideId);
    setEnded(false);
    setEndedNow(false);
  }, [local, rideId]);

  return {
    local,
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
