"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Leaf,
  Loader2,
  PackageCheck,
} from "lucide-react";

interface BundleDetail {
  id: string;
  bundleCode: string;
  confirmedCategory: string;
  estimatedWeightKg: number;
  co2PreventedKg: number;
  originalValueUsd: number;
  rescuePriceUsd: number;
  bundleMode: "discount_70" | "donation";
  status: "available" | "claimed" | "expired";
  claimedAt: string | null;
  createdAt: string;
  dataSource: string;
}

export default function RescueBundleClaimPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code ?? "";

  const [bundle, setBundle] = useState<BundleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBundle = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/rescue-bundles/${encodeURIComponent(code)}`,
        {
          cache: "no-store",
        }
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Unable to load rescue bundle.");
        setBundle(null);
        return;
      }
      setBundle(json.bundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

  const handleClaim = async () => {
    if (!bundle) return;
    setClaiming(true);
    setError(null);
    try {
      const res = await fetch(`/api/rescue-bundles/${bundle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Failed to mark bundle as claimed.");
        return;
      }
      setBundle(json.bundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link
        href="/scan"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Vision Rescue Scanner
      </Link>

      {loading ? (
        <div className="flex h-52 items-center justify-center rounded-xl border border-stone-200 bg-white shadow-xs">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
        </div>
      ) : error || !bundle ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-800">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <h1 className="text-sm font-semibold text-stone-900">
                Rescue Bundle Unavailable
              </h1>
              <p className="mt-1 text-xs text-stone-600">
                {error ?? "Bundle not found."}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <article className="space-y-5 rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-medium text-stone-500">
                Bundle {bundle.bundleCode}
              </span>
              <h1 className="mt-1 text-2xl font-bold text-stone-900">
                {bundle.confirmedCategory}
              </h1>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${
                bundle.status === "claimed"
                  ? "border-stone-200 bg-stone-100 text-stone-600"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {bundle.status}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-stone-200 bg-stone-50 p-4">
            <div>
              <p className="text-xs text-stone-500">Food Saved</p>
              <p className="mt-0.5 text-lg font-bold text-stone-900 tabular-nums">
                {bundle.estimatedWeightKg} kg
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">CO₂ Prevented</p>
              <p className="mt-0.5 flex items-center gap-1 text-lg font-bold text-emerald-700 tabular-nums">
                <Leaf className="h-4 w-4" aria-hidden="true" />
                {bundle.co2PreventedKg} kg
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Rescue Offer</p>
              <p className="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                {bundle.bundleMode === "donation"
                  ? "Free Community Donation"
                  : `$${bundle.rescuePriceUsd.toFixed(2)} (70% Off $${bundle.originalValueUsd.toFixed(2)})`}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Pickup Window</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-stone-800">
                <Clock className="h-4 w-4 text-stone-400" aria-hidden="true" />
                Before closing (2h)
              </p>
            </div>
          </div>

          {bundle.status === "claimed" ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  This rescue bundle has been claimed and recorded on the Impact
                  Dashboard.
                </span>
              </div>
              <Link
                href="/impact"
                className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
              >
                View Updated Impact Dashboard
              </Link>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleClaim}
              disabled={claiming}
              className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {claiming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PackageCheck className="h-4 w-4" />
              )}
              <span>Claim Rescue Bundle</span>
            </button>
          )}
        </article>
      )}
    </div>
  );
}
