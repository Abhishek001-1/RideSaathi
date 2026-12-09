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

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(WORKER_URL, { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const res = event.data;
      const p = pending.get(res.id);
      if (!p) return;
      pending.delete(res.id);
      if ("error" in res) p.reject(Object.assign(new Error(res.error), { name: res.name }));
      else p.resolve(res.translation);
    };
    worker.onerror = (event) => {
      const err = new Error(event.message || "Offline translator crashed");
      pending.forEach((p) => p.reject(err));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  clearTimeout(idleTimer);
  return worker;
}

function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (pending.size) return scheduleIdle();
    worker?.terminate();
    worker = null;
  }, IDLE_MS);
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
