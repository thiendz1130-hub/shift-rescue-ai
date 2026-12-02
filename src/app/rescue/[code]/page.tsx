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
      const res = await fetch(`/api/rescue-bundles/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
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
        className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Vision Rescue Scanner
      </Link>

      {loading ? (
        <div className="flex h-56 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
        </div>
      ) : error || !bundle ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <h1 className="text-base font-extrabold">
                Rescue Bundle Unavailable
              </h1>
              <p className="mt-1 text-sm">{error ?? "Bundle not found."}</p>
            </div>
          </div>
        </div>
      ) : (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Bundle {bundle.bundleCode}
              </span>
              <h1 className="mt-1 text-2xl font-black text-slate-900">
                {bundle.confirmedCategory}
              </h1>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase ${
                bundle.status === "claimed"
                  ? "bg-slate-200 text-slate-700"
                  : "bg-emerald-100 text-emerald-900"
              }`}
            >
              {bundle.status}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Food Saved
              </p>
              <p className="text-lg font-black text-slate-900">
                {bundle.estimatedWeightKg} kg
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">
                CO₂ Prevented
              </p>
              <p className="flex items-center gap-1 text-lg font-black text-emerald-800">
                <Leaf className="h-4 w-4" aria-hidden="true" />
                {bundle.co2PreventedKg} kg
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Rescue Offer
              </p>
              <p className="text-base font-extrabold text-slate-900">
                {bundle.bundleMode === "donation"
                  ? "Free Community Donation"
                  : `$${bundle.rescuePriceUsd.toFixed(2)} (70% Off $${bundle.originalValueUsd.toFixed(2)})`}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Pickup Window
              </p>
              <p className="flex items-center gap-1 text-sm font-bold text-slate-800">
                <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                Before closing (2h)
              </p>
            </div>
          </div>

          {bundle.status === "claimed" ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              <span>
                This rescue bundle has been claimed and diverted from waste!
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleClaim}
              disabled={claiming}
              className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {claiming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PackageCheck className="h-5 w-5" />
              )}
              <span>Mark Rescue Bundle as Claimed</span>
            </button>
          )}
        </article>
      )}
    </div>
  );
}
