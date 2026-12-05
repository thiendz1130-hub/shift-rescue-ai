import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  evaluateVisionPrediction,
  LOW_CONFIDENCE_THRESHOLD,
  validateImageFile,
} from "@/lib/vision/categories";
import {
  calculateCo2PreventedKg,
  calculateRescuePricing,
} from "@/lib/engine/impact";
import {
  GET as getBundles,
  POST as postBundle,
} from "@/app/api/rescue-bundles/route";
import { PATCH as patchBundle } from "@/app/api/rescue-bundles/[id]/route";

describe("Vision AI confidence threshold (<65%) and image validation", () => {
  it("flags predictions strictly below 65% as low-confidence requiring verification", () => {
    expect(LOW_CONFIDENCE_THRESHOLD).toBe(0.65);

    const low = evaluateVisionPrediction([
      { label: "Pastries & Bread", score: 0.649 },
      { label: "Desserts & Beverages", score: 0.25 },
      { label: "Sandwiches & Wraps", score: 0.101 },
    ]);
    expect(low.isLowConfidence).toBe(true);
    expect(low.requiresManualVerification).toBe(true);
    expect(low.confidencePct).toBe(65); // rounded display pct while exact score < 0.65 triggers warning
    expect(low.topPrediction?.label).toBe("Pastries & Bread");

    const clearlyLow = evaluateVisionPrediction([
      { label: "Tacos & Burgers", score: 0.42 },
      { label: "Cooked Rice & Noodles", score: 0.35 },
    ]);
    expect(clearlyLow.isLowConfidence).toBe(true);
    expect(clearlyLow.confidencePct).toBe(42);
  });

  it("marks predictions >= 65% as normal confidence and sorts top-3 candidates", () => {
    const high = evaluateVisionPrediction([
      { label: "Salads & Fresh Produce", score: 0.05 },
      { label: "Pastries & Bread", score: 0.82 },
      { label: "Desserts & Beverages", score: 0.09 },
      { label: "Sandwiches & Wraps", score: 0.04 },
    ]);
    expect(high.isLowConfidence).toBe(false);
    expect(high.requiresManualVerification).toBe(false);
    expect(high.confidencePct).toBe(82);
    expect(high.topPrediction?.label).toBe("Pastries & Bread");
    expect(high.topCandidates).toHaveLength(3);
    expect(high.topCandidates[1].label).toBe("Desserts & Beverages");
  });

  it("validates image MIME type and 10 MB size ceiling", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 500_000 })).toEqual({
      ok: true,
    });
    expect(
      validateImageFile({ type: "application/pdf", size: 100_000 }).ok
    ).toBe(false);
    expect(
      validateImageFile({ type: "image/png", size: 12 * 1024 * 1024 }).ok
    ).toBe(false);
  });
});

describe("Rescue bundle CO2, discount math, and API route validation", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("computes 2.5 kg CO2/kg and 70% discount vs donation values accurately", () => {
    expect(calculateCo2PreventedKg(2.4)).toBe(6);
    expect(calculateRescuePricing(30, "discount_70")).toEqual({
      rescuePriceUsd: 9,
      moneyRecoveredUsd: 9,
      discountPct: 70,
    });
    expect(calculateRescuePricing(30, "donation")).toEqual({
      rescuePriceUsd: 0,
      moneyRecoveredUsd: 0,
      discountPct: 100,
    });
  });

  it("rejects invalid rescue bundle payloads with 400 VALIDATION_ERROR", async () => {
    const badPost = await postBundle(
      new NextRequest("http://localhost:3000/api/rescue-bundles", {
        method: "POST",
        body: JSON.stringify({
          dataSource: "pilot_test",
          confirmedCategory: "Pastries & Bread",
          estimatedWeightKg: -2,
          originalValueUsd: 20,
          bundleMode: "discount_70",
        }),
      })
    );
    expect(badPost.status).toBe(400);
    const badPostJson = await badPost.json();
    expect(badPostJson.code).toBe("VALIDATION_ERROR");

    const badPatch = await patchBundle(
      new NextRequest("http://localhost:3000/api/rescue-bundles/SR-ABC123", {
        method: "PATCH",
        body: JSON.stringify({ action: "delete" }),
      }),
      { params: Promise.resolve({ id: "SR-ABC123" }) }
    );
    expect(badPatch.status).toBe(400);
  });

  it("returns structured 503 DB_NOT_CONFIGURED when DATABASE_URL is missing", async () => {
    delete process.env.DATABASE_URL;

    const getRes = await getBundles(
      new NextRequest(
        "http://localhost:3000/api/rescue-bundles?dataSource=pilot_test"
      )
    );
    expect(getRes.status).toBe(503);
    const getJson = await getRes.json();
    expect(getJson.code).toBe("DB_NOT_CONFIGURED");

    const patchRes = await patchBundle(
      new NextRequest("http://localhost:3000/api/rescue-bundles/SR-ABC123", {
        method: "PATCH",
        body: JSON.stringify({ action: "claim" }),
      }),
      { params: Promise.resolve({ id: "SR-ABC123" }) }
    );
    expect(patchRes.status).toBe(503);

    // Regression check: 36-char UUID must pass param validation (reaching 503 DB check, not 400)
    const patchUuidRes = await patchBundle(
      new NextRequest(
        "http://localhost:3000/api/rescue-bundles/730a7c5c-688a-4b2d-a2e3-33e1a6b7713e",
        {
          method: "PATCH",
          body: JSON.stringify({ action: "claim" }),
        }
      ),
      {
        params: Promise.resolve({
          id: "730a7c5c-688a-4b2d-a2e3-33e1a6b7713e",
        }),
      }
    );
    expect(patchUuidRes.status).toBe(503);
  });
});
