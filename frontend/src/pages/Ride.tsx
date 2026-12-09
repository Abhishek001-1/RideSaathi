import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, NetworkError, OfflineModelMissing, api } from "../api/client";
import type { LangCode, Message, OutputMode, QuickPhrase, ReplySuggestion, RouteStep, Speaker } from "../api/types";
import { ChatBubble } from "../components/ChatBubble";
import { DriverCard } from "../components/DriverCard";
import { Icon } from "../components/Icon";
import { MicButton } from "../components/MicButton";
import { NavPanel } from "../components/NavPanel";
import { Notice } from "../components/Notice";
import { OutputToggle } from "../components/OutputToggle";
import { QuickPhrases } from "../components/QuickPhrases";
import { SafeWordPeek } from "../components/SafeWordPeek";
import { SafetyShield, type SosState } from "../components/SafetyShield";
import { Sheet } from "../components/Sheet";
import { useAudioRecorder } from "../hooks/useAudioRecorder";
import { useClipListener } from "../hooks/useClipListener";
import { useConnectivity } from "../hooks/useConnectivity";
import { useOfflineStt } from "../hooks/useOfflineStt";
import { preloadTranslation, warmTranslator } from "../offline";
import { offlineText } from "../components/OfflineSpeech";
import { useWatchPosition } from "../hooks/useGeolocation";
import { useRideConversation } from "../hooks/useRideConversation";
import { speechRecognitionSupported, useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useWakeLock } from "../hooks/useWakeLock";
import { useVoiceMonitor } from "../hooks/useVoiceMonitor";
import { addOther, classify, MIN_SPEECH_FRAMES, type OtherVoice } from "../audio/voiceprint";
import { loadVoiceProfile } from "../components/VoiceEnroll";
import { earphonesLikely, whatsappNumber } from "../utils/audioRoute";
import { useApp } from "../state/AppContext";
import { containsAnySafeWord, isRegional, localeOf, nativeName, t, textInLanguage, type UIKey } from "../utils/languages";
import { isActiveAlert } from "../utils/sos";

type SosTriggerKind = "safe_word" | "long_press";

/** Why the passenger must get help another way. */
type HelpReason = "no_contact" | "failed" | "not_sent";
const HELP_TEXT: Record<HelpReason, { title: UIKey; body: UIKey }> = {
  no_contact: { title: "helpNoContactTitle", body: "helpNoContact" },
  failed: { title: "helpFailedTitle", body: "helpFailed" },
  not_sent: { title: "helpNotSentTitle", body: "helpNotSent" },
};
const other = (s: Speaker): Speaker => (s === "passenger" ? "driver" : "passenger");
/** Vibration the passenger can feel but the driver won't notice. */
const buzz = (pattern: number | number[]) => navigator.vibrate?.(pattern);

