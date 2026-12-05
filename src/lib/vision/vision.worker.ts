/// <reference lib="webworker" />

import { env, pipeline } from "@huggingface/transformers";
import {
  mapPromptToCategoryLabel,
  VISION_CATEGORIES,
  VISION_MODEL_ID,
  type VisionPrediction,
} from "./categories";

// Load quantized weights directly from Hugging Face Hub and cache in browser Cache API.
env.allowLocalModels = false;
env.useBrowserCache = true;

type ZeroShotImageClassifier = (
  image: string,
  candidateLabels: string[]
) => Promise<Array<{ label: string; score: number }>>;

let classifierPromise: Promise<ZeroShotImageClassifier> | null = null;
let isModelReady = false;

async function getClassifier(): Promise<ZeroShotImageClassifier> {
  if (!classifierPromise) {
    const fileBytes = new Map<string, { loaded: number; total: number }>();
    let maxReportedPct = 0;

    classifierPromise = pipeline(
      "zero-shot-image-classification",
      VISION_MODEL_ID,
      {
        progress_callback: (info: {
          status?: string;
          progress?: number;
          loaded?: number;
          total?: number;
          file?: string;
        }) => {
          if (
            info.file &&
            typeof info.loaded === "number" &&
            typeof info.total === "number" &&
            info.total > 0
          ) {
            fileBytes.set(info.file, {
              loaded: info.loaded,
              total: info.total,
            });
          }

          let sumLoaded = 0;
          let sumTotal = 0;
          for (const entry of fileBytes.values()) {
            sumLoaded += entry.loaded;
            sumTotal += entry.total;
          }

          let pct: number | undefined;
          let loadedMb: number | undefined;
          let totalMb: number | undefined;

          if (sumTotal > 0) {
            const rawPct = Math.round((sumLoaded / sumTotal) * 100);
            maxReportedPct = Math.max(
              maxReportedPct,
              Math.min(99, Math.max(1, rawPct))
            );
            pct = maxReportedPct;
            loadedMb = Math.round((sumLoaded / (1024 * 1024)) * 10) / 10;
            totalMb = Math.round((sumTotal / (1024 * 1024)) * 10) / 10;
          } else if (
            typeof info.progress === "number" &&
            Number.isFinite(info.progress)
          ) {
            maxReportedPct = Math.max(
              maxReportedPct,
              Math.min(99, Math.round(info.progress))
            );
            pct = maxReportedPct;
          } else {
            pct = maxReportedPct;
          }

          const shortFile = info.file
            ? info.file.split("/").pop() ?? info.file
            : "model weights";

          const sizeSuffix =
            loadedMb !== undefined && totalMb !== undefined && totalMb >= 1
              ? ` (${loadedMb.toFixed(1)} / ${totalMb.toFixed(1)} MB)`
              : "";

          self.postMessage({
            type: "status",
            status: "loading_model",
            progress: pct,
            loadedMb,
            totalMb,
            message:
              info.status === "ready"
                ? `CLIP model loaded (100%)`
                : `Downloading ${shortFile}${sizeSuffix}...`,
          });
        },
      }
    ).then((instance) => {
      isModelReady = true;
      self.postMessage({
        type: "status",
        status: "loading_model",
        progress: 100,
        message: "CLIP model ready in browser cache (100%).",
      });
      return instance as unknown as ZeroShotImageClassifier;
    });
  }
  return classifierPromise;
}

self.addEventListener("message", async (event: MessageEvent) => {
  const data = event.data as { type?: string; imageUrl?: string };
  if (data?.type !== "classify" || !data.imageUrl) {
    return;
  }

  try {
    if (!isModelReady) {
      self.postMessage({
        type: "status",
        status: "loading_model",
        progress: 0,
        message: `Preparing ${VISION_MODEL_ID} weights...`,
      });
    }

    const classifier = await getClassifier();

    self.postMessage({
      type: "status",
      status: "inferring",
      progress: 100,
      message: "Running zero-shot CLIP classification on tray photo...",
    });

    const candidatePrompts = VISION_CATEGORIES.map((c) => c.clipPrompt);
    const startedAt = performance.now();
    const rawResults = await classifier(data.imageUrl, candidatePrompts);
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

    const predictions: VisionPrediction[] = rawResults.map((r) => ({
      label: mapPromptToCategoryLabel(r.label),
      score: Number(r.score),
    }));

    self.postMessage({
      type: "result",
      modelId: VISION_MODEL_ID,
      latencyMs,
      predictions,
    });
  } catch (error) {
    // Reset promise so a transient failure can be retried later
    classifierPromise = null;
    isModelReady = false;
    const message =
      error instanceof Error
        ? error.message
        : "Browser Vision AI failed to load or classify image.";
    self.postMessage({
      type: "error",
      error: message,
    });
  }
});
