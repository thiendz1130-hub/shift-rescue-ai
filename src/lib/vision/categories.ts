export const VISION_MODEL_ID = "Xenova/clip-vit-base-patch32";
export const LOW_CONFIDENCE_THRESHOLD = 0.65;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export interface VisionCategorySpec {
  id: string;
  label: string;
  clipPrompt: string;
  defaultWeightKg: number;
  defaultOriginalValueUsd: number;
}

export const VISION_CATEGORIES: readonly VisionCategorySpec[] = [
  {
    id: "pastries_bread",
    label: "Pastries & Bread",
    clipPrompt: "a tray of baked pastries, croissants, bread loaves, or muffins",
    defaultWeightKg: 1.5,
    defaultOriginalValueUsd: 24,
  },
  {
    id: "sandwiches_wraps",
    label: "Sandwiches & Wraps",
    clipPrompt: "a tray of prepared sandwiches, paninis, or wraps",
    defaultWeightKg: 1.8,
    defaultOriginalValueUsd: 28,
  },
  {
    id: "tacos_burgers",
    label: "Tacos & Burgers",
    clipPrompt: "street food tacos, burritos, empanadas, or burgers",
    defaultWeightKg: 2.0,
    defaultOriginalValueUsd: 32,
  },
  {
    id: "cooked_rice_noodles",
    label: "Cooked Rice & Noodles",
    clipPrompt: "cooked rice bowls, stir-fry noodles, or hot prepared food trays",
    defaultWeightKg: 2.2,
    defaultOriginalValueUsd: 30,
  },
  {
    id: "salads_produce",
    label: "Salads & Fresh Produce",
    clipPrompt: "fresh green salads, fruit bowls, or cut vegetables",
    defaultWeightKg: 1.4,
    defaultOriginalValueUsd: 20,
  },
  {
    id: "desserts_beverages",
    label: "Desserts & Beverages",
    clipPrompt: "cakes, cookies, sweet desserts, or cafe beverages",
    defaultWeightKg: 1.2,
    defaultOriginalValueUsd: 22,
  },
];

export interface VisionPrediction {
  label: string;
  score: number; // 0..1
}

export interface EvaluatedVisionResult {
  topPrediction: VisionPrediction | null;
  topCandidates: VisionPrediction[];
  confidencePct: number;
  isLowConfidence: boolean;
  requiresManualVerification: boolean;
  thresholdPct: number;
}

/**
 * Maps a raw CLIP prompt string back to its clean micro-vendor category label.
 */
export function mapPromptToCategoryLabel(promptOrLabel: string): string {
  const match = VISION_CATEGORIES.find(
    (cat) => cat.clipPrompt === promptOrLabel || cat.label === promptOrLabel
  );
  return match ? match.label : promptOrLabel;
}

export function getCategoryDefaults(label: string): {
  defaultWeightKg: number;
  defaultOriginalValueUsd: number;
} {
  const match = VISION_CATEGORIES.find((cat) => cat.label === label);
  return {
    defaultWeightKg: match?.defaultWeightKg ?? 1.5,
    defaultOriginalValueUsd: match?.defaultOriginalValueUsd ?? 24,
  };
}

/**
 * Pure deterministic evaluator for Vision AI predictions.
 * Enforces the mandatory <65% low-confidence human verification gate.
 */
export function evaluateVisionPrediction(
  predictions: readonly VisionPrediction[],
  threshold: number = LOW_CONFIDENCE_THRESHOLD
): EvaluatedVisionResult {
  const thresholdPct = Math.round(threshold * 100);
  if (predictions.length === 0) {
    return {
      topPrediction: null,
      topCandidates: [],
      confidencePct: 0,
      isLowConfidence: true,
      requiresManualVerification: true,
      thresholdPct,
    };
  }

  const sorted = [...predictions]
    .filter((p) => Number.isFinite(p.score) && p.score >= 0 && p.score <= 1)
    .sort((a, b) => b.score - a.score);

  if (sorted.length === 0) {
    return {
      topPrediction: null,
      topCandidates: [],
      confidencePct: 0,
      isLowConfidence: true,
      requiresManualVerification: true,
      thresholdPct,
    };
  }

  const topPrediction = sorted[0];
  const confidencePct = Math.round(topPrediction.score * 100);
  const isLowConfidence = topPrediction.score < threshold;

  return {
    topPrediction,
    topCandidates: sorted.slice(0, 3),
    confidencePct,
    isLowConfidence,
    requiresManualVerification: isLowConfidence,
    thresholdPct,
  };
}

export function validateImageFile(file: {
  type: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return {
      ok: false,
      error: "Unsupported file type. Please upload a JPEG, PNG, or WebP photo.",
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: "Image file appears to be empty.",
    };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: "Image exceeds the 10 MB limit. Please capture or select a smaller photo.",
    };
  }

  return { ok: true };
}
