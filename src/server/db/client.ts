import path from "node:path";
import fs from "node:fs";
import { count } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

/**
 * DATABASE_URL set   → Postgres (Neon in production) via postgres-js. Migrate with `npm run db:setup`.
 * DATABASE_URL unset → embedded PGlite. In memory by default (self-bootstrapping, nothing to corrupt);
 *                      set PGLITE_DIR to persist it on disk instead.
 * Both expose the same Drizzle Postgres API; we type them as one.
 */
export function createDb(): PostgresJsDatabase<typeof schema> {
  const url = process.env.DATABASE_URL;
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
  return !process.env.DATABASE_URL;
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
