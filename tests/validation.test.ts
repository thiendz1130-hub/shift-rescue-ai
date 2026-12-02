import { describe, expect, it } from "vitest";
import {
  createMenuItemSchema,
  createRescueBundleSchema,
  createShiftLogSchema,
  dataSourceQuerySchema,
} from "@/lib/validation/schemas";

describe("Zod validation schemas", () => {
  it("accepts valid menu item, shift log, and rescue bundle payloads", () => {
    const item = createMenuItemSchema.parse({
      dataSource: "pilot_test",
      name: "Beef Empanada",
      category: "Fried Snacks & Empanadas",
      defaultUnitWeightKg: 0.18,
      unitCostUsd: 1.25,
      unitPriceUsd: 4.5,
    });
    expect(item.dataSource).toBe("pilot_test");

    const shift = createShiftLogSchema.parse({
      dataSource: "sample_demo",
      menuItemId: "550e8400-e29b-41d4-a716-446655440000",
      shiftDate: "2026-12-01",
      dayOfWeek: 2,
      shiftType: "lunch",
      preppedQty: 40,
      soldQty: 34,
    });
    expect(shift.soldQty).toBe(34);

    const bundle = createRescueBundleSchema.parse({
      dataSource: "pilot_test",
      aiPredictedCategory: "Pastries & Baked Goods",
      aiConfidenceScore: 0.78,
      usedManualFallback: false,
      wasOverridden: false,
      confirmedCategory: "Pastries & Baked Goods",
      estimatedWeightKg: 2.4,
      originalValueUsd: 30,
      bundleMode: "discount_70",
    });
    expect(bundle.bundleMode).toBe("discount_70");
  });

  it("rejects negative numbers, NaN, and soldQty > preppedQty", () => {
    expect(() =>
      createMenuItemSchema.parse({
        name: "Taco",
        category: "Street Food",
        defaultUnitWeightKg: -0.2,
        unitCostUsd: 1,
        unitPriceUsd: 3,
      })
    ).toThrow();

    expect(() =>
      createMenuItemSchema.parse({
        name: "Taco",
        category: "Street Food",
        defaultUnitWeightKg: Number.NaN,
        unitCostUsd: 1,
        unitPriceUsd: 3,
      })
    ).toThrow();

    expect(() =>
      createShiftLogSchema.parse({
        menuItemId: "550e8400-e29b-41d4-a716-446655440000",
        shiftDate: "2026-12-01",
        dayOfWeek: 2,
        shiftType: "lunch",
        preppedQty: 20,
        soldQty: 25,
      })
    ).toThrow();
  });

  it("rejects invalid enums and out-of-range confidence or dayOfWeek", () => {
    expect(() =>
      dataSourceQuerySchema.parse({ dataSource: "prod_fake" })
    ).toThrow();

    expect(() =>
      createShiftLogSchema.parse({
        menuItemId: "550e8400-e29b-41d4-a716-446655440000",
        shiftDate: "2026-12-01",
        dayOfWeek: 9,
        shiftType: "midnight",
        preppedQty: 20,
        soldQty: 10,
      })
    ).toThrow();

    expect(() =>
      createRescueBundleSchema.parse({
        aiConfidenceScore: 1.25,
        confirmedCategory: "Pastries",
        estimatedWeightKg: 1.5,
        originalValueUsd: 15,
        bundleMode: "discount_70",
      })
    ).toThrow();
  });
});
