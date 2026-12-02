import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, menuItems, type MenuItem } from "@/db";
import {
  createMenuItemSchema,
  dataSourceQuerySchema,
} from "@/lib/validation/schemas";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";

function serializeMenuItem(row: MenuItem) {
  return {
    id: row.id,
    dataSource: row.dataSource,
    name: row.name,
    category: row.category,
    defaultUnitWeightKg: Number(row.defaultUnitWeightKg),
    unitCostUsd: Number(row.unitCostUsd),
    unitPriceUsd: Number(row.unitPriceUsd),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  try {
    const rawDataSource =
      request.nextUrl.searchParams.get("dataSource") ?? undefined;
    const { dataSource } = dataSourceQuerySchema.parse({
      dataSource: rawDataSource,
    });

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(menuItems)
      .where(eq(menuItems.dataSource, dataSource))
      .orderBy(desc(menuItems.createdAt));

    return NextResponse.json({
      ok: true,
      dataSource,
      items: rows.map(serializeMenuItem),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createMenuItemSchema.parse(body);

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const [created] = await db
      .insert(menuItems)
      .values({
        dataSource: parsed.dataSource,
        name: parsed.name,
        category: parsed.category,
        defaultUnitWeightKg: parsed.defaultUnitWeightKg.toFixed(3),
        unitCostUsd: parsed.unitCostUsd.toFixed(2),
        unitPriceUsd: parsed.unitPriceUsd.toFixed(2),
      })
      .returning();

    return NextResponse.json(
      {
        ok: true,
        item: serializeMenuItem(created),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
