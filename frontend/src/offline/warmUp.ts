/**
 * Starts ONNX Runtime in a worker by running a 72-byte model (Identity on one float), so its code,
 * WebAssembly and threads are fetched and started now, while there is a network. The real models
 * load later from Cache Storage, which works offline; ONNX Runtime's own files might not be
 * reachable then (a dev server, or a service worker that hasn't cached them yet).
 */
import type * as Ort from "onnxruntime-web";

const WARM_MODEL = "CAgSAnJzOjoKEAoBeBIBeSIISWRlbnRpdHkSBHdhcm1aDwoBeBIKCggIARIECgIIAWIPCgF5EgoKCAgBEgQKAggBQgQKABAN";

export async function warmUpRuntime(ort: typeof Ort): Promise<void> {
  const bytes = Uint8Array.from(atob(WARM_MODEL), (c) => c.charCodeAt(0));
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  try {
    await session.run({ x: new ort.Tensor("float32", Float32Array.from([1]), [1]) });
  } finally {
    await session.release();
  }
}
