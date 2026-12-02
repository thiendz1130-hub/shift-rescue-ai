"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  DatabaseZap,
  HandHelping,
  Leaf,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Tag,
  Upload,
} from "lucide-react";
import { useDataSource } from "./DataSourceContext";
import { RescueQRCard, type RescueBundleDto } from "./RescueQRCard";
import {
  calculateCo2PreventedKg,
  calculateRescuePricing,
} from "@/lib/engine/impact";
import {
  getCategoryDefaults,
  LOW_CONFIDENCE_THRESHOLD,
  validateImageFile,
  VISION_CATEGORIES,
  VISION_MODEL_ID,
  type EvaluatedVisionResult,
} from "@/lib/vision/categories";
import {
  classifyTrayImage,
  type VisionPipelineStatus,
} from "@/lib/vision/classifier";

export function VisionRescueWorkspace() {
  const { dataSource, isHydrated } = useDataSource();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);

  // Image & Client-Side Vision AI State
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<VisionPipelineStatus>("idle");
  const [statusMessage, setStatusMessage] = useState<string>(
    "Ready — upload or capture a photo of your end-of-shift tray."
  );
  const [loadProgress, setLoadProgress] = useState<number | undefined>(
    undefined
  );
  const [evaluation, setEvaluation] = useState<EvaluatedVisionResult | null>(
    null
  );
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  // Mandatory Human-in-the-Loop Form State
  const [confirmedCategory, setConfirmedCategory] = useState<string>(
    VISION_CATEGORIES[0].label
  );
  const [estimatedWeightKg, setEstimatedWeightKg] = useState<string>(
    String(VISION_CATEGORIES[0].defaultWeightKg)
  );
  const [originalValueUsd, setOriginalValueUsd] = useState<string>(
    String(VISION_CATEGORIES[0].defaultOriginalValueUsd)
  );
  const [bundleMode, setBundleMode] = useState<"discount_70" | "donation">(
    "discount_70"
  );
  const [submittingBundle, setSubmittingBundle] = useState(false);

  // Remote Rescue Bundles State
  const [bundles, setBundles] = useState<RescueBundleDto[]>([]);
  const [latestBundle, setLatestBundle] = useState<RescueBundleDto | null>(null);
  const [loadingBundles, setLoadingBundles] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [apiError, setApiError] = useState<{
    code?: string;
    message: string;
  } | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchBundles = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoadingBundles(true);
    setApiError(null);
    try {
      const res = await fetch(`/api/rescue-bundles?dataSource=${dataSource}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (reqId !== requestSeqRef.current) return;
      if (!res.ok || !json.ok) {
        setApiError({
          code: json.code,
          message:
            json.error ?? "Unable to load rescue bundles from database.",
        });
        setBundles([]);
        return;
      }
      setBundles(json.bundles ?? []);
    } catch (err) {
      if (reqId !== requestSeqRef.current) return;
      setApiError({
        code: "NETWORK_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Network error while fetching rescue bundles.",
      });
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoadingBundles(false);
      }
    }
  }, [dataSource]);

  useEffect(() => {
    if (!isHydrated) return;
    void fetchBundles();
  }, [isHydrated, fetchBundles]);

  const handleCategoryChange = (nextCategory: string) => {
    setConfirmedCategory(nextCategory);
    const defaults = getCategoryDefaults(nextCategory);
    setEstimatedWeightKg(String(defaults.defaultWeightKg));
    setOriginalValueUsd(String(defaults.defaultOriginalValueUsd));
  };

  const handleFileSelection = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImageError(null);
    setFeedbackBanner(null);
    setFallbackReason(null);
    setEvaluation(null);
    setLatencyMs(null);

    const validation = validateImageFile(file);
    if (!validation.ok) {
      setImageError(validation.error);
      return;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed to read image file."));
      reader.readAsDataURL(file);
    }).catch((err) => {
      setImageError(err instanceof Error ? err.message : "Failed to read file.");
      return null;
    });

    if (!dataUrl) return;
    setPreviewUrl(dataUrl);
    setModelStatus("loading_model");
    setLoadProgress(undefined);
    setStatusMessage("Starting browser Vision AI Web Worker...");

    const outcome = await classifyTrayImage(dataUrl, (update) => {
      setModelStatus(update.status);
      setStatusMessage(update.message);
      if (typeof update.progress === "number") {
        setLoadProgress(update.progress);
      }
    });

    if (!outcome.ok) {
      setModelStatus("fallback_manual");
      setFallbackReason(outcome.fallbackReason);
      return;
    }

    setModelStatus("ready");
    setEvaluation(outcome.evaluation);
    setLatencyMs(outcome.latencyMs);

    if (outcome.evaluation.topPrediction) {
      const predictedLabel = outcome.evaluation.topPrediction.label;
      setConfirmedCategory(predictedLabel);
      const defaults = getCategoryDefaults(predictedLabel);
      setEstimatedWeightKg(String(defaults.defaultWeightKg));
      setOriginalValueUsd(String(defaults.defaultOriginalValueUsd));
    }
  };

  const activateManualMode = () => {
    setModelStatus("fallback_manual");
    setFallbackReason(
      "Manual entry selected by vendor — pick the surplus category and tray weight below."
    );
    setEvaluation(null);
    setLatencyMs(null);
    setStatusMessage("Manual entry active (no AI prediction applied).");
  };

  // Live deterministic impact preview
  const liveImpact = useMemo(() => {
    const weight = Number(estimatedWeightKg);
    const value = Number(originalValueUsd);
    if (!Number.isFinite(weight) || weight <= 0) {
      return { error: "Estimated tray weight must be greater than 0 kg." };
    }
    if (!Number.isFinite(value) || value < 0) {
      return { error: "Original retail value must be $0 or greater." };
    }
    return {
      co2Kg: calculateCo2PreventedKg(weight),
      pricing: calculateRescuePricing(value, bundleMode),
    };
  }, [estimatedWeightKg, originalValueUsd, bundleMode]);

  const aiTopLabel = evaluation?.topPrediction?.label ?? null;
  const aiTopScore = evaluation?.topPrediction?.score ?? null;
  const wasOverridden = Boolean(aiTopLabel && confirmedCategory !== aiTopLabel);
  const usedManualFallback =
    modelStatus === "fallback_manual" || evaluation === null;

  const handleGenerateBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    if ("error" in liveImpact) return;

    setSubmittingBundle(true);
    setFeedbackBanner(null);

    try {
      const res = await fetch("/api/rescue-bundles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataSource,
          aiPredictedCategory: aiTopLabel,
          aiConfidenceScore: aiTopScore,
          usedManualFallback,
          wasOverridden,
          confirmedCategory,
          estimatedWeightKg: Number(estimatedWeightKg),
          originalValueUsd: Number(originalValueUsd),
          bundleMode,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedbackBanner({
          type: "error",
          text: json.error ?? "Failed to create rescue bundle.",
        });
        return;
      }

      setLatestBundle(json.bundle);
      setFeedbackBanner({
        type: "success",
        text: `Generated QR Rescue Bundle ${json.bundle.bundleCode}: ${json.bundle.estimatedWeightKg} kg food saved (${json.bundle.co2PreventedKg} kg CO₂ prevented).`,
      });
      await fetchBundles();
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setSubmittingBundle(false);
    }
  };

  const handleClaimBundle = async (bundleId: string) => {
    setClaimingId(bundleId);
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/rescue-bundles/${bundleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedbackBanner({
          type: "error",
          text: json.error ?? "Failed to mark bundle as claimed.",
        });
        return;
      }
      if (latestBundle?.id === bundleId) {
        setLatestBundle(json.bundle);
      }
      setFeedbackBanner({
        type: "success",
        text: `Bundle ${json.bundle.bundleCode} marked as claimed!`,
      });
      await fetchBundles();
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setClaimingId(null);
    }
  };

  const statusBadgeConfig: Record<
    VisionPipelineStatus,
    { label: string; classes: string }
  > = {
    idle: {
      label: "Idle",
      classes: "bg-slate-200 text-slate-800",
    },
    loading_model: {
      label:
        loadProgress !== undefined
          ? `Loading Model (${loadProgress}%)`
          : "Downloading / Loading Model",
      classes: "bg-sky-100 text-sky-900",
    },
    inferring: {
      label: "Running Inference",
      classes: "bg-indigo-100 text-indigo-900",
    },
    ready: {
      label: latencyMs ? `Ready (${latencyMs} ms)` : "Ready",
      classes: "bg-emerald-100 text-emerald-900",
    },
    fallback_manual: {
      label: "Manual Fallback",
      classes: "bg-amber-100 text-amber-950",
    },
  };

  const currentStatusBadge = statusBadgeConfig[modelStatus];

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
            End-of-Shift Vision Rescue Scanner
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Snap unsold trays at closing. Browser-side CLIP AI suggests the food
            category with explicit confidence, you verify weight, and generate a
            1-click QR Rescue Bundle.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-sm">
          <Cpu className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>On-Device: {VISION_MODEL_ID} ($0 API)</span>
        </span>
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
                  ? "Neon PostgreSQL Required to Save Bundles"
                  : "Database Temporarily Unavailable"}
              </h2>
              <p className="text-sm">{apiError.message}</p>
              <p className="text-xs text-amber-900">
                You can still test the 100% browser-side Vision AI model right
                now; saving QR Rescue Bundles requires a pooled{" "}
                <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono">
                  DATABASE_URL
                </code>{" "}
                in <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono">.env</code>.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Main 2-Column Scanner & Verification Grid */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Left: Capture / Upload + Transparent Model Status */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <Camera className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              1. Scan Surplus Tray
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${currentStatusBadge.classes}`}
            >
              {(modelStatus === "loading_model" ||
                modelStatus === "inferring") && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {currentStatusBadge.label}
            </span>
          </div>

          {/* Model Status Progress Bar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <p className="font-semibold">{statusMessage}</p>
            {modelStatus === "loading_model" &&
              typeof loadProgress === "number" && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-sky-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, loadProgress))}%` }}
                  />
                </div>
              )}
          </div>

          {/* Hidden File Input (supports mobile rear camera) */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={handleFileSelection}
            className="hidden"
          />

          {/* Image Preview or Upload Zone */}
          {previewUrl ? (
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Surplus food tray preview"
                className="h-64 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute right-3 bottom-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900/90 px-3.5 py-2 text-xs font-extrabold text-white backdrop-blur hover:bg-slate-800 cursor-pointer"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Retake / Upload New
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-56 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-emerald-600 hover:bg-emerald-50/40 cursor-pointer"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Tap to Capture Camera Photo or Upload Tray Image
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  JPEG, PNG, or WebP up to 10 MB • Runs 100% locally in your
                  browser
                </p>
              </div>
            </button>
          )}

          {imageError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
              {imageError}
            </p>
          )}

          {/* Direct Manual Fallback Button */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={activateManualMode}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Skip AI — Use Manual Entry
            </button>
            <span className="text-[11px] font-medium text-slate-500">
              First scan caches CLIP weights locally
            </span>
          </div>

          {/* Prediction Result Card */}
          {evaluation?.topPrediction && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <span>Browser AI Prediction</span>
                </div>
                {latencyMs !== null && (
                  <span className="font-mono text-[11px] font-semibold text-slate-500">
                    {latencyMs} ms
                  </span>
                )}
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <p className="text-lg font-black text-slate-900">
                  {evaluation.topPrediction.label}
                </p>
                <span
                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                    evaluation.isLowConfidence
                      ? "bg-amber-200 text-amber-950"
                      : "bg-emerald-100 text-emerald-900"
                  }`}
                >
                  {evaluation.confidencePct}% confidence
                </span>
              </div>

              {/* Confidence Score Bar */}
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    evaluation.isLowConfidence
                      ? "bg-amber-500"
                      : "bg-emerald-600"
                  }`}
                  style={{ width: `${evaluation.confidencePct}%` }}
                />
              </div>

              {/* Mandatory <65% Low-Confidence Warning */}
              {evaluation.isLowConfidence && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-400 bg-amber-100 p-3 text-xs font-bold text-amber-950"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                  <span>
                    Low AI confidence (under{" "}
                    {Math.round(LOW_CONFIDENCE_THRESHOLD * 100)}%). Never treat
                    uncertain predictions as facts — please verify or override
                    the food category on the right before generating your QR
                    bundle.
                  </span>
                </div>
              )}

              {/* Top-3 Candidates */}
              <div className="space-y-1 pt-1">
                <p className="text-[11px] font-bold uppercase text-slate-500">
                  Top Candidates
                </p>
                {evaluation.topCandidates.map((cand) => (
                  <div
                    key={cand.label}
                    className="flex items-center justify-between text-xs text-slate-700"
                  >
                    <span className="font-medium">{cand.label}</span>
                    <span className="font-mono font-bold">
                      {Math.round(cand.score * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Fallback Explanation Banner */}
          {fallbackReason && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{fallbackReason}</span>
            </div>
          )}
        </div>

        {/* Right: Mandatory Human-in-the-Loop Verification & Bundle Generator */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-slate-900">
              2. Verify &amp; Generate QR Rescue Bundle
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Mandatory Human-in-the-Loop step: confirm or override category and
            tray weight before publishing.
          </p>

          <form onSubmit={handleGenerateBundle} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="confirmed-category-select"
                className="flex items-center justify-between text-xs font-bold text-slate-700"
              >
                <span>Confirmed Food Category</span>
                {wasOverridden && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                    Manual Override Active
                  </span>
                )}
              </label>
              <select
                id="confirmed-category-select"
                value={confirmedCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {VISION_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.label}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="tray-weight-input"
                  className="block text-xs font-bold text-slate-700"
                >
                  Estimated Weight (kg)
                </label>
                <input
                  id="tray-weight-input"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  required
                  value={estimatedWeightKg}
                  onChange={(e) => setEstimatedWeightKg(e.target.value)}
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2 text-base font-extrabold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="orig-value-input"
                  className="block text-xs font-bold text-slate-700"
                >
                  Original Retail Value ($)
                </label>
                <input
                  id="orig-value-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="10000"
                  required
                  value={originalValueUsd}
                  onChange={(e) => setOriginalValueUsd(e.target.value)}
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2 text-base font-extrabold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Bundle Mode Toggle */}
            <div>
              <span className="block text-xs font-bold text-slate-700">
                Rescue Distribution Mode
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setBundleMode("discount_70")}
                  className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border p-3 text-left transition cursor-pointer ${
                    bundleMode === "discount_70"
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Tag className="h-4 w-4" aria-hidden="true" />
                    70% Off Discount
                  </span>
                  <span
                    className={`mt-0.5 text-[11px] ${
                      bundleMode === "discount_70"
                        ? "text-emerald-100"
                        : "text-slate-500"
                    }`}
                  >
                    Recover 30% cash fast
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setBundleMode("donation")}
                  className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border p-3 text-left transition cursor-pointer ${
                    bundleMode === "donation"
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold">
                    <HandHelping className="h-4 w-4" aria-hidden="true" />
                    Community Donation
                  </span>
                  <span
                    className={`mt-0.5 text-[11px] ${
                      bundleMode === "donation"
                        ? "text-emerald-100"
                        : "text-slate-500"
                    }`}
                  >
                    $0 pickup for pantry/neighbors
                  </span>
                </button>
              </div>
            </div>

            {/* Live Impact Preview */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              {"error" in liveImpact ? (
                <p className="text-xs font-bold text-rose-700">
                  {liveImpact.error}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-900">
                      Waste Prevented
                    </p>
                    <p className="text-base font-black text-slate-900">
                      {Number(estimatedWeightKg)} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-900">
                      CO₂ Prevented (2.5×)
                    </p>
                    <p className="flex items-center gap-1 text-base font-black text-emerald-800">
                      <Leaf className="h-4 w-4" aria-hidden="true" />
                      {liveImpact.co2Kg} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-900">
                      {bundleMode === "donation"
                        ? "Bundle Price"
                        : "Cash Recovered"}
                    </p>
                    <p className="text-base font-black text-slate-900">
                      ${liveImpact.pricing.rescuePriceUsd.toFixed(2)}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submittingBundle || "error" in liveImpact}
              className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {submittingBundle ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <QrCode className="h-5 w-5" aria-hidden="true" />
              )}
              <span>Generate Rescue Bundle &amp; QR Code</span>
            </button>
          </form>
        </div>
      </section>

      {/* Newly Generated QR Bundle Highlight */}
      {latestBundle && (
        <section aria-labelledby="latest-qr-heading" className="space-y-3">
          <h2
            id="latest-qr-heading"
            className="text-lg font-extrabold text-emerald-900"
          >
            Ready for Pickup — Show or Share QR Code
          </h2>
          <RescueQRCard
            bundle={latestBundle}
            onClaim={handleClaimBundle}
            claiming={claimingId === latestBundle.id}
            highlighted
          />
        </section>
      )}

      {/* Active & Recent Rescue Bundles List */}
      <section aria-labelledby="bundles-list-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2
              id="bundles-list-heading"
              className="text-lg font-extrabold text-slate-900"
            >
              Rescue Bundles ({bundles.length})
            </h2>
            <p className="font-mono text-xs text-slate-500">
              source: {dataSource}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchBundles()}
            disabled={loadingBundles}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingBundles ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        {loadingBundles ? (
          <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : bundles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            No rescue bundles recorded in{" "}
            <strong className="font-mono">{dataSource}</strong> yet. Scan an
            end-of-shift tray above to generate your first QR Rescue Bundle.
          </div>
        ) : (
          <div className="space-y-4">
            {bundles.map((bundle) => (
              <RescueQRCard
                key={bundle.id}
                bundle={bundle}
                onClaim={handleClaimBundle}
                claiming={claimingId === bundle.id}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
