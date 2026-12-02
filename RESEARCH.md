# ShiftRescue AI (FoodFlow) — Product & Domain Research

## 1. Target Persona

**Primary User:** Independent street food truck owners and small neighborhood bakery operators (**under 5 staff**, typically 1–3 people on shift, owner-operated).

### Operational Profile
- **Tech & POS Reality:** No enterprise POS (Square/Toast add-on tiers, kitchen display systems, or ERP inventory modules are too expensive or complex). Payments are handled via cash, a basic card reader, or Venmo/Zelle, with zero SKU-level prep-to-waste tracking.
- **Staffing & Time Constraints:** The owner is simultaneously the prep cook, cashier, and closer. Administrative tasks must take **under 90 seconds** on a smartphone—anything requiring spreadsheets, desktop logins, or manual weigh-in scales gets abandoned by Day 3.
- **Daily Workflow Pain Points:**
  1. **Morning Prep Guesswork (05:00–08:00):** Prep quantities are decided by "gut feel" and stockout anxiety ("I'd rather make 15 extra empanadas than run out at 12:30").
  2. **Midday Rush (11:30–14:00):** Zero time to log individual sales; the vendor only knows total cash/card receipts and what is physically left in the warmer or display case at the end of the shift.
  3. **Closing Exhaustion (16:00–21:00):** Unsold trays sit on the counter. Packaging, pricing, and posting them to an external app feels like extra unpaid work after a 12-hour day, so edible food is bagged and thrown into the dumpster unmeasured.

---

## 2. Root Cause of Shift-Level Food Waste

Micro-vendor food waste is a **broken feedback loop** caused by three compounding failures:

1. **Upstream Over-Prep (No Structured Demand Memory):**
   - Without shift-by-shift records tied to `day_of_week` and `shift_type` (e.g., Friday Lunch vs. Tuesday Afternoon), owners rely on recency bias. One busy Saturday causes over-prepping every Tuesday for a month.
2. **Downstream Liquidation Friction:**
   - At closing, food has a 1–3 hour shelf-life window. Creating ad-hoc listings, photographing items, writing descriptions, and managing payouts takes too long, causing edible surplus to miss its rescue window.
3. **Invisible Financial & Environmental Loss:**
   - Because discarded trays are never logged against prep quantities, the owner never sees the cumulative dollar loss (`surplus_qty × unit_cost`) or the exact kg of organic waste generated. The same over-prep repeats the next week.

---

## 3. Competitive Differentiation

| Dimension | Generic Trash-Sorting CV Apps | Consumer Surplus Marketplaces (e.g., Too Good To Go) | Enterprise Kitchen Trackers (e.g., Winnow / Leanpath) | **ShiftRescue AI (FoodFlow)** |
| :--- | :--- | :--- | :--- | :--- |
| **Stage of Intervention** | Post-waste (bin sorting) | End-of-shift only | Post-waste (smart bin scales) | **Closed-Loop (Start-of-Shift Prep + End-of-Shift Rescue)** |
| **Target Customer** | Households / municipal recycling | Restaurants & chains in dense cities | Large hotels, hospitals, corporate cafeterias | **Micro-vendors (<5 staff): food trucks & small bakeries** |
| **Hardware / Cost** | Free / ad-supported | Commission per bag + platform lock-in | \$300–\$1,000+/mo + dedicated hardware scales | **\$0 (runs in mobile/desktop browser, Neon & Vercel free tiers)** |
| **AI Execution & Honesty** | Cloud API (paid/rate-limited), often hides low confidence | None (manual bag listings) | Proprietary cloud CV on bin camera | **100% client-side browser Vision AI (`@huggingface/transformers`) + explicit Confidence % + mandatory human override** |
| **Upstream Prevention** | None | None (incentivizes having bags to sell) | Heavyweight analytics requiring dedicated staff | **Deterministic EWMA prep forecaster with cold-start handling** |
| **Distribution Mechanism** | N/A | Requires consumer app liquidity | Internal reporting only | **1-click QR Rescue Bundle (70% off or donation) shareable anywhere** |

