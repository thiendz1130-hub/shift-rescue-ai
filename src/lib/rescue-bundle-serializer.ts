import type { RescueBundle } from "@/db";

export function serializeRescueBundle(row: RescueBundle) {
  return {
    id: row.id,
    dataSource: row.dataSource,
    bundleCode: row.bundleCode,
    menuItemId: row.menuItemId,
    aiPredictedCategory: row.aiPredictedCategory,
    aiConfidenceScore:
      row.aiConfidenceScore !== null ? Number(row.aiConfidenceScore) : null,
    usedManualFallback: row.usedManualFallback,
    wasOverridden: row.wasOverridden,
    confirmedCategory: row.confirmedCategory,
    estimatedWeightKg: Number(row.estimatedWeightKg),
    co2PreventedKg: Number(row.co2PreventedKg),
    originalValueUsd: Number(row.originalValueUsd),
    rescuePriceUsd: Number(row.rescuePriceUsd),
    bundleMode: row.bundleMode,
    status: row.status,
    claimedAt: row.claimedAt ? row.claimedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
