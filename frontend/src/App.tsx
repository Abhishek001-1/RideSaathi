import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Toasts } from "./components/Toasts";
import { History } from "./pages/History";
import { Home } from "./pages/Home";
import { Onboarding } from "./pages/Onboarding";
import { Ride } from "./pages/Ride";
import { Settings } from "./pages/Settings";
import { SosLog } from "./pages/SosLog";
import { Summary } from "./pages/Summary";
import { useApp } from "./state/AppContext";

/** Screens that need setup redirect to onboarding on first launch. */
function RequireProfile({ children }: { children: ReactNode }) {
  const { profile } = useApp();
  return profile ? <>{children}</> : <Navigate to="/welcome" replace />;
}

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="/welcome" element={<Onboarding />} />
        <Route path="/" element={<RequireProfile><Home /></RequireProfile>} />
        <Route path="/settings" element={<RequireProfile><Settings /></RequireProfile>} />
        <Route path="/ride/:id" element={<RequireProfile><Ride /></RequireProfile>} />
        <Route path="/summary/:id" element={<RequireProfile><Summary /></RequireProfile>} />
        <Route path="/history" element={<RequireProfile><History /></RequireProfile>} />
        <Route path="/sos" element={<RequireProfile><SosLog /></RequireProfile>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toasts />
    </div>
  );
}
