import { useLongPress } from "../hooks/useLongPress";

interface Props {
  onTrigger: () => void;
  active: boolean;
}

/** Long-press for 2 seconds to silently share live location. Shows only a small green dot when sent. */
export function SafetyShield({ onTrigger, active }: Props) {
  const { progress, handlers } = useLongPress(onTrigger, 2000);
  return (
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
      {active && <span className="sos-dot" aria-label="Location shared" />}
    </button>
  );
}
