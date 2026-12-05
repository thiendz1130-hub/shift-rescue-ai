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
  dayMultiplier: number;
  dayWeightLabel: string;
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
      dayMultiplier: forecast.dayMultiplier,
      dayWeightLabel: forecast.dayWeightLabel,
      bufferPct: 0,
      sampleSize: 0,
      usedSameDayFilter: false,
      baselineAvgPreppedQty: null,
      unitsCut: 0,
      estimatedLossPreventedUsd: 0,
      explanation: `No completed shifts logged for ${item.name} yet. Log 1 shift to unlock your initial baseline recommendation (${forecast.dayWeightLabel}).`,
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

  let statisticalTier = `EWMA (α = 0.4) • ${forecast.dayWeightLabel}`;
  if (history.length <= 2) {
    statisticalTier = `Early Baseline (${history.length} shift${history.length === 1 ? "" : "s"})`;
  } else if (forecast.usedSameDayFilter) {
    statisticalTier = `EWMA (α = 0.4) • ${targetDayName} Matched`;
  }

  const bufferFactor = (1 + forecast.bufferPct).toFixed(2);
  const bufferLabel =
    forecast.bufferPct === 0
      ? "0% buffer"
      : `+${Math.round(forecast.bufferPct * 100)}% buffer`;

  const formulaClause =
    history.length <= 2
      ? `Baseline forecast (${forecast.ewmaDemand?.toFixed(1)} avg × ${forecast.dayMultiplier.toFixed(2)} [${forecast.dayWeightLabel}] × ${bufferFactor} [${bufferLabel}])`
      : forecast.usedSameDayFilter
        ? `EWMA (α = 0.4) forecast (${forecast.ewmaDemand?.toFixed(1)} from ${forecast.sampleSize} ${targetDayName} shifts × ${bufferFactor} [${bufferLabel}])`
        : `EWMA (α = 0.4) forecast (${forecast.ewmaDemand?.toFixed(1)} × ${forecast.dayMultiplier.toFixed(2)} [${forecast.dayWeightLabel}] × ${bufferFactor} [${bufferLabel}])`;

  const explanation =
    unitsTrimmed > 0
      ? `${formulaClause} — cuts over-prep by ${unitsTrimmed} unit${unitsTrimmed === 1 ? "" : "s"} ($${lossPreventedUsd.toFixed(2)} saved/shift vs. ${avgPrepped} avg prep).`
      : `${formulaClause} — recommends ${forecast.recommendedQty} units aligned with your ${avgPrepped}-unit average prep.`;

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
    dayMultiplier: forecast.dayMultiplier,
    dayWeightLabel: forecast.dayWeightLabel,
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
