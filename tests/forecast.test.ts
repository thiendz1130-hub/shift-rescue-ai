import { describe, expect, it } from "vitest";
import {
  calculateNextShiftPrep,
  DAY_OF_WEEK_WEIGHTS,
  EWMA_ALPHA,
  type ShiftHistoryEntry,
} from "@/lib/engine/forecast";

describe("calculateNextShiftPrep", () => {
  it("handles 0-shift cold start gracefully", () => {
    const result = calculateNextShiftPrep([], 5);
    expect(result.recommendedQty).toBeNull();
    expect(result.confidence).toBe("cold_start");
    expect(result.ewmaDemand).toBeNull();
    expect(result.dayMultiplier).toBe(DAY_OF_WEEK_WEIGHTS[5].multiplier);
    expect(result.sampleSize).toBe(0);
    expect(result.rationale).toContain("Cold start");
  });

  it("uses conservative 5% buffered average with day-of-week weight for 1-2 shifts", () => {
    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 50, soldQty: 40 },
    ];
    // Target Friday matches historical Friday -> same-day ×1.00
    const oneShift = calculateNextShiftPrep(history, 5);
    expect(oneShift.confidence).toBe("low");
    expect(oneShift.recommendedQty).toBe(42); // round(40 * 1.00 * 1.05) = 42
    expect(oneShift.bufferPct).toBe(0.05);

    // Mixed 2 shifts (Fri + Sat) -> target Wednesday (×1.00) vs target Friday (×1.12)
    const twoShiftsWed = calculateNextShiftPrep(
      [
        ...history,
        { shiftDate: "2026-11-21", dayOfWeek: 6, preppedQty: 50, soldQty: 44 },
      ],
      3
    );
    expect(twoShiftsWed.confidence).toBe("low");
    expect(twoShiftsWed.ewmaDemand).toBe(42);
    expect(twoShiftsWed.recommendedQty).toBe(44); // round(42 * 1.00 * 1.05) = 44

    const twoShiftsFri = calculateNextShiftPrep(
      [
        ...history,
        { shiftDate: "2026-11-21", dayOfWeek: 6, preppedQty: 50, soldQty: 44 },
      ],
      5
    );
    expect(twoShiftsFri.recommendedQty).toBe(49); // round(42 * 1.12 * 1.05) = 49
  });

  it("applies day-of-week multipliers across Mon..Sat when <2 shifts match target day", () => {
    // 7 consecutive days (1 shift per weekday)
    const weekHistory: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-25", dayOfWeek: 3, preppedQty: 60, soldQty: 41 },
      { shiftDate: "2026-11-26", dayOfWeek: 4, preppedQty: 58, soldQty: 42 },
      { shiftDate: "2026-11-27", dayOfWeek: 5, preppedQty: 54, soldQty: 44 },
      { shiftDate: "2026-11-28", dayOfWeek: 6, preppedQty: 48, soldQty: 43 },
      { shiftDate: "2026-11-29", dayOfWeek: 0, preppedQty: 46, soldQty: 42 },
      { shiftDate: "2026-11-30", dayOfWeek: 1, preppedQty: 45, soldQty: 42 },
      { shiftDate: "2026-12-01", dayOfWeek: 2, preppedQty: 44, soldQty: 42 },
    ];

    const mon = calculateNextShiftPrep(weekHistory, 1);
    const wed = calculateNextShiftPrep(weekHistory, 3);
    const fri = calculateNextShiftPrep(weekHistory, 5);
    const sat = calculateNextShiftPrep(weekHistory, 6);

    expect(mon.usedSameDayFilter).toBe(false);
    expect(mon.recommendedQty).toBeLessThan(wed.recommendedQty!);
    expect(wed.recommendedQty).toBeLessThan(fri.recommendedQty!);
    expect(fri.recommendedQty).toBeLessThan(sat.recommendedQty!);
    expect(fri.rationale).toContain("Fri weekend prior ×1.12");
  });

  it("computes exact EWMA (alpha = 0.4) with same-day-of-week filtering for 3+ shifts", () => {
    expect(EWMA_ALPHA).toBe(0.4);

    const history: ShiftHistoryEntry[] = [
      { shiftDate: "2026-11-10", dayOfWeek: 2, preppedQty: 25, soldQty: 20 },
      { shiftDate: "2026-11-06", dayOfWeek: 5, preppedQty: 32, soldQty: 30 },
      { shiftDate: "2026-11-20", dayOfWeek: 5, preppedQty: 52, soldQty: 50 },
      { shiftDate: "2026-11-13", dayOfWeek: 5, preppedQty: 42, soldQty: 40 },
    ];

    const result = calculateNextShiftPrep(history, 5);
    expect(result.usedSameDayFilter).toBe(true);
    expect(result.dayMultiplier).toBe(1.0);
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
