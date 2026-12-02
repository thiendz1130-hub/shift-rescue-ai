# ShiftRescue AI (FoodFlow) — System Architecture

## 1. System Overview & Closed-Loop Architecture

ShiftRescue AI connects start-of-shift prep decisions with end-of-shift surplus rescue in a single $0-budget loop running on **Next.js (App Router)**, **client-side `@huggingface/transformers` (Web Worker)**, and **Neon PostgreSQL**.

```mermaid
flowchart LR
    A["Start of Shift (/prep)"] --> B["Vendor Logs Prepped & Sold Units"]
    B --> C{"Surplus > 0?"}
    C -- "Yes" --> D["End-of-Shift Vision Scanner (/scan)"]
    C -- "No" --> G["Neon Postgres (data_source isolated)"]
    D --> E["Browser Web Worker: CLIP Zero-Shot + Confidence %"]
    E --> F["Mandatory Human-in-the-Loop Review / Manual Fallback"]
    F --> H["1-Click QR Rescue Bundle (/rescue/[code])"]
    H --> G
    G --> I["Deterministic Engine (src/lib/engine/)"]
    I --> J["Waste & CO2 Telemetry (/impact)"]
    I --> K["Next-Shift Prep Recommendation"]
    K --> A
```

---

## 2. Modular Folder Structure

```text
shift-rescue-ai/
├── drizzle.config.ts
├── next.config.ts
├── package.json
├── vitest.config.ts
├── RESEARCH.md
├── PLAN.md
├── ARCHITECTURE.md
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Global nav + DataSourceContext banner
│   │   ├── page.tsx                    # Overview & quick-action hub
│   │   ├── prep/
│   │   │   └── page.tsx                # Module 1: Shift Prep & Loss Tracker
│   │   ├── scan/
│   │   │   └── page.tsx                # Module 2: End-of-Shift Vision Rescue Scanner
│   │   ├── impact/
│   │   │   └── page.tsx                # Module 3: Waste & Impact Telemetry Dashboard
│   │   ├── rescue/
│   │   │   └── [code]/
│   │   │       └── page.tsx            # Public QR Rescue Bundle view & claim action
│   │   └── api/
│   │       ├── menu-items/route.ts     # GET, POST menu items
│   │       ├── shifts/route.ts         # GET, POST shift logs + inline forecast
│   │       ├── rescue-bundles/
│   │       │   ├── route.ts            # GET, POST rescue bundles
│   │       │   └── [code]/route.ts     # GET, PATCH claim status by QR code
│   │       ├── telemetry/route.ts      # GET aggregated KPIs & chart series
│   │       └── demo/
│   │           ├── load/route.ts       # POST seed sample_demo scenario
│   │           └── reset/route.ts      # POST delete sample_demo rows only
│   ├── components/
│   │   ├── DataSourceBanner.tsx        # Pilot vs Sample Demo switcher + Load/Reset
│   │   ├── PrepRecommendationCard.tsx  # Forecast output + rationale + $ saved
│   │   ├── VisionScanner.tsx           # Camera upload, worker state, confidence UI
│   │   ├── RescueQRCard.tsx            # qrcode.react bundle card + share link
│   │   └── ImpactCharts.tsx            # Recharts bar/breakdown visualizations
│   ├── db/
│   │   ├── index.ts                    # Neon pooled pg/serverless client
│   │   ├── schema.ts                   # Drizzle pgTable definitions & enums
│   │   ├── seed.ts                     # Deterministic sample_demo dataset builder
│   │   └── migrations/                 # Drizzle-generated SQL migrations
│   ├── lib/
│   │   ├── engine/
│   │   │   ├── forecast.ts             # Cold-start + EWMA prep forecaster
│   │   │   └── impact.ts               # Waste kg, CO2 (2.5x), financial math
│   │   ├── vision/
│   │   │   ├── categories.ts           # 8 micro-vendor food labels & avg weights
│   │   │   ├── vision.worker.ts        # @huggingface/transformers Web Worker
│   │   │   └── classifier.ts           # Worker client + timeout + fallback
│   │   └── validation/
│   │       └── schemas.ts              # Shared Zod request/response schemas
└── tests/
    ├── forecast.test.ts                # Unit tests for cold-start & EWMA math
    ├── impact.test.ts                  # Unit tests for CO2 & recovery math
    └── validation.test.ts              # Unit tests for Zod constraints
```

---

## 3. Neon PostgreSQL Schema & Connection Strategy

### Connection Split (Neon Best Practice)
- **Runtime (`DATABASE_URL`):** Uses Neon **pooled** connection string (`-pooler` hostname) via `@neondatabase/serverless` / `pg` for Vercel serverless functions.
- **Migrations (`DATABASE_URL_DIRECT`):** Uses Neon **direct** connection string (no `-pooler`) exclusively for `drizzle-kit migrate` / schema pushes.

