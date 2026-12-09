import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Cross-origin isolation, as in production: lets offline speech-to-text run multi-threaded.
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" };

// In development the API runs on :8000; in Docker nginx proxies /api instead.
export default defineConfig({
  plugins: [react()],
  // The offline translator runs in a module worker (onnxruntime-web is an ES module).
  // onnxruntime-web (offline speech) loads its own .wasm/.mjs files: don't pre-bundle it.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
  server: {
    port: 5173,
    headers: isolation,
    proxy: {
      "/api": { target: process.env.VITE_API_PROXY ?? "http://localhost:8000", changeOrigin: true },
    },
  },
  preview: { headers: isolation },
});
