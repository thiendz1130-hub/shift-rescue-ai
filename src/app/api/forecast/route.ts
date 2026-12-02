import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, menuItems, shiftLogs } from "@/db";
import { buildItemForecastSummary } from "@/lib/engine/forecast-summary";
import { dataSourceSchema } from "@/lib/validation/schemas";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";

const forecastQuerySchema = z.object({
  dataSource: dataSourceSchema.default("pilot_test"),
  targetDayOfWeek: z.coerce
    .number()
    .int()
    .min(0)
    .max(6)
    .default((new Date().getDay() + 1) % 7),
  menuItemId: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const rawDataSource =
      request.nextUrl.searchParams.get("dataSource") ?? undefined;
    const rawTargetDay =
      request.nextUrl.searchParams.get("targetDayOfWeek") ?? undefined;
    const rawMenuItemId =
      request.nextUrl.searchParams.get("menuItemId") ?? undefined;

    const { dataSource, targetDayOfWeek, menuItemId } =
      forecastQuerySchema.parse({
        dataSource: rawDataSource,
        targetDayOfWeek: rawTargetDay,
        menuItemId: rawMenuItemId,
      });

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const itemFilter = menuItemId
      ? and(eq(menuItems.dataSource, dataSource), eq(menuItems.id, menuItemId))
      : eq(menuItems.dataSource, dataSource);

    const items = await db
      .select()
      .from(menuItems)
      .where(itemFilter)
      .orderBy(asc(menuItems.name));

    const logs = await db
      .select()
      .from(shiftLogs)
      .where(eq(shiftLogs.dataSource, dataSource))
      .orderBy(asc(shiftLogs.shiftDate), asc(shiftLogs.createdAt));

    const logsByItem = new Map<
      string,
      Array<{
        shiftDate: string;
        dayOfWeek: number;
        preppedQty: number;
        soldQty: number;
      }>
    >();

    for (const log of logs) {
      const bucket = logsByItem.get(log.menuItemId) ?? [];
      bucket.push({
        shiftDate: log.shiftDate,
        dayOfWeek: log.dayOfWeek,
        preppedQty: log.preppedQty,
        soldQty: log.soldQty,
      });
      logsByItem.set(log.menuItemId, bucket);
    }

    const forecasts = items.map((item) =>
      buildItemForecastSummary(
        {
          id: item.id,
          name: item.name,
          category: item.category,
          unitCostUsd: Number(item.unitCostUsd),
          unitPriceUsd: Number(item.unitPriceUsd),
          defaultUnitWeightKg: Number(item.defaultUnitWeightKg),
        },
        logsByItem.get(item.id) ?? [],
        targetDayOfWeek
      )
    );

    const totalEstimatedSavingsPerShiftUsd = Number(
      forecasts
        .reduce((sum, f) => sum + f.estimatedLossPreventedUsd, 0)
        .toFixed(2)
    );

    return NextResponse.json({
      ok: true,
      dataSource,
      targetDayOfWeek,
      totalEstimatedSavingsPerShiftUsd,
      forecasts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