### Strict Data Isolation Rule
Every operational table includes `data_source data_source_enum NOT NULL DEFAULT 'pilot_test'` with a composite index. **Every** `SELECT`, `INSERT`, `UPDATE`, and `DELETE` query MUST filter explicitly by `data_source = $1`. Sample demo operations (`POST /api/demo/load`, `POST /api/demo/reset`) may only mutate rows where `data_source = 'sample_demo'`.

### SQL DDL (`src/db/schema.ts` source of truth)

```sql
CREATE TYPE data_source_enum AS ENUM ('sample_demo', 'pilot_test');
CREATE TYPE shift_type_enum AS ENUM ('morning', 'lunch', 'evening', 'full_day');
CREATE TYPE bundle_mode_enum AS ENUM ('discount_70', 'donation');
CREATE TYPE bundle_status_enum AS ENUM ('available', 'claimed', 'expired');

CREATE TABLE menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source data_source_enum NOT NULL DEFAULT 'pilot_test',
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    default_unit_weight_kg NUMERIC(6, 3) NOT NULL CHECK (default_unit_weight_kg > 0),
    unit_cost_usd NUMERIC(8, 2) NOT NULL CHECK (unit_cost_usd >= 0),
    unit_price_usd NUMERIC(8, 2) NOT NULL CHECK (unit_price_usd >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_menu_items_source ON menu_items (data_source, created_at DESC);

CREATE TABLE shift_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source data_source_enum NOT NULL DEFAULT 'pilot_test',
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    shift_type shift_type_enum NOT NULL,
    prepped_qty INTEGER NOT NULL CHECK (prepped_qty > 0),
    sold_qty INTEGER NOT NULL CHECK (sold_qty >= 0 AND sold_qty <= prepped_qty),
    surplus_qty INTEGER GENERATED ALWAYS AS (prepped_qty - sold_qty) STORED,
    recommended_qty_at_start INTEGER CHECK (recommended_qty_at_start >= 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shift_logs_forecast
    ON shift_logs (data_source, menu_item_id, day_of_week, shift_date DESC);

CREATE TABLE rescue_bundles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source data_source_enum NOT NULL DEFAULT 'pilot_test',
    bundle_code VARCHAR(16) NOT NULL UNIQUE,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
    ai_predicted_category TEXT,
    ai_confidence_score NUMERIC(4, 3) CHECK (ai_confidence_score >= 0 AND ai_confidence_score <= 1),
    used_manual_fallback BOOLEAN NOT NULL DEFAULT FALSE,
    was_overridden BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed_category TEXT NOT NULL,
    estimated_weight_kg NUMERIC(6, 3) NOT NULL CHECK (estimated_weight_kg > 0),
    co2_prevented_kg NUMERIC(8, 3) NOT NULL CHECK (co2_prevented_kg >= 0),
    original_value_usd NUMERIC(8, 2) NOT NULL CHECK (original_value_usd >= 0),
    rescue_price_usd NUMERIC(8, 2) NOT NULL CHECK (rescue_price_usd >= 0),
    bundle_mode bundle_mode_enum NOT NULL,
    status bundle_status_enum NOT NULL DEFAULT 'available',
    claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rescue_bundles_source ON rescue_bundles (data_source, created_at DESC);
```

---

## 4. Deterministic Statistical & Impact Engine (`src/lib/engine/`)

### A. Next-Shift Prep Forecaster (`forecast.ts`)
Pure TypeScript function `calculateNextShiftPrep(history: ShiftRecord[], targetDayOfWeek: number): ForecastResult`:

1. **Tier 0 — Cold Start (`history.length === 0`):**
   - Returns `recommendedQty: null`, `confidence: 'cold_start'`, and guidance: *"Log your first shift to unlock data-driven prep targets."*
2. **Tier 1 — Early Baseline (`1 <= history.length <= 2`):**
   - Uses average `sold_qty` across available shifts + a conservative `5%` buffer (rounded to nearest integer, minimum `1`).
   - Returns `confidence: 'low'` with explicit disclaimer that 3+ shifts are needed for day-of-week tuning.
3. **Tier 2 — Adaptive EWMA (`history.length >= 3`):**
   - Filters for matching `day_of_week` first if `>= 2` matching shifts exist; otherwise uses all recent shifts (sorted oldest -> newest).
   - Computes Exponentially Weighted Moving Average of `sold_qty` with $\alpha = 0.4$:
     $$\text{EWMA}_t = 0.4 \cdot \text{sold}_t + 0.6 \cdot \text{EWMA}_{t-1}$$
   - **Adaptive Safety Buffer:**
     - If recent average waste rate (`surplus_qty / prepped_qty`) `> 0.15` -> buffer `0%` (trim over-prep).
     - Else if any recent shift had `surplus_qty === 0` (likely stockout) -> buffer `+8%`.
     - Otherwise -> buffer `+4%`.
   - Returns `recommendedQty = Math.max(1, Math.round(ewma * (1 + buffer)))`, `confidence: matchingDayCount >= 3 ? 'high' : 'medium'`, and a human-readable `rationale` string.

