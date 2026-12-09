/**
 * Runs IndicConformer off the main thread. Reads the model only from Cache Storage (put there by
 * store.ts), so it works with no network. Messages:
 *   → { type: "warm" }                                   ← { type: "warmed" } | { type: "warm-failed", message }
 *   → { type: "load", cache, base }                      ← { type: "loaded", ms } | { type: "error", message }
 *   → { type: "transcribe", id, wav: ArrayBuffer, lang }  ← { type: "result", id, text, confidence, ms }
 */
import * as ort from "onnxruntime-web/wasm";
import ortMjs from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import type { SttManifest } from "./core";
import { warmUpRuntime } from "../warmUp";
import { createEngine, type Engine } from "./engine";

/** This file runs as a dedicated worker; the DOM typings describe `self` as a window. */
const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg);

// Our own copies of the runtime (served from /assets, cached by the service worker), never a CDN.
// `?r=2`: a new address, so browsers drop a copy cached before nginx served .mjs as JavaScript
// (assets are cached as immutable). Bump it if these files ever need refetching again.
const fresh = (url: string) => `${url}${url.includes("?") ? "&" : "?"}r=2`;
ort.env.wasm.wasmPaths = { mjs: fresh(ortMjs), wasm: fresh(ortWasm) };
// Threads need cross-origin isolation (COOP/COEP headers); otherwise ONNX Runtime uses one.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;

let engine: Promise<Engine> | null = null;

async function load(cacheName: string, base: string): Promise<Engine> {
  const cache = await caches.open(cacheName);
  const bytes = async (path: string) => {
    const r = await cache.match(base + path);
    if (!r) throw new Error("Offline speech model is not downloaded");
    return r;
  };
  const manifest = (await (await bytes("manifest.json")).json()) as SttManifest;
  const decoder = new Uint8Array(await (await bytes(manifest.files.decoder.path)).arrayBuffer());
  const encoder = new Uint8Array(await (await bytes(manifest.files.encoder.path)).arrayBuffer());
  const english = manifest.files.english;
  const loadEnglish = english ? async () => new Uint8Array(await (await bytes(english.path)).arrayBuffer()) : undefined;
  return createEngine(ort, manifest, encoder, decoder, loadEnglish);
}

const message = (err: unknown) => String((err as Error)?.message ?? err);

self.onmessage = async ({ data: msg }: MessageEvent) => {
  const started = performance.now();
  if (msg.type === "warm") {
    try {
      await warmUpRuntime(ort);
      post({ type: "warmed" });
    } catch (err) {
      // ONNX Runtime won't retry a failed start in this worker: the store replaces it.
      post({ type: "warm-failed", message: message(err) });
    }
  } else if (msg.type === "load") {
    try {
      engine ??= load(msg.cache, msg.base);
      await engine;
      post({ type: "loaded", ms: performance.now() - started });
    } catch (err) {
      engine = null;
      post({ type: "error", message: message(err) });
    }
  } else if (msg.type === "transcribe") {
    try {
      if (!engine) throw new Error("Offline speech model is not loaded");
      const r = await (await engine).transcribe(msg.wav, msg.lang);
      post({ type: "result", id: msg.id, ...r, ms: performance.now() - started });
    } catch (err) {
      post({ type: "error", id: msg.id, message: message(err) });
    }
  }
};
