import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    return false;
  }
  if (url.includes("ep-example")) {
    return false;
  }
  return true;
}

export function jsonDbNotConfigured() {
  return NextResponse.json(
    {
      ok: false,
      code: "DB_NOT_CONFIGURED",
      error:
        "Neon PostgreSQL DATABASE_URL is not configured yet. Set a valid pooled Neon connection string in .env to persist and load records.",
    },
    { status: 503 }
  );
}

export function handleApiError(error: unknown) {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const fieldPath = firstIssue?.path?.join(".") || "input";
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        error: `${fieldPath}: ${firstIssue?.message ?? "Invalid request payload"}`,
        issues: error.issues,
      },
      { status: 400 }
    );
  }

  const message =
    error instanceof Error
      ? error.message
      : "Unexpected database or server error";

  const isMissingDbEnv = message.includes("DATABASE_URL is not set");
  return NextResponse.json(
    {
      ok: false,
      code: isMissingDbEnv ? "DB_NOT_CONFIGURED" : "DB_UNAVAILABLE",
      error: isMissingDbEnv
        ? "Neon PostgreSQL DATABASE_URL is not configured."
        : `Database request failed: ${message}`,
    },
    { status: 503 }
  );
}
