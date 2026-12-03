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
      className={`rounded-xl border p-4 shadow-xs ${
        highlighted
          ? "border-emerald-300 bg-white ring-1 ring-emerald-600/15"
          : "border-stone-200 bg-white"
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {/* Compact Scannable QR Code */}
        <div className="flex flex-col items-center justify-center rounded-lg border border-stone-200 bg-stone-50/50 p-2.5 shrink-0">
          <QRCodeSVG
            value={shareUrl}
            size={112}
            level="M"
            includeMargin={false}
          />
          <span className="mt-1.5 font-mono text-[11px] font-semibold text-stone-700">
            {bundle.bundleCode}
          </span>
        </div>

        {/* Tightened Pickup Summary Details */}
        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-stone-900">
                {bundle.confirmedCategory}
              </h3>
              <span className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-stone-600">
                {bundle.bundleCode}
              </span>
            </div>

            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                bundle.status === "claimed"
                  ? "border-stone-200 bg-stone-100 text-stone-600"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {bundle.status}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2">
              <p className="text-xs text-stone-500">Weight Saved</p>
              <p className="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                {bundle.estimatedWeightKg} kg
              </p>
            </div>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2">
              <p className="text-xs text-stone-500">CO₂ Prevented</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm font-bold text-emerald-800 tabular-nums">
                <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                {bundle.co2PreventedKg} kg
              </p>
            </div>
            <div className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2">
              <p className="text-xs text-stone-500">Bundle Offer</p>
              <p className="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                {bundle.bundleMode === "donation"
                  ? "Donation ($0)"
                  : `$${bundle.rescuePriceUsd.toFixed(2)} (70% off)`}
              </p>
            </div>
            <div className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2">
              <p className="text-xs text-stone-500">Pickup Window</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-stone-800">
                <Clock className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                Next 2 hrs
              </p>
            </div>
          </div>

          {/* Muted Footer Metadata + Compact Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 tabular-nums">
              {bundle.usedManualFallback ? (
                <span>Manual entry</span>
              ) : bundle.aiConfidenceScore !== null ? (
                <span>
                  CLIP AI {Math.round(bundle.aiConfidenceScore * 100)}%
                  {bundle.wasOverridden ? " · Overridden" : " · Confirmed"}
                </span>
              ) : null}
              <span>· Orig. ${bundle.originalValueUsd.toFixed(2)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {bundle.status !== "claimed" && onClaim ? (
                <button
                  type="button"
                  onClick={() => onClaim(bundle.id)}
                  disabled={claiming}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {claiming ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Mark as Claimed
                </button>
              ) : bundle.status === "claimed" ? (
                <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Claimed
                </span>
              ) : null}

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                {copied ? "Copied" : "Copy Link"}
              </button>

              <Link
                href={relativePath}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
              >
                <ExternalLink
                  className="h-3.5 w-3.5 text-stone-500"
                  aria-hidden="true"
                />
                Open Pickup Page
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
