/// <reference lib="webworker" />
/**
 * Runs the on-device models off the main thread. Files come from Cache Storage (written by
 * modelStore.ts), so it works with no network at all. Models load on first use; at most
 * two stay in memory (an English ride needs English -> Indian and Indian -> English).
 */
import * as ort from "onnxruntime-web/wasm";
import { RUNTIME_CACHE, WASM_URL, fileUrl, manifestUrl, modelCache, type ModelId, type ModelManifest } from "./constants";
import { Seq2SeqEngine } from "./engine";
import type { SpmModelJson } from "./sentencepiece";
import { IndicTransTokenizer } from "./tokenizer";
import { translateWith } from "./translator";
import { warmUpRuntime } from "./warmUp";

/** `src` and `tgt` are FLORES tags. `warm`: start the runtime only (no model), see warmUp.ts. */
export type WorkerRequest = { id: number; model: ModelId; text: string; src: string; tgt: string } | { id: number; warm: true };
export type WorkerResponse = { id: number; translation: string } | { id: number; error: string; name: string };

declare const self: DedicatedWorkerGlobalScope;

const MAX_LOADED = 2;

async function cached(cacheName: string, url: string): Promise<Response> {
  const hit = await caches.match(url, { cacheName });
  if (hit) return hit;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Missing offline file: ${url}`);
  return res;
}

let runtimeReady: Promise<void> | null = null;
function initRuntime(): Promise<void> {
  runtimeReady ??= (async () => {
    ort.env.wasm.wasmBinary = await (await cached(RUNTIME_CACHE, WASM_URL)).arrayBuffer();
    // Threads need cross-origin isolation (SharedArrayBuffer).
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  })().catch((err) => {
    runtimeReady = null;
    throw err;
  });
  return runtimeReady;
}

async function load(id: ModelId) {
  await initRuntime();
  const cache = modelCache(id);
  const manifest = (await (await cached(cache, manifestUrl(id))).json()) as ModelManifest;
  const file = (key: keyof ModelManifest["files"]) => cached(cache, fileUrl(id, manifest.files[key]));
  const [encoder, decoder, spm, srcVocab, tgtVocab] = await Promise.all([
    file("encoder").then((r) => r.arrayBuffer()),
    file("decoder").then((r) => r.arrayBuffer()),
    file("srcSpm").then((r) => r.json() as Promise<SpmModelJson>),
    file("srcVocab").then((r) => r.json() as Promise<Record<string, number>>),
    file("tgtVocab").then((r) => r.json() as Promise<Record<string, number>>),
  ]);
  const engine = await Seq2SeqEngine.create(ort, new Uint8Array(encoder), new Uint8Array(decoder), manifest.config);
  return { engine, tokenizer: new IndicTransTokenizer(spm, srcVocab, tgtVocab, manifest.config) };
}

type Loaded = Awaited<ReturnType<typeof load>>;
/** Insertion order = least recently used first. */
const models = new Map<ModelId, Promise<Loaded>>();

async function getModel(id: ModelId): Promise<Loaded> {
  let model = models.get(id);
  if (model) {
    models.delete(id); // move to most recently used
  } else {
    while (models.size >= MAX_LOADED) {
      const [oldest, p] = models.entries().next().value!;
      models.delete(oldest);
      await p.then((m) => m.engine.release()).catch(() => undefined);
    }
    model = load(id).catch((err) => {
      models.delete(id); // a failed load must not stick
      throw err;
    });
  }
  models.set(id, model);
  return model;
}

let queue: Promise<unknown> = Promise.resolve();

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  const { id } = req;
  // One translation at a time: the sessions are not re-entrant.
  queue = queue.then(async () => {
    try {
      if ("warm" in req) {
        await initRuntime();
        await warmUpRuntime(ort);
        self.postMessage({ id, translation: "" } satisfies WorkerResponse);
        return;
      }
      const { model, text, src, tgt } = req;
      const translation = await translateWith(await getModel(model), text, src, tgt);
      self.postMessage({ id, translation } satisfies WorkerResponse);
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      self.postMessage({ id, error: e.message, name: e.name } satisfies WorkerResponse);
    }
  });
};
