"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  DatabaseZap,
  Loader2,
  PlusCircle,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { useDataSource } from "./DataSourceContext";
import { PrepRecommendationCard } from "./PrepRecommendationCard";
import { calculateShiftLossMetrics } from "@/lib/engine/impact";
import { VISION_CATEGORIES } from "@/lib/vision/categories";
import type { ItemForecastSummary } from "@/lib/engine/forecast-summary";
import type { InitialPrepData } from "@/lib/server-loaders";
import type { ShiftType } from "@/db/schema";

interface MenuItemDto {
  id: string;
  dataSource: string;
  name: string;
  category: string;
  defaultUnitWeightKg: number;
  unitCostUsd: number;
  unitPriceUsd: number;
  createdAt: string;
}

interface ShiftLogDto {
  id: string;
  menuItemId: string;
  menuItemName: string;
  category: string;
  shiftDate: string;
  dayOfWeek: number;
  shiftType: ShiftType;
  preppedQty: number;
  soldQty: number;
  surplusQty: number;
  recommendedQtyAtStart: number | null;
  notes: string | null;
  lossMetrics: {
    surplusQty: number;
    wasteRate: number;
    surplusWeightKg: number;
    co2RiskKg: number;
    ingredientLossUsd: number;
    retailValueLostUsd: number;
  };
}

const DAY_OPTIONS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
] as const;

const SHIFT_TYPE_OPTIONS: Array<{ value: ShiftType; label: string }> = [
  { value: "morning", label: "Morning" },
  { value: "lunch", label: "Lunch" },
  { value: "evening", label: "Evening" },
  { value: "full_day", label: "Full Day" },
];

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDayOfWeekFromIso(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) {
    return 1;
  }
  return new Date(y, m - 1, d).getDay();
}

