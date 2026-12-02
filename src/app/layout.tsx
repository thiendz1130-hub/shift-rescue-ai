import type { Metadata } from "next";
import "./globals.css";
import { DataSourceProvider } from "@/components/DataSourceContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "ShiftRescue AI (FoodFlow) — Micro-Vendor Food Waste Prevention",
  description:
    "Closed-loop shift prep forecasting, vision surplus rescue, and impact telemetry for street food trucks and small bakeries.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <DataSourceProvider>
          <AppShell>{children}</AppShell>
        </DataSourceProvider>
      </body>
    </html>
  );
}
