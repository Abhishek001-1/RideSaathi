import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { LangCode, NavRoute, RouteStep } from "../api/types";
import { Icon } from "./Icon";

interface Props {
  driverLang: LangCode;
  passengerLang: LangCode;
  /** Speak a turn instruction to the driver. */
  onAnnounce: (step: RouteStep) => void;
}

const SIM_SPEED_M_PER_TICK = 50;
const TICK_MS = 700;

/**
 * Navigation demo: follows a mocked shared route and announces each turn to
 * the driver, in their language, 100 m before it.
 */
export function NavPanel({ driverLang, passengerLang, onAnnounce }: Props) {
  const [route, setRoute] = useState<NavRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [travelled, setTravelled] = useState(0);
  const announced = useRef<Set<number>>(new Set());
  const onAnnounceRef = useRef(onAnnounce);
  onAnnounceRef.current = onAnnounce;

  const load = async () => {
    setError(null);
    try {
      const r = await api.route(driverLang, passengerLang);
      setRoute(r);
      setTravelled(0);
      announced.current = new Set();
      setRunning(true);
    } catch {
      setError("Route unavailable offline. Give directions by voice.");
    }
  };

  // Cumulative distance at which each step's manoeuvre happens.
  const marks = route
    ? route.steps.reduce<number[]>((acc, s) => [...acc, (acc[acc.length - 1] ?? 0) + s.distance_m], [])
    : [];

  useEffect(() => {
    if (!running || !route) return;
    const id = window.setInterval(() => {
      setTravelled((d) => Math.min(route.total_distance_m, d + SIM_SPEED_M_PER_TICK));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, route]);

  useEffect(() => {
    if (!route) return;
    // The manoeuvre at the end of step i is the next step's instruction.
    marks.forEach((mark, i) => {
      const next = route.steps[i + 1];
      if (!next || announced.current.has(i)) return;
      if (travelled >= mark - route.announce_ahead_m) {
        announced.current.add(i);
        onAnnounceRef.current(next);
      }
    });
    if (travelled >= route.total_distance_m) setRunning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travelled, route]);

  if (!route) {
    return (
      <div className="nav nav-empty">
        <button type="button" className="nav-start" onClick={load}>
          <Icon name="route" size={18} />
          <span>
            <strong>Turn-by-turn for the driver</strong>
            <span className="muted small"> · sample route</span>
          </span>
        </button>
        {error && <span className="muted small">{error}</span>}
      </div>
    );
  }

  const currentIdx = Math.max(0, marks.findIndex((m) => travelled < m));
  const next = route.steps[currentIdx + 1];
  const toNext = Math.max(0, Math.round((marks[currentIdx] ?? 0) - travelled));
  const pct = Math.round((travelled / route.total_distance_m) * 100);

  return (
    <div className="nav">
      <div className="nav-top">
        <strong className="nav-dest">
          <Icon name="route" size={16} /> {route.destination}
        </strong>
        <button type="button" className="link" onClick={() => setRunning((r) => !r)} disabled={pct >= 100}>
          {running ? "Pause" : pct >= 100 ? "Arrived" : "Resume"}
        </button>
      </div>
      <div className="progress">
        <div style={{ width: `${pct}%` }} />
      </div>
      {next ? (
        <div className="nav-next">
          In {toNext} m: <span lang={passengerLang}>{next.passenger_text}</span> ({next.road})
        </div>
      ) : (
        <div className="nav-next">{pct >= 100 ? "You have arrived." : "Continue to destination."}</div>
      )}
    </div>
  );
}
