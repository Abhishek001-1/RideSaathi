import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AppProvider } from "./state/AppContext";
import SplashCursor from "./components/SplashCursor";
import "./styles.css";

// Cursor effects: SplashCursor paints fluid behind the page; the item under the mouse gets a spotlight (styles.css).
const PLATE = ".btn, .icon-btn, .lang-btn, .quick-btn, .seg button, .list-row, .card-link, .link, .chip, .turn-opt";
document.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  document.documentElement.classList.add("has-pointer");
  const el = (e.target as Element).closest<HTMLElement>(PLATE);
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}, { passive: true });

// Installable app + offline shell. Only in production builds, so dev reloads stay fresh.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SplashCursor />
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
