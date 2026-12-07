import { useEffect, useRef, useState } from "react";
import type { LangCode } from "../api/types";
import { buildProfile, CHUNK_FRAMES, type VoiceProfile, type VoiceSample } from "../audio/voiceprint";
import { useVoiceMonitor } from "../hooks/useVoiceMonitor";
import { t } from "../utils/languages";
import { KEYS, storage } from "../utils/storage";
import { Icon } from "./Icon";
import { MicButton } from "./MicButton";

/** About 8 seconds of voiced speech, in enrolment chunks. */
const TARGET_CHUNKS = 10;
const MAX_MS = 25_000;

type Phase = "idle" | "recording" | "tooQuiet" | "failed";

export const loadVoiceProfile = () => storage.get<VoiceProfile | null>(KEYS.voiceprint, null);

/**
 * "Teach RideSaathi your voice": the passenger speaks for ~8 s; the voiceprint is kept
 * on this phone only, and lets rides tell the phone's owner apart from the driver.
 */
export function VoiceEnroll({
  lang,
  onChange,
  onBusy,
}: {
  lang: LangCode;
  onChange?: (saved: boolean) => void;
  /** True while recording (so the setup guide doesn't listen or talk over it). */
  onBusy?: (busy: boolean) => void;
}) {
  const ui = (key: Parameters<typeof t>[0]) => t(key, lang);
  const [phase, setPhase] = useState<Phase>("idle");
  const [saved, setSaved] = useState(() => loadVoiceProfile() !== null);
  const [chunks, setChunks] = useState(0);
  const monitor = useVoiceMonitor(phase === "recording", phase === "recording");
  const collected = useRef<VoiceSample[]>([]);
  const startedAt = useRef(0);
  const recording = phase === "recording";
  useEffect(() => {
    onBusy?.(recording);
  }, [recording, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);

  useEffect(() => {
    if (monitor.state === "failed" && phase === "recording") setPhase("failed");
  }, [monitor.state, phase]);

  useEffect(() => {
    if (phase !== "recording") return;
    collected.current = [];
    setChunks(0);
    startedAt.current = performance.now();
    const timer = window.setInterval(() => {
      if (monitor.speechCount() >= CHUNK_FRAMES) {
        const { sample } = monitor.takeSegment();
        if (sample) collected.current.push(sample);
        setChunks(collected.current.length);
      }
      const done = collected.current.length >= TARGET_CHUNKS;
      if (done || performance.now() - startedAt.current > MAX_MS) {
        window.clearInterval(timer);
        const profile = buildProfile(collected.current);
        if (profile && collected.current.length >= TARGET_CHUNKS * 0.6) {
          storage.set(KEYS.voiceprint, profile);
          setSaved(true);
          setPhase("idle");
          onChange?.(true);
        } else {
          setPhase("tooQuiet");
        }
      }
    }, 250);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const remove = () => {
    storage.remove(KEYS.voiceprint);
    setSaved(false);
    onChange?.(false);
  };

  const progress = Math.min(1, chunks / TARGET_CHUNKS);

  return (
    <div className="voice-enroll">
      <p className="muted small">{ui("voiceIntro")}</p>

      {phase === "recording" ? (
        <div className="voice-rec">
          <MicButton active onClick={() => setPhase("idle")} label="Stop" size="md" />
          <div className="voice-rec-body">
            <strong>{ui("voiceKeepTalking")}</strong>
            <div className="meter" aria-hidden="true">
              <div style={{ width: `${Math.round(monitor.level * 100)}%` }} />
            </div>
            <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        </div>
      ) : saved ? (
        <div className="voice-saved">
          <span className="ok-text">
            <Icon name="check" size={18} /> {ui("voiceSaved")}
          </span>
          <div className="row">
            <button type="button" className="btn btn-small" onClick={() => setPhase("recording")}>
              <Icon name="repeat" size={16} /> {ui("voiceRedo")}
            </button>
            <button type="button" className="btn btn-small btn-ghost btn-danger-text" onClick={remove}>
              <Icon name="trash" size={16} /> {ui("voiceDelete")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-outline" onClick={() => setPhase("recording")}>
          <Icon name="mic" size={18} /> {ui("voiceSpeak")}
        </button>
      )}

      {phase === "tooQuiet" && <p className="small notice notice-warn">{ui("voiceTooQuiet")}</p>}
      {phase === "failed" && <p className="small notice notice-error">{ui("voiceMicFailed")}</p>}
    </div>
  );
}