### Core Differentiator
ShiftRescue AI does not stop at "identifying trash" or "selling leftovers." It **closes the loop**: every end-of-shift rescue scan and surplus log feeds directly back into the next shift's deterministic prep recommendation, shrinking over-prep over time while recovering immediate cash from unavoidable surplus.

---

## 4. Dual-Competition Value Alignment (1 Shared Codebase)

### A. NFTE World Series of Innovation – Intuit Food Truck Innovation Challenge (SDG 8: Decent Work & Economic Growth)
- **Angle:** Financial resilience and margin protection for micro-entrepreneurs.
- **How the App Delivers:**
  - Tracks per-item `unit_cost` vs. `unit_price` and calculates **Dollar Loss Prevented** when recommended prep quantities curb over-production.
  - Recovers sunk ingredient costs at closing via 1-click **70%-off Rescue Bundles** (recovering 30% of retail value instead of 0% in the dumpster).
  - Requires **$0 subscription** and zero POS hardware, directly lowering barriers for under-resourced street food operators.

### B. Arbiter Hacks V1 – Theme Track: Rethinking Waste
- **Angle:** Honest, accessible computer vision + measurable organic waste diversion.
- **How the App Delivers:**
  - **Client-Side Vision AI:** Runs `Xenova/clip-vit-base-patch32` zero-shot classification directly in the browser via Web Worker—zero cloud GPU cost, zero API keys.
  - **Mandatory Human-in-the-Loop:** Displays explicit **Confidence Score (%)** and flags low-confidence predictions (<65%) for vendor correction (category + kg weight). Never presents uncertain AI output as fact.
  - **Verifiable Impact Telemetry:** Converts rescued trays into **kg food diverted** and **kg CO₂ prevented** (`1 kg food = 2.5 kg CO₂` EPA/WRAP-aligned food-waste factor) and generates a scannable **QR Rescue Bundle** for immediate pickup/donation.

---

## 5. Pilot Validation Plan & Assumptions (3–5 Local Vendors)

Before scaling beyond the hackathon MVP, we will run a 2-week observational pilot with **3–5 local food trucks and neighborhood bakeries**.

### Key Hypotheses to Validate
1. **H1 (Time-to-Log):** Owner-operators can log a full shift's prep/sales and scan 1–2 end-of-shift trays in **under 90 seconds** without disrupting closing cleanup.
2. **H2 (Camera & Lighting):** Smartphone photos of metal hotel pans or bakery racks under warm/dim evening lighting yield usable top-3 category suggestions, and vendors willingly use the 1-tap category/weight override when confidence is <65%.
3. **H3 (Prep Forecast Trust):** After 3+ logged shifts, vendors follow the deterministic next-shift prep recommendation (within ±10%) when shown the plain-English rationale (e.g., *"Based on your last 3 Friday shifts"*).
4. **H4 (QR Rescue Channel):** Vendors prefer printing/displaying a **QR Rescue Bundle** on their truck window, Instagram Story, or local community chat over onboarding onto a commission-based marketplace app.
5. **H5 (Baseline Surplus):** Independent micro-vendors experience an average **12%–25% end-of-shift surplus** on high-perishability items (pastries, prepared tacos/empanadas, rice bowls).
6. **H6 (Economic Recovery):** Recovering 30% retail value on rescued trays meaningfully offsets daily ingredient costs enough to sustain daily logging habit.

### Field Data Integrity Protocol
- Every database record carries a mandatory `data_source` enum: `'sample_demo'` or `'pilot_test'`.
- Judge/demo walkthroughs use `'sample_demo'` seeded via the explicit **"Load Sample Scenario"** button.
- Real vendor pilot entries default to `'pilot_test'` and are **never** mixed with `'sample_demo'` rows in SQL queries or dashboard KPIs.
