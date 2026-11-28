import { Link } from "react-router-dom";

export function TopBar({ title = "RideSaathi", right }: { title?: string; right?: React.ReactNode }) {
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <img src="/favicon.svg" alt="" width={28} height={28} />
        <span>{title}</span>
      </Link>
      <div className="topbar-right">{right}</div>
    </header>
  );
}
