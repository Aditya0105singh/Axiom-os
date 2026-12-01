import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { bootstrapDb, createDb, createIsolatedDb, migrateIsolated } from "./client";

export type DB = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __axiomDb?: DB; __axiomReady?: Promise<void> };
const isolated = new AsyncLocalStorage<DB>();

function real(): DB {
  return isolated.getStore() ?? (g.__axiomDb ??= createDb());
}

/**
 * Lazily connected, process-wide database handle. Nothing connects at import time,
 * so build workers that only import modules never open the database. Inside `withIsolatedDb`
 * the same handle transparently points at a throwaway sandbox database.
 */
export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    const target = real() as unknown as Record<PropertyKey, unknown>;
    const v = target[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
  },
});

/** Resolves once the shared database is migrated and (for embedded PGlite) seeded. Idempotent. */
export function dbReady(): Promise<void> {
  if (isolated.getStore()) return Promise.resolve();
  return (g.__axiomReady ??= bootstrapDb(real()).catch((e) => {
    g.__axiomReady = undefined;
    throw e;
  }));
}

/**
 * Runs `fn` against a fresh, in-memory sandbox database (migrated, then prepared by `prepare`).
 * Every engine call inside `fn` uses it; the shared demo database is never touched.
 */
export async function withIsolatedDb<T>(prepare: (db: DB) => Promise<unknown>, fn: () => Promise<T>): Promise<T> {
  await dbReady(); // make sure the shared DB isn't lazily bootstrapped from inside the sandbox context
  const sandbox = createIsolatedDb();
  await migrateIsolated(sandbox);
  await prepare(sandbox);
  try {
    return await isolated.run(sandbox, fn);
  } finally {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (sandbox as any).$client?.close?.().catch(() => {});
  }
}

export { schema };
