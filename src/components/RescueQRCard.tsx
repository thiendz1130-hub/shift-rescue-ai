"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Leaf,
  Loader2,
  PackageCheck,
} from "lucide-react";

export interface RescueBundleDto {
  id: string;
  dataSource: string;
  bundleCode: string;
  menuItemId: string | null;
  aiPredictedCategory: string | null;
  aiConfidenceScore: number | null;
  usedManualFallback: boolean;
  wasOverridden: boolean;
  confirmedCategory: string;
  estimatedWeightKg: number;
  co2PreventedKg: number;
  originalValueUsd: number;
  rescuePriceUsd: number;
  bundleMode: "discount_70" | "donation";
  status: "available" | "claimed" | "expired";
  claimedAt: string | null;
  createdAt: string;
}

export function RescueQRCard({
  bundle,
  onClaim,
  claiming,
  highlighted = false,
}: {
  bundle: RescueBundleDto;
  onClaim?: (bundleId: string) => void;
  claiming?: boolean;
  highlighted?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const relativePath = `/rescue/${bundle.bundleCode}`;
  const shareUrl = origin ? `${origin}${relativePath}` : relativePath;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <article
      className={`rounded-2xl border p-5 shadow-sm ${
        highlighted
          ? "border-emerald-400 bg-emerald-50/50"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        {/* Scannable QR Code */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-3.5 shrink-0">
          <QRCodeSVG
            value={shareUrl}
            size={136}
            level="M"
            includeMargin={false}
          />
          <span className="mt-2 font-mono text-xs font-extrabold text-slate-900">
            {bundle.bundleCode}
          </span>
        </div>

        {/* Pickup Summary Details */}
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {bundle.bundleCode}
              </span>
              <h3 className="mt-1 text-lg font-black text-slate-900">
                {bundle.confirmedCategory}
              </h3>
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

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
              <p className="text-[11px] font-semibold text-slate-500">
                Weight Saved
              </p>
              <p className="text-sm font-black text-slate-900">
                {bundle.estimatedWeightKg} kg
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-2.5 border border-emerald-100">
              <p className="text-[11px] font-semibold text-emerald-800">
                CO₂ Prevented
              </p>
              <p className="flex items-center gap-1 text-sm font-black text-emerald-900">
                <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                {bundle.co2PreventedKg} kg
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
              <p className="text-[11px] font-semibold text-slate-500">
                Bundle Offer
              </p>
              <p className="text-sm font-black text-slate-900">
                {bundle.bundleMode === "donation"
                  ? "Donation ($0)"
                  : `$${bundle.rescuePriceUsd.toFixed(2)} (70% off)`}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
              <p className="text-[11px] font-semibold text-slate-500">
                Pickup Window
              </p>
              <p className="flex items-center gap-1 text-xs font-bold text-slate-800 mt-0.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                Next 2 hrs
              </p>
            </div>
          </div>

          {/* AI Transparency Metadata */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
            {bundle.usedManualFallback ? (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                Manual Entry
              </span>
            ) : bundle.aiConfidenceScore !== null ? (
              <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-900">
                CLIP AI: {Math.round(bundle.aiConfidenceScore * 100)}%
                {bundle.wasOverridden ? " (Vendor Overridden)" : " (Confirmed)"}
              </span>
            ) : null}
            <span>Orig. Retail: ${bundle.originalValueUsd.toFixed(2)}</span>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {bundle.status !== "claimed" && onClaim ? (
              <button
                type="button"
                onClick={() => onClaim(bundle.id)}
                disabled={claiming}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {claiming ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                )}
                Mark as Claimed
              </button>
            ) : bundle.status === "claimed" ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-2 text-xs font-extrabold text-emerald-900">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Claimed &amp; Rescued
              </span>
            ) : null}

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? "Copied Link" : "Copy Pickup Link"}
            </button>

            <Link
              href={relativePath}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Pickup Page
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
