import "server-only";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { bootstrapDb, createDb } from "./client";

export type DB = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __axiomDb?: DB; __axiomReady?: Promise<void> };

function real(): DB {
  return (g.__axiomDb ??= createDb());
}

/**
 * Lazily connected, process-wide database handle. Nothing connects at import time,
 * so build workers that only import modules never open the database.
 */
export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    const target = real() as unknown as Record<PropertyKey, unknown>;
    const v = target[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
  },
});

/** Resolves once the database is migrated and (for embedded PGlite) seeded. Idempotent. */
export function dbReady(): Promise<void> {
  return (g.__axiomReady ??= bootstrapDb(real()).catch((e) => {
    g.__axiomReady = undefined;
    throw e;
  }));
}

export { schema };
