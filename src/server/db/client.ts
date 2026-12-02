import path from "node:path";
import fs from "node:fs";
import { count } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

/**
 * Pooled connection string. The Vercel Neon integration names it DATABASE_URL or, depending on the prefix chosen
 * when connecting, POSTGRES_URL; accept either so a renamed variable can't silently fall back to PGlite.
 */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

/** Direct (unpooled) connection string, needed for per-sandbox search_path. Falls back to the pooled one. */
export function directDatabaseUrl(): string | undefined {
  const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING;
  if (direct) return direct;
  // Neon names the pooled host "<endpoint>-pooler.<region>…"; the same host without "-pooler" is the direct endpoint.
  return databaseUrl()?.replace(/(@[^/@]*?)-pooler\./, "$1.");
}

/**
 * DATABASE_URL set   → Postgres (Neon in production) via postgres-js. Migrate with `npm run db:setup`.
 * DATABASE_URL unset → embedded PGlite. In memory by default (self-bootstrapping, nothing to corrupt);
 *                      set PGLITE_DIR to persist it on disk instead.
 * Both expose the same Drizzle Postgres API; we type them as one.
 */
export function createDb(): PostgresJsDatabase<typeof schema> {
  const url = databaseUrl();
  // On Vercel an in-memory database would be per-instance and wiped on every cold start: fail loudly instead.
  if (!url && process.env.VERCEL) throw new Error("No database configured. Connect Neon to this Vercel project (it sets DATABASE_URL or POSTGRES_URL) and redeploy.");
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pg = require("postgres");
    const postgres = pg.default ?? pg; // CJS/ESM interop differs between tsx scripts and the Next bundle
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/postgres-js");
    // prepare:false for Neon's PgBouncer pooler. DB_POOL_MAX tunes connections per server instance.
    const client = postgres(url, { prepare: false, max: Number(process.env.DB_POOL_MAX) || 5 });
    return drizzle(client, { schema });
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite");
  const dir = process.env.PGLITE_DIR;
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const client = dir ? new PGlite(path.resolve(dir)) : new PGlite();
  return drizzle(client, { schema }) as unknown as PostgresJsDatabase<typeof schema>;
}

export function usingPglite() {
  return !databaseUrl();
}

export async function migrateDb(db: PostgresJsDatabase<typeof schema>) {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (usingPglite()) {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, { migrationsFolder });
  } else {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db, { migrationsFolder });
  }
}

/** For embedded PGlite: apply migrations and seed when empty. Postgres is prepared by `npm run db:setup`. */
export async function bootstrapDb(db: PostgresJsDatabase<typeof schema>) {
  if (!usingPglite()) return;
  await migrateDb(db);
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  if (Number(n) === 0) {
    const { resetAndSeed } = await import("../seed/load");
    const r = await resetAndSeed(db);
    console.log(`[axiom] embedded database seeded in ${r.ms}ms`);
  }
}

/** A throwaway in-memory Postgres (PGlite), regardless of DATABASE_URL. Used for benchmarks and challenges. */
export function createIsolatedDb(): PostgresJsDatabase<typeof schema> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite");
  return drizzle(new PGlite(), { schema }) as unknown as PostgresJsDatabase<typeof schema>;
}

export async function migrateIsolated(db: PostgresJsDatabase<typeof schema>) {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await migrate(db as any, { migrationsFolder: path.join(process.cwd(), "drizzle") });
}

/** Tables that never belong to a sandbox copy on Postgres (drizzle's own bookkeeping lives in another schema). */
const SHARED_ONLY = new Set(["sandboxes"]);

/**
 * A visitor sandbox: a private, empty-schema copy of every table, ready for `resetAndSeed`.
 * - PGlite (dev): its own in-memory database, migrated.
 * - Postgres (Neon): a schema named after the sandbox; the connection's search_path points only at it,
 *   and we refuse to use it unless the server confirms that (a pooler that ignored it would leak writes).
 */
