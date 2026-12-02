export const CO2_FACTOR_KG_PER_KG_FOOD = 2.5;
export const DISCOUNT_70_RECOVERY_RATE = 0.3;

export type RescueBundleMode = "discount_70" | "donation";

function assertNonNegativeFinite(value: number, fieldName: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `${fieldName} must be a finite non-negative number, got ${value}`
    );
  }
}

function assertPositiveFinite(value: number, fieldName: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(
      `${fieldName} must be a finite positive number, got ${value}`
    );
  }
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/**
 * Converts prevented food waste (kg) into prevented CO2e emissions (kg).
 * Uses the standard 1 kg food = 2.5 kg CO2e conversion factor.
 */
export function calculateCo2PreventedKg(weightKg: number): number {
  assertNonNegativeFinite(weightKg, "weightKg");
  return round3(weightKg * CO2_FACTOR_KG_PER_KG_FOOD);
}

/**
 * Computes total surplus weight in kilograms from unit count and per-unit weight.
 */
export function calculateSurplusWeightKg(
  surplusQty: number,
  unitWeightKg: number
): number {
  assertNonNegativeFinite(surplusQty, "surplusQty");
  assertPositiveFinite(unitWeightKg, "unitWeightKg");
  return round3(surplusQty * unitWeightKg);
}

/**
 * Calculates rescue bundle price and cash recovery for 70%-off vs donation modes.
 */
export function calculateRescuePricing(
  originalValueUsd: number,
  mode: RescueBundleMode
): {
  rescuePriceUsd: number;
  moneyRecoveredUsd: number;
  discountPct: number;
} {
  assertNonNegativeFinite(originalValueUsd, "originalValueUsd");

  if (mode === "donation") {
    return {
      rescuePriceUsd: 0,
      moneyRecoveredUsd: 0,
      discountPct: 100,
    };
  }

  const rescuePriceUsd = round2(originalValueUsd * DISCOUNT_70_RECOVERY_RATE);
  return {
    rescuePriceUsd,
    moneyRecoveredUsd: rescuePriceUsd,
    discountPct: 70,
  };
}

export interface ShiftLossInput {
  preppedQty: number;
  soldQty: number;
  unitCostUsd: number;
  unitPriceUsd: number;
  unitWeightKg: number;
}

export interface ShiftLossMetrics {
  surplusQty: number;
  wasteRate: number;
  surplusWeightKg: number;
  co2RiskKg: number;
  ingredientLossUsd: number;
  retailValueLostUsd: number;
}

/**
 * Calculates shift-level surplus, waste rate, weight, CO2 risk, and dollar losses.
 */
export function calculateShiftLossMetrics(
  input: ShiftLossInput
): ShiftLossMetrics {
  assertPositiveFinite(input.preppedQty, "preppedQty");
  assertNonNegativeFinite(input.soldQty, "soldQty");
  assertNonNegativeFinite(input.unitCostUsd, "unitCostUsd");
  assertNonNegativeFinite(input.unitPriceUsd, "unitPriceUsd");
  assertPositiveFinite(input.unitWeightKg, "unitWeightKg");

  if (input.soldQty > input.preppedQty) {
    throw new RangeError(
      `soldQty (${input.soldQty}) cannot exceed preppedQty (${input.preppedQty})`
    );
  }

  const surplusQty = input.preppedQty - input.soldQty;
  const wasteRate = round3(surplusQty / input.preppedQty);
  const surplusWeightKg = calculateSurplusWeightKg(
    surplusQty,
    input.unitWeightKg
  );
  const co2RiskKg = calculateCo2PreventedKg(surplusWeightKg);
  const ingredientLossUsd = round2(surplusQty * input.unitCostUsd);
  const retailValueLostUsd = round2(surplusQty * input.unitPriceUsd);

  return {
    surplusQty,
    wasteRate,
    surplusWeightKg,
    co2RiskKg,
    ingredientLossUsd,
    retailValueLostUsd,
  };
}

/**
 * Calculates dollar over-prep loss prevented when a vendor trims prep below
 * their historical baseline average.
 */
export function calculateOverPrepLossPrevented(input: {
  baselineAvgPreppedQty: number;
  actualPreppedQty: number;
  unitCostUsd: number;
}): {
  unitsTrimmed: number;
  lossPreventedUsd: number;
} {
  assertNonNegativeFinite(input.baselineAvgPreppedQty, "baselineAvgPreppedQty");
  assertNonNegativeFinite(input.actualPreppedQty, "actualPreppedQty");
  assertNonNegativeFinite(input.unitCostUsd, "unitCostUsd");

  const unitsTrimmed = Math.max(
    0,
    Math.round(input.baselineAvgPreppedQty - input.actualPreppedQty)
  );
  const lossPreventedUsd = round2(unitsTrimmed * input.unitCostUsd);

  return {
    unitsTrimmed,
    lossPreventedUsd,
  };
}
