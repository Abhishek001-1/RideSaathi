/**
 * Offline speech model on this phone: download (with progress), status, removal, and one shared
 * worker that runs it. The worker is loaded only while something needs it (a ride that is offline,
 * the Settings test) and closed shortly after, so the ~600 MB model isn't kept in memory.
 */
import type { LangCode } from "../../api/types";
import type { SttManifest, Transcript } from "./core";

const BASE = (import.meta.env.VITE_OFFLINE_STT_URL || "/models/indic-conformer/").replace(/\/?$/, "/");
const CACHE_PREFIX = "rs-stt-";
const INSTALLED_KEY = "rs.offlineStt";
const IDLE_CLOSE_MS = 20_000;

export type ModelState =
  | { status: "checking" }
  | { status: "absent" }
  | { status: "downloading"; loaded: number; total: number }
  | { status: "installed"; version: string; bytes: number }
  | { status: "error"; message: string };

export type EngineState = "idle" | "loading" | "ready" | "failed";

interface Installed {
  version: string;
  bytes: number;
  base: string;
  langs: string[];
}

// --- Tiny store --------------------------------------------------------------------------------

let model: ModelState = { status: "checking" };
let engine: EngineState = "idle";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const setModel = (s: ModelState) => ((model = s), emit());
const setEngine = (s: EngineState) => ((engine = s), emit());

export const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const getModelState = () => model;
export const getEngineState = () => engine;

const readInstalled = (): Installed | null => {
  try {
    return JSON.parse(localStorage.getItem(INSTALLED_KEY) ?? "null");
  } catch {
    return null;
  }
};
const cacheName = (version: string) => CACHE_PREFIX + version;

/** Languages the installed model can hear (empty when not installed). */
export const installedLangs = (): string[] => (model.status === "installed" ? readInstalled()?.langs ?? [] : []);

/** Is the model fully in Cache Storage? (Storage can be cleared by the browser or the user.) */
async function verify() {
  const inst = readInstalled();
  if (!inst || inst.base !== BASE || !("caches" in window)) return setModel({ status: "absent" });
  try {
    const cache = await caches.open(cacheName(inst.version));
    const manifest = await cache.match(`${BASE}manifest.json`);
    const m = manifest && ((await manifest.json()) as SttManifest);
    const files = m ? await Promise.all(Object.values(m.files).map((f) => cache.match(BASE + f.path))) : [];
    if (m && files.every(Boolean)) return setModel({ status: "installed", version: inst.version, bytes: inst.bytes });
  } catch {
    /* treated as not installed */
  }
  localStorage.removeItem(INSTALLED_KEY);
  setModel({ status: "absent" });
}
if (typeof window !== "undefined") void verify();

// --- Download ----------------------------------------------------------------------------------

let abort: AbortController | null = null;

async function fetchInto(cache: Cache, url: string, expected: number, signal: AbortSignal, onBytes: (n: number) => void) {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  // Streamed straight into storage (never held in memory), counting bytes on the way.
  let size = 0;
  const counted = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        size += chunk.length;
        onBytes(chunk.length);
        ctl.enqueue(chunk);
      },
    }),
  );
  await cache.put(url, new Response(counted, { headers: { "Content-Type": "application/octet-stream" } }));
  if (size !== expected) {
    await cache.delete(url);
    throw new Error("Download was incomplete. Please try again.");
  }
}

