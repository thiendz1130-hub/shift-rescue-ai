"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  DatabaseZap,
  DollarSign,
  FlaskConical,
  Leaf,
  Loader2,
  PackageCheck,
  RefreshCw,
  Scale,
  Trash2,
} from "lucide-react";
import { useDataSource } from "./DataSourceContext";
import { ImpactCharts } from "./ImpactCharts";
import type { ImpactTelemetryResult } from "@/lib/engine/telemetry";

const EMPTY_KPI_DEFAULTS: ImpactTelemetryResult["kpis"] = {
  totalFoodDivertedKg: 0,
  claimedFoodDivertedKg: 0,
  co2PreventedKg: 0,
  revenueRecoveredUsd: 0,
  forecastSavingsPerShiftUsd: 0,
  totalDollarsSavedAndRecoveredUsd: 0,
  rescueBundlesTotal: 0,
  rescueBundlesClaimed: 0,
  totalShiftsLogged: 0,
  totalMenuItems: 0,
};

export function ImpactDashboardWorkspace() {
  const { dataSource, isHydrated, setDataSource } = useDataSource();
  const requestSeqRef = useRef(0);

  const [telemetry, setTelemetry] = useState<ImpactTelemetryResult | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [apiError, setApiError] = useState<{
    code?: string;
    message: string;
  } | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchTelemetry = useCallback(
    async (targetSource = dataSource) => {
      const reqId = ++requestSeqRef.current;
      setLoading(true);
      setApiError(null);
      try {
        const res = await fetch(`/api/impact?dataSource=${targetSource}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (reqId !== requestSeqRef.current) return;
        if (!res.ok || !json.ok) {
          setApiError({
            code: json.code,
            message:
              json.error ?? "Unable to load impact telemetry from database.",
          });
          setTelemetry(null);
          return;
        }
        setTelemetry(json);
      } catch (err) {
        if (reqId !== requestSeqRef.current) return;
        setApiError({
          code: "NETWORK_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Network error while loading impact telemetry.",
        });
      } finally {
        if (reqId === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [dataSource]
  );

  useEffect(() => {
    if (!isHydrated) return;
    void fetchTelemetry(dataSource);
  }, [isHydrated, dataSource, fetchTelemetry]);

  const handleLoadSampleScenario = async () => {
    setSeeding(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/demo/seed", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedbackBanner({
          type: "error",
          text: json.error ?? "Failed to load sample scenario.",
        });
        return;
      }

      // Switch view to sample_demo so judges immediately see the isolated demo telemetry
      setDataSource("sample_demo");
      setFeedbackBanner({
        type: "success",
        text: `Loaded 7-shift sample scenario (${json.inserted.menuItems} items, ${json.inserted.shiftLogs} shifts, ${json.inserted.rescueBundles} rescue bundles) in sample_demo mode. Real pilot_test records were untouched.`,
      });
      await fetchTelemetry("sample_demo");
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleClearSampleData = async () => {
    setResetting(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedbackBanner({
          type: "error",
          text: json.error ?? "Failed to clear sample data.",
        });
        return;
      }

      setFeedbackBanner({
        type: "success",
        text: `Cleared sample_demo rows (${json.deleted.menuItems} items, ${json.deleted.shiftLogs} shifts, ${json.deleted.rescueBundles} bundles). Real pilot_test records remain intact.`,
      });
      await fetchTelemetry(dataSource);
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setResetting(false);
    }
  };

  const kpis = telemetry?.kpis ?? EMPTY_KPI_DEFAULTS;
  const isPilot = dataSource === "pilot_test";

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
            Waste &amp; Impact Telemetry Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verifiable food weight diverted, CO₂ emissions prevented (2.5 kg
            CO₂/kg food), and cash recovered — strictly segregated by data
            source.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchTelemetry(dataSource)}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </section>

      {/* Judge 1-Click Demo Controls */}
      <section
        aria-labelledby="judge-demo-controls-heading"
        className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-5 shadow-sm"
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-200/80 px-3 py-1 text-xs font-extrabold text-amber-950">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Sample Demo Data — Isolated from Real Pilot Measurements
            </span>
            <h2
              id="judge-demo-controls-heading"
              className="text-base font-extrabold text-slate-900"
            >
              1-Click Competition Judge Scenario Controls
            </h2>
            <p className="text-xs leading-relaxed text-slate-700">
              Seed a realistic 7-shift street food &amp; bakery scenario into{" "}
              <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono font-bold">
                sample_demo
              </code>{" "}
              to inspect EWMA over-prep reduction and QR rescue charts without
              polluting{" "}
              <code className="rounded bg-emerald-100 px-1 py-0.5 font-mono font-bold text-emerald-900">
                pilot_test
              </code>{" "}
              field records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLoadSampleScenario}
              disabled={seeding || resetting}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              {seeding ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Load Sample Scenario</span>
            </button>

            <button
              type="button"
              onClick={handleClearSampleData}
              disabled={seeding || resetting}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {resetting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4 text-rose-700" aria-hidden="true" />
              )}
              <span>Clear Sample Data</span>
            </button>
          </div>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-2xl border p-4 text-sm font-semibold ${
            feedbackBanner.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : "border-rose-300 bg-rose-50 text-rose-950"
          }`}
        >
          {feedbackBanner.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          )}
          <span>{feedbackBanner.text}</span>
        </div>
      )}

      {/* DB Not Configured Banner */}
      {apiError && (
        <section
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 text-amber-950 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <DatabaseZap className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            <div className="space-y-1">
              <h2 className="text-base font-extrabold">
                {apiError.code === "DB_NOT_CONFIGURED"
                  ? "Neon PostgreSQL Connection Required"
                  : "Database Temporarily Unavailable"}
              </h2>
              <p className="text-sm">{apiError.message}</p>
              <p className="text-xs text-amber-900">
                Configure your Neon Free Tier{" "}
                <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono">
                  DATABASE_URL
                </code>{" "}
                in <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono">.env</code>{" "}
                and run{" "}
                <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono">
                  npm run db:push
                </code>{" "}
                to enable live telemetry and 1-click sample seeding.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Top 4 KPI Cards */}
      <section
        aria-label="Impact Summary KPIs"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Food Diverted
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <Scale className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            {kpis.totalFoodDivertedKg} <span className="text-lg">kg</span>
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {kpis.claimedFoodDivertedKg} kg already claimed for pickup
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              CO₂ Prevented
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-800">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-emerald-800">
            {kpis.co2PreventedKg} <span className="text-lg">kg</span>
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            2.5 kg CO₂e per 1 kg organic waste prevented
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Dollars Recovered
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-800">
              <DollarSign className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            ${kpis.totalDollarsSavedAndRecoveredUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            ${kpis.revenueRecoveredUsd.toFixed(2)} bundles + $
            {kpis.forecastSavingsPerShiftUsd.toFixed(2)}/shift prep savings
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Bundles Claimed
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            {kpis.rescueBundlesClaimed}{" "}
            <span className="text-lg font-bold text-slate-500">
              / {kpis.rescueBundlesTotal}
            </span>
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            Across {kpis.totalShiftsLogged} logged shifts (
            <span className="font-mono">{dataSource}</span>)
          </p>
        </div>
      </section>

      {/* Honest Empty State vs Recharts Visualizations */}
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : telemetry?.isEmpty ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-extrabold text-slate-900">
            {isPilot
              ? "Zero Real Pilot Records Logged Yet (pilot_test)"
              : "Sample Demo Mode is Currently Empty (sample_demo)"}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
            {isPilot
              ? "Honest telemetry guarantee: real pilot metrics start at zero and never mix with judge sample data. Log your first completed shift or scan an unsold tray to populate field measurements."
              : 'Click "Load Sample Scenario" above to seed the isolated 7-shift micro-vendor dataset for judge review.'}
          </p>

          {isPilot && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                Log a Shift
              </Link>
              <Link
                href="/scan"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Scan Surplus Tray
              </Link>
            </div>
          )}
        </section>
      ) : telemetry ? (
        <ImpactCharts
          shiftTrend={telemetry.shiftTrend}
          categoryWaste={telemetry.categoryWaste}
        />
      ) : null}
    </div>
  );
}
