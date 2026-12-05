import {
  evaluateVisionPrediction,
  VISION_MODEL_ID,
  type EvaluatedVisionResult,
} from "./categories";

export type VisionPipelineStatus =
  | "idle"
  | "loading_model"
  | "inferring"
  | "ready"
  | "fallback_manual";

export interface VisionStatusUpdate {
  status: VisionPipelineStatus;
  progress?: number;
  loadedMb?: number;
  totalMb?: number;
  message: string;
}

export type VisionClassificationOutcome =
  | {
      ok: true;
      modelId: string;
      latencyMs: number;
      evaluation: EvaluatedVisionResult;
    }
  | {
      ok: false;
      fallbackReason: string;
    };

const INFERENCE_TIMEOUT_MS = 35_000;

let sharedWorker: Worker | null = null;

function getOrCreateWorker(): Worker {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    throw new Error("Web Workers are not supported in this browser environment.");
  }
  if (!sharedWorker) {
    sharedWorker = new Worker(
      new URL("./vision.worker.ts", import.meta.url),
      { type: "module" }
    );
  }
  return sharedWorker;
}

export function disposeVisionWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
}

/**
 * Runs client-side zero-shot image classification in a dedicated Web Worker.
 * Never throws unhandled errors or fakes predictions: on timeout or WASM/network failure,
 * terminates cleanly and returns { ok: false, fallbackReason } for manual entry.
 */
export async function classifyTrayImage(
  imageDataUrl: string,
  onStatus?: (update: VisionStatusUpdate) => void
): Promise<VisionClassificationOutcome> {
  if (typeof WebAssembly === "undefined") {
    const reason =
      "WebAssembly is unavailable in this browser. Switched to manual category entry.";
    onStatus?.({ status: "fallback_manual", message: reason });
    return { ok: false, fallbackReason: reason };
  }

  let worker: Worker;
  try {
    worker = getOrCreateWorker();
  } catch (err) {
    const reason =
      err instanceof Error
        ? err.message
        : "Unable to start browser Vision AI worker.";
    onStatus?.({ status: "fallback_manual", message: reason });
    return { ok: false, fallbackReason: reason };
  }

  return new Promise<VisionClassificationOutcome>((resolve) => {
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", handleError);
    };

    const failToManual = (reason: string, terminateWorker = false) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (terminateWorker) {
        disposeVisionWorker();
      }
      onStatus?.({ status: "fallback_manual", message: reason });
      resolve({ ok: false, fallbackReason: reason });
    };

    const timeoutId = window.setTimeout(() => {
      failToManual(
        "Model download or inference timed out after 35s. Manual entry is active so you can continue without waiting.",
        true
      );
    }, INFERENCE_TIMEOUT_MS);

    const handleMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        status?: VisionPipelineStatus;
        progress?: number;
        loadedMb?: number;
        totalMb?: number;
        message?: string;
        modelId?: string;
        latencyMs?: number;
        predictions?: Array<{ label: string; score: number }>;
        error?: string;
      };

      if (payload.type === "status") {
        onStatus?.({
          status: payload.status ?? "loading_model",
          progress: payload.progress,
          loadedMb: payload.loadedMb,
          totalMb: payload.totalMb,
          message: payload.message ?? "Processing...",
        });
        return;
      }

      if (payload.type === "result" && Array.isArray(payload.predictions)) {
        if (settled) return;
        settled = true;
        cleanup();
        const evaluation = evaluateVisionPrediction(payload.predictions);
        const latencyMs = payload.latencyMs ?? 0;
        onStatus?.({
          status: "ready",
          message: `Classified in ${latencyMs} ms (${evaluation.confidencePct}% top confidence)`,
        });
        resolve({
          ok: true,
          modelId: payload.modelId ?? VISION_MODEL_ID,
          latencyMs,
          evaluation,
        });
        return;
      }

      if (payload.type === "error") {
        failToManual(
          payload.error ??
            "Browser Vision AI model could not run. Manual entry is active."
        );
      }
    };

    const handleError = (err: ErrorEvent) => {
      failToManual(
        err.message ||
          "Browser Vision AI worker encountered an error. Manual entry is active.",
        true
      );
    };

    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", handleError);
    worker.postMessage({ type: "classify", imageUrl: imageDataUrl });
  });
}
