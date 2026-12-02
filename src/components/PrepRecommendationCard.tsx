"use client";

import React from "react";
import { Sparkles, TrendingDown, Info } from "lucide-react";
import type { ItemForecastSummary } from "@/lib/engine/forecast-summary";

const CONFIDENCE_STYLES: Record<
  ItemForecastSummary["confidence"],
  { badge: string; label: string }
> = {
  cold_start: {
    badge: "bg-slate-200 text-slate-800 border-slate-300",
    label: "Cold-Start",
  },
  low: {
    badge: "bg-sky-100 text-sky-900 border-sky-300",
    label: "Baseline Confidence",
  },
  medium: {
    badge: "bg-indigo-100 text-indigo-900 border-indigo-300",
    label: "EWMA Medium",
  },
  high: {
    badge: "bg-emerald-100 text-emerald-900 border-emerald-300",
    label: "EWMA High (Day-Matched)",
  },
};

export function PrepRecommendationCard({
  forecast,
}: {
  forecast: ItemForecastSummary;
}) {
  const style = CONFIDENCE_STYLES[forecast.confidence];

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {forecast.menuItemName}
            </h3>
            <p className="text-xs font-medium text-slate-500">
              {forecast.category}
            </p>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${style.badge}`}
          >
            {forecast.statisticalTier}
          </span>
        </div>

        <div className="mt-4 flex items-baseline justify-between rounded-xl bg-slate-50 px-4 py-3 border border-slate-100">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Recommended Prep ({forecast.targetDayName})
            </p>
            {forecast.recommendedQty !== null ? (
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-slate-900">
                  {forecast.recommendedQty}
                </span>
                <span className="text-sm font-semibold text-slate-600">
                  units
                </span>
              </div>
            ) : (
              <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-600">
                <Info className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Awaiting 1st shift log</span>
              </div>
            )}
          </div>

          {forecast.baselineAvgPreppedQty !== null && (
            <div className="text-right">
              <p className="text-[11px] font-semibold text-slate-500">
                Avg Past Prep
              </p>
              <p className="text-base font-bold text-slate-700">
                {forecast.baselineAvgPreppedQty} units
              </p>
            </div>
          )}
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-700">
          {forecast.explanation}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        <span className="font-medium text-slate-500">
          Confidence: <strong className="text-slate-700">{style.label}</strong> (
          {forecast.sampleSize} shift{forecast.sampleSize === 1 ? "" : "s"})
        </span>

        {forecast.unitsCut > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800 border border-emerald-200">
            <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
            Saves ${forecast.estimatedLossPreventedUsd.toFixed(2)}/shift (-
            {forecast.unitsCut} units)
          </span>
        ) : forecast.recommendedQty !== null ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Prep aligned with demand
          </span>
        ) : null}
      </div>
    </article>
  );
}
