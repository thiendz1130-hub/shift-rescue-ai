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
 * Builds a deterministic 14-day (28-shift) micro-vendor scenario strictly tagged as `sample_demo`.
 * Captures 2 full weeks of weekday/weekend demand cycles, EWMA over-prep reduction from Day 1 to Day 14,
 * and 10 QR Rescue Bundles (8 claimed, 2 available; 8 AI confirmed, 2 vendor-overridden).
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

  // 14 consecutive days (2 full Wed -> Tue cycles) showing clear weekday vs. weekend rhythm
  // and shrinking end-of-shift surplus (Day 1 surplus = 36 -> Day 14 surplus = 4, -89% Observed).
  const fourteenDays: Array<{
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
    // Week 1: Gut-feel over-prep baseline
    {
      date: "2026-11-18",
      dow: 3, // Wed
      croissantPrep: 60,
      croissantSold: 41,
      tacoPrep: 55,
      tacoSold: 38,
      recCroissant: null,
      recTaco: null,
      note: "Day 1 baseline (gut-feel prep before forecasting)",
    },
    {
      date: "2026-11-19",
      dow: 4, // Thu
      croissantPrep: 58,
      croissantSold: 42,
      tacoPrep: 54,
      tacoSold: 39,
      recCroissant: 44,
      recTaco: 41,
      note: "Day 2 early baseline check",
    },
    {
      date: "2026-11-20",
      dow: 5, // Fri (weekend rush)
      croissantPrep: 60,
      croissantSold: 48,
      tacoPrep: 56,
      tacoSold: 44,
      recCroissant: 49,
      recTaco: 45,
      note: "Day 3 Friday rush — weekend prior active",
    },
    {
      date: "2026-11-21",
      dow: 6, // Sat (weekend peak)
      croissantPrep: 62,
      croissantSold: 50,
      tacoPrep: 58,
      tacoSold: 46,
      recCroissant: 51,
      recTaco: 47,
      note: "Day 4 Saturday peak market traffic",
    },
    {
      date: "2026-11-22",
      dow: 0, // Sun (brunch)
      croissantPrep: 56,
      croissantSold: 45,
      tacoPrep: 52,
      tacoSold: 42,
      recCroissant: 48,
      recTaco: 44,
      note: "Day 5 Sunday brunch — beginning EWMA trim",
    },
    {
      date: "2026-11-23",
      dow: 1, // Mon (off-peak weekday)
      croissantPrep: 52,
      croissantSold: 37,
      tacoPrep: 48,
      tacoSold: 35,
      recCroissant: 40,
      recTaco: 37,
      note: "Day 6 Monday dip — SMA lags weekend peak",
    },
    {
      date: "2026-11-24",
      dow: 2, // Tue (off-peak weekday)
      croissantPrep: 50,
      croissantSold: 39,
      tacoPrep: 46,
      tacoSold: 36,
      recCroissant: 40,
      recTaco: 37,
      note: "Day 7 Tuesday weekday stabilization",
    },
    // Week 2: Adopting Adaptive EWMA + weekday/weekend priors
    {
      date: "2026-11-25",
      dow: 3, // Wed
      croissantPrep: 46,
      croissantSold: 41,
      tacoPrep: 43,
      tacoSold: 38,
      recCroissant: 42,
      recTaco: 39,
      note: "Day 8 Week 2 — following EWMA mid-week target",
    },
    {
      date: "2026-11-26",
      dow: 4, // Thu
      croissantPrep: 46,
      croissantSold: 42,
      tacoPrep: 43,
      tacoSold: 39,
      recCroissant: 43,
      recTaco: 40,
      note: "Day 9 Thursday prep aligned with demand",
    },
    {
      date: "2026-11-27",
      dow: 5, // Fri
      croissantPrep: 51,
      croissantSold: 47,
      tacoPrep: 47,
      tacoSold: 44,
      recCroissant: 48,
      recTaco: 45,
      note: "Day 10 Friday rush — high-accuracy weekend prior",
    },
    {
      date: "2026-11-28",
      dow: 6, // Sat
      croissantPrep: 53,
      croissantSold: 50,
      tacoPrep: 49,
      tacoSold: 46,
      recCroissant: 51,
      recTaco: 47,
      note: "Day 11 Saturday peak — zero stockout, low surplus",
    },
    {
      date: "2026-11-29",
      dow: 0, // Sun
      croissantPrep: 48,
      croissantSold: 45,
      tacoPrep: 45,
      tacoSold: 42,
      recCroissant: 46,
      recTaco: 43,
      note: "Day 12 Sunday brunch — tight 6% surplus",
    },
    {
      date: "2026-11-30",
      dow: 1, // Mon
      croissantPrep: 40,
      croissantSold: 38,
      tacoPrep: 37,
      tacoSold: 35,
      recCroissant: 39,
      recTaco: 36,
      note: "Day 13 Monday weekday — cut over-prep by >10 units",
    },
    {
      date: "2026-12-01",
      dow: 2, // Tue
      croissantPrep: 41,
      croissantSold: 39,
      tacoPrep: 38,
      tacoSold: 36,
      recCroissant: 40,
      recTaco: 37,
      note: "Day 14 closed-loop prep stabilized (<5% surplus)",
    },
  ];

  const shifts: DemoShiftSeed[] = [];
  for (const d of fourteenDays) {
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

  // 10 Rescue Bundles: 8 CLAIMED + 2 AVAILABLE; 8 AI confirmed + 2 overridden (<65% HITL)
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
      aiConfidenceScore: 0.88,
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
      aiConfidenceScore: 0.81,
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
      wasOverridden: true, // Honest <65% Human-in-the-Loop override
      confirmedCategory: "Sandwiches & Wraps",
      weightKg: 1.8,
      originalValueUsd: 24,
      mode: "donation",
      status: "claimed",
    },
    {
      itemKey: "croissant",
      bundleCode: "SR-DEMO04",
      aiPredictedCategory: "Pastries & Bread",
      aiConfidenceScore: 0.91,
      wasOverridden: false,
      confirmedCategory: "Pastries & Bread",
      weightKg: 1.6,
      originalValueUsd: 22,
      mode: "discount_70",
      status: "claimed",
    },
    {
      itemKey: "taco",
      bundleCode: "SR-DEMO05",
      aiPredictedCategory: "Tacos & Burgers",
      aiConfidenceScore: 0.77,
      wasOverridden: false,
      confirmedCategory: "Tacos & Burgers",
      weightKg: 2.2,
      originalValueUsd: 30,
      mode: "discount_70",
      status: "claimed",
    },
    {
      itemKey: null,
      bundleCode: "SR-DEMO06",
      aiPredictedCategory: "Cooked Rice & Noodles",
      aiConfidenceScore: 0.84,
      wasOverridden: false,
      confirmedCategory: "Cooked Rice & Noodles",
      weightKg: 2.4,
      originalValueUsd: 32,
      mode: "discount_70",
      status: "claimed",
    },
    {
      itemKey: null,
      bundleCode: "SR-DEMO07",
      aiPredictedCategory: "Desserts & Beverages",
      aiConfidenceScore: 0.54,
      wasOverridden: true, // Honest <65% Human-in-the-Loop override
      confirmedCategory: "Pastries & Bread",
      weightKg: 1.5,
      originalValueUsd: 20,
      mode: "donation",
      status: "claimed",
    },
    {
      itemKey: null,
      bundleCode: "SR-DEMO08",
      aiPredictedCategory: "Desserts & Beverages",
      aiConfidenceScore: 0.79,
      wasOverridden: false,
      confirmedCategory: "Desserts & Beverages",
      weightKg: 1.3,
      originalValueUsd: 18,
      mode: "discount_70",
      status: "claimed",
    },
    {
      itemKey: null,
      bundleCode: "SR-DEMO09",
      aiPredictedCategory: "Salads & Fresh Produce",
      aiConfidenceScore: 0.82,
      wasOverridden: false,
      confirmedCategory: "Salads & Fresh Produce",
      weightKg: 1.4,
      originalValueUsd: 20,
      mode: "discount_70",
      status: "available",
    },
    {
      itemKey: "croissant",
      bundleCode: "SR-DEMO10",
      aiPredictedCategory: "Pastries & Bread",
      aiConfidenceScore: 0.86,
      wasOverridden: false,
      confirmedCategory: "Pastries & Bread",
      weightKg: 1.2,
      originalValueUsd: 18,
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