export function ShiftPrepWorkspace({
  initialData,
}: {
  initialData?: InitialPrepData | null;
} = {}) {
  const { dataSource, isHydrated, targetDayOfWeek, setTargetDayOfWeek } =
    useDataSource();
  const requestSeqRef = useRef(0);

  // Remote Data State (hydrated from SSR sample_demo to avoid 0-flash)
  const [menuItems, setMenuItems] = useState<MenuItemDto[]>(
    () => initialData?.menuItems ?? []
  );
  const [shiftLogs, setShiftLogs] = useState<ShiftLogDto[]>(
    () => initialData?.shiftLogs ?? []
  );
  const [forecasts, setForecasts] = useState<ItemForecastSummary[]>(
    () => initialData?.forecasts ?? []
  );
  const [totalSavingsUsd, setTotalSavingsUsd] = useState<number>(
    () => initialData?.totalEstimatedSavingsPerShiftUsd ?? 0
  );

  // Loading & Error States
  const [loading, setLoading] = useState<boolean>(() => !initialData);
  const [apiError, setApiError] = useState<{
    code?: string;
    message: string;
  } | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Quick-Add Menu Item Form State (unified with VISION_CATEGORIES)
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState<string>(
    VISION_CATEGORIES[0].label
  );
  const [itemCostUsd, setItemCostUsd] = useState("1.25");
  const [itemPriceUsd, setItemPriceUsd] = useState("4.50");
  const [itemWeightKg, setItemWeightKg] = useState("0.18");
  const [submittingItem, setSubmittingItem] = useState(false);

  // Log Shift Form State
  const [selectedMenuItemId, setSelectedMenuItemId] = useState(
    () => initialData?.menuItems[0]?.id ?? ""
  );
  const [shiftDate, setShiftDate] = useState<string>("");
  const [shiftType, setShiftType] = useState<ShiftType>("lunch");
  const [preppedQty, setPreppedQty] = useState("40");
  const [soldQty, setSoldQty] = useState("32");
  const [shiftNotes, setShiftNotes] = useState("");
  const [submittingShift, setSubmittingShift] = useState(false);

  useEffect(() => {
    setShiftDate(getLocalTodayIso());
  }, []);

  const fetchAllData = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setApiError(null);

    try {
      const [itemsRes, logsRes, forecastRes] = await Promise.all([
        fetch(`/api/menu-items?dataSource=${dataSource}`, {
          cache: "no-store",
        }),
        fetch(`/api/shift-logs?dataSource=${dataSource}`, {
          cache: "no-store",
        }),
        fetch(
          `/api/forecast?dataSource=${dataSource}&targetDayOfWeek=${targetDayOfWeek}`,
          { cache: "no-store" }
        ),
      ]);

      if (reqId !== requestSeqRef.current) {
        return;
      }

      const itemsJson = await itemsRes.json();
      if (reqId !== requestSeqRef.current) {
        return;
      }

      if (!itemsRes.ok || !itemsJson.ok) {
        setApiError({
          code: itemsJson.code,
          message:
            itemsJson.error ?? "Unable to load menu items from database.",
        });
        setMenuItems([]);
        setShiftLogs([]);
        setForecasts([]);
        return;
      }

      const [logsJson, forecastJson] = await Promise.all([
        logsRes.json(),
        forecastRes.json(),
      ]);

      if (reqId !== requestSeqRef.current) {
        return;
      }

      const loadedItems: MenuItemDto[] = itemsJson.items ?? [];
      setMenuItems(loadedItems);
      setShiftLogs(logsJson.ok ? (logsJson.shiftLogs ?? []) : []);
      setForecasts(forecastJson.ok ? (forecastJson.forecasts ?? []) : []);
      setTotalSavingsUsd(
        forecastJson.ok
          ? (forecastJson.totalEstimatedSavingsPerShiftUsd ?? 0)
          : 0
      );

      setSelectedMenuItemId((prev) => {
        if (prev && loadedItems.some((item) => item.id === prev)) {
          return prev;
        }
        return loadedItems[0]?.id ?? "";
      });
    } catch (err) {
      if (reqId !== requestSeqRef.current) {
        return;
      }
      setApiError({
        code: "NETWORK_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Network error while contacting API routes.",
      });
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [dataSource, targetDayOfWeek]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    void fetchAllData();
  }, [isHydrated, fetchAllData]);

  const selectedItem = useMemo(
    () => menuItems.find((i) => i.id === selectedMenuItemId) ?? null,
    [menuItems, selectedMenuItemId]
  );

  // Live deterministic surplus & loss preview
  const livePreview = useMemo(() => {
    if (!selectedItem) {
      return null;
    }
    const p = Number(preppedQty);
    const s = Number(soldQty);
    if (!Number.isInteger(p) || p <= 0) {
      return {
        error: "Prepped quantity must be a whole number greater than 0.",
      };
    }
    if (!Number.isInteger(s) || s < 0) {
      return { error: "Sold quantity must be 0 or greater." };
    }
    if (s > p) {
      return { error: "Sold quantity cannot exceed prepped quantity." };
    }

    const metrics = calculateShiftLossMetrics({
      preppedQty: p,
      soldQty: s,
      unitCostUsd: selectedItem.unitCostUsd,
      unitPriceUsd: selectedItem.unitPriceUsd,
      unitWeightKg: selectedItem.defaultUnitWeightKg,
    });
    return { metrics };
  }, [selectedItem, preppedQty, soldQty]);

  const handleCreateMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackBanner(null);
    setSubmittingItem(true);

    try {
      const res = await fetch("/api/menu-items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataSource,
          name: itemName,
          category: itemCategory,
          unitCostUsd: Number(itemCostUsd),
          unitPriceUsd: Number(itemPriceUsd),
          defaultUnitWeightKg: Number(itemWeightKg),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedbackBanner({
          type: "error",
          text: json.error ?? "Failed to add menu item.",
        });
        return;
      }

      setItemName("");
      setFeedbackBanner({
        type: "success",
        text: `Added "${json.item.name}" to ${dataSource} menu.`,
      });
      await fetchAllData();
      setSelectedMenuItemId(json.item.id);
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setSubmittingItem(false);
    }
  };

  const handleLogShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMenuItemId) {
      return;
    }
    setFeedbackBanner(null);
    setSubmittingShift(true);

    const matchingForecast = forecasts.find(
      (f) => f.menuItemId === selectedMenuItemId
    );

    try {
      const res = await fetch("/api/shift-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataSource,
          menuItemId: selectedMenuItemId,
          shiftDate,
          dayOfWeek: getDayOfWeekFromIso(shiftDate),
          shiftType,
          preppedQty: Number(preppedQty),
          soldQty: Number(soldQty),
          recommendedQtyAtStart: matchingForecast?.recommendedQty ?? null,
          notes: shiftNotes.trim() ? shiftNotes.trim() : null,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedbackBanner({
          type: "error",
          text: json.error ?? "Failed to log shift.",
        });
        return;
      }

      setShiftNotes("");
      setFeedbackBanner({
        type: "success",
        text: `Shift logged for ${json.shiftLog.menuItemName}: ${json.shiftLog.surplusQty} surplus units ($${json.shiftLog.lossMetrics.ingredientLossUsd.toFixed(2)} cost loss). Forecast updated.`,
      });
      await fetchAllData();
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setSubmittingShift(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Shift Prep &amp; Loss Tracker
            </h1>
            {dataSource === "sample_demo" && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Demo Mode
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Log shift prep vs. units sold in under 30 seconds and get
            deterministic EWMA next-shift targets to cut over-prep waste.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAllData()}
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
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
          )}
          <span>{feedbackBanner.text}</span>
        </div>
      )}

      {/* Database Configuration / Connection Banner */}
      {apiError && (
        <section
          role="alert"
          className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <DatabaseZap
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-stone-900">
                {apiError.code === "DB_NOT_CONFIGURED"
                  ? "Neon PostgreSQL Connection Required"
                  : "Database Connection Unavailable"}
              </h2>
              <p className="text-xs text-stone-500">{apiError.message}</p>
              <p className="text-xs text-stone-500">
                Zero fake data policy: copy{" "}
                <code className="rounded border border-stone-200 bg-stone-50 px-1 py-0.5 font-mono text-stone-700">
                  .env.example
                </code>{" "}
                to{" "}
                <code className="rounded border border-stone-200 bg-stone-50 px-1 py-0.5 font-mono text-stone-700">
                  .env
                </code>{" "}
                with your Neon pooled{" "}
                <code className="rounded border border-stone-200 bg-stone-50 px-1 py-0.5 font-mono text-stone-700">
                  DATABASE_URL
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

      {/* Next-Shift Forecast Cards */}
      <section aria-labelledby="forecast-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="forecast-heading"
                className="text-sm font-semibold text-stone-900"
              >
                Next-Shift Prep Forecast
              </h2>
              <p className="text-xs text-stone-500">
                Cold-Start → Early Baseline → Adaptive EWMA (α = 0.4)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {totalSavingsUsd > 0 && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 tabular-nums">
                Est. Savings: ${totalSavingsUsd.toFixed(2)} / shift
              </span>
            )}
            <label className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <span>Planning For</span>
              <select
                value={targetDayOfWeek}
                onChange={(e) => setTargetDayOfWeek(Number(e.target.value))}
                className="h-9 rounded-lg border border-stone-200 bg-stone-50 px-3 text-xs font-semibold text-stone-900 focus:border-emerald-700 focus:outline-none"
              >
                {DAY_OPTIONS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-48 animate-pulse rounded-xl border border-stone-200 bg-white p-5"
              >
                <div className="h-4 w-1/2 rounded bg-stone-200" />
                <div className="mt-4 h-12 rounded-lg bg-stone-100" />
                <div className="mt-5 h-3 w-3/4 rounded bg-stone-100" />
              </div>
            ))}
          </div>
        ) : forecasts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-semibold text-stone-900">
              No menu items in{" "}
              <span className="font-mono text-xs">{dataSource}</span> yet
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Add your top perishable menu item below (e.g., Beef Empanadas or
              Butter Croissants) to start tracking shift prep and forecasts.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {forecasts.map((forecast) => (
              <PrepRecommendationCard
                key={forecast.menuItemId}
                forecast={forecast}
              />
            ))}
          </div>
        )}
      </section>

      {/* Two-Column Action Forms: Quick-Add Item + Fast Log Shift */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Form 1: Quick-Add Menu Item */}
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2">
            <PlusCircle
              className="h-4 w-4 text-emerald-700"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-stone-900">
              1. Quick-Add Menu Item
            </h2>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Add high-waste items once; reuse every shift.
          </p>

          <form onSubmit={handleCreateMenuItem} className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="menu-item-name"
                className="block text-xs font-medium text-stone-700"
              >
                Item Name
              </label>
              <input
                id="menu-item-name"
                type="text"
                required
                maxLength={80}
                placeholder="e.g., Almond Croissant or Birria Taco"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="menu-item-category"
                className="block text-xs font-medium text-stone-700"
              >
                Category
              </label>
              <select
                id="menu-item-category"
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-700 focus:outline-none"
              >
                {VISION_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.label}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="menu-item-cost"
                  className="block text-xs font-medium text-stone-700"
                >
                  Unit Cost ($)
                </label>
                <input
                  id="menu-item-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  max="500"
                  required
                  value={itemCostUsd}
                  onChange={(e) => setItemCostUsd(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="menu-item-price"
                  className="block text-xs font-medium text-stone-700"
                >
                  Sale Price ($)
                </label>
                <input
                  id="menu-item-price"
                  type="number"
                  step="0.01"
                  min="0"
                  max="1000"
                  required
                  value={itemPriceUsd}
                  onChange={(e) => setItemPriceUsd(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="menu-item-weight"
                  className="block text-xs font-medium text-stone-700"
                >
                  Weight (kg)
                </label>
                <input
                  id="menu-item-weight"
                  type="number"
                  step="0.001"
                  min="0.001"
                  max="50"
                  required
                  value={itemWeightKg}
                  onChange={(e) => setItemWeightKg(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingItem || !itemName.trim()}
              className="mt-2 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed cursor-pointer"
            >
              {submittingItem ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Add Menu Item</span>
            </button>
          </form>
        </div>

        {/* Form 2: Fast Log Shift */}
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center gap-2">
            <ClipboardPlus
              className="h-4 w-4 text-emerald-700"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-stone-900">
              2. Log Completed Shift
            </h2>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Enter prepped vs. sold units at close. Surplus, CO₂ risk, and dollar
            loss update live.
          </p>

          <form onSubmit={handleLogShift} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="shift-item-select"
                  className="block text-xs font-medium text-stone-700"
                >
                  Menu Item
                </label>
                <select
                  id="shift-item-select"
                  required
                  disabled={menuItems.length === 0}
                  value={selectedMenuItemId}
                  onChange={(e) => setSelectedMenuItemId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-900 disabled:bg-stone-100 focus:border-emerald-700 focus:outline-none"
                >
                  {menuItems.length === 0 ? (
                    <option value="">Add a menu item first</option>
                  ) : (
                    menuItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} (${item.unitCostUsd.toFixed(2)} cost)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="shift-date-input"
                  className="block text-xs font-medium text-stone-700"
                >
                  Shift Date
                  {shiftDate
                    ? ` (${DAY_OPTIONS[getDayOfWeekFromIso(shiftDate)]?.label ?? "Day"})`
                    : ""}
                </label>
                <input
                  id="shift-date-input"
                  type="date"
                  required
                  value={shiftDate}
                  onChange={(e) => setShiftDate(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Shift Type Pill Buttons */}
            <div>
              <span className="block text-xs font-medium text-stone-700">
                Shift Window
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SHIFT_TYPE_OPTIONS.map((opt) => {
                  const active = shiftType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setShiftType(opt.value)}
                      className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="prepped-qty-input"
                  className="block text-xs font-medium text-stone-700"
                >
                  Prepped Qty (units)
                </label>
                <input
                  id="prepped-qty-input"
                  type="number"
                  step="1"
                  min="1"
                  max="10000"
                  required
                  value={preppedQty}
                  onChange={(e) => setPreppedQty(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-stone-200 px-3.5 py-2 text-base font-bold text-stone-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="sold-qty-input"
                  className="block text-xs font-medium text-stone-700"
                >
                  Sold Qty (units)
                </label>
                <input
                  id="sold-qty-input"
                  type="number"
                  step="1"
                  min="0"
                  max="10000"
                  required
                  value={soldQty}
                  onChange={(e) => setSoldQty(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-stone-200 px-3.5 py-2 text-base font-bold text-stone-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Live Surplus & Loss Preview */}
            {selectedItem && livePreview && (
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-3.5">
                {"error" in livePreview ? (
                  <p className="text-xs font-semibold text-rose-600">
                    {livePreview.error}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-stone-500">Surplus</p>
                      <p className="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                        {livePreview.metrics.surplusQty} units (
                        {Math.round(livePreview.metrics.wasteRate * 100)}%)
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-stone-500">Cost Loss</p>
                      <p className="mt-0.5 text-sm font-bold text-rose-600 tabular-nums">
                        ${livePreview.metrics.ingredientLossUsd.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-stone-500">Unsold Weight</p>
                      <p className="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                        {livePreview.metrics.surplusWeightKg} kg
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-stone-500">CO₂ Risk</p>
                      <p className="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                        {livePreview.metrics.co2RiskKg} kg
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="shift-notes-input"
                className="block text-xs font-medium text-stone-700"
              >
                Shift Note (Optional)
              </label>
              <input
                id="shift-notes-input"
                type="text"
                maxLength={300}
                placeholder="e.g., Rainy afternoon or street festival nearby"
                value={shiftNotes}
                onChange={(e) => setShiftNotes(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={
                submittingShift ||
                menuItems.length === 0 ||
                Boolean(livePreview && "error" in livePreview)
              }
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed cursor-pointer"
            >
              {submittingShift ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ClipboardPlus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Log Shift &amp; Recompute Forecast</span>
            </button>
          </form>
        </div>
      </section>

      {/* Recent Shift History */}
      <section aria-labelledby="history-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="history-heading"
            className="text-base font-semibold text-stone-900 tabular-nums"
          >
            {loading && shiftLogs.length === 0
              ? "Recent Logged Shifts"
              : `Recent Logged Shifts (${shiftLogs.length})`}
          </h2>
          <span className="font-mono text-xs text-stone-500">
            source: {dataSource}
          </span>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-xl border border-stone-200 bg-white" />
        ) : shiftLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-white p-6 text-center text-xs text-stone-500 shadow-xs">
            No shifts logged in{" "}
            <strong className="font-mono text-stone-700">{dataSource}</strong>{" "}
            mode yet. Log a shift above to populate your history.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Item</th>
                  <th className="px-4 py-2.5">Shift</th>
                  <th className="px-4 py-2.5 text-right">Prepped</th>
                  <th className="px-4 py-2.5 text-right">Sold</th>
                  <th className="px-4 py-2.5 text-right">Surplus</th>
                  <th className="px-4 py-2.5 text-right">Cost Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {shiftLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-stone-600 tabular-nums">
                      {log.shiftDate}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-stone-900">
                        {log.menuItemName}
                      </div>
                      {log.notes && (
                        <div className="text-xs text-stone-500">{log.notes}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs capitalize text-stone-500">
                      {log.shiftType.replace("_", " ")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-stone-900 tabular-nums">
                      {log.preppedQty}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-stone-900 tabular-nums">
                      {log.soldQty}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                          log.surplusQty === 0
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-stone-200 bg-stone-50 text-stone-700"
                        }`}
                      >
                        {log.surplusQty} (
                        {Math.round(log.lossMetrics.wasteRate * 100)}%)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-rose-600 tabular-nums">
                      ${log.lossMetrics.ingredientLossUsd.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
