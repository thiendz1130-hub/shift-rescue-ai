import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, menuItems, rescueBundles, shiftLogs } from "@/db";
import { SAMPLE_DEMO_SOURCE } from "@/db/seed";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";

/**
 * DELETE /api/demo/reset
 * Deletes ONLY rows tagged with `data_source = 'sample_demo'`.
 * NEVER reads, modifies, or deletes any `pilot_test` rows.
 */
export async function DELETE() {
  try {
    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();

    const deletedBundles = await db
      .delete(rescueBundles)
      .where(eq(rescueBundles.dataSource, SAMPLE_DEMO_SOURCE))
      .returning({ id: rescueBundles.id });

    const deletedShifts = await db
      .delete(shiftLogs)
      .where(eq(shiftLogs.dataSource, SAMPLE_DEMO_SOURCE))
      .returning({ id: shiftLogs.id });

    const deletedItems = await db
      .delete(menuItems)
      .where(eq(menuItems.dataSource, SAMPLE_DEMO_SOURCE))
      .returning({ id: menuItems.id });

    return NextResponse.json({
      ok: true,
      dataSource: SAMPLE_DEMO_SOURCE,
      deleted: {
        menuItems: deletedItems.length,
        shiftLogs: deletedShifts.length,
        rescueBundles: deletedBundles.length,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