### B. Waste, CO₂ & Financial Impact Math (`impact.ts`)
- **CO₂ Prevented:** `co2Kg = round3(weightKg * 2.5)` (1 kg food saved = 2.5 kg CO₂e).
- **Rescue Bundle Pricing:**
  - `discount_70`: `rescuePriceUsd = round2(originalValueUsd * 0.30)` (70% discount -> 30% cash recovered).
  - `donation`: `rescuePriceUsd = 0` (100% waste diversion; `originalValueUsd` tracked as community value).
- **Over-Prep Dollar Loss Prevented (WSI Metric):**
  - When `actualPreppedQty < baselineAvgPreppedQty` after a recommendation, `unitsTrimmed = baselineAvgPreppedQty - actualPreppedQty`, `lossPreventedUsd = round2(unitsTrimmed * unitCostUsd)`.

---

## 5. Client-Side Vision AI Pipeline & Mandatory Human-in-the-Loop

- **Library & Model:** `@huggingface/transformers` running `Xenova/clip-vit-base-patch32` (`zero-shot-image-classification`) inside a dedicated browser **Web Worker** (`vision.worker.ts`) so the UI never freezes.
- **Candidate Labels (`categories.ts`):** 8 micro-vendor-specific visual prompts (e.g., `"fresh baked pastries croissants and muffins"`, `"tacos burritos and street food"`, `"sandwiches wraps and burgers"`, `"rice bowls and cooked meals"`, `"pizza slices and flatbreads"`, `"fried snacks empanadas and samosas"`, `"salads and fresh produce"`, `"desserts cakes and cookies"`).
- **State Machine:**
  - `idle` -> `loading_model` (shows download/cache progress) -> `inferring` -> `ready_for_review` | `fallback_manual`.
- **Honesty & Fallback Rules:**
  1. Model output always displays the top category and exact **Confidence Score (%)** (`Math.round(score * 100)`).
  2. If confidence `< 65%`, the UI displays an amber **"Low Confidence — Please Verify or Override"** banner.
  3. If WebAssembly/WebGPU fails, browser is offline without cache, or inference exceeds **25 seconds**, the classifier transitions to `fallback_manual`, allowing the vendor to pick the category and weight manually with `used_manual_fallback = true`.
  4. **Zero Fake AI:** No mocked or randomized model scores anywhere in the codebase.

---

## 6. API & Zod Validation Contracts

All endpoints validate inputs with **Zod** and return structured JSON (`{ data, error }`).

| Endpoint | Method | Request Body / Query | Response (`200` / `201`) |
| :--- | :--- | :--- | :--- |
| `/api/menu-items` | `GET` | `?dataSource=pilot_test\|sample_demo` | `{ items: MenuItem[] }` |
| `/api/menu-items` | `POST` | `{ dataSource, name, category, defaultUnitWeightKg, unitCostUsd, unitPriceUsd }` | `{ item: MenuItem }` |
| `/api/shifts` | `GET` | `?dataSource=...&menuItemId=...` | `{ shifts: ShiftLog[], forecasts: Record<string, ForecastResult> }` |
| `/api/shifts` | `POST` | `{ dataSource, menuItemId, shiftDate, dayOfWeek, shiftType, preppedQty, soldQty, notes? }` | `{ shift: ShiftLog, nextForecast: ForecastResult }` |
| `/api/rescue-bundles` | `GET` | `?dataSource=...` | `{ bundles: RescueBundle[] }` |
| `/api/rescue-bundles` | `POST` | `{ dataSource, menuItemId?, aiPredictedCategory?, aiConfidenceScore?, usedManualFallback, wasOverridden, confirmedCategory, estimatedWeightKg, originalValueUsd, bundleMode }` | `{ bundle: RescueBundle }` (includes generated `bundleCode`) |
| `/api/rescue-bundles/[code]` | `GET` | Path param `code` | `{ bundle: RescueBundle }` |
| `/api/rescue-bundles/[code]` | `PATCH` | `{ action: "claim" }` | `{ bundle: RescueBundle }` (sets `status = 'claimed'`, `claimed_at = NOW()`) |
| `/api/telemetry` | `GET` | `?dataSource=pilot_test\|sample_demo` | `{ totals: { foodSavedKg, co2PreventedKg, moneyRecoveredUsd, lossPreventedUsd }, dailySeries: [], categoryBreakdown: [] }` |
| `/api/demo/load` | `POST` | `{}` | `{ insertedMenuItems, insertedShifts, insertedBundles }` (all tagged `sample_demo`) |
| `/api/demo/reset` | `POST` | `{}` | `{ deletedCounts }` (deletes `sample_demo` only) |
