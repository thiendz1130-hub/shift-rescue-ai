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
      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <span className="inline-block rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-500">
            Margin Protection
          </span>
          <h3 className="mt-1.5 text-base font-semibold text-stone-900">
            Shift Prep vs. Actual Sales &amp; Surplus
          </h3>
          <p className="text-xs text-stone-500">
            Adaptive EWMA forecasting trims end-of-shift surplus across shifts.
          </p>
        </div>

        {shiftTrend.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
            No shift logs recorded in this data mode yet.
          </div>
        ) : !mounted ? (
          <div className="h-72 animate-pulse rounded-lg bg-stone-100" />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={shiftTrend}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis
                  dataKey="shiftDate"
                  tick={{ fontSize: 11, fill: "#78716c" }}
                  tickFormatter={(val: string) => val.slice(5)}
                />
                <YAxis tick={{ fontSize: 11, fill: "#78716c" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    borderColor: "#e7e5e4",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#57534e" }} />
                <Bar
                  dataKey="preppedQty"
                  name="Prepped (units)"
                  fill="#1C1917"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="soldQty"
                  name="Sold (units)"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="surplusQty"
                  name="Surplus (units)"
                  fill="#D97706"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Chart 2: Diverted Waste by Food Category (Arbiter Angle) */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <span className="inline-block rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
            Waste Diversion
          </span>
          <h3 className="mt-1.5 text-base font-semibold text-stone-900">
            Diverted Waste &amp; CO₂ by Food Category
          </h3>
          <p className="text-xs text-stone-500">
            Organic food weight (kg) and prevented CO₂e (kg) rescued via QR
            bundles.
          </p>
        </div>

        {categoryWaste.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
            No QR rescue bundles recorded in this data mode yet.
          </div>
        ) : !mounted ? (
          <div className="h-72 animate-pulse rounded-lg bg-stone-100" />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryWaste}
                margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10, fill: "#78716c" }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fontSize: 11, fill: "#78716c" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    borderColor: "#e7e5e4",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#57534e" }} />
                <Bar
                  dataKey="weightKg"
                  name="Food Saved (kg)"
                  fill="#1C1917"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="co2PreventedKg"
                  name="CO₂ Prevented (kg)"
                  fill="#059669"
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
