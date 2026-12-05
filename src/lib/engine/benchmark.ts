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
  ewmaMaeUnits: number;
  maeReductionUnits: number;
  maeReductionPct: number;
  naiveTotalSurplusUnits: number;
  ewmaTotalSurplusUnits: number;
  surplusWasteReductionPct: number;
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
 * Adaptive EWMA (+ day-of-week weights) against a Naive Static Prep Baseline
 * (repeating Day 1's initial gut-feel prep quantity across subsequent shifts),
 * alongside Day-1-to-latest surplus reduction and CLIP Vision HITL accuracy.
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
  let ewmaAbsErrorSum = 0;
  let naiveTotalSurplusUnits = 0;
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

      const ewmaPred = forecast.recommendedQty;
      const actualSold = targetShift.soldQty;

      evaluatedShifts += 1;
      naiveAbsErrorSum += Math.abs(naiveStaticPrep - actualSold);
      ewmaAbsErrorSum += Math.abs(ewmaPred - actualSold);
      naiveTotalSurplusUnits += Math.max(0, naiveStaticPrep - actualSold);
      ewmaTotalSurplusUnits += Math.max(0, ewmaPred - actualSold);
    }
  }

  const naiveMaeUnits =
    evaluatedShifts > 0 ? round2(naiveAbsErrorSum / evaluatedShifts) : 0;
  const ewmaMaeUnits =
    evaluatedShifts > 0 ? round2(ewmaAbsErrorSum / evaluatedShifts) : 0;
  const maeReductionUnits = round2(Math.max(0, naiveMaeUnits - ewmaMaeUnits));
  const maeReductionPct =
    naiveMaeUnits > 0
      ? round1(((naiveMaeUnits - ewmaMaeUnits) / naiveMaeUnits) * 100)
      : 0;

  const surplusWasteReductionPct =
    naiveTotalSurplusUnits > 0
      ? round1(
          ((naiveTotalSurplusUnits - ewmaTotalSurplusUnits) /
            naiveTotalSurplusUnits) *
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
    (b) => !b.usedManualFallback && b.aiConfidenceScore !== null && b.aiConfidenceScore !== undefined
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
      ewmaMaeUnits,
      maeReductionUnits,
      maeReductionPct,
      naiveTotalSurplusUnits,
      ewmaTotalSurplusUnits,
      surplusWasteReductionPct,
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
