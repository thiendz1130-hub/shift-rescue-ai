import {
  calculateNextShiftPrep,
  type ForecastConfidence,
  type ShiftHistoryEntry,
} from "./forecast";
import { calculateOverPrepLossPrevented, round2 } from "./impact";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export interface MenuItemForecastInput {
  id: string;
  name: string;
  category: string;
  unitCostUsd: number;
  unitPriceUsd: number;
  defaultUnitWeightKg: number;
}

export interface ItemForecastSummary {
  menuItemId: string;
  menuItemName: string;
  category: string;
  targetDayOfWeek: number;
  targetDayName: string;
  recommendedQty: number | null;
  confidence: ForecastConfidence;
  statisticalTier: string;
  ewmaDemand: number | null;
  bufferPct: number;
  sampleSize: number;
  usedSameDayFilter: boolean;
  baselineAvgPreppedQty: number | null;
  unitsCut: number;
  estimatedLossPreventedUsd: number;
  explanation: string;
  rationale: string;
}

export function buildItemForecastSummary(
  item: MenuItemForecastInput,
  history: readonly ShiftHistoryEntry[],
  targetDayOfWeek: number
): ItemForecastSummary {
  const forecast = calculateNextShiftPrep(history, targetDayOfWeek);
  const targetDayName = DAY_NAMES[targetDayOfWeek] ?? "Next Shift";

  if (forecast.recommendedQty === null || history.length === 0) {
    return {
      menuItemId: item.id,
      menuItemName: item.name,
      category: item.category,
      targetDayOfWeek,
      targetDayName,
      recommendedQty: null,
      confidence: forecast.confidence,
      statisticalTier: "Cold-Start (0 shifts)",
      ewmaDemand: null,
      bufferPct: 0,
      sampleSize: 0,
      usedSameDayFilter: false,
      baselineAvgPreppedQty: null,
      unitsCut: 0,
      estimatedLossPreventedUsd: 0,
      explanation: `No completed shifts logged for ${item.name} yet. Log 1 shift to unlock your initial baseline recommendation.`,
      rationale: forecast.rationale,
    };
  }

  const avgPrepped = round2(
    history.reduce((sum, entry) => sum + entry.preppedQty, 0) / history.length
  );

  const { unitsTrimmed, lossPreventedUsd } = calculateOverPrepLossPrevented({
    baselineAvgPreppedQty: avgPrepped,
    actualPreppedQty: forecast.recommendedQty,
    unitCostUsd: item.unitCostUsd,
  });

  let statisticalTier = "EWMA (α = 0.4) • Recent Shifts";
  if (history.length <= 2) {
    statisticalTier = `Early Baseline (${history.length} shift${history.length === 1 ? "" : "s"})`;
  } else if (forecast.usedSameDayFilter) {
    statisticalTier = `EWMA (α = 0.4) • ${targetDayName} Matched`;
  }

  const tierPrefix =
    history.length <= 2
      ? `Baseline forecast from ${forecast.sampleSize} shift${forecast.sampleSize === 1 ? "" : "s"}`
      : forecast.usedSameDayFilter
        ? `EWMA (α = 0.4) forecast based on ${forecast.sampleSize} ${targetDayName} shifts`
        : `EWMA (α = 0.4) forecast based on last ${forecast.sampleSize} shifts`;

  const explanation =
    unitsTrimmed > 0
      ? `${tierPrefix} — cuts over-prep by ${unitsTrimmed} unit${unitsTrimmed === 1 ? "" : "s"} ($${lossPreventedUsd.toFixed(2)} ingredient loss prevented) vs. your ${avgPrepped}-unit average prep.`
      : `${tierPrefix} — recommends ${forecast.recommendedQty} units (${Math.round(forecast.bufferPct * 100)}% safety buffer) aligned with your ${avgPrepped}-unit average prep.`;

  return {
    menuItemId: item.id,
    menuItemName: item.name,
    category: item.category,
    targetDayOfWeek,
    targetDayName,
    recommendedQty: forecast.recommendedQty,
    confidence: forecast.confidence,
    statisticalTier,
    ewmaDemand: forecast.ewmaDemand,
    bufferPct: forecast.bufferPct,
    sampleSize: forecast.sampleSize,
    usedSameDayFilter: forecast.usedSameDayFilter,
    baselineAvgPreppedQty: avgPrepped,
    unitsCut: unitsTrimmed,
    estimatedLossPreventedUsd: lossPreventedUsd,
    explanation,
    rationale: forecast.rationale,
  };
}
