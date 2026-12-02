# ShiftRescue AI (FoodFlow) — Zero-Cost Deployment Guide

Deploy ShiftRescue AI at **\$0/month** using **Neon PostgreSQL (Free Tier)** and **Vercel Hobby**.

---

## 1. Provision Neon PostgreSQL (Free Tier)

1. Sign in to [Neon Console](https://console.neon.tech) and create a new project (e.g., `shift-rescue-ai`) on the **Free** plan.
2. Open **Connection Details** and copy **two** connection strings:
   - **Pooled connection** (hostname includes `-pooler`) -> use for `DATABASE_URL`
   - **Direct connection** (hostname does **not** include `-pooler`) -> use for `DIRECT_URL`

### Required Environment Variables (Zero AI API Keys)

| Variable | Value | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://...@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require` | Next.js serverless runtime queries |
| `DIRECT_URL` | `postgresql://...@ep-xxx.region.aws.neon.tech/neondb?sslmode=require` | Drizzle schema migrations only |

---

## 2. Apply the Database Migration

From your local machine (with `.env` populated with `DATABASE_URL` and `DIRECT_URL`):

```bash
npm run db:push
```

**Alternative (No CLI required):** Copy the full SQL DDL from `src/db/migrations/0000_init.sql` and run it once in the **Neon SQL Editor**.

Verify the 3 tables (`menu_items`, `shift_logs`, `rescue_bundles`) and 4 enums (`data_source_enum`, `shift_type_enum`, `bundle_mode_enum`, `bundle_status_enum`) were created.

---

## 3. Deploy to Vercel Hobby (Free Tier)

1. Push the repository to a **public GitHub repository** (confirm `.env` is NOT committed; `.gitignore` excludes `.env` and `.env*.local`).
2. Go to [Vercel Dashboard](https://vercel.com/new) -> **Import Git Repository** -> select `shift-rescue-ai`.
3. Keep default Next.js build settings:
   - **Framework Preset:** Next.js
   - **Build Command:** `npm run build`
   - **Install Command:** `npm install`
4. Under **Environment Variables**, add:
   - `DATABASE_URL` (pooled Neon URL)
   - `DIRECT_URL` (direct Neon URL)
5. Click **Deploy**.

---

## 4. Post-Deploy Verification Checklist

After Vercel finishes building, run through this 2-minute live check:

- [ ] **Health & Isolation Check:** Visit `/impact` in default **Real Data (`pilot_test`)** mode — verify it renders an honest empty state (`0 kg`, `0 bundles`) with zero console errors.
- [ ] **Judge Sample Scenario:** Click **"Load Sample Scenario"** on `/impact` — verify the header switches to amber **Judge Demo (`sample_demo`)**, KPI cards populate (`8 kg` diverted, `20 kg` CO₂ prevented, `3 / 4` claimed), and both Recharts charts render cleanly.
- [ ] **Shift Prep & Forecast (`/`):** Switch to `sample_demo` on `/` — verify 3 menu items, 14 logged shifts across 7 days, and EWMA ($\alpha = 0.4$) next-shift forecast cards with dollar savings.
- [ ] **Vision Rescue Scanner (`/scan`):** Upload a sample food image — verify the Web Worker loads `Xenova/clip-vit-base-patch32`, displays a live Confidence Score (%) and latency (`ms`), allows overriding category/weight, and generates a scannable QR code linking to `/rescue/SR-XXXXXX`.
- [ ] **QR Claim Flow (`/rescue/[code]`):** Open the generated pickup link and click **"Mark Rescue Bundle as Claimed"** — verify status updates to `claimed`.
- [ ] **Strict Isolation Verification:** Switch back to **Real Data (`pilot_test`)** — verify `pilot_test` still shows zero demo records, then test **"Clear Sample Data"** to confirm only `sample_demo` rows are removed.
