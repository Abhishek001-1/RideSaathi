/**
 * Downloads the on-device translation models into Cache Storage, checks every file's
 * SHA-256 against the manifests written by tools/offline-mt/export_indictrans2.py, and
 * reports progress per pack (Settings offers "Indian languages" and "English"). Each model
 * has its own cache and its manifest is stored last, so a cache with a manifest is complete.
 */
import workerUrl from "./worker?worker&url";
import {
  PACKS,
  RUNTIME_CACHE,
  WASM_URL,
  fileUrl,
  manifestUrl,
  modelCache,
  type ModelId,
  type ModelManifest,
  type PackId,
} from "./constants";

export { PACKS, type ModelId, type PackId } from "./constants";
export const WORKER_URL = workerUrl;
/** The runtime and worker code, cached too so a cold offline start can run the model. */
const RUNTIME_URLS = [WASM_URL, new URL(workerUrl, location.origin).href];

export type ModelStatus =
  | { state: "checking" }
  | { state: "absent"; bytes: number | null }
  | { state: "downloading"; loaded: number; total: number }
  | { state: "ready"; bytes: number }
  | { state: "error"; message: string }
  /** The server has no model to offer, or this browser can't store it. */
  | { state: "unavailable"; message: string };

const statuses: Record<PackId, ModelStatus> = { indic: { state: "checking" }, english: { state: "checking" } };
const listeners = new Set<() => void>();
const setStatus = (pack: PackId, s: ModelStatus) => {
  statuses[pack] = s;
  listeners.forEach((l) => l());
};
export const getPackStatus = (pack: PackId) => statuses[pack];
export function subscribeModelStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Models whose pack is installed. */
export function readyModels(): Set<ModelId> {
  const ready = new Set<ModelId>();
  for (const pack of Object.keys(PACKS) as PackId[]) {
    if (statuses[pack].state === "ready") PACKS[pack].forEach((m) => ready.add(m));
  }
  return ready;
}

const supported = () => typeof caches !== "undefined" && typeof crypto !== "undefined" && !!crypto.subtle;
const totalBytes = (m: ModelManifest) => Object.values(m.files).reduce((n, f) => n + f.bytes, 0);

async function installedManifest(id: ModelId): Promise<ModelManifest | null> {
  // caches.match with cacheName doesn't create the cache (caches.open would, after a removal).
  const hit = await caches.match(manifestUrl(id), { cacheName: modelCache(id) });
  return hit ? ((await hit.json()) as ModelManifest) : null;
}

async function refreshPack(pack: PackId): Promise<void> {
  if (statuses[pack].state === "downloading") return;
  if (!supported()) {
    setStatus(pack, { state: "unavailable", message: "This browser can't store files for offline use." });
    return;
  }
  const installed = await Promise.all(PACKS[pack].map((id) => installedManifest(id).catch(() => null)));
  if (installed.every(Boolean)) {
    setStatus(pack, { state: "ready", bytes: installed.reduce((n, m) => n + totalBytes(m!), 0) });
    return;
  }
  try {
    let bytes = 0;
    for (const id of PACKS[pack]) {
      const res = await fetch(manifestUrl(id), { cache: "no-cache" });
      if (!res.ok) throw new Error(String(res.status));
      bytes += totalBytes((await res.json()) as ModelManifest);
    }
    setStatus(pack, { state: "absent", bytes });
  } catch {
    setStatus(
      pack,
      navigator.onLine ? { state: "unavailable", message: "Not available from this server yet." } : { state: "absent", bytes: null },
    );
  }
}

let refreshing: Promise<void> | null = null;
/** Works out each pack's status: installed, or what a download would cost. */
export function refreshModelStatus(): Promise<void> {
  refreshing ??= Promise.all((Object.keys(PACKS) as PackId[]).map(refreshPack))
    .then(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

async function fetchWithProgress(url: string, onBytes: (n: number) => void, signal: AbortSignal): Promise<Blob> {
  const res = await fetch(url, { signal, cache: "no-cache" });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}): ${url}`);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(value.byteLength);
  }
  return new Blob(parts);
}

const controllers = new Map<PackId, AbortController>();
export const isDownloading = () => controllers.size > 0;

/** Downloads and verifies every file of a pack. Resolves when installed; rejects on error. */
export async function downloadPack(pack: PackId): Promise<void> {
  if (controllers.has(pack)) return;
  const controller = new AbortController();
  controllers.set(pack, controller);
  const { signal } = controller;
  const ids = PACKS[pack];
  try {
    const manifests: ModelManifest[] = [];
    for (const id of ids) {
      const manifest = (await (await fetch(manifestUrl(id), { cache: "no-cache", signal })).json()) as ModelManifest;
      if (manifest.format !== 1) throw new Error("This app version can't read the offline model; update the app.");
      manifests.push(manifest);
    }
    const total = manifests.reduce((n, m) => n + totalBytes(m), 0);
    const estimate = await navigator.storage?.estimate?.();
    if (estimate?.quota && estimate.usage !== undefined && estimate.quota - estimate.usage < total * 1.1) {
      throw new Error(`Not enough space: ${Math.round(total / 1e6)} MB needed.`);
    }
    await navigator.storage?.persist?.().catch(() => false);
    let loaded = 0;
    setStatus(pack, { state: "downloading", loaded, total });

    const runtime = await caches.open(RUNTIME_CACHE);
    for (const url of RUNTIME_URLS) {
      if (await runtime.match(url)) continue;
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
      await runtime.put(url, res);
    }
    for (const [i, id] of ids.entries()) {
      const manifest = manifests[i];
      await caches.delete(modelCache(id)); // no half-old, half-new model
      const cache = await caches.open(modelCache(id));
      for (const file of Object.values(manifest.files)) {
        const url = fileUrl(id, file);
        const blob = await fetchWithProgress(url, (n) => setStatus(pack, { state: "downloading", loaded: (loaded += n), total }), signal);
        if (blob.size !== file.bytes || hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())) !== file.sha256) {
          throw new Error(`${file.path} arrived damaged. Try again.`);
        }
        await cache.put(url, new Response(blob));
      }
      await cache.put(manifestUrl(id), new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/json" } }));
    }
    setStatus(pack, { state: "ready", bytes: total });
  } catch (err) {
    await Promise.all(ids.map((id) => caches.delete(modelCache(id)).catch(() => undefined)));
    const cancelled = signal.aborted;
    setStatus(pack, cancelled ? { state: "absent", bytes: null } : { state: "error", message: err instanceof Error ? err.message : String(err) });
    if (cancelled) void refreshPack(pack);
    else throw err;
  } finally {
    controllers.delete(pack);
  }
}

export const cancelDownload = (pack: PackId) => controllers.get(pack)?.abort();

export async function deletePack(pack: PackId): Promise<void> {
  cancelDownload(pack);
  await Promise.all(PACKS[pack].map((id) => caches.delete(modelCache(id))));
  await refreshPack(pack);
  if (readyModels().size === 0 && !isDownloading()) await caches.delete(RUNTIME_CACHE);
}
