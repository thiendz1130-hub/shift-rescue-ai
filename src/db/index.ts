import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

/**
 * Returns a Drizzle client backed by Neon's pooled HTTP driver.
 * Reads DATABASE_URL lazily so unit tests and Next.js static builds
 * do not fail when no live database connection is configured.
 */
export function getDb(): NeonHttpDatabase<typeof schema> {
  if (cachedDb) {
    return cachedDb;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Configure your Neon pooled connection string in .env."
    );
  }

  const sqlClient = neon(connectionString);
  cachedDb = drizzle(sqlClient, { schema });
  return cachedDb;
}

export * from "./schema";
