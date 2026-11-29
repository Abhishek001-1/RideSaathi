import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "./Icon";

interface Props {
  /** Sub-pages show a back arrow and a page title instead of the brand. */
  title?: string;
  back?: boolean;
  right?: ReactNode;
}

export function TopBar({ title, back = false, right }: Props) {
  const navigate = useNavigate();
  return (
    <header className="topbar">
      {back ? (
        <div className="topbar-title">
          <button
            type="button"
            className="icon-btn icon-btn-ghost"
            aria-label="Back"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
          >
            <Icon name="back" size={22} />
          </button>
          <h1>{title}</h1>
        </div>
      ) : (
        <Link to="/" className="brand">
          <img src="/favicon.svg" alt="" width={30} height={30} />
          <span>{title ?? "RideSaathi"}</span>
        </Link>
      )}
      <div className="topbar-right">{right}</div>
    </header>
  );
}
