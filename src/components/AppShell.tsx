"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Camera,
  ClipboardList,
  Code2,
  Cpu,
  UtensilsCrossed,
} from "lucide-react";
import { useDataSource } from "./DataSourceContext";

interface NavItem {
  href: string;
  matchPaths: readonly string[];
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    matchPaths: ["/", "/prep"],
    label: "Shift Prep",
    shortLabel: "Shift Prep",
    icon: ClipboardList,
  },
  {
    href: "/scan",
    matchPaths: ["/scan", "/vision"],
    label: "Vision Rescue",
    shortLabel: "Vision Scan",
    icon: Camera,
  },
  {
    href: "/impact",
    matchPaths: ["/impact"],
    label: "Impact Dashboard",
    shortLabel: "Impact",
    icon: BarChart3,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { dataSource, setDataSource } = useDataSource();

  const isPilot = dataSource === "pilot_test";

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col">
      {/* Single-Row Sticky Header + Architecture & Mode Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          {/* Left: Brand Logo */}
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-xs">
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <span className="text-sm font-bold tracking-tight text-stone-900 sm:text-base">
                ShiftRescue AI
              </span>
              <p className="hidden text-xs text-stone-500 sm:block">
                Closed-Loop Waste Prevention
              </p>
            </div>
          </Link>

          {/* Center: Desktop Navigation Tabs */}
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
                  className={`flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-stone-900 text-white shadow-xs"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Compact Segmented Data Mode Toggle with Status Dot */}
          <div
            role="group"
            aria-label="Data Source Mode"
            className="flex items-center rounded-lg border border-stone-200 bg-stone-100/80 p-0.5"
          >
            <button
              type="button"
              onClick={() => setDataSource("pilot_test")}
              className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition cursor-pointer ${
                isPilot
                  ? "border border-stone-200 bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
              aria-pressed={isPilot}
              title="Isolated Real Pilot Data (pilot_test)"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isPilot ? "bg-emerald-600" : "bg-stone-300"
                }`}
                aria-hidden="true"
              />
              <span>Real Data</span>
            </button>

            <button
              type="button"
              onClick={() => setDataSource("sample_demo")}
              className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition cursor-pointer ${
                !isPilot
                  ? "border border-amber-200 bg-amber-50 text-amber-800 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
              aria-pressed={!isPilot}
              title="Isolated Judge Sample Data (sample_demo)"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  !isPilot ? "bg-amber-500" : "bg-stone-300"
                }`}
                aria-hidden="true"
              />
              <span>Judge Demo</span>
            </button>
          </div>
        </div>

        {/* Compact Architecture Badge + 1-Click Mode Switcher Sub-Bar */}
        <div className="border-t border-stone-100 bg-stone-50/90">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-stone-600">
              <Cpu className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>
                Closed-Loop: Adaptive EWMA + On-Device CLIP Vision AI ($0 API) +
                QR Rescue
              </span>
            </span>

            {!isPilot ? (
              <div className="flex flex-wrap items-center gap-2 text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                  Viewing 14-day / 28-shift sample data
                </span>
                <button
                  type="button"
                  onClick={() => setDataSource("pilot_test")}
                  className="font-semibold text-emerald-700 underline-offset-2 hover:underline cursor-pointer"
                >
                  Switch to Real Data
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                    aria-hidden="true"
                  />
                  Real Pilot Data (isolated from demo)
                </span>
                <button
                  type="button"
                  onClick={() => setDataSource("sample_demo")}
                  className="font-semibold text-amber-800 underline-offset-2 hover:underline cursor-pointer"
                >
                  View Judge Demo
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-8 md:py-8">
        {children}
      </main>

      {/* Compact Judge Footer with GitHub Source Link */}
      <footer className="border-t border-stone-200 bg-white pb-20 md:pb-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-stone-500">
          <span>
            ShiftRescue AI · Strict $0 Free-Tier Stack (Next.js + Neon Postgres +
            On-Device CLIP)
          </span>
          <a
            href="https://github.com/thiendz1130-hub/shift-rescue-ai"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-stone-700 transition hover:text-emerald-700"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Source on GitHub</span>
          </a>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchPaths.includes(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-semibold transition ${
                  isActive
                    ? "text-emerald-700"
                    : "text-stone-500 hover:text-stone-900"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
