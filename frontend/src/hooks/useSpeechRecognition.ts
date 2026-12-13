import { useCallback, useEffect, useRef, useState } from "react";
import { addPiece, joinSentence, type Piece } from "../utils/transcript";

/* Minimal typings for the Web Speech API (not in lib.dom for all TS versions). */
interface SpeechAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternative;
}
interface SpeechResultEvent {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResult };
}
interface SpeechErrorEvent {
  error: string;
}
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  /** Chrome desktop / Edge 135+ accept a MediaStreamTrack; older browsers ignore the argument. */
  start(audioTrack?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
}
type RecognizerCtor = new () => Recognizer;

function getCtor(): RecognizerCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechRecognitionSupported = () => getCtor() !== null;

export interface Utterance {
  text: string;
  /** 0 when the browser does not report confidence. */
  confidence: number;
  locale: string;
}

export type RecognitionError = "not-allowed" | "network" | "unsupported" | "audio-capture" | null;

interface Options {
  locale: string;
  /** A pause this long ends the sentence. */
  silenceMs?: number;
  onUtterance: (u: Utterance) => void;
  /** Interim text is withheld when this returns true (e.g. it contains the safe word). */
  hideInterim?: (text: string) => boolean;
  /** Our own (noise-suppressed) microphone track, used where the browser accepts one. */
  audioTrack?: MediaStreamTrack | null;
  /**
   * Called with the finished words so far: true ends the sentence at once, without waiting for
   * the pause (a clear one-word answer like "Hindi" or "yes").
   */
  endsSentence?: (text: string) => boolean;
}

/**
 * Continuous listening that cuts speech into sentences at a pause (1.2 s unless told otherwise).
 * The browser recogniser is restarted after every sentence (and whenever it
 * stops on its own) so each sentence is delivered exactly once.
 */
export function useSpeechRecognition({
  locale,
  silenceMs = 1200,
  onUtterance,
  hideInterim,
  audioTrack = null,
  endsSentence,
}: Options) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<RecognitionError>(null);

  const recRef = useRef<Recognizer | null>(null);
  const wantRef = useRef(false);
  /** Finished pieces of the current sentence (repeats already merged away). */
  const piecesRef = useRef<Piece[]>([]);
  const interimRef = useRef("");
  const timerRef = useRef<number | null>(null);
  // Results before this index were already delivered (the recogniser keeps running between sentences).
  const baseIndexRef = useRef(0);
  const resultCountRef = useRef(0);
  const onUtteranceRef = useRef(onUtterance);
  const hideRef = useRef(hideInterim);
  onUtteranceRef.current = onUtterance;
  hideRef.current = hideInterim;
  const trackRef = useRef(audioTrack);
  trackRef.current = audioTrack;
  // Read when each result arrives, so they can change without restarting the recogniser.
  const silenceRef = useRef(silenceMs);
  silenceRef.current = silenceMs;
  const endsRef = useRef(endsSentence);
  endsRef.current = endsSentence;

  /** Start on our noise-suppressed track when possible, else the browser's own microphone. */
  const begin = (rec: Recognizer) => {
    const track = trackRef.current;
    if (track && track.readyState === "live") {
      try {
        rec.start(track);
        return;
      } catch {
        /* this browser wants its own microphone */
      }
    }
    rec.start();
  };

  const clearTimer = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const flush = useCallback(() => {
    clearTimer();
    const text = joinSentence(piecesRef.current, interimRef.current);
    const confs = piecesRef.current.map((p) => p.confidence).filter((c) => c > 0);
    // If the sentence included words the browser had not finalised yet, it would deliver
    // them again later, so restart. Otherwise keep listening: restarting after every
    // sentence plays a system beep on many Android phones.
    const unfinalised = interimRef.current.trim().length > 0;
    piecesRef.current = [];
    interimRef.current = "";
    setInterim("");
    if (text) {
      const confidence = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0;
      onUtteranceRef.current({ text, confidence, locale });
    }
    if (unfinalised) {
      recRef.current?.abort(); // onend restarts it with an empty result list
    } else {
      baseIndexRef.current = resultCountRef.current;
    }
  }, [locale]);

  const startRecognizer = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) {
      setError("unsupported");
      return;
    }
    const rec = new Ctor();
    rec.lang = locale;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      // Rebuild the sentence from every result since the last delivered one. Appending only
      // the new results would count a result twice when the browser sends it again, and
      // would keep Android's "whole sentence so far" repeats (see utils/transcript).
      let pieces: Piece[] = [];
      let interimText = "";
      resultCountRef.current = event.results.length;
      for (let i = baseIndexRef.current; i < event.results.length; i += 1) {
        const result = event.results[i];
        const alt = result[0];
        if (result.isFinal) {
          pieces = addPiece(pieces, { text: alt.transcript, confidence: alt.confidence ?? 0 });
        } else {
          interimText += ` ${alt.transcript}`;
        }
      }
      piecesRef.current = pieces;
      interimRef.current = interimText.trim();
      const shown = joinSentence(pieces, interimRef.current);
      setInterim(hideRef.current?.(shown) ? "…" : shown);
      clearTimer();
      if (!interimRef.current && pieces.length && endsRef.current?.(shown)) {
        flush();
        return;
      }
      timerRef.current = window.setTimeout(flush, silenceRef.current);
    };

    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        wantRef.current = false;
        setError("not-allowed");
      } else if (event.error === "network") {
        setError("network");
      } else if (event.error === "audio-capture") {
        wantRef.current = false;
        setError("audio-capture");
      }
    };

    rec.onend = () => {
      if (recRef.current !== rec) return;
      // A new session starts with an empty result list.
      baseIndexRef.current = 0;
      resultCountRef.current = 0;
      if (wantRef.current) {
        try {
          begin(rec);
          return;
        } catch {
          /* fall through: will be recreated */
        }
      }
      recRef.current = null;
      setListening(false);
    };

    recRef.current = rec;
    baseIndexRef.current = 0;
    resultCountRef.current = 0;
    try {
      begin(rec);
      setListening(true);
      setError(null);
    } catch {
      setListening(false);
    }
  }, [flush, locale]);

  const start = useCallback(() => {
    wantRef.current = true;
    if (!recRef.current) startRecognizer();
  }, [startRecognizer]);

  const stop = useCallback(() => {
    wantRef.current = false;
    clearTimer();
    piecesRef.current = [];
    interimRef.current = "";
    setInterim("");
    const rec = recRef.current;
    recRef.current = null;
    rec?.abort();
    setListening(false);
  }, []);

  // Our microphone track arrived (or went away): restart so recognition uses it.
  useEffect(() => {
    if (!wantRef.current || !recRef.current) return;
    const rec = recRef.current;
    recRef.current = null;
    rec.abort();
    startRecognizer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioTrack]);

  // Language changed while listening: restart in the new language.
  useEffect(() => {
    if (!wantRef.current) return;
    const rec = recRef.current;
    recRef.current = null;
    rec?.abort();
    startRecognizer();
  }, [locale, startRecognizer]);

  useEffect(() => () => stop(), [stop]);

  return { supported: speechRecognitionSupported(), listening, interim, error, start, stop, flush };
}
