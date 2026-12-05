import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { aggregateImpactTelemetry } from "@/lib/engine/telemetry";
import { buildItemForecastSummary } from "@/lib/engine/forecast-summary";
import { buildSampleDemoDataset, SAMPLE_DEMO_SOURCE } from "@/db/seed";
import { GET as getImpact } from "@/app/api/impact/route";
import { POST as postDemoSeed } from "@/app/api/demo/seed/route";
import { DELETE as deleteDemoReset } from "@/app/api/demo/reset/route";

describe("aggregateImpactTelemetry — strict CLAIMED-only Honest Telemetry & isolation", () => {
  const demoItem = {
    id: "11111111-1111-4111-8111-111111111111",
    dataSource: "sample_demo" as const,
    name: "Butter Croissant",
    category: "Pastries & Bread",
    unitCostUsd: 1.0,
    unitPriceUsd: 4.0,
    defaultUnitWeightKg: 0.12,
  };

  const pilotItem = {
    id: "22222222-2222-4222-8222-222222222222",
    dataSource: "pilot_test" as const,
    name: "Real Pilot Taco",
    category: "Tacos & Burgers",
    unitCostUsd: 1.5,
    unitPriceUsd: 4.5,
    defaultUnitWeightKg: 0.16,
  };

  it("counts ONLY claimed bundles in Food Diverted, CO2, Revenue, and Category Waste", () => {
    const result = aggregateImpactTelemetry({
      dataSource: "sample_demo",
      targetDayOfWeek: 5,
      items: [demoItem],
      shiftLogs: [
        {
          id: "s1",
          dataSource: "sample_demo",
          menuItemId: demoItem.id,
          shiftDate: "2026-11-28",
          dayOfWeek: 5,
          preppedQty: 50,
          soldQty: 38,
          surplusQty: 12,
        },
        {
          id: "s2",
          dataSource: "sample_demo",
          menuItemId: demoItem.id,
          shiftDate: "2026-11-21",
          dayOfWeek: 5,
          preppedQty: 55,
          soldQty: 38,
          surplusQty: 17,
        },
        {
          id: "s3",
          dataSource: "sample_demo",
          menuItemId: demoItem.id,
          shiftDate: "2026-11-14",
          dayOfWeek: 5,
          preppedQty: 60,
          soldQty: 38,
          surplusQty: 22,
        },
      ],
      rescueBundles: [
        {
          id: "b1",
          dataSource: "sample_demo",
          confirmedCategory: "Pastries & Bread",
          estimatedWeightKg: 2.0,
          co2PreventedKg: 5.0,
          originalValueUsd: 30,
          rescuePriceUsd: 9,
          bundleMode: "discount_70",
          status: "claimed",
        },
        {
          id: "b2",
          dataSource: "sample_demo",
          confirmedCategory: "Salads & Fresh Produce",
          estimatedWeightKg: 1.4,
          co2PreventedKg: 3.5,
          originalValueUsd: 20,
          rescuePriceUsd: 6,
          bundleMode: "discount_70",
          status: "available", // Must NOT be counted in verified claimed metrics
        },
      ],
    });

    expect(result.isEmpty).toBe(false);
    expect(result.kpis.claimedFoodDivertedKg).toBe(2.0);
    expect(result.kpis.totalFoodDivertedKg).toBe(2.0);
    expect(result.kpis.pendingAvailableKg).toBe(1.4);
    expect(result.kpis.co2PreventedKg).toBe(5.0); // 2.0 * 2.5 (claimed only)
    expect(result.kpis.pendingCo2Kg).toBe(3.5);
    expect(result.kpis.revenueRecoveredUsd).toBe(9.0); // $9 claimed only ($6 available excluded)
    expect(result.kpis.pendingRevenueUsd).toBe(6.0);
    expect(result.kpis.forecastSavingsPerShiftUsd).toBeGreaterThan(0);
    expect(result.kpis.rescueBundlesTotal).toBe(2);
    expect(result.kpis.rescueBundlesClaimed).toBe(1);
    expect(result.kpis.rescueBundlesAvailable).toBe(1);

    // Chronological ascending order
    expect(result.shiftTrend.map((p) => p.shiftDate)).toEqual([
      "2026-11-14",
      "2026-11-21",
      "2026-11-28",
    ]);

    // Category waste contains ONLY claimed bundles
    expect(result.categoryWaste).toEqual([
      {
        category: "Pastries & Bread",
        weightKg: 2.0,
        co2PreventedKg: 5.0,
        bundleCount: 1,
      },
    ]);
  });

  it("reconciles 100% of Judge Demo numbers across Shift Prep, Vision Rescue, and Impact tabs", () => {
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

    const logs = dataset.shifts.map((s, idx) => ({
      id: `s-${idx}`,
      dataSource: s.dataSource,
      menuItemId: itemIdByKey.get(s.itemKey)!,
      shiftDate: s.shiftDate,
      dayOfWeek: s.dayOfWeek,
      preppedQty: s.preppedQty,
      soldQty: s.soldQty,
      surplusQty: s.preppedQty - s.soldQty,
    }));

    const bundles = dataset.rescueBundles.map((b, idx) => ({
      id: `b-${idx}`,
      dataSource: b.dataSource,
      confirmedCategory: b.confirmedCategory,
      estimatedWeightKg: Number(b.estimatedWeightKg),
      co2PreventedKg: Number(b.co2PreventedKg),
      originalValueUsd: Number(b.originalValueUsd),
      rescuePriceUsd: Number(b.rescuePriceUsd),
      bundleMode: b.bundleMode,
      status: b.status,
    }));

    for (const targetDay of [0, 1, 3, 5, 6]) {
      const impact = aggregateImpactTelemetry({
        dataSource: "sample_demo",
        targetDayOfWeek: targetDay,
        items,
        shiftLogs: logs,
        rescueBundles: bundles,
      });

      const prepForecastSavings = Number(
        items
          .reduce((sum, item) => {
            const itemHistory = logs.filter((l) => l.menuItemId === item.id);
            const summary = buildItemForecastSummary(
              item,
              itemHistory,
              targetDay
            );
            return sum + summary.estimatedLossPreventedUsd;
          }, 0)
          .toFixed(2)
      );

      // Exact reconciliation across all 3 tabs for 14-day / 10-bundle sample_demo:
      expect(impact.kpis.claimedFoodDivertedKg).toBe(15.6); // 8 claimed bundles
      expect(impact.kpis.pendingAvailableKg).toBe(2.6); // SR-DEMO09 + SR-DEMO10 available
      expect(impact.kpis.co2PreventedKg).toBe(39); // 15.6 * 2.5
      expect(impact.kpis.revenueRecoveredUsd).toBe(49.8); // 6 claimed discount_70 bundles (2 claimed donations $0, 2 available excluded)
      expect(impact.kpis.rescueBundlesClaimed).toBe(8);
      expect(impact.kpis.rescueBundlesTotal).toBe(10);
      expect(impact.kpis.totalShiftsLogged).toBe(28);
      expect(impact.kpis.forecastSavingsPerShiftUsd).toBe(prepForecastSavings);
    }
  });

  it("strictly isolates pilot_test from sample_demo records", () => {
    const mixedShifts = [
      {
        id: "demo-s1",
        dataSource: "sample_demo" as const,
        menuItemId: demoItem.id,
        shiftDate: "2026-11-28",
        dayOfWeek: 5,
        preppedQty: 60,
        soldQty: 40,
        surplusQty: 20,
      },
    ];
    const mixedBundles = [
      {
        id: "demo-b1",
        dataSource: "sample_demo" as const,
        confirmedCategory: "Pastries & Bread",
        estimatedWeightKg: 4.0,
        co2PreventedKg: 10.0,
        originalValueUsd: 40,
        rescuePriceUsd: 12,
        bundleMode: "discount_70" as const,
        status: "claimed" as const,
      },
    ];

    const pilotView = aggregateImpactTelemetry({
      dataSource: "pilot_test",
      items: [demoItem],
      shiftLogs: mixedShifts,
      rescueBundles: mixedBundles,
    });

    expect(pilotView.isEmpty).toBe(true);
    expect(pilotView.kpis.totalFoodDivertedKg).toBe(0);
    expect(pilotView.kpis.co2PreventedKg).toBe(0);
    expect(pilotView.kpis.revenueRecoveredUsd).toBe(0);
    expect(pilotView.shiftTrend).toHaveLength(0);
    expect(pilotView.categoryWaste).toHaveLength(0);

    const pilotWithOneBundle = aggregateImpactTelemetry({
      dataSource: "pilot_test",
      items: [demoItem, pilotItem],
      shiftLogs: mixedShifts,
      rescueBundles: [
        ...mixedBundles,
        {
          id: "pilot-b1",
          dataSource: "pilot_test",
          confirmedCategory: "Tacos & Burgers",
          estimatedWeightKg: 1.5,
          co2PreventedKg: 3.75,
          originalValueUsd: 25,
          rescuePriceUsd: 7.5,
          bundleMode: "discount_70",
          status: "claimed",
        },
      ],
    });

    expect(pilotWithOneBundle.isEmpty).toBe(false);
    expect(pilotWithOneBundle.kpis.totalFoodDivertedKg).toBe(1.5);
    expect(pilotWithOneBundle.kpis.co2PreventedKg).toBe(3.75);
    expect(pilotWithOneBundle.kpis.totalMenuItems).toBe(1);
  });
});

