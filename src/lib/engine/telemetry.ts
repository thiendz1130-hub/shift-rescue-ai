import type { BundleMode, BundleStatus, DataSource } from "@/db/schema";
import { buildItemForecastSummary } from "./forecast-summary";
import { calculateCo2PreventedKg, round2, round3 } from "./impact";

export interface TelemetryMenuItemInput {
  id: string;
  dataSource: DataSource;
  name: string;
  category: string;
  unitCostUsd: number;
  unitPriceUsd: number;
  defaultUnitWeightKg: number;
}

export interface TelemetryShiftLogInput {
  id: string;
  dataSource: DataSource;
  menuItemId: string;
  shiftDate: string;
  dayOfWeek: number;
  preppedQty: number;
  soldQty: number;
  surplusQty: number;
}

export interface TelemetryRescueBundleInput {
  id: string;
  dataSource: DataSource;
  confirmedCategory: string;
  estimatedWeightKg: number;
  co2PreventedKg: number;
  originalValueUsd: number;
  rescuePriceUsd: number;
  bundleMode: BundleMode;
  status: BundleStatus;
}

export interface ShiftTrendPoint {
  shiftDate: string;
  preppedQty: number;
  soldQty: number;
  surplusQty: number;
}

export interface CategoryWastePoint {
  category: string;
  weightKg: number;
  co2PreventedKg: number;
  bundleCount: number;
}

export interface ImpactTelemetryResult {
  dataSource: DataSource;
  isEmpty: boolean;
  kpis: {
    totalFoodDivertedKg: number;
    claimedFoodDivertedKg: number;
    co2PreventedKg: number;
    revenueRecoveredUsd: number;
    forecastSavingsPerShiftUsd: number;
    totalDollarsSavedAndRecoveredUsd: number;
    rescueBundlesTotal: number;
    rescueBundlesClaimed: number;
    totalShiftsLogged: number;
    totalMenuItems: number;
  };
  shiftTrend: ShiftTrendPoint[];
  categoryWaste: CategoryWastePoint[];
}

/**
 * Pure deterministic impact telemetry aggregator.
 * Enforces strict data_source isolation so sample_demo and pilot_test records
 * can never mix in KPIs or chart series.
 */
export function aggregateImpactTelemetry(params: {
  dataSource: DataSource;
  items: readonly TelemetryMenuItemInput[];
  shiftLogs: readonly TelemetryShiftLogInput[];
  rescueBundles: readonly TelemetryRescueBundleInput[];
  targetDayOfWeek?: number;
}): ImpactTelemetryResult {
  const {
    dataSource,
    targetDayOfWeek = (new Date().getDay() + 1) % 7,
  } = params;

  // Defensive in-memory isolation guard in addition to SQL WHERE clauses
  const scopedItems = params.items.filter((i) => i.dataSource === dataSource);
  const scopedLogs = params.shiftLogs.filter((l) => l.dataSource === dataSource);
  const scopedBundles = params.rescueBundles.filter(
    (b) => b.dataSource === dataSource
  );

  const totalFoodDivertedKg = round3(
    scopedBundles.reduce((sum, b) => sum + b.estimatedWeightKg, 0)
  );
  const claimedFoodDivertedKg = round3(
    scopedBundles
      .filter((b) => b.status === "claimed")
      .reduce((sum, b) => sum + b.estimatedWeightKg, 0)
  );
  const co2PreventedKg = calculateCo2PreventedKg(totalFoodDivertedKg);

  const revenueRecoveredUsd = round2(
    scopedBundles
      .filter((b) => b.bundleMode === "discount_70")
      .reduce((sum, b) => sum + b.rescuePriceUsd, 0)
  );

  const rescueBundlesTotal = scopedBundles.length;
  const rescueBundlesClaimed = scopedBundles.filter(
    (b) => b.status === "claimed"
  ).length;

  // Compute next-shift forecast dollar loss prevented across active menu items
  const logsByItem = new Map<
    string,
    Array<{
      shiftDate: string;
      dayOfWeek: number;
      preppedQty: number;
      soldQty: number;
    }>
  >();

  for (const log of scopedLogs) {
    const bucket = logsByItem.get(log.menuItemId) ?? [];
    bucket.push({
      shiftDate: log.shiftDate,
      dayOfWeek: log.dayOfWeek,
      preppedQty: log.preppedQty,
      soldQty: log.soldQty,
    });
    logsByItem.set(log.menuItemId, bucket);
  }

  const forecastSavingsPerShiftUsd = round2(
    scopedItems.reduce((sum, item) => {
      const summary = buildItemForecastSummary(
        item,
        logsByItem.get(item.id) ?? [],
        targetDayOfWeek
      );
      return sum + summary.estimatedLossPreventedUsd;
    }, 0)
  );

  const totalDollarsSavedAndRecoveredUsd = round2(
    revenueRecoveredUsd + forecastSavingsPerShiftUsd
  );

  // Build Shift-by-Shift Trend (Prepped vs Sold vs Surplus)
  const dateMap = new Map<
    string,
    { preppedQty: number; soldQty: number; surplusQty: number }
  >();
  for (const log of scopedLogs) {
    const existing = dateMap.get(log.shiftDate) ?? {
      preppedQty: 0,
      soldQty: 0,
      surplusQty: 0,
    };
    existing.preppedQty += log.preppedQty;
    existing.soldQty += log.soldQty;
    existing.surplusQty += log.surplusQty;
    dateMap.set(log.shiftDate, existing);
  }

  const shiftTrend: ShiftTrendPoint[] = [...dateMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([shiftDate, totals]) => ({
      shiftDate,
      preppedQty: totals.preppedQty,
      soldQty: totals.soldQty,
      surplusQty: totals.surplusQty,
    }));

  // Build Diverted Waste by Food Category
  const categoryMap = new Map<
    string,
    { weightKg: number; bundleCount: number }
  >();
  for (const bundle of scopedBundles) {
    const existing = categoryMap.get(bundle.confirmedCategory) ?? {
      weightKg: 0,
      bundleCount: 0,
    };
    existing.weightKg = round3(existing.weightKg + bundle.estimatedWeightKg);
    existing.bundleCount += 1;
    categoryMap.set(bundle.confirmedCategory, existing);
  }

  const categoryWaste: CategoryWastePoint[] = [...categoryMap.entries()]
    .map(([category, stats]) => ({
      category,
      weightKg: stats.weightKg,
      co2PreventedKg: calculateCo2PreventedKg(stats.weightKg),
      bundleCount: stats.bundleCount,
    }))
    .sort((a, b) => b.weightKg - a.weightKg);

  return {
    dataSource,
    isEmpty:
      scopedItems.length === 0 &&
      scopedLogs.length === 0 &&
      scopedBundles.length === 0,
    kpis: {
      totalFoodDivertedKg,
      claimedFoodDivertedKg,
      co2PreventedKg,
      revenueRecoveredUsd,
      forecastSavingsPerShiftUsd,
      totalDollarsSavedAndRecoveredUsd,
      rescueBundlesTotal,
      rescueBundlesClaimed,
      totalShiftsLogged: scopedLogs.length,
      totalMenuItems: scopedItems.length,
    },
    shiftTrend,
    categoryWaste,
  };
}
