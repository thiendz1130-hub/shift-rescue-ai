import { describe, expect, it } from "vitest";
import { buildSampleDemoDataset } from "@/db/seed";
import { evaluateModelBenchmark } from "@/lib/engine/benchmark";
import { aggregateImpactTelemetry } from "@/lib/engine/telemetry";

describe("evaluateModelBenchmark (EWMA vs Naive & CLIP HITL Accuracy)", () => {
  it("demonstrates lower MAE and surplus waste for Adaptive EWMA over Naive Static Prep on the 7-day sample scenario", () => {
    const dataset = buildSampleDemoDataset();

    const items = dataset.menuItems.map((m, idx) => ({
      id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
      dataSource: m.dataSource,
      name: m.name,
      category: m.category,
      unitCostUsd: Number(m.unitCostUsd),
      unitPriceUsd: Number(m.unitPriceUsd),
      defaultUnitWeightKg: Number(m.defaultUnitWeightKg),
    }));
    const itemIdByKey = new Map(
      dataset.menuItems.map((m, idx) => [m.key, items[idx].id])
    );

    const shiftLogs = dataset.shifts.map((s, idx) => ({
      id: `s-${idx}`,
      dataSource: s.dataSource,
      menuItemId: itemIdByKey.get(s.itemKey)!,
      shiftDate: s.shiftDate,
      dayOfWeek: s.dayOfWeek,
      preppedQty: s.preppedQty,
      soldQty: s.soldQty,
      surplusQty: s.preppedQty - s.soldQty,
    }));

    const rescueBundles = dataset.rescueBundles.map((b, idx) => ({
      id: `b-${idx}`,
      dataSource: b.dataSource,
      confirmedCategory: b.confirmedCategory,
      estimatedWeightKg: Number(b.estimatedWeightKg),
      co2PreventedKg: Number(b.co2PreventedKg),
      originalValueUsd: Number(b.originalValueUsd),
      rescuePriceUsd: Number(b.rescuePriceUsd),
      bundleMode: b.bundleMode,
      status: b.status,
      aiConfidenceScore: Number(b.aiConfidenceScore),
      usedManualFallback: b.usedManualFallback,
      wasOverridden: b.wasOverridden,
    }));

    const impact = aggregateImpactTelemetry({
      dataSource: "sample_demo",
      targetDayOfWeek: 5,
      items,
      shiftLogs,
      rescueBundles,
    });

    const { forecast, surplusTrendDelta, vision } = impact.benchmark;

    expect(forecast.evaluatedShifts).toBe(12); // 2 items * 6 out-of-sample steps
    expect(forecast.ewmaMaeUnits).toBeLessThan(forecast.naiveMaeUnits);
    expect(forecast.ewmaTotalSurplusUnits).toBeLessThan(
      forecast.naiveTotalSurplusUnits
    );
    expect(forecast.surplusWasteReductionPct).toBeGreaterThan(70);

    // Day 1 surplus = 19 + 17 = 36; Day 7 surplus = 2 + 2 = 4 => -89%
    expect(surplusTrendDelta.firstDaySurplus).toBe(36);
    expect(surplusTrendDelta.latestDaySurplus).toBe(4);
    expect(surplusTrendDelta.reductionPct).toBe(89);
    expect(surplusTrendDelta.totalDays).toBe(7);

    // 3 confirmed / 4 AI scans = 75% HITL accuracy
    expect(vision.aiEvaluatedCount).toBe(4);
    expect(vision.aiConfirmedCount).toBe(3);
    expect(vision.aiOverriddenCount).toBe(1);
    expect(vision.hitlAccuracyPct).toBe(75);
    expect(vision.avgConfidencePct).toBeGreaterThan(70);
  });

  it("handles empty history without NaN or division by zero", () => {
    const empty = evaluateModelBenchmark({
      shiftLogs: [],
      shiftTrend: [],
      rescueBundles: [],
    });

    expect(empty.forecast.evaluatedShifts).toBe(0);
    expect(empty.forecast.naiveMaeUnits).toBe(0);
    expect(empty.forecast.ewmaMaeUnits).toBe(0);
    expect(empty.surplusTrendDelta.reductionPct).toBe(0);
    expect(empty.vision.hitlAccuracyPct).toBeNull();
    expect(empty.vision.avgConfidencePct).toBeNull();
  });
});
