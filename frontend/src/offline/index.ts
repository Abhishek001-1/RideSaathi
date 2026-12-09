/**
 * Offline translation for the rest of the app: when the server can't be reached, the
 * on-device IndicTrans2 models (if downloaded) translate between English and the 22
 * scheduled languages.
 */
import type { LangCode, TranslateResult } from "../api/types";
import { offlineRoute, type Step } from "./languages";
import { WORKER_URL, getPackStatus, readyModels, refreshModelStatus } from "./modelStore";
import { offlineResult } from "./translator";
import type { WorkerRequest, WorkerResponse } from "./worker";

export { offlineSupports } from "./languages";
export * from "./modelStore";

/** The models hold a few hundred MB in memory: let them go when not used for a while. */
const IDLE_MS = 5 * 60_000;

let worker: Worker | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;
const pending = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();
/** Screens that want the runtime started (no model) in case the connection drops. */
let warmUsers = 0;
const warmIds = new Set<number>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(WORKER_URL, { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const res = event.data;
      if (warmIds.delete(res.id)) {
        // ONNX Runtime won't retry a failed start in this worker: drop it, the next use starts fresh.
        if ("error" in res && !pending.size) closeWorker();
        return;
      }
      const p = pending.get(res.id);
      if (!p) return;
      pending.delete(res.id);
      if ("error" in res) p.reject(Object.assign(new Error(res.error), { name: res.name }));
      else p.resolve(res.translation);
    };
    worker.onerror = (event) => {
      // An empty message: the worker's script couldn't be fetched.
      const err = new Error(event.message || "Offline translator couldn't start: open a ride once with internet, then try again.");
      pending.forEach((p) => p.reject(err));
      pending.clear();
      closeWorker();
    };
  }
  clearTimeout(idleTimer);
  return worker;
}

function closeWorker() {
  clearTimeout(idleTimer);
  worker?.terminate();
  worker = null;
  warmIds.clear();
}

function warmUp() {
  const id = nextId++;
  warmIds.add(id);
  getWorker().postMessage({ id, warm: true } satisfies WorkerRequest);
}

function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (pending.size) return scheduleIdle();
    // Frees the models' memory; a ride still open gets a started runtime back.
    closeWorker();
    if (warmUsers > 0) warmUp();
  }, IDLE_MS);
}

/**
 * Start the translator's runtime (no model) now, while online, if a translation pack is installed,
 * and keep it until the returned function is called. A ride does this so offline translation can
 * start after the connection drops.
 */
export function warmTranslator(): () => void {
  warmUsers += 1;
  void refreshModelStatus()
    .catch(() => undefined)
    .then(() => {
      if (warmUsers > 0 && !worker && readyModels().size) warmUp();
    });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    warmUsers -= 1;
    if (warmUsers === 0 && !pending.size && worker) scheduleIdle();
  };
}

async function route(src: LangCode, tgt: LangCode): Promise<Step[] | null> {
  if (getPackStatus("indic").state === "checking" || getPackStatus("english").state === "checking") {
    await refreshModelStatus().catch(() => undefined);
  }
  return offlineRoute(src, tgt, readyModels());
}

/** Whether an offline translation can be attempted now (models downloaded for these languages). */
export async function canTranslateOffline(src: LangCode, tgt: LangCode): Promise<boolean> {
  return (await route(src, tgt)) !== null;
}

function runStep(step: Step, text: string): Promise<string> {
  const w = getWorker();
  const id = nextId++;
  return new Promise<string>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, model: step.model, text, src: step.src, tgt: step.tgt } satisfies WorkerRequest);
  });
}

/** Translates on the device. Rejects if the models for these languages aren't downloaded. */
export async function translateOffline(text: string, src: LangCode, tgt: LangCode): Promise<TranslateResult> {
  const steps = await route(src, tgt);
  if (!steps) throw new Error("Offline translation is not available for these languages");
  try {
    let translation = text.trim();
    for (const step of steps) translation = await runStep(step, translation);
    return offlineResult(text, src, tgt, translation, steps.length);
  } finally {
    scheduleIdle();
  }
}
