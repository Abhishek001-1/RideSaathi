import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the API runs on :8000; in Docker nginx proxies /api instead.
export default defineConfig({
  plugins: [react()],
  // The offline translator runs in a module worker (onnxruntime-web is an ES module).
  worker: { format: "es" },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: process.env.VITE_API_PROXY ?? "http://localhost:8000", changeOrigin: true },
    },
  },
});
