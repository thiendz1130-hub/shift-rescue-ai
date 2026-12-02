# ShiftRescue AI (FoodFlow) — 10-Day Solo MVP Execution Plan

## 1. Scope Strategy (Solo Student Developer, $0 Budget)

To guarantee a rock-solid, end-to-end working product within **10 days** on a **$0 budget**, scope is aggressively constrained around the **3 closed-loop modules** and **strict data honesty**.

| Category | Must-Have (In Scope — MVP) | Cut / Post-MVP (Out of Scope) |
| :--- | :--- | :--- |
| **Auth & Multi-Tenancy** | Single-vendor workspace switcher (`pilot_test` vs `sample_demo`) with zero login friction for fast pilot & judge testing | OAuth, multi-user RBAC, password reset flows, SaaS billing |
| **Module 1: Shift Prep & Loss** | Menu item CRUD, shift prep/sold/surplus logging, deterministic EWMA + cold-start prep recommender, dollar loss prevented | External POS integrations (Square/Toast), automated weather/event APIs |
| **Module 2: Vision Rescue** | Browser-side `@huggingface/transformers` (`Xenova/clip-vit-base-patch32`) in Web Worker, explicit Confidence %, mandatory Human-in-the-Loop override, deterministic manual fallback, 1-click QR Rescue Bundle (`qrcode.react`) + `/rescue/[code]` claim page | Server-side GPU inference, paid Vision APIs (OpenAI/Google Cloud Vision), automatic weight estimation from depth |
| **Module 3: Impact Dashboard** | Recharts telemetry (kg food saved, kg CO₂ prevented, \$ recovered, surplus trend), strict `data_source` filter (`pilot_test` vs `sample_demo`), 1-click Load/Reset Sample Scenario | PDF export engine, multi-store rollups, real-time WebSocket leaderboards |
| **Payments & Marketplace** | QR Rescue Bundle shows bundle price (70% off or \$0 donation) and claim status (`available` / `claimed`) for walk-up/community pickup | Stripe Connect, in-app checkout, delivery routing, consumer discovery feed |
| **Quality & Hosting** | Vitest unit tests for forecasting & impact math, Zod validation on all API routes, Neon Free Tier Postgres, Vercel Free Tier | E2E Playwright suite in CI, custom domain, paid monitoring |

---

## 2. Sequential 5-Milestone Plan (Days 1–10)

### Milestone 1 (Days 1–2): Project Foundation, Neon DB & Deterministic Math Engine
- **Deliverables:**
  - Initialize Next.js (App Router) + TypeScript + Tailwind CSS + Lucide Icons + Zod + Vitest.
  - Configure Drizzle ORM (`src/db/`) with Neon PostgreSQL: pooled `DATABASE_URL` for runtime, direct `DATABASE_URL_DIRECT` for migrations.
  - Create schema with `data_source` (`sample_demo` | `pilot_test`) on all operational tables and push initial migration.
  - Implement `src/lib/engine/forecast.ts` (cold-start tiers + EWMA $\alpha = 0.4$ + adaptive buffer) and `src/lib/engine/impact.ts` (kg food, `2.5 kg CO₂ / kg`, 70% discount recovery, over-prep loss prevented).
- **Verification Gate:**
  - `npx vitest run` passes all unit tests covering 0-shift cold-start, 1–2 shift baseline, 3+ shift EWMA, zero-division guards, and CO₂/financial math.
  - Drizzle migration applies cleanly to Neon Postgres.

### Milestone 2 (Days 3–4): Module 1 — Shift Prep & Loss Tracker (WSI Angle)
- **Deliverables:**
  - Build Zod validation schemas (`src/lib/validation/`) for menu items and shift logs.
  - Build API routes: `GET/POST /api/menu-items` and `GET/POST /api/shifts` (strictly scoped by `data_source`).
  - Build `/prep` UI:
    - Quick Menu Item Setup (name, category, default unit weight kg, unit cost \$, unit price \$).
    - Start/End-of-Shift Log Form (`prepped_qty`, `sold_qty`, auto-computed `surplus_qty`, `day_of_week`, `shift_type`).
    - Next-Shift Prep Recommendation cards displaying recommended units, confidence badge (`cold_start` / `low` / `medium` / `high`), plain-English rationale, and estimated \$ loss prevented.
- **Verification Gate:**
  - Submitting a shift log persists to Neon under `pilot_test`, updates the next-shift recommendation immediately, and rejects invalid inputs (e.g., `sold_qty > prepped_qty`) with HTTP 400.

