import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, menuItems, shiftLogs } from "@/db";
import { calculateShiftLossMetrics } from "@/lib/engine/impact";
import {
  createShiftLogSchema,
  dataSourceSchema,
} from "@/lib/validation/schemas";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";

const getShiftLogsQuerySchema = z.object({
  dataSource: dataSourceSchema.default("pilot_test"),
  menuItemId: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const rawDataSource =
      request.nextUrl.searchParams.get("dataSource") ?? undefined;
    const rawMenuItemId =
      request.nextUrl.searchParams.get("menuItemId") ?? undefined;

    const { dataSource, menuItemId } = getShiftLogsQuerySchema.parse({
      dataSource: rawDataSource,
      menuItemId: rawMenuItemId,
    });

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const filter = menuItemId
      ? and(
          eq(shiftLogs.dataSource, dataSource),
          eq(shiftLogs.menuItemId, menuItemId)
        )
      : eq(shiftLogs.dataSource, dataSource);

    const rows = await db
      .select({
        log: shiftLogs,
        item: menuItems,
      })
      .from(shiftLogs)
      .innerJoin(menuItems, eq(shiftLogs.menuItemId, menuItems.id))
      .where(filter)
      .orderBy(desc(shiftLogs.shiftDate), desc(shiftLogs.createdAt))
      .limit(100);

    const serialized = rows.map(({ log, item }) => {
      const unitCostUsd = Number(item.unitCostUsd);
      const unitPriceUsd = Number(item.unitPriceUsd);
      const unitWeightKg = Number(item.defaultUnitWeightKg);
      const lossMetrics = calculateShiftLossMetrics({
        preppedQty: log.preppedQty,
        soldQty: log.soldQty,
        unitCostUsd,
        unitPriceUsd,
        unitWeightKg,
      });

      return {
        id: log.id,
        dataSource: log.dataSource,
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
        createdAt: log.createdAt.toISOString(),
        lossMetrics,
      };
    });

    return NextResponse.json({
      ok: true,
      dataSource,
      shiftLogs: serialized,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createShiftLogSchema.parse(body);

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();

    // Enforce strict data_source isolation: menuItem must belong to the same dataSource
    const [item] = await db
      .select()
      .from(menuItems)
      .where(
        and(
          eq(menuItems.id, parsed.menuItemId),
          eq(menuItems.dataSource, parsed.dataSource)
        )
      )
      .limit(1);

    if (!item) {
      return NextResponse.json(
        {
          ok: false,
          code: "ITEM_NOT_FOUND",
          error: `Menu item was not found in active mode (${parsed.dataSource}).`,
        },
        { status: 404 }
      );
    }

    const [created] = await db
      .insert(shiftLogs)
      .values({
        dataSource: parsed.dataSource,
        menuItemId: parsed.menuItemId,
        shiftDate: parsed.shiftDate,
        dayOfWeek: parsed.dayOfWeek,
        shiftType: parsed.shiftType,
        preppedQty: parsed.preppedQty,
        soldQty: parsed.soldQty,
        recommendedQtyAtStart: parsed.recommendedQtyAtStart ?? null,
        notes: parsed.notes ?? null,
      })
      .returning();

    const lossMetrics = calculateShiftLossMetrics({
      preppedQty: created.preppedQty,
      soldQty: created.soldQty,
      unitCostUsd: Number(item.unitCostUsd),
      unitPriceUsd: Number(item.unitPriceUsd),
      unitWeightKg: Number(item.defaultUnitWeightKg),
    });

    return NextResponse.json(
      {
        ok: true,
        shiftLog: {
          id: created.id,
          dataSource: created.dataSource,
          menuItemId: created.menuItemId,
          menuItemName: item.name,
          category: item.category,
          shiftDate: created.shiftDate,
          dayOfWeek: created.dayOfWeek,
          shiftType: created.shiftType,
          preppedQty: created.preppedQty,
          soldQty: created.soldQty,
          surplusQty: created.surplusQty,
          recommendedQtyAtStart: created.recommendedQtyAtStart,
          notes: created.notes,
          createdAt: created.createdAt.toISOString(),
          lossMetrics,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
