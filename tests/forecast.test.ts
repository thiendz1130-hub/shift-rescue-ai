import { describe, expect, it } from "vitest";
import {
  calculateNextShiftPrep,
  EWMA_ALPHA,
  type ShiftHistoryEntry,
} from "@/lib/engine/forecast";

describe("calculateNextShiftPrep", () => {
  it("handles 0-shift cold start gracefully", () => {
    const result = calculateNextShiftPrep([], 5);
    expect(result.recommendedQty).toBeNull();
    expect(result.confidence).toBe("cold_start");
    expect(result.ewmaDemand).toBeNull();
    expect(result.sampleSize).toBe(0);
    expect(result.rationale).toContain("Cold start");
  });

  it("uses conservative 5% buffered average for 1-2 shifts (low confidence)", () => {
    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 50, soldQty: 40 },
    ];
    const oneShift = calculateNextShiftPrep(history, 5);
    expect(oneShift.confidence).toBe("low");
    expect(oneShift.recommendedQty).toBe(42); // round(40 * 1.05) = 42
    expect(oneShift.bufferPct).toBe(0.05);

    const twoShifts = calculateNextShiftPrep(
      [
        ...history,
        { shiftDate: "2026-11-21", dayOfWeek: 6, preppedQty: 50, soldQty: 44 },
      ],
      5
    );
    expect(twoShifts.confidence).toBe("low");
    expect(twoShifts.ewmaDemand).toBe(42);
    expect(twoShifts.recommendedQty).toBe(44); // round(42 * 1.05) = 44
  });

  it("computes exact EWMA (alpha = 0.4) with same-day-of-week filtering for 3+ shifts", () => {
    expect(EWMA_ALPHA).toBe(0.4);

    // 3 Fridays (dayOfWeek=5): sold = 30, 40, 50; plus an unrelated Tuesday
    // EWMA: s0=30 -> s1=0.4*40 + 0.6*30 = 34 -> s2=0.4*50 + 0.6*34 = 40.4
    // Surplus rates: 2/32, 2/42, 2/52 => all low waste (<15%), no stockout => +4% buffer
    // round(40.4 * 1.04) = round(42.016) = 42
    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-10", dayOfWeek: 2, preppedQty: 25, soldQty: 20 },
      { shiftDate: "2026-11-06", dayOfWeek: 5, preppedQty: 32, soldQty: 30 },
      { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 52, soldQty: 50 },
      { shiftDate: "2026-11-13", dayOfWeek: 5, preppedQty: 42, soldQty: 40 },
    ];

    const result = calculateNextShiftPrep(history, 5);
    expect(result.usedSameDayFilter).toBe(true);
    expect(result.confidence).toBe("high");
    expect(result.sampleSize).toBe(3);
    expect(result.ewmaDemand).toBe(40.4);
    expect(result.bufferPct).toBe(0.04);
    expect(result.recommendedQty).toBe(42);
  });

  it("trims safety buffer to 0% when average waste rate exceeds 15%", () => {
    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-06", dayOfWeek: 5, preppedQty: 50, soldQty: 35 },
      { shiftDate: "2026-11-13", dayOfWeek: 5, preppedQty: 50, soldQty: 35 },
      { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 50, soldQty: 35 },
    ];

    const result = calculateNextShiftPrep(history, 5);
    expect(result.bufferPct).toBe(0);
    expect(result.recommendedQty).toBe(35);
    expect(result.rationale).toContain("trim >15% surplus");
  });

  it("applies +8% stockout buffer when a recent shift sold out completely", () => {
    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-06", dayOfWeek: 5, preppedQty: 40, soldQty: 38 },
      { shiftDate: "2026-11-13", dayOfWeek: 5, preppedQty: 40, soldQty: 40 },
      { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 42, soldQty: 40 },
    ];

    const result = calculateNextShiftPrep(history, 5);
    expect(result.bufferPct).toBe(0.08);
    // EWMA: 38 -> 0.4*40+0.6*38=38.8 -> 0.4*40+0.6*38.8=39.28; round(39.28 * 1.08) = 42
    expect(result.recommendedQty).toBe(42);
  });

  it("handles zero-sales (100% surplus) edge case without returning NaN or crashing", () => {
    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-06", dayOfWeek: 1, preppedQty: 20, soldQty: 0 },
      { shiftDate: "2026-11-13", dayOfWeek: 1, preppedQty: 20, soldQty: 0 },
      { shiftDate: "2026-11-20", dayOfWeek: 1, preppedQty: 20, soldQty: 0 },
    ];

    const result = calculateNextShiftPrep(history, 1);
    expect(result.ewmaDemand).toBe(0);
    expect(result.recommendedQty).toBe(0);
    expect(result.bufferPct).toBe(0);
  });

  it("rejects invalid targetDayOfWeek or invalid shift history", () => {
    expect(() => calculateNextShiftPrep([], 7)).toThrow(RangeError);
    expect(() => calculateNextShiftPrep([], -1)).toThrow(RangeError);
    expect(() =>
      calculateNextShiftPrep(
        [{ shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 10, soldQty: 12 }],
        5
      )
    ).toThrow(RangeError);
  });
});
