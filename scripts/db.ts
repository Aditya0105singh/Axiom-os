/**
 * Usage: tsx scripts/db.ts migrate | seed | setup | ensure
 * `ensure` (used by the Vercel build) applies migrations and seeds only when the database is empty,
 * so redeploys never wipe a running demo.
 * Targets DATABASE_URL (Neon/Postgres). Without it, targets PGlite at PGLITE_DIR if set.
 * Local dev needs neither: the dev server bootstraps an in-memory database on first request.
 */
import { count } from "drizzle-orm";
import { createDb, migrateDb, usingPglite } from "../src/server/db/client";
import * as schema from "../src/server/db/schema";
import { resetAndSeed } from "../src/server/seed/load";

async function main() {
  const cmd = process.argv[2] ?? "setup";
  if (cmd === "ensure" && usingPglite() && !process.env.PGLITE_DIR) {
    if (process.env.VERCEL) {
      console.error("db:ensure: no DATABASE_URL or POSTGRES_URL on Vercel. Connect Neon to the project, then redeploy.");
      process.exit(1);
    }
    console.log("db:ensure: no DATABASE_URL, skipping (the app uses its embedded database).");
    process.exit(0);
  }
  if (usingPglite() && !process.env.PGLITE_DIR) {
    console.log("No DATABASE_URL or PGLITE_DIR set. Local dev needs no setup: `npm run dev` seeds an in-memory database.");
    process.exit(0);
  }
  const db = createDb();
  if (cmd === "ensure") {
    await migrateDb(db);
    const [{ n }] = await db.select({ n: count() }).from(schema.users);
    if (Number(n) === 0) {
      const r = await resetAndSeed(db);
      console.log(`✓ migrations applied; empty database seeded in ${r.ms}ms`);
    } else console.log("✓ migrations applied; existing data kept");
    process.exit(0);
  }
  if (cmd === "migrate" || cmd === "setup") {
    await migrateDb(db);
    console.log("✓ migrations applied", usingPglite() ? "(pglite)" : "(postgres)");
  }
  if (cmd === "seed" || cmd === "setup") {
    const r = await resetAndSeed(db);
    console.log(`✓ seeded in ${r.ms}ms`, r.counts);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
