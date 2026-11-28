import { useCallback, useRef, useState } from "react";

/**
 * Tap-to-record fallback for browsers without built-in speech recognition.
 * The clip is sent to the server's speech-to-text endpoint.
 */
export function useAudioRecorder() {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const supported = typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices;

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
      });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone permission is needed.");
    }
  }, []);

  const stop = useCallback(
    () =>
      new Promise<Blob | null>((resolve) => {
        const recorder = recorderRef.current;
        if (!recorder) return resolve(null);
        recorder.onstop = () => {
          recorder.stream.getTracks().forEach((t) => t.stop());
          recorderRef.current = null;
          setRecording(false);
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
          resolve(blob.size ? blob : null);
        };
        recorder.stop();
      }),
    [],
  );

  return { supported, recording, error, start, stop };
}
