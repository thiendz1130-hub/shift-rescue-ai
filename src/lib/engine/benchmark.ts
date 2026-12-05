import { calculateNextShiftPrep } from "./forecast";
import { round2 } from "./impact";
import type {
  ShiftTrendPoint,
  TelemetryRescueBundleInput,
  TelemetryShiftLogInput,
} from "./telemetry";

export interface ForecastBenchmarkMetrics {
  evaluatedShifts: number;
  naiveMaeUnits: number;
  smaMaeUnits: number;
  ewmaMaeUnits: number;
  maeReductionUnits: number;
  maeReductionPct: number;
  maeReductionVsSmaPct: number;
  naiveTotalSurplusUnits: number;
  smaTotalSurplusUnits: number;
  ewmaTotalSurplusUnits: number;
  surplusWasteReductionPct: number;
  surplusReductionVsSmaPct: number;
}

export interface SurplusTrendDelta {
  firstDate: string | null;
  latestDate: string | null;
  firstDaySurplus: number;
  latestDaySurplus: number;
  reductionPct: number;
  totalDays: number;
}

export interface VisionHitlMetrics {
  aiEvaluatedCount: number;
  aiConfirmedCount: number;
  aiOverriddenCount: number;
  manualFallbackCount: number;
  hitlAccuracyPct: number | null;
  avgConfidencePct: number | null;
}

