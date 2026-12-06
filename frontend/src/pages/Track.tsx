import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { ApiError, api } from "../api/client";
import type { TrackInfo } from "../api/types";
import { formatPhone } from "../utils/phone";

const REFRESH_MS = 5000;

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** The map: latest position as a pulsing dot, and the path seen while this page is open. */
function LiveMap({ lat, lng }: { lat: number; lng: number }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const dot = useRef<L.Marker | null>(null);
  const path = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([lat, lng], 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    const icon = L.divIcon({ className: "track-dot", html: "<span></span>", iconSize: [22, 22] });
    dot.current = L.marker([lat, lng], { icon, keyboard: false }).addTo(m);
    path.current = L.polyline([[lat, lng]], { color: "#c0392b", weight: 4, opacity: 0.7 }).addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // Created once; later positions move the dot below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !dot.current || !path.current) return;
    const here = L.latLng(lat, lng);
    if (dot.current.getLatLng().equals(here)) return;
    dot.current.setLatLng(here);
    path.current.addLatLng(here);
    // Follow the passenger unless they are still in view.
    if (!m.getBounds().pad(-0.2).contains(here)) m.panTo(here);
  }, [lat, lng]);

  return <div ref={box} className="track-map" role="img" aria-label="Map with the passenger's latest location" />;
}

/**
 * Public page a trusted contact opens from the SOS message (/track/<token>).
 * No setup or login: the link is the secret. Shows the location only while the alert is active.
 */
export default function Track() {
  const { token = "" } = useParams();
  const [info, setInfo] = useState<TrackInfo | null>(null);
  const [error, setError] = useState<"unknown" | "offline" | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const load = async () => {
      try {
        const next = await api.track(token);
        if (stop) return;
        setInfo(next);
        setError(null);
        if (next.status !== "active") return; // Nothing more will change.
      } catch (e) {
        if (stop) return;
        if (e instanceof ApiError && e.status === 404) {
          setError("unknown");
          return;
        }
        setError("offline"); // Keep the last position and try again.
      }
      timer = window.setTimeout(load, REFRESH_MS);
    };
    void load();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      window.clearInterval(tick);
    };
  }, [token]);

  useEffect(() => {
    document.title = "Live location · RideSaathi";
  }, []);

  if (error === "unknown") {
    return (
      <main className="page track">
        <h1>This link isn't valid</h1>
        <p className="muted">Check that you opened the whole link from the message.</p>
      </main>
    );
  }
  if (!info) return <main className="page track center muted">Loading live location…</main>;

  const name = info.passenger_name || "The passenger";
  const phone = info.passenger_phone;
  const hasPos = info.status === "active" && info.lat !== null && info.lng !== null;
  const stale = info.updated_at ? now - new Date(info.updated_at).getTime() > 2 * 60_000 : false;

  return (
    <main className="page track">
      <header className="track-head">
        <img src="/favicon.svg" alt="" width={28} height={28} />
        <span className="track-brand">RideSaathi · Live location</span>
      </header>

      {info.is_test && <div className="notice notice-warn">This is a test alert. Nobody is in danger.</div>}

      {info.status === "active" && (
        <section className="track-alert" role="alert">
          <h1>{name} feels unsafe</h1>
          <p>They are sharing their live location with you during a ride. Please call them now.</p>
        </section>
      )}
      {info.status === "safe" && (
        <section className="track-safe" role="status">
          <h1>{name} is safe</h1>
          <p>They marked themselves safe, so their location is no longer shared.</p>
        </section>
      )}
      {info.status === "expired" && (
        <section className="track-ended" role="status">
          <h1>This link has ended</h1>
          <p>The ride is over, so {name}'s location is no longer shared.</p>
        </section>
      )}

      {hasPos && <LiveMap lat={info.lat!} lng={info.lng!} />}
      {info.status === "active" && !hasPos && <p className="muted">Waiting for the first location from {name}'s phone…</p>}

      {info.status === "active" && (
        <div className="track-meta small">
          {info.updated_at && (
            <span className={stale ? "track-stale" : "muted"}>
              Updated {ago(info.updated_at, now)}
              {stale && " · their phone may have lost signal"}
            </span>
          )}
          {error === "offline" && <span className="track-stale">Can't refresh. Check your internet.</span>}
          {info.destination && <span className="muted">Going to: {info.destination}</span>}
        </div>
      )}

      <div className="track-actions">
        {phone && (
          <a className="btn btn-primary" href={`tel:${phone}`}>
            📞 Call {name} ({formatPhone(phone)})
          </a>
        )}
        {info.status === "active" && (
          <a className="btn btn-danger" href="tel:112">
            🚨 Call 112 (emergency)
          </a>
        )}
        {hasPos && (
          <a
            className="btn"
            href={`https://www.google.com/maps/search/?api=1&query=${info.lat},${info.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            Open in Google Maps
          </a>
        )}
      </div>
    </main>
  );
}
