"use client";

import React from "react";
import { Info, TrendingDown } from "lucide-react";
import type { ItemForecastSummary } from "@/lib/engine/forecast-summary";

const CONFIDENCE_LABELS: Record<ItemForecastSummary["confidence"], string> = {
  cold_start: "Cold-Start",
  low: "Early Baseline",
  medium: "EWMA (α=0.4)",
  high: "EWMA Day-Matched",
};

export function PrepRecommendationCard({
  forecast,
}: {
  forecast: ItemForecastSummary;
}) {
  const tierBadge = CONFIDENCE_LABELS[forecast.confidence];

  return (
    <article className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
      <div>
        {/* Item Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-900">
              {forecast.menuItemName}
            </h3>
            <p className="text-xs text-stone-500">{forecast.category}</p>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-600">
            {tierBadge}
          </span>
        </div>

        {/* Hero Recommended Number + Emerald Savings Pill */}
        <div className="mt-4">
          <p className="text-xs text-stone-500">
            Recommended Prep · {forecast.targetDayName}
          </p>

          {forecast.recommendedQty !== null ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tracking-tight text-stone-900 tabular-nums">
                  {forecast.recommendedQty}
                </span>
                <span className="text-sm font-medium text-stone-500">
                  units
                </span>
              </div>

              {forecast.unitsCut > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 tabular-nums">
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Save ${forecast.estimatedLossPreventedUsd.toFixed(2)}/shift
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                  Demand aligned
                </span>
              )}
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-1.5 text-sm font-medium text-stone-600">
              <Info className="h-4 w-4 text-stone-400" aria-hidden="true" />
              <span>Awaiting first shift log</span>
            </div>
          )}

          {forecast.baselineAvgPreppedQty !== null && (
            <p className="mt-1.5 text-xs text-stone-500 tabular-nums">
              Past avg prep: {forecast.baselineAvgPreppedQty} units (
              {forecast.sampleSize} shift{forecast.sampleSize === 1 ? "" : "s"})
            </p>
          )}
        </div>
      </div>

      {/* Compact Muted EWMA Footer */}
      <p className="mt-4 border-t border-stone-100 pt-3 text-xs leading-relaxed text-stone-500">
        {forecast.explanation}
      </p>
    </article>
  );
}
