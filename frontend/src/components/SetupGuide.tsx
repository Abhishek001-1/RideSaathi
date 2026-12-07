import { useEffect, useRef, useState } from "react";
import type { Contact, LangCode } from "../api/types";
import { cloudVoiceFor, prefetchVoice, voiceClip } from "../audio/guideVoice";
import { useSpeechRecognition, type Utterance } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis, type VoicePref } from "../hooks/useSpeechSynthesis";
import {
  commandIn,
  fixedLines,
  gotLangLines,
  guideLine,
  guideSpeaks,
  languageIn,
  nameIn,
  phoneIn,
  spokenPhone,
  yesNo,
} from "../utils/guide";
import { OTHER, langByCode, localeOf, normalize, safeWordStrong, t, uiLang } from "../utils/languages";
import { checkPhone, localPhone, normalizePhone } from "../utils/phone";

/** What the guide is waiting to hear. */
type Field = "name" | "phone" | "contactName" | "contactPhone" | "safeWord";
type Ask =
  | { kind: "passengerLang" }
  | { kind: "driverLang" }
  | { kind: "driverGuess" }
  | { kind: "field"; field: Field }
  | { kind: "confirm"; field: Field }
  | { kind: "next" };

type LineKey = Parameters<typeof guideLine>[0];

interface Props {
  step: number;
  lastStep: number;
  canNext: boolean;
  passenger: LangCode | null;
  driver: LangCode | null;
  englishScreens: boolean;
  city: string | null;
  /** The driver's language is being looked up from GPS: the guide waits so it can suggest it. */
  locating: boolean;
  name: string;
  phone: string;
  contacts: Contact[];
  safeWord: string;
  /** The safe-word test or voice enrolment has the microphone: the guide goes quiet and stops listening. */
  micBusy: boolean;
  setPassenger: (code: LangCode) => void;
  setDriver: (code: LangCode) => void;
  setName: (name: string) => void;
  setPhone: (phone: string) => void;
  setContacts: (contacts: Contact[]) => void;
  setSafeWord: (word: string) => void;
  goNext: () => void;
  goBack: () => void;
  finish: () => void;
}

// Only when the cute voice can't be had: the phone's highest, brightest voice.
const KID_VOICE: VoicePref = { style: "female", chosen: {} };

/**
 * First launch only: a cute voice talks the passenger through setup, in English until they pick
 * their language and in that language after. Every question can be answered by voice, or by
 * tapping and typing as before. It never listens while it is talking, and the mute button
 * (or saying "quiet") silences it.
 */
