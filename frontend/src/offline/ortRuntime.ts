/**
 * ONNX Runtime's own files for the offline workers, kept in Cache Storage and handed to the
 * runtime from memory, so it never needs the network once they are stored.
 *
 * Why: the runtime loads its glue code (`.mjs`) with a dynamic import, and every helper thread is
 * a worker started from that same `.mjs` URL (`new Worker(new URL(import.meta.url))`). Some of
 * those loads happen only when a model loads, which is when the connection has dropped, and then
 * they work only if a browser cache happens to hold the file. Here the `.mjs` is stored with the
 * models and loaded from a blob: URL (so its threads start from the blob too), and the `.wasm`
 * is passed as bytes (`wasmBinary`).
 */
import type * as Ort from "onnxruntime-web";
import ortMjs from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

/** Shared by the speech and translation workers; no model removal deletes it (about 15 MB). */
const CACHE = "rs-ort-runtime-v1";
// Our own copies (served from /assets), never a CDN. `?r=2`: a new address, so browsers drop a copy
// cached before nginx served .mjs as JavaScript (assets are cached as immutable).
const fresh = (url: string) => new URL(`${url}${url.includes("?") ? "&" : "?"}r=2`, self.location.origin).href;
export const ORT_FILES = { mjs: fresh(ortMjs), wasm: fresh(ortWasm) };

async function stored(cache: Cache, url: string): Promise<Response> {
  const hit = await cache.match(url);
  if (hit) return hit;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Offline runtime file missing (${res.status}): ${url}`);
  await cache.put(url, res.clone()).catch(() => undefined); // full storage: still usable this time
  return res;
}

let ready: Promise<void> | null = null;

/** Point `ort` at the stored runtime. Once per worker, before the first session. */
export function setUpRuntime(ort: typeof Ort, numThreads: number): Promise<void> {
  ready ??= (async () => {
    const cache = await caches.open(CACHE);
    const [mjs, wasm] = await Promise.all([stored(cache, ORT_FILES.mjs), stored(cache, ORT_FILES.wasm)]);
    const glue = URL.createObjectURL(new Blob([await mjs.text()], { type: "text/javascript" }));
    ort.env.wasm.wasmPaths = { mjs: glue };
    ort.env.wasm.wasmBinary = await wasm.arrayBuffer();
    ort.env.wasm.numThreads = numThreads;
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}
