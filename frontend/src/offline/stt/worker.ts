/**
 * Runs IndicConformer off the main thread. Reads the model only from Cache Storage (put there by
 * store.ts), so it works with no network. Messages:
 *   → { type: "warm" }                                   ← { type: "warmed" } | { type: "warm-failed", message }
 *   → { type: "load", cache, base }                      ← { type: "loaded", ms } | { type: "error", message }
 *   → { type: "transcribe", id, wav: ArrayBuffer, lang }  ← { type: "result", id, text, confidence, ms }
 *   → { type: "prepare", lang }                          (loads what lang needs; errors show up on transcribe)
 */
import * as ort from "onnxruntime-web/wasm";
import type { SttManifest } from "./core";
import { setUpRuntime } from "../ortRuntime";
import { warmUpRuntime } from "../warmUp";
import { createEngine, type Engine } from "./engine";

/** This file runs as a dedicated worker; the DOM typings describe `self` as a window. */
const post = (msg: unknown) => (self as unknown as Worker).postMessage(msg);

// Threads need cross-origin isolation (COOP/COEP headers); otherwise ONNX Runtime uses one.
const THREADS = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
// The runtime's own files come from Cache Storage, never the network once stored (ortRuntime.ts).
const runtime = () => setUpRuntime(ort, THREADS);

let engine: Promise<Engine> | null = null;

async function load(cacheName: string, base: string): Promise<Engine> {
  await runtime();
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
      await runtime();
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
  } else if (msg.type === "prepare") {
    if (engine) await (await engine).prepare(msg.lang).catch(() => undefined);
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