### Milestone 3 (Days 5–6): Module 2 — End-of-Shift Vision Rescue Scanner (Arbiter Angle)
- **Deliverables:**
  - Implement Web Worker (`src/lib/vision/vision.worker.ts`) and wrapper (`src/lib/vision/classifier.ts`) using `@huggingface/transformers` (`Xenova/clip-vit-base-patch32`, `zero-shot-image-classification`) over 8 curated micro-vendor food categories.
  - Implement explicit state machine (`idle` -> `loading_model` -> `inferring` -> `ready_for_review` | `fallback_manual`) with progress indicator and 25-second timeout fallback.
  - Build `/scan` UI:
    - Photo upload / mobile camera capture (`<input type="file" accept="image/*" capture="environment">`).
    - Display top prediction + explicit **Confidence Score (%)** + amber warning badge if `< 65%`.
    - **Mandatory Human-in-the-Loop** form: vendor confirms or overrides food category, enters/adjusts estimated weight (kg), selects bundle mode (`discount_70` or `donation`), and clicks **Generate Rescue Bundle**.
    - Renders scannable QR code (`qrcode.react`) pointing to `/rescue/[code]` + 1-click copy link.
  - Build API routes `POST /api/rescue-bundles` and `GET/PATCH /api/rescue-bundles/[code]` + public `/rescue/[code]` claim page.
- **Verification Gate:**
  - Real browser test with a sample food photo produces a live model prediction with confidence % (zero hardcoded fake AI).
  - Blocking model download / offline simulation cleanly triggers `fallback_manual` without crashing.
  - Generating a bundle creates a Neon row, displays a valid QR code, and `/rescue/[code]` allows marking the bundle as `claimed`.

### Milestone 4 (Days 7–8): Module 3 — Waste & Impact Telemetry Dashboard & Demo Isolation
- **Deliverables:**
  - Build `GET /api/telemetry`, `POST /api/demo/load`, and `POST /api/demo/reset`.
  - Build `/` (Home / Overview) and `/impact` (Telemetry Dashboard) with Recharts:
    - KPI cards: Cumulative Food Saved (kg), CO₂ Prevented (kg), Money Recovered (\$), Over-Prep Loss Prevented (\$).
    - Charts: Daily/Shift Surplus vs. Rescued (bar chart) and Category Waste Breakdown.
  - Implement global **Data Source Banner & Switcher**:
    - Defaults to `pilot_test` (Live Pilot Data).
    - Clearly labeled **"Load Sample Scenario"** button populates realistic 7-day food truck + bakery `sample_demo` records and switches view to `sample_demo` with an unmistakable amber **"DEMO DATA MODE"** banner.
    - **"Reset Demo Data"** deletes only `sample_demo` rows, leaving `pilot_test` untouched.
- **Verification Gate:**
  - Loading and resetting `sample_demo` never alters `pilot_test` counts.
  - Charts render cleanly on mobile (375px) and desktop viewports with zero console errors.

### Milestone 5 (Days 9–10): Verification, Deployment & Competition Readiness
- **Deliverables:**
  - Run full `npx vitest run`, `npm run lint`, and `npm run build` with zero errors.
  - Configure Vercel Free Tier environment variables (`DATABASE_URL` pooled, `DATABASE_URL_DIRECT` direct) and deploy public GitHub repo.
  - Verify live deployed app on Vercel:
    1. Load Sample Scenario -> inspect `/prep`, `/scan`, `/impact`, and `/rescue/[code]`.
    2. Switch to `pilot_test` -> log a fresh item + shift + scan -> confirm strict isolation.
  - Prepare 2-minute demo scripts tailored separately for **NFTE WSI** (unit economics & prep reduction) and **Arbiter Hacks** (browser Vision AI, human-in-the-loop confidence, QR waste diversion).
- **Verification Gate:**
  - All automated tests pass, production build succeeds, and all 3 closed-loop flows are verified live on the deployed URL.

---

## 3. Risk Register & Mitigations

| Risk | Impact | Likelihood | Mitigation |
| :--- | :--- | :--- | :--- |
| **CLIP model (~150MB quantized) slow on mobile 4G** | Vendor abandons `/scan` waiting for first load | Medium | Run in Web Worker with visible download progress bar, persist in browser Cache API, and auto-fall back to `fallback_manual` after 25s or on error so scanning never blocks closing. |
| **Neon Free Tier compute scale-to-zero cold start** | First API request after idle takes 1–3s | Medium | Use pooled `-pooler` URL, show clean loading skeletons on client, and keep queries lean (no `SELECT *` on large payloads). |
| **Low-light / messy tray photo causes wrong AI label** | Inaccurate waste category logged | High | Mandatory Human-in-the-Loop review step before saving; <65% confidence shows explicit amber verification prompt; `was_overridden` is tracked transparently. |
| **Judge demo pollutes real pilot metrics** | Inflated/fake impact numbers in pilot DB | High | Enforce `data_source` enum (`sample_demo` vs `pilot_test`) at schema, API, and UI levels; never query across both sources. |
