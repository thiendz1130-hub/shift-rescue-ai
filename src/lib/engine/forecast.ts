export const EWMA_ALPHA = 0.4;

/**
 * Empirical micro-vendor (food truck & small bakery) day-of-week demand weights
 * applied when fewer than 2 historical shifts match the exact target weekday.
 */
export const DAY_OF_WEEK_WEIGHTS: Record<
  number,
  { multiplier: number; shortTag: string }
> = {
  0: { multiplier: 1.06, shortTag: "Sun weekend prior ×1.06" },
  1: { multiplier: 0.9, shortTag: "Mon weekday prior ×0.90" },
  2: { multiplier: 0.93, shortTag: "Tue weekday prior ×0.93" },
  3: { multiplier: 1.0, shortTag: "Wed mid-week prior ×1.00" },
  4: { multiplier: 1.02, shortTag: "Thu mid-week prior ×1.02" },
  5: { multiplier: 1.12, shortTag: "Fri weekend prior ×1.12" },
  6: { multiplier: 1.15, shortTag: "Sat weekend prior ×1.15" },
};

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
  dayMultiplier: number;
  dayWeightLabel: string;
  bufferPct: number;
  usedSameDayFilter: boolean;
  sampleSize: number;
  rationale: string;
}

function assertValidShiftEntry(entry: ShiftHistoryEntry): void {
  if (
    !Number.isInteger(entry.dayOfWeek) ||
    entry.dayOfWeek < 0 ||
    entry.dayOfWeek > 6
  ) {
    throw new RangeError(
      `dayOfWeek must be an integer 0..6, got ${entry.dayOfWeek}`
    );
  }
  if (!Number.isFinite(entry.preppedQty) || entry.preppedQty <= 0) {
    throw new RangeError(`preppedQty must be > 0, got ${entry.preppedQty}`);
  }
  if (
    !Number.isFinite(entry.soldQty) ||
    entry.soldQty < 0 ||
    entry.soldQty > entry.preppedQty
  ) {
    throw new RangeError(
      `soldQty must be between 0 and preppedQty (${entry.preppedQty}), got ${entry.soldQty}`
    );
  }
}

/**
 * Deterministic next-shift prep forecaster with cold-start handling,
 * EWMA (alpha = 0.4), same-weekday filtering, and day-of-week demand weights.
 *
 * Tiers:
 * - 0 shifts: returns cold_start (null recommendedQty).
 * - 1-2 shifts: average sold * day-of-week weight * 1.05 buffer (low confidence).
 * - 3+ shifts:
 *   - If >= 2 shifts match targetDayOfWeek: runs EWMA directly on same-weekday shifts (dayMultiplier = 1.00).
 *   - Otherwise: runs EWMA across recent shifts and scales by DAY_OF_WEEK_WEIGHTS[targetDayOfWeek].
 *   - Applies adaptive safety buffer (>15% waste -> 0%, recent stockout -> +8%, standard -> +4%).
 */
export function calculateNextShiftPrep(
  history: readonly ShiftHistoryEntry[],
  targetDayOfWeek: number
): ForecastResult {
  if (
    !Number.isInteger(targetDayOfWeek) ||
    targetDayOfWeek < 0 ||
    targetDayOfWeek > 6
  ) {
    throw new RangeError(
      `targetDayOfWeek must be an integer 0..6, got ${targetDayOfWeek}`
    );
  }

  for (const entry of history) {
    assertValidShiftEntry(entry);
  }

  const daySpec = DAY_OF_WEEK_WEIGHTS[targetDayOfWeek] ?? {
    multiplier: 1.0,
    shortTag: "Weekday ×1.00",
  };

  if (history.length === 0) {
    return {
      recommendedQty: null,
      confidence: "cold_start",
      ewmaDemand: null,
      dayMultiplier: daySpec.multiplier,
      dayWeightLabel: daySpec.shortTag,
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
    const allMatchTargetDay = sorted.every(
      (s) => s.dayOfWeek === targetDayOfWeek
    );
    const dayMultiplier = allMatchTargetDay ? 1.0 : daySpec.multiplier;
    const dayWeightLabel = allMatchTargetDay
      ? "same-day ×1.00"
      : daySpec.shortTag;
    const bufferPct = 0.05;
    const recommendedQty =
      avgSold === 0
        ? 0
        : Math.max(1, Math.round(avgSold * dayMultiplier * (1 + bufferPct)));

    return {
      recommendedQty,
      confidence: "low",
      ewmaDemand: Math.round(avgSold * 100) / 100,
      dayMultiplier,
      dayWeightLabel,
      bufferPct,
      usedSameDayFilter: allMatchTargetDay,
      sampleSize: sorted.length,
      rationale: `Early baseline (${sorted.length} shift${sorted.length === 1 ? "" : "s"}): avg ${avgSold.toFixed(1)} × ${dayMultiplier.toFixed(2)} (${dayWeightLabel}) × 1.05 (+5% buffer) = ${recommendedQty} units.`,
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
  let bufferReason = "+4% safety buffer";
  if (avgWasteRate > 0.15) {
    bufferPct = 0;
    bufferReason = "0% buffer (trim >15% surplus)";
  } else if (hadRecentStockout) {
    bufferPct = 0.08;
    bufferReason = "+8% sell-out buffer";
  }

  const dayMultiplier = usedSameDayFilter ? 1.0 : daySpec.multiplier;
  const dayWeightLabel = usedSameDayFilter
    ? `${series.length} same-day shifts ×1.00`
    : daySpec.shortTag;

  const roundedEwma = Math.round(ewma * 100) / 100;
  const recommendedQty =
    ewma === 0
      ? 0
      : Math.max(1, Math.round(ewma * dayMultiplier * (1 + bufferPct)));

  const confidence: ForecastConfidence =
    usedSameDayFilter && series.length >= 3 ? "high" : "medium";

  return {
    recommendedQty,
    confidence,
    ewmaDemand: roundedEwma,
    dayMultiplier,
    dayWeightLabel,
    bufferPct,
    usedSameDayFilter,
    sampleSize: series.length,
    rationale: `EWMA(α=0.4) ${roundedEwma.toFixed(1)} × ${dayMultiplier.toFixed(2)} (${dayWeightLabel}) × ${(1 + bufferPct).toFixed(2)} (${bufferReason}) = ${recommendedQty} units.`,
  };
}