/** Download (or update) the model. Resolves when it is stored and has loaded once. */
export async function downloadModel(): Promise<void> {
  if (model.status === "downloading") return;
  abort = new AbortController();
  const { signal } = abort;
  let name = "";
  try {
    const manifestRes = await fetch(`${BASE}manifest.json`, { signal, cache: "no-store" });
    if (!manifestRes.ok) throw new Error("The offline speech model isn't available on the server yet.");
    const manifestText = await manifestRes.text();
    const m = JSON.parse(manifestText) as SttManifest;
    const files = Object.values(m.files);
    const total = files.reduce((n, f) => n + f.bytes, 0);

    await navigator.storage?.persist?.().catch(() => false);
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    if (est?.quota !== undefined && est.usage !== undefined && est.quota - est.usage < total * 1.1) {
      throw new Error(`Not enough free space: about ${Math.ceil(total / 1e6)} MB is needed.`);
    }

    name = cacheName(m.version);
    const cache = await caches.open(name);
    let loaded = 0;
    let shownAt = 0;
    setModel({ status: "downloading", loaded, total });
    for (const f of files) {
      await fetchInto(cache, BASE + f.path, f.bytes, signal, (n) => {
        loaded += n;
        if (performance.now() - shownAt < 250) return;
        shownAt = performance.now();
        setModel({ status: "downloading", loaded, total });
      });
    }
    // The manifest goes in last: its presence means every file is there.
    await cache.put(`${BASE}manifest.json`, new Response(manifestText, { headers: { "Content-Type": "application/json" } }));
    const installed: Installed = { version: m.version, bytes: total, base: BASE, langs: Object.keys(m.languages) };
    localStorage.setItem(INSTALLED_KEY, JSON.stringify(installed));
    for (const key of await caches.keys()) if (key.startsWith(CACHE_PREFIX) && key !== name) await caches.delete(key);
    closeWorker();
    setModel({ status: "installed", version: m.version, bytes: total });

    // Load it once now, while online: proves it runs on this phone and caches the runtime files.
    const release = acquireEngine();
    try {
      await ready();
    } finally {
      release();
    }
  } catch (err) {
    const inst = readInstalled();
    if (name && (!inst || cacheName(inst.version) !== name)) await caches.delete(name).catch(() => false);
    // Stored fine but failed to start: the engine state says so. Otherwise go back to the previous model, if any.
    const stored = model.status === "installed";
    if (!stored) await verify();
    if (signal.aborted) return;
    // Private/incognito windows report a large quota but hold only a little, so this shows up only here.
    const full = (err as Error)?.name === "QuotaExceededError";
    const message = full
      ? "The browser has no room to store it. Private/incognito windows can't keep it: open RideSaathi in a normal window, and free some disk space if needed."
      : (err as Error)?.message || "Download failed.";
    if (!stored && model.status !== "installed") setModel({ status: "error", message });
    throw err;
  } finally {
    abort = null;
  }
}

export const cancelDownload = () => abort?.abort();

/** The hosted model's version, or null when it can't be reached. */
export async function remoteVersion(): Promise<string | null> {
  try {
    const r = await fetch(`${BASE}manifest.json`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as SttManifest).version : null;
  } catch {
    return null;
  }
}

export async function removeModel() {
  closeWorker();
  localStorage.removeItem(INSTALLED_KEY);
  for (const key of await caches.keys()) if (key.startsWith(CACHE_PREFIX)) await caches.delete(key);
  setModel({ status: "absent" });
}

// --- Engine (worker) ---------------------------------------------------------------------------

let worker: Worker | null = null;
/** Why the engine last failed to start, shown to the user. */
let startError = "";
let loadPromise: Promise<void> | null = null;
let loadDone: { resolve: () => void; reject: (e: Error) => void } | null = null;
let users = 0;
/** Screens that want the runtime ready (not the model) in case the connection drops. */
let warmUsers = 0;
let idleTimer = 0;
const FILES_DIDNT_LOAD =
  "Offline speech couldn't start: its files didn't load. Open a ride once with internet, then try again.";
let nextId = 1;
const pending = new Map<number, { resolve: (t: Transcript) => void; reject: (e: Error) => void }>();

function closeWorker() {
  window.clearTimeout(idleTimer);
  worker?.terminate();
  worker = null;
  loadPromise = null;
  loadDone = null;
  pending.forEach((p) => p.reject(new Error("Offline speech stopped")));
  pending.clear();
  if (engine !== "failed") setEngine("idle");
}

function failStart(message: string) {
  startError = message;
  const done = loadDone;
  setEngine("failed");
  closeWorker();
  done?.reject(new Error(message));
}

