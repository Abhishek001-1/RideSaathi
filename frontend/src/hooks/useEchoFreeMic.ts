import { useEffect, useState } from "react";

/**
 * A microphone track with the browser's echo cancellation on, for speech recognition while the
 * app itself is talking (Ana on a laptop's speakers): the browser takes what this page plays out
 * of what the microphone hears, so her own voice isn't heard as the passenger's. Null until the
 * microphone is open, when `enabled` is false (another part of the app needs the microphone), or
 * when the browser can't give one: recognition then uses its own microphone.
 */
export function useEchoFreeMic(enabled: boolean): MediaStreamTrack | null {
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);

  useEffect(() => {
    if (!enabled || !navigator.mediaDevices?.getUserMedia) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        setTrack(s.getAudioTracks()[0] ?? null);
      })
      .catch(() => undefined); // blocked or no microphone: recognition opens its own
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      setTrack(null);
    };
  }, [enabled]);

  return track;
}
