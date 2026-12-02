import { calculateCo2PreventedKg, calculateRescuePricing } from "@/lib/engine/impact";
import type { BundleMode, BundleStatus, ShiftType } from "./schema";

export const SAMPLE_DEMO_SOURCE = "sample_demo" as const;

export interface DemoMenuItemSeed {
  key: "croissant" | "taco" | "empanada";
  dataSource: typeof SAMPLE_DEMO_SOURCE;
  name: string;
  category: string;
  defaultUnitWeightKg: string;
  unitCostUsd: string;
  unitPriceUsd: string;
}

export interface DemoShiftSeed {
  itemKey: DemoMenuItemSeed["key"];
  dataSource: typeof SAMPLE_DEMO_SOURCE;
  shiftDate: string;
  dayOfWeek: number;
  shiftType: ShiftType;
  preppedQty: number;
  soldQty: number;
  recommendedQtyAtStart: number | null;
  notes: string;
}

export interface DemoRescueBundleSeed {
  itemKey: DemoMenuItemSeed["key"] | null;
  dataSource: typeof SAMPLE_DEMO_SOURCE;
  bundleCode: string;
  aiPredictedCategory: string;
  aiConfidenceScore: string;
  usedManualFallback: boolean;
  wasOverridden: boolean;
  confirmedCategory: string;
  estimatedWeightKg: string;
  co2PreventedKg: string;
  originalValueUsd: string;
  rescuePriceUsd: string;
  bundleMode: BundleMode;
  status: BundleStatus;
}

/**
 * Builds a deterministic 7-shift micro-vendor scenario strictly tagged as `sample_demo`.
 * Demonstrates EWMA over-prep reduction from Day 1 to Day 7 plus 4 QR Rescue Bundles.
 */
