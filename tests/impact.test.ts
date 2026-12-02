import { describe, expect, it } from "vitest";
import {
  calculateCo2PreventedKg,
  calculateOverPrepLossPrevented,
  calculateRescuePricing,
  calculateShiftLossMetrics,
  calculateSurplusWeightKg,
  CO2_FACTOR_KG_PER_KG_FOOD,
} from "@/lib/engine/impact";

describe("impact math engine", () => {
  it("calculates CO2 prevented using 2.5 kg CO2 per 1 kg food", () => {
    expect(CO2_FACTOR_KG_PER_KG_FOOD).toBe(2.5);
    expect(calculateCo2PreventedKg(4.2)).toBe(10.5);
    expect(calculateCo2PreventedKg(0)).toBe(0);
  });

  it("calculates surplus weight in kg", () => {
    expect(calculateSurplusWeightKg(12, 0.25)).toBe(3);
    expect(calculateSurplusWeightKg(0, 0.25)).toBe(0);
  });

  it("calculates 70% discount recovery and donation mode pricing", () => {
    const discount = calculateRescuePricing(40, "discount_70");
    expect(discount).toEqual({
      rescuePriceUsd: 12,
      moneyRecoveredUsd: 12,
      discountPct: 70,
    });

    const donation = calculateRescuePricing(40, "donation");
    expect(donation).toEqual({
      rescuePriceUsd: 0,
      moneyRecoveredUsd: 0,
      discountPct: 100,
    });
  });

  it("calculates shift loss metrics for normal, zero-surplus, and 100%-surplus shifts", () => {
    const normal = calculateShiftLossMetrics({
      preppedQty: 40,
      soldQty: 30,
      unitCostUsd: 1.5,
      unitPriceUsd: 4.0,
      unitWeightKg: 0.2,
    });
    expect(normal).toEqual({
      surplusQty: 10,
      wasteRate: 0.25,
      surplusWeightKg: 2,
      co2RiskKg: 5,
      ingredientLossUsd: 15,
      retailValueLostUsd: 40,
    });

    const soldOut = calculateShiftLossMetrics({
      preppedQty: 25,
      soldQty: 25,
      unitCostUsd: 2,
      unitPriceUsd: 5,
      unitWeightKg: 0.3,
    });
    expect(soldOut.surplusQty).toBe(0);
    expect(soldOut.wasteRate).toBe(0);
    expect(soldOut.co2RiskKg).toBe(0);

    const allSurplus = calculateShiftLossMetrics({
      preppedQty: 10,
      soldQty: 0,
      unitCostUsd: 2,
      unitPriceUsd: 5,
      unitWeightKg: 0.3,
    });
    expect(allSurplus.surplusQty).toBe(10);
    expect(allSurplus.wasteRate).toBe(1);
    expect(allSurplus.surplusWeightKg).toBe(3);
    expect(allSurplus.co2RiskKg).toBe(7.5);
  });

  it("calculates over-prep dollar loss prevented without negative clamping errors", () => {
    expect(
      calculateOverPrepLossPrevented({
        baselineAvgPreppedQty: 50,
        actualPreppedQty: 42,
        unitCostUsd: 1.75,
      })
    ).toEqual({
      unitsTrimmed: 8,
      lossPreventedUsd: 14,
    });

    expect(
      calculateOverPrepLossPrevented({
        baselineAvgPreppedQty: 40,
        actualPreppedQty: 45,
        unitCostUsd: 1.75,
      })
    ).toEqual({
      unitsTrimmed: 0,
      lossPreventedUsd: 0,
    });
  });

  it("rejects negative numbers, NaN, Infinity, and soldQty > preppedQty", () => {
    expect(() => calculateCo2PreventedKg(-1)).toThrow(RangeError);
    expect(() => calculateCo2PreventedKg(Number.NaN)).toThrow(RangeError);
    expect(() => calculateCo2PreventedKg(Number.POSITIVE_INFINITY)).toThrow(
      RangeError
    );
    expect(() => calculateSurplusWeightKg(5, 0)).toThrow(RangeError);
    expect(() =>
      calculateShiftLossMetrics({
        preppedQty: 10,
        soldQty: 11,
        unitCostUsd: 1,
        unitPriceUsd: 2,
        unitWeightKg: 0.2,
      })
    ).toThrow(RangeError);
  });
});
