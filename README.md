# ShiftRescue AI (FoodFlow)

**Closed-Loop Micro-Vendor Food Waste Prevention** — built on a strict **\$0 budget** for independent street food trucks and small neighborhood bakeries (under 5 staff) that lack enterprise POS systems.

- **NFTE World Series of Innovation (Intuit Food Truck Innovation Challenge — SDG 8):** Cuts shift over-prep ingredient losses via deterministic EWMA forecasting and recovers sunk costs at closing.
- **Arbiter Hacks V1 (Theme Track: Rethinking Waste):** Uses 100% client-side browser Vision AI with explicit Confidence Scores, mandatory Human-in-the-Loop verification, and 1-click QR Rescue Bundles to measurably divert organic waste (`1 kg food = 2.5 kg CO₂`).

---

## The Problem

Independent food trucks and small bakeries lose **12%–25%** of perishable prep every shift due to a broken feedback loop:
1. **Start-of-Shift Over-Prep:** Without SKU-level POS history, owners over-prep out of stockout anxiety.
2. **End-of-Shift Liquidation Friction:** At closing, unsold trays are discarded because listing them on commission-based apps takes too much time.
3. **Unmeasured Loss:** Discarded trays never feed back into tomorrow's prep quantities, so the same over-prep repeats weekly.

---

## Closed-Loop Architecture

```mermaid
flowchart LR
    A["1. Shift Prep & Loss Tracker (/)"] --> B["Log Prepped vs. Sold Units"]
    B --> C["2. End-of-Shift Vision Scanner (/scan)"]
    C --> D["Browser Web Worker: CLIP Zero-Shot + Confidence %"]
    D --> E["Mandatory Human-in-the-Loop Review / Manual Fallback"]
    E --> F["1-Click QR Rescue Bundle (/rescue/[code])"]
    F --> G["Neon PostgreSQL (Strict data_source Isolation)"]
    B --> G
    G --> H["Deterministic Engine (EWMA alpha=0.4 & CO2 Math)"]
    H --> I["3. Waste & Impact Telemetry (/impact)"]
    H --> A
```

---

## Strict \$0 Tech Stack

| Layer | Technology | Cost |
| :--- | :--- | :--- |
| **Framework & UI** | Next.js 15 (App Router), TypeScript, Tailwind CSS, Lucide Icons, Recharts | \$0 |
| **Database & ORM** | Neon PostgreSQL (Free Tier, pooled HTTP driver `@neondatabase/serverless`) + Drizzle ORM | \$0 |
| **Client-Side Vision AI** | `@huggingface/transformers` (`Xenova/clip-vit-base-patch32`) in a dedicated browser Web Worker | \$0 (zero API keys) |
| **Forecasting & Math** | Deterministic TypeScript engine (`src/lib/engine/`) + Zod validation | \$0 |
| **QR Codes** | `qrcode.react` (`QRCodeSVG`) | \$0 |
| **Testing & Hosting** | Vitest + Vercel Hobby Free Tier | \$0 |

---

## How the AI & Math Engines Work

### 1. Client-Side Vision AI (`src/lib/vision/`)
- Runs `Xenova/clip-vit-base-patch32` (`zero-shot-image-classification`) directly in the browser via a Web Worker (`vision.worker.ts`) and caches weights in the browser Cache API.
- Evaluates tray photos against 6 micro-vendor surplus categories and outputs top candidates, **Confidence Score (%)**, and real inference latency (`ms`).
- **Mandatory Human-in-the-Loop Gate:** Any prediction below **65% confidence** triggers an explicit amber verification banner. Vendors can always override the category and adjust estimated tray weight (kg).
- **Deterministic Manual Fallback:** If WebAssembly is unavailable, the device is offline without cached weights, or inference exceeds 35 seconds, the UI cleanly switches to manual entry without freezing or faking predictions.

### 2. Deterministic Next-Shift Prep Forecaster (`src/lib/engine/forecast.ts`)
- **Tier 0 — Cold-Start (0 shifts):** Returns `null` with onboarding guidance instead of guessing.
- **Tier 1 — Early Baseline (1–2 shifts):** Average sold units + 5% safety buffer (`low` confidence).
- **Tier 2 — Adaptive EWMA (3+ shifts):** Exponentially Weighted Moving Average ($\alpha = 0.4$) prioritizing same `day_of_week` shifts ($\ge 2$ matches), with an adaptive safety buffer:
  - Waste rate `> 15%` -> `0%` buffer (trims chronic over-prep).
  - Recent stockout (`surplus = 0`) -> `+8%` buffer.
  - Balanced shifts -> `+4%` buffer.

### 3. Waste, CO₂ & Cost Recovery Math (`src/lib/engine/impact.ts`)
- **CO₂ Prevented:** `1 kg food diverted = 2.5 kg CO₂e prevented`.
- **Rescue Modes:** `discount_70` recovers 30% of retail value; `donation` sets price to \$0 while tracking full organic waste diversion.

---

## Local Setup & Database Migration

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure Neon PostgreSQL:**
   Copy `.env.example` to `.env` and fill in your Neon Free Tier connection strings (no AI keys needed):
   ```bash
   cp .env.example .env
   ```
   - `DATABASE_URL`: Pooled Neon URL (`-pooler` hostname) for Next.js runtime.
   - `DIRECT_URL`: Direct Neon URL (no `-pooler`) for Drizzle schema migrations.
3. **Push schema to Neon:**
   ```bash
   npm run db:push
   ```
   *(Alternatively, execute `src/db/migrations/0000_init.sql` in the Neon SQL Editor.)*
4. **Start local dev server:**
   ```bash
   npm run dev
   ```

---

## Testing & Verification Commands

```bash
npm test            # Run all 6 Vitest suites (31 unit & API tests)
npx tsc --noEmit    # Strict TypeScript type-checking
npm run build       # Full Next.js 15 production build
```

See [TEST_REPORT.md](./TEST_REPORT.md) for full test coverage, [DEPLOYMENT.md](./DEPLOYMENT.md) for Vercel + Neon deployment steps, and [FINAL_AUDIT.md](./FINAL_AUDIT.md) for the independent judge readiness audit.

---

## Limitations & Honest AI

- **Zero Fake AI:** No hardcoded, randomized, or mocked model outputs exist anywhere in the codebase. Judge walkthroughs use the clearly labeled **"Load Sample Scenario"** button, which seeds isolated `sample_demo` database rows.
- **Strict Data Integrity:** Every database table enforces `data_source` (`sample_demo` vs. `pilot_test`). Sample scenarios and resets never read, alter, or pollute `pilot_test` field measurements.
- **Weight Estimation:** Vision AI classifies food category only; estimating tray weight from a 2D photo without depth hardware is unreliable, so vendors confirm/enter weight (kg) manually.
- **First-Load Model Size:** The quantized CLIP model downloads once (~150 MB) into browser cache on the first scan; slower mobile connections automatically fall back to manual entry after 35 seconds so closing workflows are never blocked.
