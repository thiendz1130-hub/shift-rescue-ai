import { asc, desc, eq } from "drizzle-orm";
import { getDb, menuItems, rescueBundles, shiftLogs, type DataSource } from "@/db";
import { isDatabaseConfigured } from "@/lib/api-utils";
import {
  buildItemForecastSummary,
  type ItemForecastSummary,
} from "@/lib/engine/forecast-summary";
import { calculateShiftLossMetrics } from "@/lib/engine/impact";
import {
  aggregateImpactTelemetry,
  type ImpactTelemetryResult,
} from "@/lib/engine/telemetry";
import { serializeRescueBundle } from "@/lib/rescue-bundle-serializer";
import type { RescueBundleDto } from "@/components/RescueQRCard";
import type { ShiftType } from "@/db/schema";

const DEFAULT_SSR_SOURCE: DataSource = "sample_demo";
const DEFAULT_SSR_TARGET_DAY = 1; // Matches deterministic DataSourceContext SSR initial value

export interface InitialPrepData {
  dataSource: DataSource;
  menuItems: Array<{
    id: string;
    dataSource: string;
    name: string;
    category: string;
    defaultUnitWeightKg: number;
    unitCostUsd: number;
    unitPriceUsd: number;
    createdAt: string;
  }>;
  shiftLogs: Array<{
    id: string;
    menuItemId: string;
    menuItemName: string;
    category: string;
    shiftDate: string;
    dayOfWeek: number;
    shiftType: ShiftType;
    preppedQty: number;
    soldQty: number;
    surplusQty: number;
    recommendedQtyAtStart: number | null;
    notes: string | null;
    lossMetrics: {
      surplusQty: number;
      wasteRate: number;
      surplusWeightKg: number;
      co2RiskKg: number;
      ingredientLossUsd: number;
      retailValueLostUsd: number;
    };
  }>;
  forecasts: ItemForecastSummary[];
  totalEstimatedSavingsPerShiftUsd: number;
}

export async function loadInitialPrepData(
  dataSource: DataSource = DEFAULT_SSR_SOURCE,
  targetDayOfWeek: number = DEFAULT_SSR_TARGET_DAY
): Promise<InitialPrepData | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }
  try {
    const db = getDb();
    const [items, joinedLogs] = await Promise.all([
      db
        .select()
        .from(menuItems)
        .where(eq(menuItems.dataSource, dataSource))
        .orderBy(asc(menuItems.name)),
      db
        .select({ log: shiftLogs, item: menuItems })
        .from(shiftLogs)
        .innerJoin(menuItems, eq(shiftLogs.menuItemId, menuItems.id))
        .where(eq(shiftLogs.dataSource, dataSource))
        .orderBy(desc(shiftLogs.shiftDate), desc(shiftLogs.createdAt))
        .limit(100),
    ]);

    const serializedItems = items.map((row) => ({
      id: row.id,
      dataSource: row.dataSource,
      name: row.name,
      category: row.category,
      defaultUnitWeightKg: Number(row.defaultUnitWeightKg),
      unitCostUsd: Number(row.unitCostUsd),
      unitPriceUsd: Number(row.unitPriceUsd),
      createdAt: row.createdAt.toISOString(),
    }));

    const serializedLogs = joinedLogs.map(({ log, item }) => ({
      id: log.id,
      menuItemId: log.menuItemId,
      menuItemName: item.name,
      category: item.category,
      shiftDate: log.shiftDate,
      dayOfWeek: log.dayOfWeek,
      shiftType: log.shiftType,
      preppedQty: log.preppedQty,
      soldQty: log.soldQty,
      surplusQty: log.surplusQty,
      recommendedQtyAtStart: log.recommendedQtyAtStart,
      notes: log.notes,
      lossMetrics: calculateShiftLossMetrics({
        preppedQty: log.preppedQty,
        soldQty: log.soldQty,
        unitCostUsd: Number(item.unitCostUsd),
        unitPriceUsd: Number(item.unitPriceUsd),
        unitWeightKg: Number(item.defaultUnitWeightKg),
      }),
    }));

    const logsByItem = new Map<
      string,
      Array<{
        shiftDate: string;
        dayOfWeek: number;
        preppedQty: number;
        soldQty: number;
      }>
    >();

    // Chronological order for forecast engine
    for (const entry of [...serializedLogs].reverse()) {
      const bucket = logsByItem.get(entry.menuItemId) ?? [];
      bucket.push({
        shiftDate: entry.shiftDate,
        dayOfWeek: entry.dayOfWeek,
        preppedQty: entry.preppedQty,
        soldQty: entry.soldQty,
      });
      logsByItem.set(entry.menuItemId, bucket);
    }

    const forecasts = serializedItems.map((item) =>
      buildItemForecastSummary(
        item,
        logsByItem.get(item.id) ?? [],
        targetDayOfWeek
      )
    );

    const totalEstimatedSavingsPerShiftUsd = Number(
      forecasts
        .reduce((sum, f) => sum + f.estimatedLossPreventedUsd, 0)
        .toFixed(2)
    );

    return {
      dataSource,
      menuItems: serializedItems,
      shiftLogs: serializedLogs,
      forecasts,
      totalEstimatedSavingsPerShiftUsd,
    };
  } catch {
    return null;
  }
}

