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

async function getClassifier(): Promise<ZeroShotImageClassifier> {
  if (!classifierPromise) {
    classifierPromise = pipeline(
      "zero-shot-image-classification",
      VISION_MODEL_ID,
      {
        progress_callback: (info: {
          status?: string;
          progress?: number;
          file?: string;
        }) => {
          const pct =
            typeof info.progress === "number" && Number.isFinite(info.progress)
              ? Math.round(info.progress)
              : undefined;
          self.postMessage({
            type: "status",
            status: "loading_model",
            progress: pct,
            message: info.file
              ? `Loading ${info.file}${pct !== undefined ? ` (${pct}%)` : ""}...`
              : "Downloading CLIP Vision model to browser cache...",
          });
        },
      }
    ) as unknown as Promise<ZeroShotImageClassifier>;
  }
  return classifierPromise;
}

self.addEventListener("message", async (event: MessageEvent) => {
  const data = event.data as { type?: string; imageUrl?: string };
  if (data?.type !== "classify" || !data.imageUrl) {
    return;
  }

  try {
    self.postMessage({
      type: "status",
      status: "loading_model",
      message: "Initializing client-side CLIP model...",
    });

    const classifier = await getClassifier();

    self.postMessage({
      type: "status",
      status: "inferring",
      message: "Running browser Vision AI inference...",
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
