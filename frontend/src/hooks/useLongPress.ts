import { useCallback, useRef, useState } from "react";

/** Fires `onComplete` after the element is held for `ms`. Returns handlers plus progress 0..1. */
export function useLongPress(onComplete: () => void, ms = 2000) {
  const [progress, setProgress] = useState(0);
  const startRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);

  const cancel = useCallback(() => {
    startRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    setProgress(0);
  }, []);

  const tick = useCallback(() => {
    if (startRef.current === null) return;
    const p = Math.min(1, (performance.now() - startRef.current) / ms);
    setProgress(p);
    if (p >= 1) {
      cancel();
      if (navigator.vibrate) navigator.vibrate(60);
      onComplete();
    } else {
      frameRef.current = requestAnimationFrame(tick);
    }
  }, [cancel, ms, onComplete]);

  const begin = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      startRef.current = performance.now();
      frameRef.current = requestAnimationFrame(tick);
    },
    [tick],
  );

  return {
    progress,
    handlers: {
      onPointerDown: begin,
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  };
}
