"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Camera,
  ClipboardList,
  Database,
  FlaskConical,
  UtensilsCrossed,
} from "lucide-react";
import { useDataSource } from "./DataSourceContext";

interface NavItem {
  href: string;
  matchPaths: readonly string[];
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  badge: string | null;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    matchPaths: ["/", "/prep"],
    label: "Shift Prep",
    shortLabel: "Shift Prep",
    icon: ClipboardList,
    badge: null,
  },
  {
    href: "/scan",
    matchPaths: ["/scan"],
    label: "Vision Rescue",
    shortLabel: "Vision Scan",
    icon: Camera,
    badge: null,
  },
  {
    href: "/impact",
    matchPaths: ["/impact"],
    label: "Impact Dashboard",
    shortLabel: "Impact",
    icon: BarChart3,
    badge: null,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { dataSource, setDataSource } = useDataSource();

  const isPilot = dataSource === "pilot_test";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand */}
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  ShiftRescue AI
                </span>
                <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 sm:inline-block">
                  FoodFlow
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Closed-Loop Micro-Vendor Prep &amp; Waste Prevention
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.matchPaths.includes(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    isActive
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        isActive
                          ? "bg-slate-700 text-slate-200"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Global Data Mode Segmented Toggle */}
          <div
            role="group"
            aria-label="Data Source Mode"
            className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setDataSource("pilot_test")}
              className={`flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                isPilot
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-slate-700 hover:text-slate-900"
              }`}
              aria-pressed={isPilot}
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Real Data</span>
              <span className="hidden font-mono text-[10px] opacity-85 sm:inline">
                (pilot_test)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDataSource("sample_demo")}
              className={`flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                !isPilot
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-700 hover:text-slate-900"
              }`}
              aria-pressed={!isPilot}
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Judge Demo</span>
              <span className="hidden font-mono text-[10px] opacity-85 sm:inline">
                (sample_demo)
              </span>
            </button>
          </div>
        </div>

        {/* Mode Status Strip */}
        <div
          className={`border-t px-4 py-1.5 text-xs font-medium ${
            isPilot
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-300 bg-amber-100 text-amber-950"
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
            <span>
              {isPilot ? (
                <>
                  <strong>
                    Active Mode: Real Pilot Data (
                    <code className="font-mono">pilot_test</code>)
                  </strong>{" "}
                  — All logged items and shifts are isolated for field pilot
                  measurement.
                </>
              ) : (
                <>
                  <strong>
                    Active Mode: Judge Sample Data (
                    <code className="font-mono">sample_demo</code>)
                  </strong>{" "}
                  — Strictly segregated from{" "}
                  <code className="font-mono">pilot_test</code> field telemetry.
                </>
              )}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:pb-10">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchPaths.includes(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-bold transition ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <div className="relative flex items-center">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.badge && (
                    <span
                      className={`ml-1 rounded px-1 py-0.2 text-[9px] font-extrabold ${
                        isActive
                          ? "bg-slate-700 text-slate-200"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
