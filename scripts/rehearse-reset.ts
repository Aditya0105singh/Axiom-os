/**
 * Production rehearsal against DATABASE_URL: checks that a reset is transactional (readers keep seeing data)
 * and that benchmark evidence survives it. Usage: DATABASE_URL=... tsx scripts/rehearse-reset.ts
 */
import { count, sql } from "drizzle-orm";
import { createDb } from "../src/server/db/client";
import * as schema from "../src/server/db/schema";
import { resetAndSeed } from "../src/server/seed/load";

async function main() {
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) throw new Error("Set DATABASE_URL");
  const db = createDb();
  const reader = createDb();
  await db.execute(sql`insert into demo_settings (key, value) values ('benchmark_latest', '{"rehearsal":true}'::jsonb) on conflict (key) do nothing`);
  let minOrders = Infinity;
  let reads = 0;
  let done = false;
  const reset = resetAndSeed(db).finally(() => (done = true));
  while (!done) {
    const [{ n }] = await reader.select({ n: count() }).from(schema.orders);
    minOrders = Math.min(minOrders, Number(n));
    reads++;
  }
  const r = await reset;
  const keys = (await db.select({ key: schema.demoSettings.key }).from(schema.demoSettings)).map((k) => k.key).sort();
  console.log(JSON.stringify({ resetMs: r.ms, concurrentReads: reads, minOrdersSeenDuringReset: minOrders, settings: keys }));
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
