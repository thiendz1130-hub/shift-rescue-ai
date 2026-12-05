import { describe, expect, it } from "vitest";
import { buildSampleDemoDataset } from "@/db/seed";
import { evaluateModelBenchmark } from "@/lib/engine/benchmark";
import { aggregateImpactTelemetry } from "@/lib/engine/telemetry";

describe("evaluateModelBenchmark (Adaptive EWMA vs Naive Static & 3-Shift SMA + CLIP HITL)", () => {
  it("demonstrates lower MAE and surplus waste for Adaptive EWMA over BOTH Naive Static and 3-Shift SMA on the 14-day sample scenario", () => {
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

    expect(forecast.evaluatedShifts).toBe(26); // 2 items * 13 out-of-sample steps
    // Adaptive EWMA beats BOTH Naive Static and dynamic 3-Shift SMA on MAE
    expect(forecast.ewmaMaeUnits).toBeLessThan(forecast.smaMaeUnits);
    expect(forecast.smaMaeUnits).toBeLessThan(forecast.naiveMaeUnits);
    expect(forecast.ewmaTotalSurplusUnits).toBeLessThan(
      forecast.naiveTotalSurplusUnits
    );
    expect(forecast.surplusWasteReductionPct).toBeGreaterThan(75);

    // Day 1 surplus = 19 + 17 = 36; Day 14 surplus = 2 + 2 = 4 => -89% Observed
    expect(surplusTrendDelta.firstDaySurplus).toBe(36);
    expect(surplusTrendDelta.latestDaySurplus).toBe(4);
    expect(surplusTrendDelta.reductionPct).toBe(89);
    expect(surplusTrendDelta.totalDays).toBe(14);

    // 8 confirmed / 10 AI scans = 80% HITL accuracy
    expect(vision.aiEvaluatedCount).toBe(10);
    expect(vision.aiConfirmedCount).toBe(8);
    expect(vision.aiOverriddenCount).toBe(2);
    expect(vision.hitlAccuracyPct).toBe(80);
    expect(vision.avgConfidencePct).toBeGreaterThan(75);
  });

  it("handles empty history without NaN or division by zero", () => {
    const empty = evaluateModelBenchmark({
      shiftLogs: [],
      shiftTrend: [],
      rescueBundles: [],
    });

    expect(empty.forecast.evaluatedShifts).toBe(0);
    expect(empty.forecast.naiveMaeUnits).toBe(0);
    expect(empty.forecast.smaMaeUnits).toBe(0);
    expect(empty.forecast.ewmaMaeUnits).toBe(0);
    expect(empty.surplusTrendDelta.reductionPct).toBe(0);
    expect(empty.vision.hitlAccuracyPct).toBeNull();
    expect(empty.vision.avgConfidencePct).toBeNull();
  });
});