type Pg = { clone(): Promise<unknown>; close(): Promise<void> };
const tg = globalThis as unknown as { __axiomTemplate?: { pg: Pg; at: number; ready: Promise<void> } };
/** A template is re-seeded after this long, so cloned sandboxes always have "the last 24 hours" anchored near now. */
const TEMPLATE_TTL_MS = 15 * 60_000;

/** Dev only: a migrated, seeded PGlite that new sandboxes are cloned from (much faster than seeding each one). */
async function pgliteTemplate(): Promise<Pg> {
  const cur = tg.__axiomTemplate;
  if (cur && Date.now() - cur.at < TEMPLATE_TTL_MS) {
    await cur.ready;
    return cur.pg;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite");
  const pg = new PGlite() as Pg;
  const db = drizzle(pg, { schema }) as PostgresJsDatabase<typeof schema>;
  const next = {
    pg,
    at: Date.now(),
    ready: (async () => {
      await migrateIsolated(db);
      const { resetAndSeed } = await import("../seed/load");
      await resetAndSeed(db);
    })(),
  };
  tg.__axiomTemplate = next;
  await next.ready.catch((e) => {
    if (tg.__axiomTemplate === next) tg.__axiomTemplate = undefined;
    throw e;
  });
  if (cur) void cur.ready.then(() => cur.pg.close()).catch(() => {});
  return pg;
}

export async function createSandboxDb(shared: PostgresJsDatabase<typeof schema>, id: string): Promise<{ db: PostgresJsDatabase<typeof schema>; seeded: boolean }> {
  if (!/^sbx_[a-f0-9]{16}$/.test(id)) throw new Error("Invalid sandbox id");
  if (usingPglite()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/pglite");
    const copy = await (await pgliteTemplate()).clone();
    return { db: drizzle(copy, { schema }) as PostgresJsDatabase<typeof schema>, seeded: true };
  }
  const { sql } = await import("drizzle-orm");
  const tables = (await shared.execute<{ t: string }>(sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)) as unknown as { t: string }[];
  await shared.execute(sql.raw(`create schema if not exists "${id}"`));
  for (const { t } of tables) {
    if (SHARED_ONLY.has(t)) continue;
    await shared.execute(sql.raw(`create table if not exists "${id}"."${t}" (like public."${t}" including all)`));
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pg = require("postgres");
  const postgres = pg.default ?? pg;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/postgres-js");
  // search_path is a startup parameter, so use the direct (unpooled) endpoint when one is configured.
  const url = directDatabaseUrl()!;
  // Neon's proxy forwards only standard startup parameters, so search_path also travels inside `options`
  // ("-c search_path=…"), which Postgres applies at session start. The check below still refuses anything else.
  const client = postgres(url, { prepare: false, max: 2, idle_timeout: 30, connection: { search_path: id, options: `-c search_path=${id}` } });
  const db = drizzle(client, { schema }) as PostgresJsDatabase<typeof schema>;
  const [row] = (await db.execute<{ s: string }>(sql`select current_schema() as s`)) as unknown as { s: string }[];
  if (row?.s !== id) {
    await client.end({ timeout: 1 }).catch(() => {});
    const host = url.match(/@([^/:?]+)/)?.[1] ?? "unknown host";
    throw new Error(
      `Sandbox connection resolved to schema "${row?.s}", not "${id}" (host ${host}${/-pooler\./.test(host) ? ", pooled" : ""}). ` +
        `Set DATABASE_URL_UNPOOLED or POSTGRES_URL_NON_POOLING to a direct connection string.`,
    );
  }
  return { db, seeded: false };
}

export async function dropSandboxSchema(shared: PostgresJsDatabase<typeof schema>, id: string) {
  if (usingPglite() || !/^sbx_[a-f0-9]{16}$/.test(id)) return;
  const { sql } = await import("drizzle-orm");
  await shared.execute(sql.raw(`drop schema if exists "${id}" cascade`));
}

export async function closeDb(db: PostgresJsDatabase<typeof schema>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (db as any).$client;
  await (c?.close?.() ?? c?.end?.({ timeout: 1 }))?.catch?.(() => {});
}
