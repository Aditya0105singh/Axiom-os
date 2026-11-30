/**
 * Usage: tsx scripts/db.ts migrate | seed | setup
 * Targets DATABASE_URL (Neon/Postgres). Without it, targets PGlite at PGLITE_DIR if set.
 * Local dev needs neither: the dev server bootstraps an in-memory database on first request.
 */
import { createDb, migrateDb, usingPglite } from "../src/server/db/client";
import { resetAndSeed } from "../src/server/seed/load";

async function main() {
  const cmd = process.argv[2] ?? "setup";
  if (usingPglite() && !process.env.PGLITE_DIR) {
    console.log("No DATABASE_URL or PGLITE_DIR set. Local dev needs no setup: `npm run dev` seeds an in-memory database.");
    process.exit(0);
  }
  const db = createDb();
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
