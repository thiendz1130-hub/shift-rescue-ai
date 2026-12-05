"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  DatabaseZap,
  DollarSign,
  Eye,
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

const SHORT_DAY_NAMES = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

const EMPTY_KPI_DEFAULTS: ImpactTelemetryResult["kpis"] = {
  totalFoodDivertedKg: 0,
  claimedFoodDivertedKg: 0,
  pendingAvailableKg: 0,
  co2PreventedKg: 0,
  pendingCo2Kg: 0,
  revenueRecoveredUsd: 0,
  pendingRevenueUsd: 0,
  forecastSavingsPerShiftUsd: 0,
  rescueBundlesTotal: 0,
  rescueBundlesClaimed: 0,
  rescueBundlesAvailable: 0,
  totalShiftsLogged: 0,
  totalMenuItems: 0,
};

export function ImpactDashboardWorkspace({
  initialTelemetry,
}: {
  initialTelemetry?: ImpactTelemetryResult | null;
} = {}) {
  const { dataSource, isHydrated, targetDayOfWeek, setDataSource } =
    useDataSource();
  const requestSeqRef = useRef(0);

  const [telemetry, setTelemetry] = useState<ImpactTelemetryResult | null>(
    () => initialTelemetry ?? null
  );
  const [loading, setLoading] = useState(() => !initialTelemetry);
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
    async (targetSource = dataSource, day = targetDayOfWeek) => {
      const reqId = ++requestSeqRef.current;
      setLoading(true);
      setApiError(null);
      try {
        const res = await fetch(
          `/api/impact?dataSource=${targetSource}&targetDayOfWeek=${day}`,
          {
            cache: "no-store",
          }
        );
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
    [dataSource, targetDayOfWeek]
  );

  useEffect(() => {
    if (!isHydrated) return;
    void fetchTelemetry(dataSource, targetDayOfWeek);
  }, [isHydrated, dataSource, targetDayOfWeek, fetchTelemetry]);

  // Auto-refresh when returning from claiming a bundle on /rescue/[code]
  useEffect(() => {
    if (!isHydrated) return;
    const onFocus = () => {
      void fetchTelemetry(dataSource, targetDayOfWeek);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isHydrated, dataSource, targetDayOfWeek, fetchTelemetry]);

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

      setDataSource("sample_demo");
      setFeedbackBanner({
        type: "success",
        text: `Loaded 14-day sample scenario (${json.inserted.menuItems} items, ${json.inserted.shiftLogs} shifts, ${json.inserted.rescueBundles} rescue bundles) in sample_demo mode. Real pilot_test records were untouched.`,
      });
      await fetchTelemetry("sample_demo", targetDayOfWeek);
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
      await fetchTelemetry(dataSource, targetDayOfWeek);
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
  const benchmark = telemetry?.benchmark;
  const isPilot = dataSource === "pilot_test";
  const targetDayLabel = SHORT_DAY_NAMES[targetDayOfWeek] ?? "Next";

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Waste &amp; Impact Telemetry
            </h1>
            {!isPilot && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Demo Mode
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Verified metrics count only claimed rescue bundles (2.5 kg CO₂/kg
            food) and keep recovered cash separate from next-shift prep savings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchTelemetry(dataSource, targetDayOfWeek)}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </section>

      {/* Top 4 KPI Cards FIRST (Strict Honest Telemetry) */}
      <section
        aria-label="Impact Summary KPIs"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {/* Card 1: Food Diverted (CLAIMED only) */}
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Food Diverted
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-700">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-stone-900 tabular-nums">
            {kpis.claimedFoodDivertedKg}{" "}
            <span className="text-base font-medium text-stone-500">kg</span>
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            {kpis.pendingAvailableKg > 0
              ? `Claimed (QR / Staff) · +${kpis.pendingAvailableKg} kg available for pickup`
              : "Claimed (QR / Staff)"}
          </p>
        </div>

        {/* Card 2: CO2 Prevented (CLAIMED only) */}
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              CO₂ Prevented
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Leaf className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {kpis.co2PreventedKg}{" "}
            <span className="text-base font-medium text-emerald-700/75">
              kg
            </span>
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            {kpis.pendingCo2Kg > 0
              ? `2.5× claimed food · +${kpis.pendingCo2Kg} kg pending`
              : "2.5 kg CO₂e per 1 kg claimed food"}
          </p>
        </div>

        {/* Card 3: Dollars Recovered (Claimed Bundles) — separated from Est. Prep Savings */}
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Dollars Recovered (Claimed)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <DollarSign className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-stone-900 tabular-nums">
            ${kpis.revenueRecoveredUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            Est. Prep Savings ({targetDayLabel}):{" "}
            <span className="font-semibold text-emerald-700">
              ${kpis.forecastSavingsPerShiftUsd.toFixed(2)}/shift
            </span>
          </p>
        </div>

        {/* Card 4: Bundles Claimed */}
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Bundles Claimed
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-700">
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-stone-900 tabular-nums">
            {kpis.rescueBundlesClaimed}{" "}
            <span className="text-lg font-medium text-stone-400">
              / {kpis.rescueBundlesTotal}
            </span>
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            {kpis.rescueBundlesAvailable > 0
              ? `${kpis.rescueBundlesAvailable} available · ${kpis.totalShiftsLogged} shifts logged`
              : `Across ${kpis.totalShiftsLogged} shifts (${dataSource})`}
          </p>
        </div>
      </section>

      {/* Compact Horizontal Judge Scenario Toolbar (Below KPIs) */}
      <section
        aria-label="Judge Scenario Controls"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
            <FlaskConical className="h-3 w-3" aria-hidden="true" />
            Sample Demo Sandbox
          </span>
          <span className="text-xs text-stone-500">
            Seed or clear 14-day demo telemetry in{" "}
            <code className="font-mono text-stone-700">sample_demo</code>{" "}
            (isolated from{" "}
            <code className="font-mono text-stone-700">pilot_test</code>).
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSampleScenario}
            disabled={seeding || resetting}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            {seeding ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Load Sample</span>
          </button>

          <button
            type="button"
            onClick={handleClearSampleData}
            disabled={seeding || resetting}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
          >
            {resetting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            )}
            <span>Clear</span>
          </button>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm font-medium ${
            feedbackBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedbackBanner.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{feedbackBanner.text}</span>
        </div>
      )}

      {/* DB Not Configured Banner */}
      {apiError && (
        <section
          role="alert"
          className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <DatabaseZap className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-stone-900">
                {apiError.code === "DB_NOT_CONFIGURED"
                  ? "Neon PostgreSQL Connection Required"
                  : "Database Temporarily Unavailable"}
              </h2>
              <p className="text-xs text-stone-500">{apiError.message}</p>
              <p className="text-xs text-stone-500">
                Configure your Neon Free Tier{" "}
                <code className="rounded border border-stone-200 bg-stone-50 px-1 py-0.5 font-mono text-stone-700">
                  DATABASE_URL
                </code>{" "}
                in{" "}
                <code className="rounded border border-stone-200 bg-stone-50 px-1 py-0.5 font-mono text-stone-700">
                  .env
                </code>{" "}
                and run{" "}
                <code className="rounded border border-stone-200 bg-stone-50 px-1 py-0.5 font-mono text-stone-700">
                  npm run db:push
                </code>
                .
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Honest Empty State vs Recharts Visualizations + Model Benchmark */}
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl border border-stone-200 bg-white" />
          <div className="h-80 animate-pulse rounded-xl border border-stone-200 bg-white" />
        </div>
      ) : telemetry?.isEmpty ? (
        <section className="rounded-xl border border-dashed border-stone-200 bg-white p-8 text-center shadow-xs">
          <h2 className="text-base font-semibold text-stone-900">
            {isPilot
              ? "Zero Real Pilot Records Logged Yet (pilot_test)"
              : "Sample Demo Mode is Currently Empty (sample_demo)"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-stone-500">
            {isPilot
              ? "Honest telemetry guarantee: real pilot metrics start at zero and never mix with judge sample data. Log your first completed shift or scan an unsold tray to populate field measurements."
              : 'Click "Load Sample" above to seed the isolated 14-day micro-vendor dataset for judge review.'}
          </p>

          {isPilot && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
              >
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                Log a Shift
              </Link>
              <Link
                href="/scan"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-4 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-50"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Scan Surplus Tray
              </Link>
            </div>
          )}
        </section>
      ) : telemetry ? (
        <>
          <ImpactCharts
            shiftTrend={telemetry.shiftTrend}
            categoryWaste={telemetry.categoryWaste}
            surplusTrendDelta={benchmark?.surplusTrendDelta}
          />

          {/* Model & Forecast Benchmark (Walk-Forward EWMA vs Naive + CLIP HITL Accuracy) */}
          {benchmark && (
            <section
              aria-labelledby="model-benchmark-heading"
              className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div>
                  <h2
                    id="model-benchmark-heading"
                    className="text-base font-semibold text-stone-900"
                  >
                    Model &amp; Forecast Benchmark
                  </h2>
                  <p className="text-xs text-stone-500">
                    Walk-forward out-of-sample evaluation (zero data leakage) and
                    human-verified CLIP Vision accuracy.
                  </p>
                </div>

                {benchmark.forecast.evaluatedShifts > 0 && (
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 tabular-nums">
                    Walk-Forward: -
                    {benchmark.forecast.surplusWasteReductionPct}% Waste vs.
                    Static · MAE -{benchmark.forecast.maeReductionUnits} units
                  </span>
                )}
              </div>

              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                {/* Left: Adaptive EWMA vs Naive Static & 3-Shift SMA */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Activity
                      className="h-4 w-4 text-emerald-700"
                      aria-hidden="true"
                    />
                    <h3 className="text-sm font-semibold text-stone-900">
                      Adaptive EWMA vs. Static &amp; 3-Shift SMA
                    </h3>
                  </div>

                  {benchmark.forecast.evaluatedShifts === 0 ? (
                    <p className="rounded-lg border border-stone-100 bg-stone-50 p-3 text-xs text-stone-500">
                      Log at least 2 shifts per item to evaluate walk-forward
                      MAE and surplus reduction.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-stone-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                          <tr>
                            <th className="px-3 py-2 font-medium">
                              Metric ({benchmark.forecast.evaluatedShifts}{" "}
                              shifts)
                            </th>
                            <th className="px-3 py-2 text-right font-medium">
                              Naive Static
                            </th>
                            <th className="px-3 py-2 text-right font-medium">
                              3-Shift SMA
                            </th>
                            <th className="px-3 py-2 text-right font-medium">
                              Adaptive EWMA
                            </th>
                            <th className="px-3 py-2 text-right font-medium">
                              vs. Static
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 tabular-nums">
                          <tr>
                            <td className="px-3 py-2.5 font-medium text-stone-700">
                              Forecast Error (MAE)
                            </td>
                            <td className="px-3 py-2.5 text-right text-stone-600">
                              {benchmark.forecast.naiveMaeUnits} u
                            </td>
                            <td className="px-3 py-2.5 text-right text-stone-600">
                              {benchmark.forecast.smaMaeUnits} u
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-stone-900">
                              {benchmark.forecast.ewmaMaeUnits} u
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              -{benchmark.forecast.maeReductionPct}%
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2.5 font-medium text-stone-700">
                              Simulated Surplus
                            </td>
                            <td className="px-3 py-2.5 text-right text-rose-600">
                              {benchmark.forecast.naiveTotalSurplusUnits} u
                            </td>
                            <td className="px-3 py-2.5 text-right text-stone-600">
                              {benchmark.forecast.smaTotalSurplusUnits} u
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-stone-900">
                              {benchmark.forecast.ewmaTotalSurplusUnits} u
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              -{benchmark.forecast.surplusWasteReductionPct}%
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Right: CLIP Vision Human-in-the-Loop Accuracy */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Eye
                        className="h-4 w-4 text-emerald-700"
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold text-stone-900">
                        CLIP Vision Human-in-the-Loop Accuracy
                      </h3>
                    </div>
                    {benchmark.vision.hitlAccuracyPct !== null && (
                      <span className="text-sm font-bold text-emerald-700 tabular-nums">
                        {benchmark.vision.hitlAccuracyPct}% confirmed
                      </span>
                    )}
                  </div>

                  {benchmark.vision.aiEvaluatedCount === 0 ? (
                    <p className="rounded-lg border border-stone-100 bg-stone-50 p-3 text-xs text-stone-500">
                      No AI-classified rescue bundles recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50/70 p-3.5">
                      <div className="flex items-center justify-between text-xs text-stone-600 tabular-nums">
                        <span>
                          <strong className="text-stone-900">
                            {benchmark.vision.aiConfirmedCount}
                          </strong>{" "}
                          AI predictions confirmed vs.{" "}
                          <strong className="text-amber-800">
                            {benchmark.vision.aiOverriddenCount}
                          </strong>{" "}
                          overridden by vendor
                        </span>
                        <span className="text-stone-500">
                          {benchmark.vision.aiEvaluatedCount} AI scans
                        </span>
                      </div>

                      {/* Proportional Confirmed vs Overridden Bar */}
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                        <div
                          className="h-full bg-emerald-700"
                          style={{
                            width: `${benchmark.vision.hitlAccuracyPct ?? 0}%`,
                          }}
                        />
                        <div
                          className="h-full bg-amber-500"
                          style={{
                            width: `${100 - (benchmark.vision.hitlAccuracyPct ?? 0)}%`,
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 tabular-nums">
                        <span>
                          Avg CLIP confidence:{" "}
                          <strong className="text-stone-700">
                            {benchmark.vision.avgConfidencePct}%
                          </strong>
                        </span>
                        <span>
                          Manual fallback scans:{" "}
                          <strong className="text-stone-700">
                            {benchmark.vision.manualFallbackCount}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