export async function loadInitialBundlesData(
  dataSource: DataSource = DEFAULT_SSR_SOURCE
): Promise<RescueBundleDto[] | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(rescueBundles)
      .where(eq(rescueBundles.dataSource, dataSource))
      .orderBy(desc(rescueBundles.createdAt))
      .limit(50);

    return rows.map(serializeRescueBundle);
  } catch {
    return null;
  }
}

export async function loadInitialImpactData(
  dataSource: DataSource = DEFAULT_SSR_SOURCE,
  targetDayOfWeek: number = DEFAULT_SSR_TARGET_DAY
): Promise<ImpactTelemetryResult | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }
  try {
    const db = getDb();
    const [items, logs, bundles] = await Promise.all([
      db
        .select()
        .from(menuItems)
        .where(eq(menuItems.dataSource, dataSource))
        .orderBy(asc(menuItems.name)),
      db
        .select()
        .from(shiftLogs)
        .where(eq(shiftLogs.dataSource, dataSource))
        .orderBy(asc(shiftLogs.shiftDate), asc(shiftLogs.createdAt)),
      db
        .select()
        .from(rescueBundles)
        .where(eq(rescueBundles.dataSource, dataSource))
        .orderBy(asc(rescueBundles.createdAt)),
    ]);

    return aggregateImpactTelemetry({
      dataSource,
      targetDayOfWeek,
      items: items.map((i) => ({
        id: i.id,
        dataSource: i.dataSource,
        name: i.name,
        category: i.category,
        unitCostUsd: Number(i.unitCostUsd),
        unitPriceUsd: Number(i.unitPriceUsd),
        defaultUnitWeightKg: Number(i.defaultUnitWeightKg),
      })),
      shiftLogs: logs.map((l) => ({
        id: l.id,
        dataSource: l.dataSource,
        menuItemId: l.menuItemId,
        shiftDate: l.shiftDate,
        dayOfWeek: l.dayOfWeek,
        preppedQty: l.preppedQty,
        soldQty: l.soldQty,
        surplusQty: l.surplusQty,
      })),
      rescueBundles: bundles.map((b) => ({
        id: b.id,
        dataSource: b.dataSource,
        confirmedCategory: b.confirmedCategory,
        estimatedWeightKg: Number(b.estimatedWeightKg),
        co2PreventedKg: Number(b.co2PreventedKg),
        originalValueUsd: Number(b.originalValueUsd),
        rescuePriceUsd: Number(b.rescuePriceUsd),
        bundleMode: b.bundleMode,
        status: b.status,
        aiConfidenceScore:
          b.aiConfidenceScore !== null ? Number(b.aiConfidenceScore) : null,
        usedManualFallback: b.usedManualFallback,
        wasOverridden: b.wasOverridden,
      })),
    });
  } catch {
    return null;
  }
}
