export const EWMA_ALPHA = 0.4;

export type ForecastConfidence = "cold_start" | "low" | "medium" | "high";

export interface ShiftHistoryEntry {
  shiftDate: string; // ISO YYYY-MM-DD
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  preppedQty: number;
  soldQty: number;
}

export interface ForecastResult {
  recommendedQty: number | null;
  confidence: ForecastConfidence;
  ewmaDemand: number | null;
  bufferPct: number;
  usedSameDayFilter: boolean;
  sampleSize: number;
  rationale: string;
}

function assertValidShiftEntry(entry: ShiftHistoryEntry): void {
  if (!Number.isInteger(entry.dayOfWeek) || entry.dayOfWeek < 0 || entry.dayOfWeek > 6) {
    throw new RangeError(`dayOfWeek must be an integer 0..6, got ${entry.dayOfWeek}`);
  }
  if (!Number.isFinite(entry.preppedQty) || entry.preppedQty <= 0) {
    throw new RangeError(`preppedQty must be > 0, got ${entry.preppedQty}`);
  }
  if (!Number.isFinite(entry.soldQty) || entry.soldQty < 0 || entry.soldQty > entry.preppedQty) {
    throw new RangeError(
      `soldQty must be between 0 and preppedQty (${entry.preppedQty}), got ${entry.soldQty}`
    );
  }
}

/**
 * Deterministic next-shift prep forecaster with cold-start handling and EWMA (alpha = 0.4).
 *
 * Tiers:
 * - 0 shifts: returns cold_start (null recommendedQty).
 * - 1-2 shifts: conservative average sold + 5% buffer (low confidence).
 * - 3+ shifts: prioritizes matching dayOfWeek (>= 2 matching shifts), applies EWMA (alpha=0.4)
 *   and an adaptive safety buffer based on waste rate (>15% -> 0%) and recent stockouts (+8%).
 */
export function calculateNextShiftPrep(
  history: readonly ShiftHistoryEntry[],
  targetDayOfWeek: number
): ForecastResult {
  if (!Number.isInteger(targetDayOfWeek) || targetDayOfWeek < 0 || targetDayOfWeek > 6) {
    throw new RangeError(
      `targetDayOfWeek must be an integer 0..6, got ${targetDayOfWeek}`
    );
  }

  for (const entry of history) {
    assertValidShiftEntry(entry);
  }

  if (history.length === 0) {
    return {
      recommendedQty: null,
      confidence: "cold_start",
      ewmaDemand: null,
      bufferPct: 0,
      usedSameDayFilter: false,
      sampleSize: 0,
      rationale:
        "Cold start: log your first completed shift to unlock data-driven prep recommendations.",
    };
  }

  const sorted = [...history].sort((a, b) =>
    a.shiftDate.localeCompare(b.shiftDate)
  );

  if (sorted.length <= 2) {
    const avgSold =
      sorted.reduce((sum, s) => sum + s.soldQty, 0) / sorted.length;
    const bufferPct = 0.05;
    const recommendedQty =
      avgSold === 0 ? 0 : Math.max(1, Math.round(avgSold * (1 + bufferPct)));

    return {
      recommendedQty,
      confidence: "low",
      ewmaDemand: Math.round(avgSold * 100) / 100,
      bufferPct,
      usedSameDayFilter: false,
      sampleSize: sorted.length,
      rationale: `Early baseline from ${sorted.length} shift(s): average ${avgSold.toFixed(1)} sold + 5% buffer. Log ${3 - sorted.length} more shift(s) for EWMA tuning.`,
    };
  }

  const sameDay = sorted.filter((s) => s.dayOfWeek === targetDayOfWeek);
  const usedSameDayFilter = sameDay.length >= 2;
  const series = usedSameDayFilter ? sameDay : sorted;

  let ewma = series[0].soldQty;
  for (let i = 1; i < series.length; i += 1) {
    ewma = EWMA_ALPHA * series[i].soldQty + (1 - EWMA_ALPHA) * ewma;
  }

  const totalPrepped = series.reduce((sum, s) => sum + s.preppedQty, 0);
  const totalSurplus = series.reduce(
    (sum, s) => sum + (s.preppedQty - s.soldQty),
    0
  );
  const avgWasteRate = totalPrepped > 0 ? totalSurplus / totalPrepped : 0;

  const recentWindow = series.slice(-3);
  const hadRecentStockout = recentWindow.some(
    (s) => s.preppedQty - s.soldQty === 0
  );

  let bufferPct = 0.04;
  let bufferReason = "+4% standard safety buffer";
  if (avgWasteRate > 0.15) {
    bufferPct = 0;
    bufferReason = "0% buffer to trim >15% surplus rate";
  } else if (hadRecentStockout) {
    bufferPct = 0.08;
    bufferReason = "+8% buffer after recent sell-out";
  }

  const roundedEwma = Math.round(ewma * 100) / 100;
  const recommendedQty =
    ewma === 0 ? 0 : Math.max(1, Math.round(ewma * (1 + bufferPct)));

  const confidence: ForecastConfidence =
    usedSameDayFilter && series.length >= 3 ? "high" : "medium";

  const scopeLabel = usedSameDayFilter
    ? `${series.length} matching day-of-week shifts`
    : `${series.length} recent shifts`;

  return {
    recommendedQty,
    confidence,
    ewmaDemand: roundedEwma,
    bufferPct,
    usedSameDayFilter,
    sampleSize: series.length,
    rationale: `EWMA demand ${roundedEwma.toFixed(1)} from ${scopeLabel} with ${bufferReason}.`,
  };
}
