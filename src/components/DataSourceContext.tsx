"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { DataSource } from "@/db/schema";

interface DataSourceContextValue {
  dataSource: DataSource;
  isHydrated: boolean;
  setDataSource: (mode: DataSource) => void;
  toggleDataSource: () => void;
}

const STORAGE_KEY = "shiftrescue_data_source";

const DataSourceContext = createContext<DataSourceContextValue | undefined>(
  undefined
);

export function DataSourceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dataSource, setDataSourceState] = useState<DataSource>("pilot_test");
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "pilot_test" || saved === "sample_demo") {
        setDataSourceState(saved);
      }
    } catch {
      // Ignore storage errors in restricted browser contexts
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

  return (
    <DataSourceContext.Provider
      value={{ dataSource, isHydrated, setDataSource, toggleDataSource }}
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
