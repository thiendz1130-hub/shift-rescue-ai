import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, menuItems, rescueBundles, shiftLogs } from "@/db";
import { aggregateImpactTelemetry } from "@/lib/engine/telemetry";
import { dataSourceSchema } from "@/lib/validation/schemas";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";

const impactQuerySchema = z.object({
  dataSource: dataSourceSchema.default("pilot_test"),
  targetDayOfWeek: z.coerce
    .number()
    .int()
    .min(0)
    .max(6)
    .default((new Date().getDay() + 1) % 7),
});

export async function GET(request: NextRequest) {
  try {
    const rawDataSource =
      request.nextUrl.searchParams.get("dataSource") ?? undefined;
    const rawTargetDay =
      request.nextUrl.searchParams.get("targetDayOfWeek") ?? undefined;
    const { dataSource, targetDayOfWeek } = impactQuerySchema.parse({
      dataSource: rawDataSource,
      targetDayOfWeek: rawTargetDay,
    });

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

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

    const telemetry = aggregateImpactTelemetry({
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

    return NextResponse.json({
      ok: true,
      ...telemetry,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
