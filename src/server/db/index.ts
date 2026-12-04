import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { bootstrapDb, closeDb, createDb, createIsolatedDb, createSandboxDb, dropSandboxSchema, migrateIsolated, usingPglite } from "./client";
import { currentSandboxId } from "./sandbox-id";

export type DB = PostgresJsDatabase<typeof schema>;

type SandboxHandle = { db?: DB; ready: Promise<void>; lastUsed: number; seenWritten: number; /** when its data was last seeded */ lastReset: number };
const g = globalThis as unknown as { __axiomDb?: DB; __axiomReady?: Promise<void>; __axiomSandboxes?: Map<string, SandboxHandle> };
const isolated = new AsyncLocalStorage<DB>();
const sandboxes = (g.__axiomSandboxes ??= new Map());

const shared = (): DB => (g.__axiomDb ??= createDb());

export class SandboxNotReadyError extends Error {
  constructor(id: string) {
    super(`Sandbox ${id} is not ready yet; await dbReady() before querying.`);
  }
}

function real(): DB {
  const iso = isolated.getStore();
  if (iso) return iso;
  const id = currentSandboxId();
  if (!id) return shared();
  const h = sandboxes.get(id);
  // Never fall back to the shared database for a sandboxed request: that would leak one visitor's writes to all.
  if (!h?.db) throw new SandboxNotReadyError(id);
  h.lastUsed = Date.now();
  return h.db;
}