export function SetupGuide(props: Props) {
  const tts = useSpeechSynthesis();
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [line, setLine] = useState("");
  const [replan, setReplan] = useState(0);
  const again = () => setReplan((n) => n + 1);

  // Speech ends after a re-render or two: everything that runs then reads the latest values here.
  const latest = useRef(props);
  latest.current = props;
  const ttsRef = useRef(tts);
  ttsRef.current = tts;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const sayId = useRef(0);
  const lastAsk = useRef<{ text: string; lang: LangCode; ask: Ask } | null>(null);
  const contactSkipped = useRef(false);
  const safeWordKept = useRef(false);
  /** Steps where the safe-word test or voice enrolment has been done. */
  const micUsedOn = useRef(new Set<number>());

  /** The language the guide talks in: English until the passenger picks theirs. */
  const langFor = (passenger: LangCode | null): LangCode => {
    if (!passenger || passenger === OTHER || latest.current.englishScreens) return "en";
    const screen = uiLang(passenger);
    if (!guideSpeaks(screen)) return "en";
    if (cloudVoiceFor(screen)) return screen;
    // No voice for it on this phone either: English is better than silence.
    const voices = ttsRef.current;
    if (voices.voicesReady && !voices.hasVoiceFor(localeOf(screen))) return "en";
    return screen;
  };

  /** The cute-voice clip playing now. */
  const clipRef = useRef<HTMLAudioElement | null>(null);
  const stopClip = () => {
    clipRef.current?.pause();
    clipRef.current = null;
  };

  const hush = () => {
    sayId.current += 1;
    stopClip();
    ttsRef.current.cancel();
    setSpeaking(false);
  };

  /** Say a line in the cute voice (the phone's voice if that can't be had), then run `after`. */
  const say = (text: string, lang: LangCode, after?: () => void) => {
    const id = ++sayId.current;
    stopClip();
    ttsRef.current.cancel();
    setAsk(null);
    setLine(text);
    const cloud = cloudVoiceFor(lang);
    if (mutedRef.current || (!cloud && !ttsRef.current.supported)) {
      setSpeaking(false);
      after?.();
      return;
    }
    const current = () => id === sayId.current;
    let ended = false;
    let fellBack = false;
    let timer = 0;
    const end = () => {
      if (ended || !current()) return;
      ended = true;
      window.clearTimeout(timer);
      clipRef.current = null;
      setSpeaking(false);
      after?.();
    };
    // Players don't always report the end: never wait forever.
    const giveUpAfter = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(end, ms);
    };
    const viaPhone = () => {
      if (!current() || ended || fellBack) return;
      fellBack = true;
      clipRef.current = null;
      if (!ttsRef.current.supported) return end();
      giveUpAfter(2500 + text.length * 120);
      ttsRef.current.speak(text, localeOf(lang), { pref: KID_VOICE, pitch: lang === "en" ? 1.5 : 1.3, rate: 1, onEnd: end });
    };
    setSpeaking(true);
    if (!cloud) return viaPhone();

    giveUpAfter(7000); // fetching the clip
    void voiceClip(text, lang).then((url) => {
      if (!current() || ended) return;
      if (!url) return viaPhone();
      const clip = new Audio(url);
      clipRef.current = clip;
      clip.onended = end;
      clip.onerror = viaPhone;
      clip.onloadedmetadata = () => {
        if (Number.isFinite(clip.duration)) giveUpAfter(clip.duration * 1000 + 2000);
      };
      giveUpAfter(20_000);
      clip.play().catch(viaPhone);
    });
  };

  /** Say a question, then listen for its answer. */
  const askFor = (text: string, lang: LangCode, next: Ask) => {
    lastAsk.current = { text, lang, ask: next };
    say(text, lang, () => setAsk(next));
  };

  /** Ask whatever the current step still needs. */
  const plan = () => {
    const p = latest.current;
    const lang = langFor(p.passenger);
    const line = (key: LineKey, vars?: Record<string, string>) => guideLine(key, lang, vars);
    const used = micUsedOn.current.has(p.step);
    switch (p.step) {
      case 0:
        // Always English: the passenger's language isn't known yet.
        return askFor(guideLine("askLang", "en"), "en", { kind: "passengerLang" });
      case 1:
        if (p.driver && p.city) {
          return askFor(line("driverGuess", { city: p.city, lang: langByCode(p.driver).name }), lang, { kind: "driverGuess" });
        }
        return askFor(line("askDriver"), lang, { kind: "driverLang" });
      case 2:
        if (!p.name.trim()) return askFor(line("askName"), lang, { kind: "field", field: "name" });
        if (!normalizePhone(p.phone)) return askFor(line("askPhone"), lang, { kind: "field", field: "phone" });
        return askFor(line("pageDone"), lang, { kind: "next" });
      case 3: {
        const contact = p.contacts[0];
        if (!contactSkipped.current && !contact?.name.trim()) {
          return askFor(line("askContact"), lang, { kind: "field", field: "contactName" });
        }
        if (!contactSkipped.current && !normalizePhone(contact?.phone ?? "")) {
          return askFor(line("askContactPhone", { name: contact.name }), lang, { kind: "field", field: "contactPhone" });
        }
        if (!safeWordKept.current) {
          return askFor(line("askSafe", { word: p.safeWord }), lang, { kind: "field", field: "safeWord" });
        }
        if (used) return askFor(line("pageDone"), lang, { kind: "next" });
        return askFor(line("testSafe", { button: t("testSafeWord", p.passenger ?? "en") }), lang, { kind: "next" });
      }
      default:
        return askFor(line(used ? "pageDone" : "askVoice"), lang, { kind: "next" });
    }
  };
  const planRef = useRef(plan);
  planRef.current = plan;

  // A new step (by voice, or by tapping Next/Back): ask its first question. The driver step
  // waits for the GPS lookup, so it can suggest the driver's language.
  const waitingForCity = props.step === 1 && props.locating;
  useEffect(() => {
    if (!waitingForCity) planRef.current();
  }, [props.step, waitingForCity, replan]);

  // Mute stops it mid-sentence; unmuting says the current question again.
  const firstMute = useRef(true);
  useEffect(() => {
    if (firstMute.current) {
      firstMute.current = false;
      return;
    }
    if (muted) hush();
    else again();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted]);

  // The safe-word test or voice enrolment takes the mic: don't talk into its recording. When it
  // is done, carry on from there.
  const wasBusy = useRef(props.micBusy);
  useEffect(() => {
    if (props.micBusy && !wasBusy.current) hush();
    if (!props.micBusy && wasBusy.current) {
      micUsedOn.current.add(latest.current.step);
      again();
    }
    wasBusy.current = props.micBusy;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.micBusy]);

  // Stop talking when setup ends.
  useEffect(
    () => () => {
      clipRef.current?.pause();
      ttsRef.current.cancel();
    },
    [],
  );

  // Fetch the cute voice's lines before they're needed: on the first step, the "got it" line of
  // every language (said the moment one is picked); after that, the passenger's language.
  const talkingIn = langFor(props.passenger);
  useEffect(() => {
    prefetchVoice(fixedLines(talkingIn), talkingIn);
    if (props.step === 0) for (const [lang, text] of gotLangLines()) prefetchVoice([text], lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talkingIn]);

  const goNext = () => {
    const p = latest.current;
    const lang = langFor(p.passenger);
    if (!p.canNext) {
      const last = lastAsk.current;
      if (last) askFor(`${guideLine("needThis", lang)} ${last.text}`, last.lang, last.ask);
      return;
    }
    if (p.step >= p.lastStep) say(guideLine("bye", lang), lang, () => latest.current.finish());
    else p.goNext();
  };

  const setContact = (patch: Partial<Contact>) => {
    const p = latest.current;
    const contact = p.contacts[0] ?? { name: "", phone: "" };
    p.setContacts([{ ...contact, ...patch }, ...p.contacts.slice(1)]);
  };

  /** Put a heard value in its field (so it shows on screen), then read it back for a yes/no. */
  const fill = (field: Field, text: string) => {
    const p = latest.current;
    const lang = langFor(p.passenger);
    const retry = (key: LineKey, vars?: Record<string, string>) =>
      askFor(guideLine(key, lang, vars), lang, { kind: "field", field });
    const confirm = (spoken: string) => askFor(guideLine("confirm", lang, { value: spoken }), lang, { kind: "confirm", field });

    if (field === "name" || field === "contactName") {
      const name = nameIn(text);
      if (!name) return retry("notCaught");
      if (field === "name") p.setName(name);
      else setContact({ name });
      return confirm(name);
    }
    if (field === "phone" || field === "contactPhone") {
      const heard = phoneIn(text);
      const check = checkPhone(heard);
      if (!check.ok || !check.phone) {
        // Say back what was heard, so a misheard digit is easy to spot.
        const digits = heard.replace(/\D/g, "");
        const said = digits ? `${guideLine("heard", lang, { digits: digits.split("").join(" ") })} ` : "";
        const why = !check.ok && check.reason === "indian" ? "badStart" : "badPhone";
        return askFor(`${said}${guideLine(why, lang)}`, lang, { kind: "field", field });
      }
      const phone = check.phone;
      if (field === "contactPhone" && phone === normalizePhone(p.phone)) {
        return retry("ownNumber", { name: p.contacts[0]?.name ?? "" });
      }
      // The box already shows +91: fill in the rest.
      if (field === "phone") p.setPhone(localPhone(phone));
      else setContact({ phone: localPhone(phone) });
      return confirm(spokenPhone(phone));
    }
    const word = normalize(text);
    if (!safeWordStrong(word)) return retry("safeShort");
    p.setSafeWord(word);
    return confirm(word);
  };

  /** Empty a field the passenger said was heard wrong. */
  const clear = (field: Field) => {
    const p = latest.current;
    if (field === "name") p.setName("");
    if (field === "phone") p.setPhone("");
    if (field === "contactName") setContact({ name: "" });
    if (field === "contactPhone") setContact({ phone: "" });
  };

  /** A language was named on the driver step. */
  const pickDriver = (text: string) => {
    const p = latest.current;
    const lang = langFor(p.passenger);
    const code = languageIn(text, p.passenger);
    if (!code) {
      const own = !!p.passenger && languageIn(text) === p.passenger;
      return askFor(guideLine(own ? "driverSame" : "notCaught", lang), lang, { kind: "driverLang" });
    }
    p.setDriver(code);
    say(guideLine("driverGot", lang, { lang: langByCode(code).name }), lang, () => latest.current.goNext());
  };

  const onUtterance = (u: Utterance) => {
    const text = u.text.trim();
    if (!ask || !text) return;
    const p = latest.current;
    const lang = langFor(p.passenger);
    const command = commandIn(text);
    const answer = yesNo(text);

    if (command === "quiet") return setMuted(true);
    if (command === "repeat" && lastAsk.current) {
      const last = lastAsk.current;
      return askFor(last.text, last.lang, last.ask);
    }
    if (command === "back") return p.step > 0 ? p.goBack() : again();
    if (command === "skip" && ask.kind === "field" && (ask.field === "contactName" || ask.field === "contactPhone")) {
      contactSkipped.current = true;
      setContact({ name: "", phone: "" });
      return again();
    }

    switch (ask.kind) {
      case "passengerLang": {
        const code = languageIn(text);
        if (!code) {
          if (command === "next") return goNext();
          return askFor(guideLine("notCaughtLang", "en"), "en", ask);
        }
        p.setPassenger(code);
        // From here on, the guide talks in the passenger's language.
        const next = langFor(code);
        const got =
          next === "en" && code !== "en"
            ? guideLine("gotLangEnglish", "en", { lang: langByCode(code).name })
            : guideLine("gotLang", next);
        return say(got, next, () => latest.current.goNext());
      }
      case "driverGuess":
        if (languageIn(text)) return pickDriver(text);
        if (answer === "yes" || command === "next") return goNext();
        if (answer === "no") return askFor(guideLine("askDriver", lang), lang, { kind: "driverLang" });
        return askFor(lastAsk.current?.text ?? guideLine("askDriver", lang), lang, ask);
      case "driverLang":
        if (command === "next" && !languageIn(text)) return goNext();
        return pickDriver(text);
      case "confirm":
        if (answer === "yes" || command === "next") {
          if (ask.field === "safeWord") safeWordKept.current = true;
          return again();
        }
        if (answer === "no") {
          clear(ask.field);
          return askFor(guideLine(ask.field === "safeWord" ? "askNewSafe" : "sayAgain", lang), lang, {
            kind: "field",
            field: ask.field,
          });
        }
        // Anything else is taken as the corrected answer.
        return fill(ask.field, text);
      case "field":
        if (ask.field === "safeWord" && answer === "yes") {
          safeWordKept.current = true;
          return again();
        }
        if (ask.field === "safeWord" && answer === "no") return askFor(guideLine("askNewSafe", lang), lang, ask);
        if (command === "next" || command === "skip") return goNext();
        // A bare "yes" or "no" isn't a name or a number: ask again.
        if (answer) return askFor(lastAsk.current?.text ?? guideLine("notCaught", lang), lastAsk.current?.lang ?? lang, ask);
        return fill(ask.field, text);
      case "next":
        if (command === "next" || answer === "yes") return goNext();
        return askFor(lastAsk.current?.text ?? guideLine("pageDone", lang), lastAsk.current?.lang ?? lang, ask);
    }
  };

  // Typed instead of said: once the field being asked for is filled in, carry on (after a pause,
  // so a name isn't taken after its first letter).
  const asked = ask?.kind === "field" && ask.field !== "safeWord" ? ask.field : null;
  const contact = props.contacts[0];
  const typed =
    asked === "name"
      ? props.name.trim()
      : asked === "phone"
        ? (normalizePhone(props.phone) ?? "")
        : asked === "contactName"
          ? (contact?.name.trim() ?? "")
          : asked === "contactPhone"
            ? (normalizePhone(contact?.phone ?? "") ?? "")
            : "";
  useEffect(() => {
    if (!asked || !typed) return;
    const timer = window.setTimeout(again, asked === "name" || asked === "contactName" ? 2000 : 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, typed]);

  // Listen only for an open question, and never over our own voice or another mic user.
  const locale = props.step === 0 || !props.passenger ? "en-IN" : localeOf(props.passenger);
  const stt = useSpeechRecognition({ locale, onUtterance });
  const listen = !!ask && !muted && !speaking && !props.micBusy && stt.supported;
  const { start, stop } = stt;
  useEffect(() => {
    if (listen) start();
    else stop();
  }, [listen, start, stop]);

  let status = "";
  if (muted) status = "🔇 Voice guide is off";
  else if (speaking) status = "🔊 …";
  else if (props.micBusy) status = "";
  else if (!stt.supported) status = "Tap to answer (this browser can't hear spoken answers)";
  else if (stt.error === "not-allowed" || stt.error === "audio-capture") status = "🎤 Microphone blocked: tap to answer";
  else if (stt.listening) status = `🎤 ${stt.interim ? `“${stt.interim}”` : "…"}`;

  return (
    <div className={`guide${speaking ? " talking" : ""}`} role="status" aria-live="polite">
      <span className="guide-face" aria-hidden="true">
        🛺
      </span>
      <div className="guide-body">
        <div className="guide-line">{line}</div>
        {status && <div className="guide-status muted small">{status}</div>}
      </div>
      <button
        type="button"
        className="icon-btn guide-mute"
        aria-pressed={muted}
        aria-label={muted ? "Turn the voice guide on" : "Mute the voice guide"}
        title={muted ? "Turn the voice guide on" : "Mute the voice guide"}
        onClick={() => setMuted((m) => !m)}
      >
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
}
