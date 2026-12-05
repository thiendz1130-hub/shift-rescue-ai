"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { DataSource } from "@/db/schema";

interface DataSourceContextValue {
  dataSource: DataSource;
  isHydrated: boolean;
  targetDayOfWeek: number;
  setDataSource: (mode: DataSource) => void;
  toggleDataSource: () => void;
  setTargetDayOfWeek: (day: number) => void;
}

const STORAGE_KEY = "shiftrescue_data_source";
const DAY_STORAGE_KEY = "shiftrescue_target_day";

const DataSourceContext = createContext<DataSourceContextValue | undefined>(
  undefined
);

export function DataSourceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dataSource, setDataSourceState] = useState<DataSource>("sample_demo");
  // Deterministic SSR initial value; hydrated on client mount
  const [targetDayOfWeek, setTargetDayState] = useState<number>(1);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "pilot_test" || saved === "sample_demo") {
        setDataSourceState(saved);
      }

      const savedDay = window.sessionStorage.getItem(DAY_STORAGE_KEY);
      const parsedDay = savedDay !== null ? Number(savedDay) : Number.NaN;
      if (Number.isInteger(parsedDay) && parsedDay >= 0 && parsedDay <= 6) {
        setTargetDayState(parsedDay);
      } else {
        setTargetDayState((new Date().getDay() + 1) % 7);
      }
    } catch {
      setTargetDayState((new Date().getDay() + 1) % 7);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  const setDataSource = (mode: DataSource) => {
    setDataSourceState(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleDataSource = () => {
    setDataSource(dataSource === "pilot_test" ? "sample_demo" : "pilot_test");
  };

  const setTargetDayOfWeek = (day: number) => {
    if (!Number.isInteger(day) || day < 0 || day > 6) return;
    setTargetDayState(day);
    try {
      window.sessionStorage.setItem(DAY_STORAGE_KEY, String(day));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <DataSourceContext.Provider
      value={{
        dataSource,
        isHydrated,
        targetDayOfWeek,
        setDataSource,
        toggleDataSource,
        setTargetDayOfWeek,
      }}
    >
      {children}
    </DataSourceContext.Provider>
  );
}

export function useDataSource(): DataSourceContextValue {
  const ctx = useContext(DataSourceContext);
  if (!ctx) {
    throw new Error("useDataSource must be used within a DataSourceProvider");
  }
  return ctx;
}