export interface ModelEvaluationBenchmark {
  forecast: ForecastBenchmarkMetrics;
  surplusTrendDelta: SurplusTrendDelta;
  vision: VisionHitlMetrics;
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * Computes deterministic, leakage-free walk-forward evaluation comparing
 * Adaptive EWMA (+ day-of-week priors) against:
 *   1. Naive Static Prep Baseline (repeating Day 1's gut-feel prep quantity)
 *   2. 3-Shift Moving Average (SMA) dynamic baseline (mean of last 3 shifts' sales)
 * alongside Observed Day-1-to-latest surplus reduction and CLIP Vision HITL accuracy.
 */
export function evaluateModelBenchmark(params: {
  shiftLogs: readonly TelemetryShiftLogInput[];
  shiftTrend: readonly ShiftTrendPoint[];
  rescueBundles: readonly TelemetryRescueBundleInput[];
}): ModelEvaluationBenchmark {
  const { shiftLogs, shiftTrend, rescueBundles } = params;

  const logsByItem = new Map<string, TelemetryShiftLogInput[]>();
  for (const log of shiftLogs) {
    const list = logsByItem.get(log.menuItemId) ?? [];
    list.push(log);
    logsByItem.set(log.menuItemId, list);
  }

  let evaluatedShifts = 0;
  let naiveAbsErrorSum = 0;
  let smaAbsErrorSum = 0;
  let ewmaAbsErrorSum = 0;
  let naiveTotalSurplusUnits = 0;
  let smaTotalSurplusUnits = 0;
  let ewmaTotalSurplusUnits = 0;

  for (const itemLogs of logsByItem.values()) {
    const sorted = [...itemLogs].sort((a, b) =>
      a.shiftDate.localeCompare(b.shiftDate)
    );
    if (sorted.length < 2) {
      continue;
    }

    const naiveStaticPrep = sorted[0].preppedQty;

    for (let i = 1; i < sorted.length; i += 1) {
      const priorHistory = sorted.slice(0, i).map((entry) => ({
        shiftDate: entry.shiftDate,
        dayOfWeek: entry.dayOfWeek,
        preppedQty: entry.preppedQty,
        soldQty: entry.soldQty,
      }));
      const targetShift = sorted[i];
      const forecast = calculateNextShiftPrep(
        priorHistory,
        targetShift.dayOfWeek
      );

      if (forecast.recommendedQty === null) {
        continue;
      }

      // 3-Shift Simple Moving Average (SMA) dynamic baseline
      const smaWindow = priorHistory.slice(-3);
      const smaPred = Math.round(
        smaWindow.reduce((sum, entry) => sum + entry.soldQty, 0) /
          smaWindow.length
      );

      const ewmaPred = forecast.recommendedQty;
      const actualSold = targetShift.soldQty;

      evaluatedShifts += 1;
      naiveAbsErrorSum += Math.abs(naiveStaticPrep - actualSold);
      smaAbsErrorSum += Math.abs(smaPred - actualSold);
      ewmaAbsErrorSum += Math.abs(ewmaPred - actualSold);

      naiveTotalSurplusUnits += Math.max(0, naiveStaticPrep - actualSold);
      smaTotalSurplusUnits += Math.max(0, smaPred - actualSold);
      ewmaTotalSurplusUnits += Math.max(0, ewmaPred - actualSold);
    }
  }

  const naiveMaeUnits =
    evaluatedShifts > 0 ? round2(naiveAbsErrorSum / evaluatedShifts) : 0;
  const smaMaeUnits =
    evaluatedShifts > 0 ? round2(smaAbsErrorSum / evaluatedShifts) : 0;
  const ewmaMaeUnits =
    evaluatedShifts > 0 ? round2(ewmaAbsErrorSum / evaluatedShifts) : 0;

  const maeReductionUnits = round2(Math.max(0, naiveMaeUnits - ewmaMaeUnits));
  const maeReductionPct =
    naiveMaeUnits > 0
      ? round1(((naiveMaeUnits - ewmaMaeUnits) / naiveMaeUnits) * 100)
      : 0;
  const maeReductionVsSmaPct =
    smaMaeUnits > 0
      ? round1(((smaMaeUnits - ewmaMaeUnits) / smaMaeUnits) * 100)
      : 0;

  const surplusWasteReductionPct =
    naiveTotalSurplusUnits > 0
      ? round1(
          ((naiveTotalSurplusUnits - ewmaTotalSurplusUnits) /
            naiveTotalSurplusUnits) *
            100
        )
      : 0;
  const surplusReductionVsSmaPct =
    smaTotalSurplusUnits > 0
      ? round1(
          ((smaTotalSurplusUnits - ewmaTotalSurplusUnits) /
            smaTotalSurplusUnits) *
            100
        )
      : 0;

  const firstPoint = shiftTrend[0] ?? null;
  const latestPoint = shiftTrend[shiftTrend.length - 1] ?? null;
  const firstDaySurplus = firstPoint?.surplusQty ?? 0;
  const latestDaySurplus = latestPoint?.surplusQty ?? 0;
  const trendReductionPct =
    shiftTrend.length >= 2 && firstDaySurplus > 0
      ? Math.round(((firstDaySurplus - latestDaySurplus) / firstDaySurplus) * 100)
      : 0;

  const aiBundles = rescueBundles.filter(
    (b) =>
      !b.usedManualFallback &&
      b.aiConfidenceScore !== null &&
      b.aiConfidenceScore !== undefined
  );
  const aiEvaluatedCount = aiBundles.length;
  const aiConfirmedCount = aiBundles.filter((b) => !b.wasOverridden).length;
  const aiOverriddenCount = aiBundles.filter((b) => b.wasOverridden).length;
  const manualFallbackCount = rescueBundles.filter(
    (b) => b.usedManualFallback
  ).length;

  const hitlAccuracyPct =
    aiEvaluatedCount > 0
      ? Math.round((aiConfirmedCount / aiEvaluatedCount) * 100)
      : null;

  const avgConfidencePct =
    aiEvaluatedCount > 0
      ? Math.round(
          (aiBundles.reduce((sum, b) => sum + (b.aiConfidenceScore ?? 0), 0) /
            aiEvaluatedCount) *
            100
        )
      : null;

  return {
    forecast: {
      evaluatedShifts,
      naiveMaeUnits,
      smaMaeUnits,
      ewmaMaeUnits,
      maeReductionUnits,
      maeReductionPct,
      maeReductionVsSmaPct,
      naiveTotalSurplusUnits,
      smaTotalSurplusUnits,
      ewmaTotalSurplusUnits,
      surplusWasteReductionPct,
      surplusReductionVsSmaPct,
    },
    surplusTrendDelta: {
      firstDate: firstPoint?.shiftDate ?? null,
      latestDate: latestPoint?.shiftDate ?? null,
      firstDaySurplus,
      latestDaySurplus,
      reductionPct: trendReductionPct,
      totalDays: shiftTrend.length,
    },
    vision: {
      aiEvaluatedCount,
      aiConfirmedCount,
      aiOverriddenCount,
      manualFallbackCount,
      hitlAccuracyPct,
      avgConfidencePct,
    },
  };
}
