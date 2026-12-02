"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CategoryWastePoint,
  ShiftTrendPoint,
} from "@/lib/engine/telemetry";

export function ImpactCharts({
  shiftTrend,
  categoryWaste,
}: {
  shiftTrend: ShiftTrendPoint[];
  categoryWaste: CategoryWastePoint[];
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Chart 1: Shift Prep vs. Actual Sales & Surplus (WSI Angle) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <span className="inline-block rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-900">
            NFTE WSI • Margin Protection
          </span>
          <h3 className="mt-1 text-lg font-extrabold text-slate-900">
            Shift Prep vs. Actual Sales &amp; Surplus
          </h3>
          <p className="text-xs text-slate-500">
            Tracks how adaptive EWMA forecasting trims end-of-shift surplus
            across shifts.
          </p>
        </div>

        {shiftTrend.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
            No shift logs recorded in this data mode yet.
          </div>
        ) : !mounted ? (
          <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={shiftTrend}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="shiftDate"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  tickFormatter={(val: string) => val.slice(5)}
                />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#cbd5e1",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="preppedQty"
                  name="Prepped (units)"
                  fill="#334155"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="soldQty"
                  name="Sold (units)"
                  fill="#047857"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="surplusQty"
                  name="Surplus (units)"
                  fill="#f59e0b"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Chart 2: Diverted Waste by Food Category (Arbiter Angle) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <span className="inline-block rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">
            Arbiter Hacks • Rethinking Waste
          </span>
          <h3 className="mt-1 text-lg font-extrabold text-slate-900">
            Diverted Waste &amp; CO₂ by Food Category
          </h3>
          <p className="text-xs text-slate-500">
            Organic food weight (kg) and prevented CO₂e (kg) rescued via QR
            bundles.
          </p>
        </div>

        {categoryWaste.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
            No QR rescue bundles recorded in this data mode yet.
          </div>
        ) : !mounted ? (
          <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryWaste}
                margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10, fill: "#475569" }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#cbd5e1",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="weightKg"
                  name="Food Saved (kg)"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="co2PreventedKg"
                  name="CO₂ Prevented (kg)"
                  fill="#0284c7"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
