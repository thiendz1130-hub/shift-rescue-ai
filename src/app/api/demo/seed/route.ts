import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, menuItems, rescueBundles, shiftLogs } from "@/db";
import { buildSampleDemoDataset, SAMPLE_DEMO_SOURCE } from "@/db/seed";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";

/**
 * POST /api/demo/seed
 * Idempotently replaces ONLY `sample_demo` records with a realistic 7-shift
 * micro-vendor scenario. NEVER reads, modifies, or deletes `pilot_test` rows.
 */
export async function POST() {
  try {
    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const dataset = buildSampleDemoDataset();

    // Clear existing sample_demo rows ONLY so repeated clicks are 100% idempotent
    await db
      .delete(rescueBundles)
      .where(eq(rescueBundles.dataSource, SAMPLE_DEMO_SOURCE));
    await db
      .delete(shiftLogs)
      .where(eq(shiftLogs.dataSource, SAMPLE_DEMO_SOURCE));
    await db
      .delete(menuItems)
      .where(eq(menuItems.dataSource, SAMPLE_DEMO_SOURCE));

    const insertedItems = await db
      .insert(menuItems)
      .values(
        dataset.menuItems.map((item) => ({
          dataSource: SAMPLE_DEMO_SOURCE,
          name: item.name,
          category: item.category,
          defaultUnitWeightKg: item.defaultUnitWeightKg,
          unitCostUsd: item.unitCostUsd,
          unitPriceUsd: item.unitPriceUsd,
        }))
      )
      .returning();

    const itemIdByKey = new Map<string, string>();
    dataset.menuItems.forEach((seedItem, idx) => {
      const created = insertedItems[idx];
      if (created) {
        itemIdByKey.set(seedItem.key, created.id);
      }
    });

    const insertedShifts = await db
      .insert(shiftLogs)
      .values(
        dataset.shifts.map((shift) => {
          const menuItemId = itemIdByKey.get(shift.itemKey);
          if (!menuItemId) {
            throw new Error(`Missing seeded menuItemId for ${shift.itemKey}`);
          }
          return {
            dataSource: SAMPLE_DEMO_SOURCE,
            menuItemId,
            shiftDate: shift.shiftDate,
            dayOfWeek: shift.dayOfWeek,
            shiftType: shift.shiftType,
            preppedQty: shift.preppedQty,
            soldQty: shift.soldQty,
            recommendedQtyAtStart: shift.recommendedQtyAtStart,
            notes: shift.notes,
          };
        })
      )
      .returning();

    const now = new Date();
    const insertedBundles = await db
      .insert(rescueBundles)
      .values(
        dataset.rescueBundles.map((bundle) => ({
          dataSource: SAMPLE_DEMO_SOURCE,
          bundleCode: bundle.bundleCode,
          menuItemId: bundle.itemKey
            ? (itemIdByKey.get(bundle.itemKey) ?? null)
            : null,
          aiPredictedCategory: bundle.aiPredictedCategory,
          aiConfidenceScore: bundle.aiConfidenceScore,
          usedManualFallback: bundle.usedManualFallback,
          wasOverridden: bundle.wasOverridden,
          confirmedCategory: bundle.confirmedCategory,
          estimatedWeightKg: bundle.estimatedWeightKg,
          co2PreventedKg: bundle.co2PreventedKg,
          originalValueUsd: bundle.originalValueUsd,
          rescuePriceUsd: bundle.rescuePriceUsd,
          bundleMode: bundle.bundleMode,
          status: bundle.status,
          claimedAt: bundle.status === "claimed" ? now : null,
        }))
      )
      .returning();

    return NextResponse.json(
      {
        ok: true,
        dataSource: SAMPLE_DEMO_SOURCE,
        inserted: {
          menuItems: insertedItems.length,
          shiftLogs: insertedShifts.length,
          rescueBundles: insertedBundles.length,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