const proxyOf = (pick: () => DB): DB =>
  new Proxy({} as DB, {
    get(_t, prop) {
      const target = pick() as unknown as Record<PropertyKey, unknown>;
      const v = target[prop];
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });

/**
 * Lazily connected database handle. Nothing connects at import time, so build workers that only import modules
 * never open the database. It resolves, per call, to: a throwaway database inside `withIsolatedDb`; else the
 * visitor's own sandbox (from the signed sandbox cookie); else the shared database.
 */
export const db: DB = proxyOf(real);
/** Always the shared database: users, sandboxes, benchmark evidence, rate limits. */
export const sharedDb: DB = proxyOf(shared);

/**
 * Resolves once the database for this code path is usable: the shared one migrated (and, for embedded PGlite,
 * seeded), and the visitor's sandbox created and seeded on first use. Idempotent; cheap after the first call.
 */
export async function dbReady(): Promise<void> {
  if (isolated.getStore()) return;
  await (g.__axiomReady ??= bootstrapDb(shared()).catch((e) => {
    g.__axiomReady = undefined;
    throw e;
  }));
  const id = currentSandboxId();
  if (id) await ensureSandbox(id);
}

const SANDBOX_MAX = Number(process.env.SANDBOX_MAX) || (usingPglite() ? 8 : 200);

async function evictIfNeeded() {
  if (sandboxes.size <= SANDBOX_MAX) return;
  const idle = [...sandboxes.entries()].filter(([, h]) => h.db).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  for (const [id, h] of idle.slice(0, sandboxes.size - SANDBOX_MAX)) {
    sandboxes.delete(id);
    await closeDb(h.db!);
  }
}

/** Creates (or reconnects to) a visitor sandbox. Concurrent callers share one creation. */
export function ensureSandbox(id: string): Promise<void> {
  const existing = sandboxes.get(id);
  if (existing) {
    if (existing.db && isStale(existing.lastReset, existing.lastUsed)) {
      const db = existing.db;
      existing.lastReset = Date.now();
      // This server's view of "idle" may be out of date (the visitor may be active on another instance), so the
      // shared record decides: refresh only if it, too, says the data is old and the visitor has been away.
      existing.ready = existing.ready.then(async () => {
        const [row] = await sharedDb.select().from(schema.sandboxes).where(eq(schema.sandboxes.id, id));
        if (row && !isStale(row.lastResetAt.getTime(), row.lastSeenAt.getTime())) {
          existing.lastReset = row.lastResetAt.getTime();
          return;
        }
        await refreshSandbox(id, db);
      });
    }
    existing.lastUsed = Date.now();
    if (existing.db && Date.now() - existing.seenWritten > 60_000) {
      existing.seenWritten = Date.now();
      void sharedDb.update(schema.sandboxes).set({ lastSeenAt: new Date() }).where(eq(schema.sandboxes.id, id)).catch(() => {});
    }
    return existing.ready;
  }
  const h: SandboxHandle = { ready: Promise.resolve(), lastUsed: Date.now(), seenWritten: Date.now(), lastReset: Date.now() };
  h.ready = (async () => {
    const now = new Date();
    const [row] = await sharedDb.select().from(schema.sandboxes).where(eq(schema.sandboxes.id, id));
    const { db: sdb, seeded } = await createSandboxDb(shared(), id);
    // On Postgres a known sandbox keeps its data across server instances; PGlite sandboxes live in memory only
    // (cloned from an already-seeded template).
    // A returning visitor whose data has drifted out of "the last 24 hours" gets a fresh scenario (see isStale).
    const needsSeed = usingPglite() || !row || isStale(row.lastResetAt.getTime(), row.lastSeenAt.getTime());
    if (needsSeed && !seeded) {
      const { resetAndSeed } = await import("../seed/load");
      await resetAndSeed(sdb, now);
    }
    await sharedDb
      .insert(schema.sandboxes)
      .values({ id, createdAt: now, lastResetAt: now, lastSeenAt: now })
      .onConflictDoUpdate({ target: schema.sandboxes.id, set: needsSeed ? { lastResetAt: now, lastSeenAt: now } : { lastSeenAt: now } });
    h.lastReset = needsSeed || !row ? now.getTime() : row.lastResetAt.getTime();
    h.db = sdb;
    await evictIfNeeded();
  })().catch((e) => {
    sandboxes.delete(id);
    throw e;
  });
  sandboxes.set(id, h);
  return h.ready;
}

/**
 * Sandbox data is anchored to the moment it was seeded and does not move with the clock, so after a few hours the
 * "last 24 hours" incident and the day's figures drift out of their windows. A sandbox is re-seeded when its data is
 * older than STALE_MS, but only once its visitor has been away for IDLE_MS, so nobody loses work mid-session.
 */
const STALE_MS = 6 * 3_600_000;
const IDLE_MS = 20 * 60_000;
export function isStale(lastReset: number, lastUsed: number, now = Date.now()) {
  return now - lastReset > STALE_MS && now - lastUsed > IDLE_MS;
}

async function refreshSandbox(id: string, db: NonNullable<SandboxHandle["db"]>) {
  const { resetAndSeed } = await import("../seed/load");
  const now = new Date();
  await resetAndSeed(db, now);
  await sharedDb.update(schema.sandboxes).set({ lastResetAt: now, lastSeenAt: now }).where(eq(schema.sandboxes.id, id));
}

/** Restores one sandbox's data, timestamps re-anchored to now. Other visitors are untouched. */
export async function resetSandbox(id: string) {
  await ensureSandbox(id);
  const { resetAndSeed } = await import("../seed/load");
  const h = sandboxes.get(id)!;
  const r = await resetAndSeed(h.db!);
  h.lastReset = Date.now();
  await sharedDb.update(schema.sandboxes).set({ lastResetAt: new Date(), lastSeenAt: new Date() }).where(eq(schema.sandboxes.id, id));
  return r;
}

/** Deletes sandboxes nobody has used for `idleMs` (default 24 h). Returns the ids removed. */
export async function dropIdleSandboxes(idleMs = 24 * 3_600_000) {
  const { lt } = await import("drizzle-orm");
  const old = await sharedDb.select({ id: schema.sandboxes.id }).from(schema.sandboxes).where(lt(schema.sandboxes.lastSeenAt, new Date(Date.now() - idleMs)));
  for (const { id } of old) {
    const h = sandboxes.get(id);
    sandboxes.delete(id);
    if (h?.db) await closeDb(h.db);
    await dropSandboxSchema(shared(), id);
    await sharedDb.delete(schema.sandboxes).where(eq(schema.sandboxes.id, id));
  }
  return old.map((o) => o.id);
}

/** Removes one sandbox now (a finished guided demo). Its data is discarded; nobody else's is touched. */
export async function dropSandbox(id: string) {
  const h = sandboxes.get(id);
  sandboxes.delete(id);
  if (h?.db) await closeDb(h.db);
  await dropSandboxSchema(shared(), id);
  await sharedDb.delete(schema.sandboxes).where(eq(schema.sandboxes.id, id));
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
