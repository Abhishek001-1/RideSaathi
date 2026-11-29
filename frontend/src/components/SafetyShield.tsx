import { useLongPress } from "../hooks/useLongPress";

export type SosState = "none" | "sending" | "sent" | "failed";

interface Props {
  onTrigger: () => void;
  /** Retry the last alert after a failure. */
  onRetry: () => void;
  state: SosState;
}

/**
 * Long-press for 2 seconds to silently share live location.
 * Feedback stays discreet: a small dot (green = sent, red = failed) plus a vibration
 * pattern the passenger can feel. A failed alert is retried by tapping the red dot.
 */
export function SafetyShield({ onTrigger, onRetry, state }: Props) {
  const { progress, handlers } = useLongPress(onTrigger, 2000);
  return (
    <div className="shield-wrap">
      <button
        type="button"
        className="shield"
        aria-label="Safety: hold for 2 seconds to share live location"
        title="Hold 2 seconds to share live location"
        {...handlers}
        style={{ ["--p" as string]: progress }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2 4 5v6c0 5.25 3.4 10.16 8 11.4 4.6-1.24 8-6.15 8-11.4V5l-8-3Z" />
        </svg>
        {state === "sent" && <span className="sos-dot" role="status" aria-label="Location shared" />}
        {state === "sending" && <span className="sos-dot sos-dot-sending" role="status" aria-label="Sending alert" />}
      </button>
      {state === "failed" && (
        <button type="button" className="sos-retry" onClick={onRetry} aria-label="Alert not sent. Tap to retry.">
          <span className="sos-dot sos-dot-failed" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