describe("buildSampleDemoDataset & Milestone 4 API routes", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("builds a 7-shift sample_demo dataset with zero pilot_test rows and decreasing surplus", () => {
    const dataset = buildSampleDemoDataset();
    expect(SAMPLE_DEMO_SOURCE).toBe("sample_demo");

    expect(
      dataset.menuItems.every((i) => i.dataSource === "sample_demo")
    ).toBe(true);
    expect(dataset.shifts.every((s) => s.dataSource === "sample_demo")).toBe(
      true
    );
    expect(
      dataset.rescueBundles.every((b) => b.dataSource === "sample_demo")
    ).toBe(true);

    const uniqueDates = new Set(dataset.shifts.map((s) => s.shiftDate));
    expect(uniqueDates.size).toBe(14);

    const day1Surplus = dataset.shifts
      .filter((s) => s.shiftDate === "2026-11-18")
      .reduce((sum, s) => sum + (s.preppedQty - s.soldQty), 0);
    const day14Surplus = dataset.shifts
      .filter((s) => s.shiftDate === "2026-12-01")
      .reduce((sum, s) => sum + (s.preppedQty - s.soldQty), 0);

    expect(day14Surplus).toBeLessThan(day1Surplus);
    expect(dataset.rescueBundles).toHaveLength(10);
  });

  it("validates /api/impact query params and returns 503 DB_NOT_CONFIGURED when unconfigured", async () => {
    const badImpact = await getImpact(
      new NextRequest("http://localhost:3000/api/impact?dataSource=wrong_source")
    );
    expect(badImpact.status).toBe(400);

    delete process.env.DATABASE_URL;

    const unconfiguredImpact = await getImpact(
      new NextRequest("http://localhost:3000/api/impact?dataSource=pilot_test")
    );
    expect(unconfiguredImpact.status).toBe(503);

    const unconfiguredSeed = await postDemoSeed();
    expect(unconfiguredSeed.status).toBe(503);

    const unconfiguredReset = await deleteDemoReset();
    expect(unconfiguredReset.status).toBe(503);
  });
});
