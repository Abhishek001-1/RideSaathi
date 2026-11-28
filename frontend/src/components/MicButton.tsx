interface Props {
  active: boolean;
  onClick: () => void;
  label: string;
  size?: "lg" | "md";
  disabled?: boolean;
}

export function MicButton({ active, onClick, label, size = "lg", disabled }: Props) {
  return (
    <button
      type="button"
      className={`mic mic-${size} ${active ? "mic-active" : ""}`}
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      disabled={disabled}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Z" />
        <path d="M19 11a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V20H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.08A7 7 0 0 0 19 11Z" />
      </svg>
    </button>
  );
}