export function Ride() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { profile, status, notify } = useApp();
  const conv = useRideConversation(id);
  const tts = useSpeechSynthesis();
  const recorder = useAudioRecorder();
  const { positionRef } = useWatchPosition(!conv.ended);
  useWakeLock(!conv.ended);

  const [mode, setMode] = useState<OutputMode>(profile?.output_mode ?? "text");
  const [turn, setTurn] = useState<Speaker>("passenger");
  // Hands-free by default: the mic is on as soon as the ride opens and stays on.
  // It pauses itself while the app speaks; the mic button pauses/resumes it.
  const [micOn, setMicOn] = useState(true);
  const [sos, setSos] = useState<SosState>("none");
  const [endSheet, setEndSheet] = useState(false);
  const [sosSheet, setSosSheet] = useState(false);
  /** The alert being kept live (its location is refreshed every 10 s). */
  const [sosEventId, setSosEventId] = useState<string | null>(null);
  /** Its public live-map page, for the message the passenger can send themselves. */
  const [sosTrackPath, setSosTrackPath] = useState("");
  /** Nothing reached anyone: show the "Call 112" sheet. */
  const [helpReason, setHelpReason] = useState<HelpReason | null>(null);
  const [driverCard, setDriverCard] = useState<{ text: string; subtitle: string } | null>(null);
  const lastSosTrigger = useRef<SosTriggerKind>("long_press");
  const warnedVoice = useRef<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);

  const ride = conv.ride;
  const passengerLang: LangCode = ride?.passenger_lang ?? profile?.passenger_lang ?? "en";
  const driverLang: LangCode = ride?.driver_lang ?? profile?.driver_lang ?? "en";
  const turnLang = turn === "passenger" ? passengerLang : driverLang;
  const safeWord = profile?.safe_word ?? "";
  const safeVariants = profile?.safe_word_variants ?? [];
  const speakToDriver = profile?.speak_to_driver ?? false;
  const ui = (key: Parameters<typeof t>[0], vars?: Record<string, string>) => t(key, passengerLang, vars);

  // --- Output ------------------------------------------------------------------

  /**
   * Voice mode speaks everything. Text mode speaks nothing automatically (translations
   * stay on screen), unless the passenger turned on "speak my words to the driver".
   * `force` is for quick phrases, replies, turn-by-turn and the ▶ button.
   */
  const speakOut = useCallback(
    (text: string, lang: LangCode, force = false) =>
      new Promise<void>((resolve) => {
        const toDriver = lang === driverLang && lang !== passengerLang;
        if (!force && mode !== "voice" && !(toDriver && speakToDriver)) return resolve();
        const { hasVoice } = tts.speak(text, localeOf(lang), { onEnd: resolve });
        if (!hasVoice && !warnedVoice.current.has(lang)) {
          warnedVoice.current.add(lang);
          notify(t("noVoiceToast", passengerLang, { lang: nativeName(lang) }), "warn");
        }
      }),
    [driverLang, mode, notify, passengerLang, speakToDriver, tts],
  );

  // --- Safety ------------------------------------------------------------------

  const triggerSos = useCallback(
    async (trigger: SosTriggerKind) => {
      lastSosTrigger.current = trigger;
      setSos("sending");
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const pos = positionRef.current;
        try {
          const event = await api.raiseSos({ trigger, ride_id: id, lat: pos?.lat, lng: pos?.lng });
          setSosEventId(event.id);
          setSosTrackPath(event.track_path ?? "");
          setSos("sent"); // Only a small green dot. Nothing the driver would notice.
          buzz([30, 80, 30]);
          // A quiet spoken confirmation, only when earphones seem connected (never on the speaker).
          void earphonesLikely().then((yes) => {
            if (yes) tts.speak(t("sosSent", passengerLang), localeOf(passengerLang), { volume: 0.35 });
          });
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }
      }
      setSos("failed");
      setHelpReason("not_sent");
      buzz([400, 150, 400]);
    },
    [id, passengerLang, positionRef, tts],
  );

  // Follow the alert for a couple of minutes: if no message or call gets through (or there is
  // no contact), tell the passenger at once so they can call 112 instead.
  useEffect(() => {
    if (!sosEventId) return;
    let stop = false;
    let timer = 0;
    const started = Date.now();
    const check = async () => {
      try {
        const e = await api.getSos(sosEventId);
        if (stop || e.cancelled_at) return;
        if (e.delivery === "failed" || e.delivery === "no_contact") {
          setHelpReason(e.delivery);
          buzz([400, 150, 400, 150, 400]);
          return;
        }
        if (["delivered", "confirmed", "simulated"].includes(e.delivery)) return; // Reached someone (or simulated: no keys).
      } catch {
        /* try again */
      }
      if (!stop && Date.now() - started < 150_000) timer = window.setTimeout(check, 3000);
    };
    void check();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [sosEventId]);

  // After a reload, pick up an alert this ride raised that is still active, so it stays live
  // and "I'm safe" is still there.
  useEffect(() => {
    api
      .sosLog()
      .then((log) => {
        const open = log.find((e) => e.ride_id === id && isActiveAlert(e));
        if (!open) return;
        setSosEventId(open.id);
        setSosTrackPath(open.track_path ?? "");
        setSos((s) => (s === "none" ? "sent" : s));
      })
      .catch(() => undefined);
  }, [id]);

  // Live location: while an alert is active and the ride continues, refresh the shared position.
  useEffect(() => {
    if (sos !== "sent" || !sosEventId || conv.ended) return;
    const timer = window.setInterval(() => {
      const pos = positionRef.current;
      if (!pos) return;
      api.updateSosLocation(sosEventId, pos.lat, pos.lng).catch((e) => {
        if (e instanceof ApiError && e.status === 409) setSosEventId(null); // cancelled elsewhere
      });
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [sos, sosEventId, conv.ended, positionRef]);

  const cancelSos = async () => {
    setSosSheet(false);
    try {
      // Without a known id (e.g. its lookup failed), cancel every open alert this ride raised, so
      // the contacts really do stop being called; never just say "cancelled".
      const ids = sosEventId
        ? [sosEventId]
        : (await api.sosLog()).filter((e) => e.ride_id === id && isActiveAlert(e)).map((e) => e.id);
      await Promise.all(ids.map((sid) => api.cancelSos(sid)));
      setSos("none");
      setSosEventId(null);
      setSosTrackPath("");
      setHelpReason(null);
      notify(ui("alertCancelled"));
    } catch {
      notify(ui("couldntSend"), "error");
    }
  };

  // --- Input -------------------------------------------------------------------

  const handleText = useCallback(
    async (text: string, opts: { lang?: LangCode; confidence?: number; speaker?: Speaker }) => {
      const speaker = opts.speaker ?? turn;
      // Checked whoever's turn it is: in an emergency the passenger may speak while
      // the app is listening for the driver.
      if (containsAnySafeWord(text, safeWord, safeVariants)) {
        void triggerSos("safe_word");
        return;
      }
      const pos = positionRef.current;
      try {
        const result = await conv.send({
          speaker,
          text,
          lang: opts.lang,
          stt_confidence: opts.confidence || undefined,
          lat: pos?.lat,
          lng: pos?.lng,
        });
        if (!result) return;
        if (result.sos_triggered) {
          setSos("sent");
          // The server raised it; pick up its id so the location stays live and "I'm safe" can cancel it.
          const sosId = result.sos_id;
          api
            .sosLog()
            .then((log) => {
              const event = log.find((e) => (sosId ? e.id === sosId : e.ride_id === id && isActiveAlert(e)));
              if (!event) return;
              setSosEventId(event.id);
              setSosTrackPath(event.track_path ?? "");
            })
            .catch(() => {
              if (sosId) setSosEventId(sosId);
            });
          buzz([30, 80, 30]);
          return;
        }
        const m = result.message;
        if (m && !m.unclear) setTurn(other(m.speaker));
        if (result.speak_text && result.speak_lang && m) {
          await speakOut(result.speak_text, result.speak_lang);
        }
      } catch (e) {
        // Say what actually went wrong: "no internet" alone hides a missing download or a crash.
        const why =
          e instanceof ApiError
            ? e.message
            : e instanceof OfflineModelMissing
              ? offlineText(passengerLang, "translateNotDownloaded", {
                  from: nativeName(e.src),
                  to: nativeName(e.tgt),
                  pack: t(e.pack === "english" ? "offlinePackEnglish" : "offlinePackIndic", passengerLang),
                })
              : e instanceof NetworkError
                ? t("noConnection", passengerLang)
                : offlineText(passengerLang, "translateFailed", { why: (e as Error)?.message ?? String(e) });
        notify(why, "error");
      }
    },
    [conv, id, notify, passengerLang, positionRef, safeVariants, safeWord, speakOut, triggerSos, turn],
  );

  // --- Voice: noise-suppressed mic, "is this speech?", and "whose voice is it?" ---
  // The voiceprint lives on this phone only. Its owner is always the passenger.
  const voiceProfile = useMemo(() => loadVoiceProfile(), []);
  const [voiceOff, setVoiceOff] = useState(false);
  const sttSupported = speechRecognitionSupported();
  // Regional languages (Chhattisgarhi…): no browser recognises them, so on that speaker's turn
  // the app records each sentence and the server (Gemini) writes it down in that language.
  // No internet: speech is written down on this phone instead (IndicConformer), sentence by
  // sentence, in every language the model knows. The model loads as soon as the connection drops.
  const online = useConnectivity(!conv.ended);
  const offlineStt = useOfflineStt(!online && !conv.ended, !conv.ended, [passengerLang, driverLang]);
  // Same for translation: its runtime starts now, while online, so it can start offline later.
  useEffect(() => (conv.ended ? undefined : warmTranslator()), [conv.ended]);
  // Offline now: load both directions' translation models before the first sentence needs them.
  useEffect(() => {
    if (!online && !conv.ended) void preloadTranslation(passengerLang, driverLang).catch(() => undefined);
  }, [online, conv.ended, passengerLang, driverLang]);
  const offlineLang = online ? null : offlineStt.langFor(turnLang);
  const regionalTurn = online && isRegional(turnLang) && Boolean(status?.regional_stt_enabled);
  // The mic pauses while the app is speaking so it doesn't hear itself.
  /** This turn is heard sentence by sentence as WAV clips (server or on-device), not by the browser. */
  const clipTurn = regionalTurn || offlineLang !== null;
  const shouldListen = micOn && !tts.speaking && !conv.ended && sttSupported && !endSheet && !clipTurn;
  // Chrome on Android can't hand its microphone to speech recognition, so there the
  // analysis runs only for passengers who set up voice ID (and is watched for conflicts).
  const isAndroid = /Android/i.test(navigator.userAgent);
  const voice = useVoiceMonitor(
    micOn && !conv.ended && sttSupported && !voiceOff && (!isAndroid || voiceProfile !== null),
    shouldListen,
  );
  const driverVoice = useRef<OtherVoice | null>(null);
  const lastHeardAt = useRef(performance.now());

  const onUtterance = useCallback(
    (u: Utterance) => {
      lastHeardAt.current = performance.now();
      const seg = voice.state === "on" ? voice.takeSegment() : null;
      // The safe word counts whoever's voice it is.
      if (containsAnySafeWord(u.text, safeWord, safeVariants)) {
        void triggerSos("safe_word");
        return;
      }
      // Words "heard" in engine, rain or road noise with no actual speech: ignore.
      // Whispered frames count as speech here. A whisper has no pitch, so it gets no voice
      // sample, and the turn order (and the You | Driver switch) decide who said it.
      if (seg && voice.warm() && seg.speechFrames + seg.whisperFrames < MIN_SPEECH_FRAMES) return;

      let speaker: Speaker = turn;
      let lang = turnLang;
      if (voiceProfile && seg?.sample) {
        const d = classify(voiceProfile, driverVoice.current, seg.sample);
        // Learn the driver's voice: confident driver sentences, and sentences on the driver's
        // turn that don't sound like the owner.
        if ((d.speaker === "driver" && d.confident) || (turn === "driver" && d.speaker !== "passenger")) {
          driverVoice.current = addOther(driverVoice.current, seg.sample);
        }
        if (d.confident && d.speaker && d.speaker !== turn) {
          const whoLang = d.speaker === "passenger" ? passengerLang : driverLang;
          if (textInLanguage(u.text, whoLang)) {
            speaker = d.speaker;
            lang = whoLang;
          } else {
            // It was the other person, recognised in the wrong language: never translate
            // that. Ask them to repeat, and listen in their language next.
            setTurn(d.speaker);
            if (d.speaker === "passenger") notify(ui("youSpokeRepeat"));
            else void handleText("", { speaker: "driver", lang: driverLang });
            return;
          }
        }
      }
      void handleText(u.text, { lang, confidence: u.confidence, speaker });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handleText, turn, turnLang, voice.state, voiceProfile, safeWord, safeVariants, passengerLang, driverLang],
  );

  const stt = useSpeechRecognition({
    locale: localeOf(turnLang),
    onUtterance,
    hideInterim: (text) => containsAnySafeWord(text, safeWord, safeVariants),
    audioTrack: voice.track,
  });

  useEffect(() => {
    if (stt.interim) lastHeardAt.current = performance.now();
  }, [stt.interim]);

  // Start each listening stretch clean (drop the app's own voice and pauses).
  useEffect(() => {
    if (shouldListen) {
      voice.discard();
      lastHeardAt.current = performance.now();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldListen]);

  // Safety net for phones that can't share the microphone: if our analysis hears speech
  // but recognition has heard nothing, or recognition reports a capture error, switch the
  // analysis off for this ride and give the microphone back to recognition.
  // Not offline, though: browser recognition needs the internet, so there it is silent for that
  // reason, and blaming the microphone would wrongly switch voice ID off.
  useEffect(() => {
    if (voice.state !== "on" || !online || stt.error === "network") return;
    const timer = window.setInterval(() => {
      const silentRecognizer = performance.now() - lastHeardAt.current > 9000;
      if (shouldListen && silentRecognizer && voice.recentSpeechSeconds(9000) >= 2.5) {
        setVoiceOff(true);
        notify(ui("voiceConflict"), "warn");
      }
    }, 3000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.state, shouldListen, online, stt.error]);
  useEffect(() => {
    if (stt.error === "audio-capture" && voice.state !== "off" && !voiceOff) {
      setVoiceOff(true);
      notify(ui("voiceConflict"), "warn");
      window.setTimeout(() => stt.start(), 400);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stt.error]);
  useEffect(() => {
    if (shouldListen) stt.start();
    else stt.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldListen]);

  const offlineHinted = useRef("");
  useEffect(() => {
    if (online || conv.ended || offlineStt.model.status === "checking") return;
    const hint = !offlineStt.installed ? "notDownloaded" : !offlineLang ? "langNotOffline" : "";
    if (!hint || offlineHinted.current === hint + turnLang) return;
    offlineHinted.current = hint + turnLang;
    notify(offlineText(passengerLang, hint, { lang: nativeName(turnLang) }), "warn");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, offlineStt.installed, offlineStt.model.status, offlineLang, turnLang, conv.ended]);

  const [transcribing, setTranscribing] = useState(false);
  const onClip = useCallback(
    async (wav: Blob) => {
      const speaker = turn;
      const lang = turnLang;
      setTranscribing(true);
      try {
        const r = offlineLang ? await offlineStt.transcribe(wav, offlineLang) : await api.stt(wav, lang);
        if (r.text) await handleText(r.text, { lang, speaker, confidence: "confidence" in r ? r.confidence : undefined });
      } catch (e) {
        const why = offlineLang ? (e as Error).message : ui("speechNeedsNet");
        notify(e instanceof ApiError ? e.message : why, "warn");
      } finally {
        setTranscribing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handleText, notify, turn, turnLang, offlineLang],
  );
  // The mic stays open for the whole turn; it only ignores sound while the app speaks or works.
  const clips = useClipListener(
    micOn && clipTurn && !conv.ended && !endSheet,
    (wav) => void onClip(wav),
    tts.speaking || transcribing || conv.sending,
  );

  /** Fallback for browsers without speech recognition: record, then server STT auto-detects the language. */
  const toggleRecorder = async () => {
    if (!recorder.recording) return recorder.start();
    const blob = await recorder.stop();
    if (!blob) return;
    try {
      const r = await api.stt(blob);
      if (!r.text) {
        await handleText("", { lang: turnLang });
        return;
      }
      const lang = r.lang === passengerLang || r.lang === driverLang ? r.lang : turnLang;
      await handleText(r.text, { lang, speaker: lang === driverLang ? "driver" : "passenger" });
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Speech service unreachable.", "error");
    }
  };

  // --- Typed messages ----------------------------------------------------------
  // Always available: for noisy cabs, phones without speech recognition, and moments
  // when the passenger can't speak out loud. Typing the safe word raises the alert
  // silently (handleText checks it before anything is sent, shown or spoken).
  const [draft, setDraft] = useState("");

  const sendTyped = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft(""); // Clear at once so the safe word never stays on screen.
    void handleText(text, { speaker: "passenger", lang: passengerLang });
  };

  // --- Actions -----------------------------------------------------------------

  const onPhrase = async (p: QuickPhrase) => {
    try {
      const out = await conv.sendPhrase(p);
      if (out) await speakOut(out.text, out.lang, true);
      setTurn("driver");
    } catch (e) {
      notify(e instanceof ApiError ? e.message : ui("couldntSend"), "error");
    }
  };

  /** A suggested reply: spoken to the driver at once, then added to the chat. */
  const onReply = async (s: ReplySuggestion) => {
    void speakOut(s.driver_text, driverLang, true);
    setTurn("driver");
    try {
      if (s.key) await conv.send({ speaker: "passenger", kind: "quick_phrase", phrase_key: s.key });
      else await conv.send({ speaker: "passenger", kind: "reply", text: s.passenger_text, translation: s.driver_text });
    } catch (e) {
      notify(e instanceof ApiError ? e.message : ui("couldntSend"), "error");
    }
  };

  const askRepeat = async (m: Message) => {
    if (m.speaker === "passenger") {
      setTurn("passenger");
      notify(ui("sayAgain"));
      return;
    }
    try {
      const r = await conv.send({ speaker: "passenger", kind: "quick_phrase", phrase_key: "repeat" });
      if (r?.speak_text) await speakOut(r.speak_text, driverLang, true);
      setTurn("driver");
    } catch {
      notify(ui("couldntSend"), "error");
    }
  };

  const confirmAmount = async (m: Message, ok: boolean) => {
    try {
      await conv.confirmAmount(m, ok);
      if (!ok) {
        const r = await conv.send({ speaker: "passenger", kind: "quick_phrase", phrase_key: "how_much" });
        if (r?.speak_text) await speakOut(r.speak_text, driverLang, true);
        setTurn("driver");
      }
    } catch {
      notify(ui("couldntSend"), "error");
    }
  };

  const onAnnounce = (step: RouteStep) => {
    notify(`→ ${step.passenger_text}`);
    void speakOut(step.driver_text, driverLang, true);
  };

  const endRide = async () => {
    setEndSheet(false);
    tts.cancel();
    await conv.end();
    // A local ride has no server summary to show.
    navigate(conv.local ? "/" : `/summary/${id}`);
  };

  const undoEnd = async () => {
    try {
      await conv.resume();
    } catch {
      notify(ui("couldntSend"), "error");
    }
  };

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [conv.messages.length, stt.interim]);

  if (conv.loadError) {
    return (
      <main className="page">
        <Notice tone="error">{conv.loadError}</Notice>
        <Link to="/" className="btn">Home</Link>
      </main>
    );
  }
  if (!ride) return <main className="page center muted">Loading ride…</main>;

  const introPhrase = conv.phrases.find((p) => p.key === "intro");
  // SOS: a message with the current location that the passenger can send themselves.
  const sosShare = (() => {
    // Every trusted contact, not just the first (older profiles only have contact_phone).
    const contacts = (profile?.contacts?.length
      ? profile.contacts
      : [{ name: profile?.contact_name ?? "", phone: profile?.contact_phone ?? "" }]
    ).filter((c) => c.phone.trim());
    if (!contacts.length || !(sosSheet || helpReason)) return null;
    const pos = positionRef.current;
    // The live map when this app is on a public https address (contacts can't open localhost), else a map pin.
    const hosted = window.location.protocol === "https:" && sosTrackPath;
    const link = hosted
      ? `${window.location.origin}${sosTrackPath}`
      : pos
        ? `https://maps.google.com/?q=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`
        : "";
    const body = ui("sosMessage", { link }).trim();
    const text = encodeURIComponent(body);
    // One SMS to everyone (comma-separated recipients); WhatsApp links take one number each.
    const smsTo = contacts.map((c) => c.phone.replace(/[^\d+]/g, "")).join(",");
    const whatsapp = contacts.flatMap((c) => {
      const wa = whatsappNumber(c.phone);
      return wa ? [{ name: c.name.trim(), href: `https://wa.me/${wa}?text=${text}` }] : [];
    });
    return { sms: `sms:${smsTo}?&body=${text}`, whatsapp };
  })();
  const sosShareButtons = sosShare && (
    <div className="sos-share">
      <span className="small muted">{ui("sosAlsoSend")}</span>
      <div className="row">
        <a className="btn btn-small" href={sosShare.sms}>
          <Icon name="message" size={16} /> {ui("shareSms")}
        </a>
        {sosShare.whatsapp.map((w, i) => (
          <a key={w.href} className="btn btn-small" href={w.href} target="_blank" rel="noreferrer">
            <Icon name="message" size={16} /> {ui("shareWhatsApp")}
            {sosShare.whatsapp.length > 1 && ` · ${w.name || i + 1}`}
          </a>
        ))}
      </div>
    </div>
  );
  // Replies are offered only under the newest message, when the driver said it.
  const lastMessage = conv.messages[conv.messages.length - 1];
  const replies =
    !conv.ended && lastMessage?.speaker === "driver" && !lastMessage.unclear ? lastMessage.suggestions ?? [] : [];
  const canUseRecorder = !stt.supported && recorder.supported && status?.stt_enabled;
  const statusText = !micOn
    ? ui("paused")
    : tts.speaking
      ? `${ui("speaking")}…`
      : conv.sending || transcribing
        ? `${ui("translating")}…`
        : `${ui("listening")}…`;

  return (
    <main className="page ride">
      <header className="ride-top">
        <button
          type="button"
          className="icon-btn icon-btn-ghost"
          onClick={() => (conv.ended ? navigate("/") : setEndSheet(true))}
          aria-label="Back"
        >
          <Icon name="back" size={22} />
        </button>
        <div className="ride-title">
          {ride.destination_text ? (
            <>
              <Icon name="pin" size={18} className="ride-title-icon" />
              <span lang={passengerLang}>{ride.destination_text}</span>
            </>
          ) : (
            <span>{ui("conversation")}</span>
          )}
        </div>
        <SafeWordPeek safeWord={safeWord} label={ui("yourSafeWord")} showLabel={ui("showSafeWord")} />
        <SafetyShield
          onTrigger={() => void triggerSos("long_press")}
          onRetry={() => void triggerSos(lastSosTrigger.current)}
          onOpenSent={() => setSosSheet(true)}
          onSafe={() => void cancelSos()}
          safeLabel={ui("imSafeShort")}
          state={sos}
        />
      </header>

      <div className="ride-controls">
        <OutputToggle value={mode} onChange={setMode} lang={passengerLang} />
        {!conv.ended && (
          <button type="button" className="btn btn-small btn-end" onClick={() => setEndSheet(true)}>
            <Icon name="close" size={16} /> {ui("endRide")}
          </button>
        )}
      </div>

      {!conv.ended && (
        <NavPanel driverLang={driverLang} passengerLang={passengerLang} onAnnounce={onAnnounce} />
      )}

      <div className="chat" ref={listRef} aria-live="polite">
        {conv.messages.length === 0 && (
          <div className="chat-empty">
            <span className="chat-empty-icon">
              <Icon name="mic" size={30} />
            </span>
            <p>{micOn ? ui("emptyChat") : ui("tapMicToStart")}</p>
            <p className="muted small">{ui("tapBubbleHint")}</p>
            {introPhrase && (
              <button type="button" className="btn btn-outline btn-intro" onClick={() => void onPhrase(introPhrase)}>
                <Icon name="user" size={18} /> {ui("introduceDriver")}
              </button>
            )}
          </div>
        )}
        {conv.messages.map((m) => (
          <ChatBubble
            key={m.id}
            message={m}
            passengerLang={passengerLang}
            onPlay={(msg) => msg.translation && void speakOut(msg.translation, msg.target_lang, true)}
            onShowDriver={(msg) => {
              if (!msg.translation) return;
              setDriverCard({ text: msg.translation, subtitle: msg.original_text });
              void speakOut(msg.translation, driverLang, true);
            }}
            onAskRepeat={askRepeat}
            onRetranslate={(msg, lang) => void conv.retranslate(msg, lang).catch(() => notify(ui("couldntSend"), "error"))}
            onConfirmAmount={confirmAmount}
          />
        ))}
        {replies.length > 0 && !stt.interim && !conv.sending && (
          <div className="replies" role="group" aria-label={ui("suggestedReplies")}>
            <span className="replies-label">
              <Icon name="message" size={14} /> {ui("suggestedReplies")}
            </span>
            {replies.map((s) => (
              <button
                key={s.passenger_text}
                type="button"
                className="reply-chip"
                lang={passengerLang}
                title={s.driver_text}
                onClick={() => void onReply(s)}
              >
                {s.passenger_text}
              </button>
            ))}
          </div>
        )}
        {stt.interim && (
          <div className={`bubble-row ${turn === "passenger" ? "mine" : "theirs"}`}>
            <div className="bubble bubble-interim">{stt.interim}</div>
          </div>
        )}
        {clipTurn && (clips.hearing || transcribing) && !conv.sending && (
          <div className={`bubble-row ${turn === "passenger" ? "mine" : "theirs"}`}>
            <div className="bubble bubble-interim" aria-label={ui("listening")}>
              {transcribing ? "•••" : `${ui("listening")}…`}
            </div>
          </div>
        )}
        {conv.sending && <div className="typing" aria-label="Translating">•••</div>}
      </div>

      {conv.ended ? (
        <section className="ended">
          <strong>{ui("rideEnded")}</strong>
          <div className="row">
            {conv.endedNow && (
              <button type="button" className="btn" onClick={() => void undoEnd()}>
                <Icon name="repeat" size={16} /> {ui("undo")}
              </button>
            )}
            {!conv.local && (
              <Link to={`/summary/${ride.id}`} className="btn btn-primary">
                {ui("seePhrases")}
              </Link>
            )}
          </div>
        </section>
      ) : (
        <footer className="ride-bottom">
          <QuickPhrases phrases={conv.phrases.filter((p) => p.key !== "intro")} onPick={onPhrase} />

          <div className="talk">
            <div className="turn-box">
              <div className={`turn-status small ${micOn ? "live" : ""}`} aria-live="polite">
                <span className="live-dot" aria-hidden="true" />
                {statusText}
                {voiceProfile && voice.state === "on" && <span className="voice-id-tag">· {ui("voiceIdOn")}</span>}
              </div>
              <div className="turn-seg" role="radiogroup" aria-label={ui("whoSpeaks")}>
                {(["passenger", "driver"] as const).map((s) => {
                  const lang = s === "passenger" ? passengerLang : driverLang;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={turn === s}
                      className={`turn-opt turn-${s} ${turn === s ? "on" : ""}`}
                      onClick={() => setTurn(s)}
                    >
                      <strong>{ui(s === "passenger" ? "you" : "driver")}</strong>
                      <span lang={lang}>{nativeName(lang)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {stt.supported || (clipTurn && clips.supported) ? (
              <MicButton
                active={micOn}
                onClick={() => setMicOn((v) => !v)}
                label={micOn ? "Pause listening" : "Resume listening"}
                size="md"
              />
            ) : canUseRecorder ? (
              <MicButton active={recorder.recording} onClick={() => void toggleRecorder()} label="Record" size="md" />
            ) : (
              <MicButton active={false} onClick={() => undefined} label="Voice unavailable" size="md" disabled />
            )}
          </div>
          <form className="compose" onSubmit={sendTyped}>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={ui("typeMessage")}
              aria-label={ui("typeMessage")}
              lang={passengerLang}
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={1000}
            />
            <button type="submit" className="icon-btn btn-primary" aria-label={ui("send")} disabled={!draft.trim()}>
              <Icon name="arrowRight" size={20} />
            </button>
          </form>
          {clips.error === "not-allowed" && clipTurn && <Notice tone="error">{ui("micBlocked")}</Notice>}
          {stt.error === "not-allowed" && <Notice tone="error">{ui("micBlocked")}</Notice>}
          {stt.error === "network" && <Notice tone="warn">{ui("speechNeedsNet")}</Notice>}
          {!stt.supported && !canUseRecorder && (
            <Notice tone="warn">{ui("noSpeechSupport")}</Notice>
          )}
        </footer>
      )}

      {endSheet && (
        <Sheet title={ui("endRideQ")} onClose={() => setEndSheet(false)}>
          <button type="button" className="btn btn-primary" onClick={() => void endRide()}>
            {ui("endRide")}
          </button>
          <button type="button" className="btn" onClick={() => navigate("/")}>
            {ui("leaveOpen")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setEndSheet(false)}>
            {ui("keepRiding")}
          </button>
        </Sheet>
      )}

      {helpReason && (
        <Sheet title={ui(HELP_TEXT[helpReason].title)} onClose={() => setHelpReason(null)}>
          <p>{ui(HELP_TEXT[helpReason].body)}</p>
          <a className="btn btn-danger btn-call112" href="tel:112">
            📞 {ui("call112")}
          </a>
          {sosShareButtons}
          {helpReason === "not_sent" && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setHelpReason(null);
                void triggerSos(lastSosTrigger.current);
              }}
            >
              {ui("tryAgain")}
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setHelpReason(null)}>
            {ui("close")}
          </button>
        </Sheet>
      )}

      {sosSheet && (
        <Sheet title={ui("sosSent")} onClose={() => setSosSheet(false)}>
          <p className="muted">
            {profile?.contact_name || profile?.contact_phone
              ? ui("sosLive", { name: profile.contact_name || profile.contact_phone })
              : ui("sosLiveNoContact")}
          </p>
          {sosShareButtons}
          <button type="button" className="btn btn-primary" onClick={() => void cancelSos()}>
            <Icon name="check" size={18} /> {ui("imSafe")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setSosSheet(false)}>
            {ui("keepSharing")}
          </button>
        </Sheet>
      )}

      {/* Overlay, so the conversation and route keep their state underneath. */}
      {driverCard && (
        <DriverCard
          text={driverCard.text}
          lang={driverLang}
          uiLang={passengerLang}
          subtitle={driverCard.subtitle}
          onReplay={() => void speakOut(driverCard.text, driverLang, true)}
          onClose={() => {
            tts.cancel();
            setDriverCard(null);
          }}
        />
      )}
    </main>
  );
}