export function buildSampleDemoDataset(): {
  menuItems: DemoMenuItemSeed[];
  shifts: DemoShiftSeed[];
  rescueBundles: DemoRescueBundleSeed[];
} {
  const menuItems: DemoMenuItemSeed[] = [
    {
      key: "croissant",
      dataSource: SAMPLE_DEMO_SOURCE,
      name: "Butter Croissant",
      category: "Pastries & Bread",
      defaultUnitWeightKg: "0.110",
      unitCostUsd: "0.95",
      unitPriceUsd: "3.75",
    },
    {
      key: "taco",
      dataSource: SAMPLE_DEMO_SOURCE,
      name: "Birria Street Taco",
      category: "Tacos & Burgers",
      defaultUnitWeightKg: "0.160",
      unitCostUsd: "1.40",
      unitPriceUsd: "4.50",
    },
    {
      key: "empanada",
      dataSource: SAMPLE_DEMO_SOURCE,
      name: "Spinach & Cheese Empanada",
      category: "Sandwiches & Wraps",
      defaultUnitWeightKg: "0.180",
      unitCostUsd: "1.25",
      unitPriceUsd: "4.25",
    },
  ];

  // 7 consecutive shift dates showing over-prep shrinking as EWMA recommendations kick in
  const sevenDays: Array<{
    date: string;
    dow: number;
    croissantPrep: number;
    croissantSold: number;
    tacoPrep: number;
    tacoSold: number;
    recCroissant: number | null;
    recTaco: number | null;
    note: string;
  }> = [
    {
      date: "2026-11-25",
      dow: 3,
      croissantPrep: 60,
      croissantSold: 41,
      tacoPrep: 55,
      tacoSold: 38,
      recCroissant: null,
      recTaco: null,
      note: "Day 1 baseline (gut-feel prep before forecasting)",
    },
    {
      date: "2026-11-26",
      dow: 4,
      croissantPrep: 58,
      croissantSold: 42,
      tacoPrep: 54,
      tacoSold: 39,
      recCroissant: 43,
      recTaco: 40,
      note: "Day 2 early baseline check",
    },
    {
      date: "2026-11-27",
      dow: 5,
      croissantPrep: 54,
      croissantSold: 44,
      tacoPrep: 50,
      tacoSold: 41,
      recCroissant: 44,
      recTaco: 40,
      note: "Day 3 transitioning toward baseline target",
    },
    {
      date: "2026-11-28",
      dow: 6,
      croissantPrep: 48,
      croissantSold: 43,
      tacoPrep: 46,
      tacoSold: 41,
      recCroissant: 45,
      recTaco: 42,
      note: "Day 4 EWMA (alpha=0.4) active — trimming excess buffer",
    },
    {
      date: "2026-11-29",
      dow: 0,
      croissantPrep: 46,
      croissantSold: 42,
      tacoPrep: 44,
      tacoSold: 40,
      recCroissant: 45,
      recTaco: 42,
      note: "Day 5 following EWMA prep target closely",
    },
    {
      date: "2026-11-30",
      dow: 1,
      croissantPrep: 45,
      croissantSold: 42,
      tacoPrep: 42,
      tacoSold: 39,
      recCroissant: 44,
      recTaco: 42,
      note: "Day 6 low end-of-shift surplus",
    },
    {
      date: "2026-12-01",
      dow: 2,
      croissantPrep: 44,
      croissantSold: 42,
      tacoPrep: 41,
      tacoSold: 39,
      recCroissant: 44,
      recTaco: 41,
      note: "Day 7 closed-loop prep stabilized (<5% surplus)",
    },
  ];

  const shifts: DemoShiftSeed[] = [];
  for (const d of sevenDays) {
    shifts.push({
      itemKey: "croissant",
      dataSource: SAMPLE_DEMO_SOURCE,
      shiftDate: d.date,
      dayOfWeek: d.dow,
      shiftType: "morning",
      preppedQty: d.croissantPrep,
      soldQty: d.croissantSold,
      recommendedQtyAtStart: d.recCroissant,
      notes: d.note,
    });
    shifts.push({
      itemKey: "taco",
      dataSource: SAMPLE_DEMO_SOURCE,
      shiftDate: d.date,
      dayOfWeek: d.dow,
      shiftType: "lunch",
      preppedQty: d.tacoPrep,
      soldQty: d.tacoSold,
      recommendedQtyAtStart: d.recTaco,
      notes: d.note,
    });
  }

  const rawBundles: Array<{
    itemKey: DemoMenuItemSeed["key"] | null;
    bundleCode: string;
    aiPredictedCategory: string;
    aiConfidenceScore: number;
    wasOverridden: boolean;
    confirmedCategory: string;
    weightKg: number;
    originalValueUsd: number;
    mode: BundleMode;
    status: BundleStatus;
  }> = [
    {
      itemKey: "croissant",
      bundleCode: "SR-DEMO01",
      aiPredictedCategory: "Pastries & Bread",
      aiConfidenceScore: 0.86,
      wasOverridden: false,
      confirmedCategory: "Pastries & Bread",
      weightKg: 2.1,
      originalValueUsd: 28,
      mode: "discount_70",
      status: "claimed",
    },
    {
      itemKey: "taco",
      bundleCode: "SR-DEMO02",
      aiPredictedCategory: "Tacos & Burgers",
      aiConfidenceScore: 0.79,
      wasOverridden: false,
      confirmedCategory: "Tacos & Burgers",
      weightKg: 2.7,
      originalValueUsd: 36,
      mode: "discount_70",
      status: "claimed",
    },
    {
      itemKey: "empanada",
      bundleCode: "SR-DEMO03",
      aiPredictedCategory: "Pastries & Bread",
      aiConfidenceScore: 0.58,
      wasOverridden: true, // Demonstrates honest <65% human-in-the-loop override
      confirmedCategory: "Sandwiches & Wraps",
      weightKg: 1.8,
      originalValueUsd: 24,
      mode: "donation",
      status: "claimed",
    },
    {
      itemKey: null,
      bundleCode: "SR-DEMO04",
      aiPredictedCategory: "Salads & Fresh Produce",
      aiConfidenceScore: 0.81,
      wasOverridden: false,
      confirmedCategory: "Salads & Fresh Produce",
      weightKg: 1.4,
      originalValueUsd: 20,
      mode: "discount_70",
      status: "available",
    },
  ];

  const rescueBundles: DemoRescueBundleSeed[] = rawBundles.map((b) => {
    const co2 = calculateCo2PreventedKg(b.weightKg);
    const pricing = calculateRescuePricing(b.originalValueUsd, b.mode);
    return {
      itemKey: b.itemKey,
      dataSource: SAMPLE_DEMO_SOURCE,
      bundleCode: b.bundleCode,
      aiPredictedCategory: b.aiPredictedCategory,
      aiConfidenceScore: b.aiConfidenceScore.toFixed(3),
      usedManualFallback: false,
      wasOverridden: b.wasOverridden,
      confirmedCategory: b.confirmedCategory,
      estimatedWeightKg: b.weightKg.toFixed(3),
      co2PreventedKg: co2.toFixed(3),
      originalValueUsd: b.originalValueUsd.toFixed(2),
      rescuePriceUsd: pricing.rescuePriceUsd.toFixed(2),
      bundleMode: b.mode,
      status: b.status,
    };
  });

  return {
    menuItems,
    shifts,
    rescueBundles,
  };
}
