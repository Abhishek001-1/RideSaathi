import { useLongPress } from "../hooks/useLongPress";

export type SosState = "none" | "sending" | "sent" | "failed";

interface Props {
  onTrigger: () => void;
  /** Retry the last alert after a failure. */
  onRetry: () => void;
  /** Open the details of a sent alert (live sharing, "I'm safe"). */
  onOpenSent: () => void;
  state: SosState;
}

/**
 * Long-press for 2 seconds to silently share live location.
 * Feedback stays discreet: a small dot next to the shield (green = sent, red = failed)
 * plus a vibration pattern the passenger can feel. Tap the green dot to stop sharing,
 * tap the red dot to retry.
 */
export function SafetyShield({ onTrigger, onRetry, onOpenSent, state }: Props) {
  const { progress, handlers } = useLongPress(onTrigger, 2000);
  return (
    <div className="shield-wrap">
      {state === "sent" && (
        <button type="button" className="sos-retry" onClick={onOpenSent} aria-label="Location shared. Tap for options.">
          <span className="sos-dot sos-dot-inline" aria-hidden="true" />
        </button>
      )}
      {state === "failed" && (
        <button type="button" className="sos-retry" onClick={onRetry} aria-label="Alert not sent. Tap to retry.">
          <span className="sos-dot sos-dot-failed" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="shield"
        aria-label="Safety: hold for 2 seconds to share live location"
        title="Hold 2 seconds to share live location"
        {...handlers}
        onKeyDown={(e) => {
          // Keyboard alternative to the long press: hold Enter or Space.
          if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
            e.preventDefault();
            handlers.onPointerDown(e as unknown as React.PointerEvent);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === "Enter" || e.key === " ") handlers.onPointerUp();
        }}
        style={{ ["--p" as string]: progress }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2 4 5v6c0 5.25 3.4 10.16 8 11.4 4.6-1.24 8-6.15 8-11.4V5l-8-3Z" />
        </svg>
        {state === "sending" && <span className="sos-dot sos-dot-sending" role="status" aria-label="Sending alert" />}
      </button>
    </div>
  );
}
