import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { aggregateImpactTelemetry } from "@/lib/engine/telemetry";
import { buildSampleDemoDataset, SAMPLE_DEMO_SOURCE } from "@/db/seed";
import { GET as getImpact } from "@/app/api/impact/route";
import { POST as postDemoSeed } from "@/app/api/demo/seed/route";
import { DELETE as deleteDemoReset } from "@/app/api/demo/reset/route";

describe("aggregateImpactTelemetry & strict data_source isolation", () => {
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

  it("computes accurate KPIs, chronological shift trend, and category waste", () => {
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
          confirmedCategory: "Tacos & Burgers",
          estimatedWeightKg: 1.2,
          co2PreventedKg: 3.0,
          originalValueUsd: 20,
          rescuePriceUsd: 0,
          bundleMode: "donation",
          status: "available",
        },
      ],
    });

    expect(result.isEmpty).toBe(false);
    expect(result.kpis.totalFoodDivertedKg).toBe(3.2);
    expect(result.kpis.claimedFoodDivertedKg).toBe(2.0);
    expect(result.kpis.co2PreventedKg).toBe(8.0); // 3.2 * 2.5
    expect(result.kpis.revenueRecoveredUsd).toBe(9.0);
    expect(result.kpis.forecastSavingsPerShiftUsd).toBeGreaterThan(0);
    expect(result.kpis.rescueBundlesTotal).toBe(2);
    expect(result.kpis.rescueBundlesClaimed).toBe(1);

    // Chronological ascending order
    expect(result.shiftTrend.map((p) => p.shiftDate)).toEqual([
      "2026-11-14",
      "2026-11-21",
      "2026-11-28",
    ]);

    // Sorted descending by weightKg
    expect(result.categoryWaste[0]).toEqual({
      category: "Pastries & Bread",
      weightKg: 2.0,
      co2PreventedKg: 5.0,
      bundleCount: 1,
    });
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

    // Querying pilot_test when only sample_demo has data MUST return an honest empty state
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

    // Adding a single real pilot record must never include sample_demo weights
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
    expect(uniqueDates.size).toBe(7);

    const day1Surplus = dataset.shifts
      .filter((s) => s.shiftDate === "2026-11-25")
      .reduce((sum, s) => sum + (s.preppedQty - s.soldQty), 0);
    const day7Surplus = dataset.shifts
      .filter((s) => s.shiftDate === "2026-12-01")
      .reduce((sum, s) => sum + (s.preppedQty - s.soldQty), 0);

    expect(day7Surplus).toBeLessThan(day1Surplus);
    expect(dataset.rescueBundles).toHaveLength(4);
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
