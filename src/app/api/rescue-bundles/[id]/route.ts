import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, rescueBundles } from "@/db";
import { claimRescueBundleSchema } from "@/lib/validation/schemas";
import {
  handleApiError,
  isDatabaseConfigured,
  jsonDbNotConfigured,
} from "@/lib/api-utils";
import { serializeRescueBundle } from "@/lib/rescue-bundle-serializer";

const uuidSchema = z.string().uuid();
const bundleCodeSchema = z.string().trim().min(3).max(16);
const idOrCodeSchema = z.union([uuidSchema, bundleCodeSchema]);

function getLookupFilter(idOrCode: string) {
  if (uuidSchema.safeParse(idOrCode).success) {
    return eq(rescueBundles.id, idOrCode);
  }
  return eq(rescueBundles.bundleCode, idOrCode.toUpperCase());
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    idOrCodeSchema.parse(id);

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const [bundle] = await db
      .select()
      .from(rescueBundles)
      .where(getLookupFilter(id))
      .limit(1);

    if (!bundle) {
      return NextResponse.json(
        {
          ok: false,
          code: "BUNDLE_NOT_FOUND",
          error: `Rescue bundle "${id}" was not found.`,
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      bundle: serializeRescueBundle(bundle),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    idOrCodeSchema.parse(id);

    const body = await request.json();
    claimRescueBundleSchema.parse(body);

    if (!isDatabaseConfigured()) {
      return jsonDbNotConfigured();
    }

    const db = getDb();
    const [updated] = await db
      .update(rescueBundles)
      .set({
        status: "claimed",
        claimedAt: new Date(),
      })
      .where(getLookupFilter(id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        {
          ok: false,
          code: "BUNDLE_NOT_FOUND",
          error: `Rescue bundle "${id}" was not found.`,
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      bundle: serializeRescueBundle(updated),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
