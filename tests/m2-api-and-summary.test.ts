import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { buildItemForecastSummary } from "@/lib/engine/forecast-summary";
import {
  GET as getMenuItems,
  POST as postMenuItem,
} from "@/app/api/menu-items/route";
import {
  GET as getShiftLogs,
  POST as postShiftLog,
} from "@/app/api/shift-logs/route";
import { GET as getForecast } from "@/app/api/forecast/route";

const sampleItem = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  name: "Beef Empanada",
  category: "Empanadas & Fried Snacks",
  unitCostUsd: 1.5,
  unitPriceUsd: 4.5,
  defaultUnitWeightKg: 0.18,
};

describe("buildItemForecastSummary", () => {
  it("explains Cold-Start tier when 0 shifts exist", () => {
    const summary = buildItemForecastSummary(sampleItem, [], 5);
    expect(summary.recommendedQty).toBeNull();
    expect(summary.statisticalTier).toBe("Cold-Start (0 shifts)");
    expect(summary.estimatedLossPreventedUsd).toBe(0);
    expect(summary.explanation).toContain("Log 1 shift");
  });

  it("explains Early Baseline tier for 1-2 shifts", () => {
    const summary = buildItemForecastSummary(
      sampleItem,
      [{ shiftDate: "2026-11-28", dayOfWeek: 5, preppedQty: 50, soldQty: 40 }],
      5
    );
    expect(summary.recommendedQty).toBe(42);
    expect(summary.statisticalTier).toBe("Early Baseline (1 shift)");
    expect(summary.unitsCut).toBe(8);
    expect(summary.estimatedLossPreventedUsd).toBe(12);
    expect(summary.explanation).toContain("cuts over-prep by 8 units");
  });

  it("explains EWMA (α = 0.4) tier and over-prep dollar savings for 3+ shifts", () => {
    const summary = buildItemForecastSummary(
      sampleItem,
      [
        { shiftDate: "2026-11-06", dayOfWeek: 5, preppedQty: 50, soldQty: 36 },
        { shiftDate: "2026-11-13", dayOfWeek: 5, preppedQty: 50, soldQty: 38 },
        { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 50, soldQty: 37 },
        { shiftDate: "2026-11-27", dayOfWeek: 5, preppedQty: 50, soldQty: 39 },
      ],
      5
    );
    expect(summary.statisticalTier).toContain("EWMA (α = 0.4)");
    expect(summary.unitsCut).toBeGreaterThan(0);
    expect(summary.estimatedLossPreventedUsd).toBeGreaterThan(0);
    expect(summary.explanation).toContain("EWMA (α = 0.4) forecast");
    expect(summary.explanation).toContain("cuts over-prep by");
  });
});

describe("Milestone 2 API routes error & validation handling", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("returns structured 503 DB_NOT_CONFIGURED when DATABASE_URL is missing or placeholder", async () => {
    delete process.env.DATABASE_URL;

    const menuRes = await getMenuItems(
      new NextRequest("http://localhost:3000/api/menu-items?dataSource=pilot_test")
    );
    expect(menuRes.status).toBe(503);
    const menuBody = await menuRes.json();
    expect(menuBody.ok).toBe(false);
    expect(menuBody.code).toBe("DB_NOT_CONFIGURED");

    process.env.DATABASE_URL =
      "postgresql://user:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require";

    const shiftRes = await getShiftLogs(
      new NextRequest("http://localhost:3000/api/shift-logs?dataSource=sample_demo")
    );
    expect(shiftRes.status).toBe(503);
    const shiftBody = await shiftRes.json();
    expect(shiftBody.code).toBe("DB_NOT_CONFIGURED");

    const forecastRes = await getForecast(
      new NextRequest(
        "http://localhost:3000/api/forecast?dataSource=pilot_test&targetDayOfWeek=5"
      )
    );
    expect(forecastRes.status).toBe(503);
  });

  it("returns structured 400 VALIDATION_ERROR for invalid payloads or query params", async () => {
    const badMenuRes = await postMenuItem(
      new NextRequest("http://localhost:3000/api/menu-items", {
        method: "POST",
        body: JSON.stringify({
          dataSource: "pilot_test",
          name: "Croissant",
          category: "Pastries & Croissants",
          defaultUnitWeightKg: -0.1,
          unitCostUsd: 1,
          unitPriceUsd: 3,
        }),
      })
    );
    expect(badMenuRes.status).toBe(400);
    const badMenuBody = await badMenuRes.json();
    expect(badMenuBody.code).toBe("VALIDATION_ERROR");

    const badShiftRes = await postShiftLog(
      new NextRequest("http://localhost:3000/api/shift-logs", {
        method: "POST",
        body: JSON.stringify({
          dataSource: "pilot_test",
          menuItemId: "550e8400-e29b-41d4-a716-446655440000",
          shiftDate: "2026-12-02",
          dayOfWeek: 3,
          shiftType: "lunch",
          preppedQty: 20,
          soldQty: 25, // invalid: > preppedQty
        }),
      })
    );
    expect(badShiftRes.status).toBe(400);
    const badShiftBody = await badShiftRes.json();
    expect(badShiftBody.code).toBe("VALIDATION_ERROR");

    const badForecastQuery = await getForecast(
      new NextRequest(
        "http://localhost:3000/api/forecast?dataSource=invalid_mode"
      )
    );
    expect(badForecastQuery.status).toBe(400);
  });
});
