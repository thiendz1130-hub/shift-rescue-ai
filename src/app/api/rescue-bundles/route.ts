import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, menuItems, rescueBundles } from "@/db";
import {
  calculateCo2PreventedKg,
  calculateRescuePricing,
} from "@/lib/engine/impact";
import {
  createRescueBundleSchema,
  dataSourceQuerySchema,
} from "@/lib/validation/schemas";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";
import { serializeRescueBundle } from "@/lib/rescue-bundle-serializer";

function generateBundleCode(): string {
  const token = crypto.randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
  return `SR-${token}`;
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
      .from(rescueBundles)
      .where(eq(rescueBundles.dataSource, dataSource))
      .orderBy(desc(rescueBundles.createdAt))
      .limit(50);

    return NextResponse.json({
      ok: true,
      dataSource,
      bundles: rows.map(serializeRescueBundle),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createRescueBundleSchema.parse(body);

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const co2PreventedKg = calculateCo2PreventedKg(parsed.estimatedWeightKg);
    const pricing = calculateRescuePricing(
      parsed.originalValueUsd,
      parsed.bundleMode
    );
    const bundleCode = generateBundleCode();

    const db = getDb();

    // Enforce strict data_source isolation when linking an optional menuItemId
    if (parsed.menuItemId) {
      const [item] = await db
        .select({ id: menuItems.id })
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
    }

    const [created] = await db
      .insert(rescueBundles)
      .values({
        dataSource: parsed.dataSource,
        bundleCode,
        menuItemId: parsed.menuItemId ?? null,
        aiPredictedCategory: parsed.aiPredictedCategory ?? null,
        aiConfidenceScore:
          parsed.aiConfidenceScore !== null &&
          parsed.aiConfidenceScore !== undefined
            ? parsed.aiConfidenceScore.toFixed(3)
            : null,
        usedManualFallback: parsed.usedManualFallback,
        wasOverridden: parsed.wasOverridden,
        confirmedCategory: parsed.confirmedCategory,
        estimatedWeightKg: parsed.estimatedWeightKg.toFixed(3),
        co2PreventedKg: co2PreventedKg.toFixed(3),
        originalValueUsd: parsed.originalValueUsd.toFixed(2),
        rescuePriceUsd: pricing.rescuePriceUsd.toFixed(2),
        bundleMode: parsed.bundleMode,
        status: "available",
      })
      .returning();

    return NextResponse.json(
      {
        ok: true,
        bundle: serializeRescueBundle(created),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