/**
 * The worker, started if needed. A new worker first warms ONNX Runtime: its code and WebAssembly
 * are fetched now, so the model can still start after the connection drops (dev servers and a
 * service worker that hasn't cached them yet can't serve them then).
 */
function spawn(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker = w;
  w.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    if (msg.type === "loaded") {
      setEngine("ready");
      loadDone?.resolve();
      loadDone = null;
    } else if (msg.type === "warm-failed") {
      // Keep nothing half-started: the next spawn tries again.
      if (!loadDone && !pending.size && worker === w) closeWorker();
    } else if (msg.type === "result") {
      pending.get(msg.id)?.resolve({ text: msg.text, confidence: msg.confidence });
      pending.delete(msg.id);
    } else if (msg.type === "error") {
      if (msg.id === undefined) failStart(msg.message);
      else {
        pending.get(msg.id)?.reject(new Error(msg.message));
        pending.delete(msg.id);
      }
    }
  };
  // A worker whose script can't be fetched fails with an empty message. While only warming
  // (nothing waits on it), just drop it: the next spawn tries again.
  w.onerror = (e) => {
    if (loadDone || pending.size) failStart(e.message || FILES_DIDNT_LOAD);
    else if (worker === w) closeWorker();
  };
  w.postMessage({ type: "warm" });
  return w;
}

function startWorker(): Promise<void> {
  const inst = readInstalled();
  if (!inst || model.status !== "installed") return Promise.reject(new Error("Offline speech model is not downloaded"));
  setEngine("loading");
  const w = spawn();
  return new Promise<void>((resolve, reject) => {
    loadDone = { resolve, reject };
    w.postMessage({ type: "load", cache: cacheName(inst.version), base: BASE });
  });
}

/**
 * Keep the runtime warm (about 20 MB, not the model) while the returned function hasn't been
 * called: a ride does this so offline speech can start after the connection drops.
 */
export function warmEngine(): () => void {
  warmUsers += 1;
  if (model.status === "installed") spawn();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    warmUsers -= 1;
    if (warmUsers === 0 && users === 0 && engine !== "loading" && engine !== "ready") closeWorker();
  };
}

/** Keep the engine loaded while the returned function hasn't been called. */
export function acquireEngine(): () => void {
  users += 1;
  window.clearTimeout(idleTimer);
  if (engine === "failed") setEngine("idle");
  if (!loadPromise && model.status === "installed") loadPromise = startWorker().catch(() => undefined);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    users -= 1;
    if (users > 0) return;
    idleTimer = window.setTimeout(() => {
      // Frees the model's memory; a ride still open gets a warm runtime back (we're online again).
      closeWorker();
      if (warmUsers > 0 && model.status === "installed") spawn();
    }, IDLE_CLOSE_MS);
  };
}

/** Wait until the engine has loaded (call acquireEngine first). */
export async function ready(): Promise<void> {
  if (!loadPromise) loadPromise = startWorker().catch(() => undefined);
  await loadPromise;
  if (engine !== "ready") throw new Error(startError || "Offline speech could not start on this phone");
}

/** Load what `lang` needs now (English has its own model), once the engine is loading or ready. */
export function prepareLang(lang: LangCode): void {
  if (worker && (engine === "loading" || engine === "ready")) worker.postMessage({ type: "prepare", lang });
}

/** Write down one WAV sentence in a model language (see modelLang in core.ts). */
export async function transcribe(wav: Blob, lang: LangCode, timeoutMs = 60_000): Promise<Transcript> {
  await ready();
  const id = nextId++;
  const buf = await wav.arrayBuffer();
  return new Promise<Transcript>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(id);
      reject(new Error("Offline speech took too long"));
    }, timeoutMs);
    pending.set(id, {
      resolve: (t) => (window.clearTimeout(timer), resolve(t)),
      reject: (e) => (window.clearTimeout(timer), reject(e)),
    });
    worker!.postMessage({ type: "transcribe", id, wav: buf, lang }, [buf]);
  });
}
