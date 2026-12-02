# ShiftRescue AI (FoodFlow) — Automated Test & Build Report

## Summary

All **6 Vitest test suites (31 automated tests)**, **strict TypeScript type-checking**, and the **Next.js 15 production build** pass with exit code `0`.

| Verification Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| **Unit & API Tests** | `npm test` | **PASS (exit 0)** | 6 test files, 31/31 tests passed |
| **TypeScript Check** | `npx tsc --noEmit` | **PASS (exit 0)** | 0 type errors across `src/` and `tests/` |
| **Production Build** | `npm run build` | **PASS (exit 0)** | 14 static/dynamic routes compiled cleanly |

---

## Test Suite Breakdown

1. **`tests/forecast.test.ts` (7 tests)**
   - Cold-start (0 shifts) returns `recommendedQty: null` and `cold_start` confidence.
   - Early baseline (1–2 shifts) applies conservative `+5%` buffer with `low` confidence.
   - Adaptive EWMA ($\alpha = 0.4$) verifies exact weighted math and same-day-of-week filtering.
   - High-waste (`>15%` surplus rate) trims safety buffer to `0%`.
   - Recent stockout (`surplus === 0`) raises safety buffer to `+8%`.
   - Zero-sales (100% surplus) edge case returns `0` without `NaN`.
   - Invalid `targetDayOfWeek` or `soldQty > preppedQty` throws `RangeError`.

2. **`tests/impact.test.ts` (6 tests)**
   - Verifies `1 kg food = 2.5 kg CO₂` conversion factor.
   - Verifies surplus weight, 70%-off discount (`30%` cash recovery), and `$0` donation pricing.
   - Verifies shift loss metrics for normal, 0% surplus (sell-out), and 100% surplus shifts.
   - Verifies over-prep dollar loss prevented without negative clamping errors.
   - Rejects negative numbers, `NaN`, `Infinity`, and `soldQty > preppedQty`.

3. **`tests/validation.test.ts` (3 tests)**
   - Validates well-formed `menu_item`, `shift_log`, and `rescue_bundle` payloads.
   - Rejects negative numbers, `NaN`, and `soldQty > preppedQty`.
   - Rejects invalid `dataSource` enums, out-of-range `dayOfWeek`, and confidence scores outside `0..1`.

4. **`tests/m2-api-and-summary.test.ts` (5 tests)**
   - Verifies plain-English forecast explanations across Cold-Start, Early Baseline, and EWMA ($\alpha = 0.4$) tiers.
   - Verifies `/api/menu-items`, `/api/shift-logs`, and `/api/forecast` return structured `503 DB_NOT_CONFIGURED` JSON when `DATABASE_URL` is missing or placeholder, and `400 VALIDATION_ERROR` on bad inputs.

5. **`tests/m3-vision-and-bundles.test.ts` (6 tests)**
   - Verifies `<65%` low-confidence warning threshold (`0.649` flagged, `0.65+` normal) and top-3 sorting.
   - Verifies image MIME type (`image/jpeg`, `image/png`, `image/webp`) and 10 MB ceiling validation.
   - Verifies `/api/rescue-bundles` (`GET`/`POST`) and `/api/rescue-bundles/[id]` (`PATCH`) `400`/`503` responses.

6. **`tests/m4-impact-and-seeder.test.ts` (4 tests)**
   - Verifies cumulative KPI aggregation (kg food diverted, `2.5x` CO₂, bundle cash + forecast savings, shift trend, category waste).
   - Proves strict `sample_demo` vs. `pilot_test` isolation (mixed inputs never cross-contaminate).
   - Verifies `buildSampleDemoDataset()` tags 100% of rows as `sample_demo` across 7 distinct dates with declining surplus.
   - Verifies `/api/impact`, `/api/demo/seed`, and `/api/demo/reset` validation and `503 DB_NOT_CONFIGURED` handling.
