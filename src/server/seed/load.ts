import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as S from "../db/schema";
import { generateDataset } from "./generate";
import { SCENARIO } from "./scenario";

type DB = PostgresJsDatabase<typeof S>;

const ALL_TABLES = [
  "demo_settings",
  "gateway_attempts",
  "idempotency_keys",
  "audit_events",
  "approvals",
  "workflow_steps",
  "workflow_runs",
  "workflow_plans",
  "intent_requests",
  "reports",
  "restock_drafts",
  "tasks",
  "payments",
  "order_items",
  "orders",
  "inventory",
  "products",
  "customers",
  "users",
];

async function insertChunked<T extends object>(db: DB, table: Parameters<DB["insert"]>[0], rows: T[], size = 500) {
  for (let i = 0; i < rows.length; i += size) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.insert(table).values(rows.slice(i, i + size) as any);
  }
}

/** Wipes every table and reloads the deterministic dataset anchored to `now`. */
export type SeedSize = { customers: number; products: number; orders: number; days: number };
/** Smaller dataset for sandbox benchmarks: same generator and story, fewer rows, faster to seed. */
export const BENCH_SIZE: SeedSize = { customers: 400, products: 240, orders: 1500, days: 150 };

export async function resetAndSeed(db: DB, now = new Date(), size?: SeedSize) {
  const started = Date.now();
  const d = generateDataset(now, size);
  // One transaction: concurrent readers keep seeing the old data until the new set commits.
  // Benchmark evidence (results table + latest summary) describes the code, not the data, so it survives resets.
  await db.transaction(async (tx) => {
    const kept = await tx.select().from(S.demoSettings).where(sql`${S.demoSettings.key} like 'benchmark_%'`);
    await tx.execute(sql.raw(`TRUNCATE ${ALL_TABLES.map((t) => `"${t}"`).join(", ")} CASCADE`));
    const t = tx as unknown as DB;
    await insertChunked(t, S.users, d.users);
    await insertChunked(t, S.customers, d.customers);
    await insertChunked(t, S.products, d.products);
    await insertChunked(t, S.inventory, d.inventory);
    await insertChunked(t, S.orders, d.orders);
    await insertChunked(t, S.orderItems, d.orderItems);
    await insertChunked(t, S.payments, d.payments);
    await tx.insert(S.demoSettings).values([
      { key: "seeded_at", value: now.toISOString() },
      { key: "scenario_version", value: SCENARIO.version },
      { key: "gateway_fault", value: { mode: "off" } },
      // A benchmark that was mid-run when the data was reset is reported as interrupted, not left "running".
      ...kept.filter((k) => k.key !== "benchmark_status" || (k.value as { state?: string })?.state !== "running"),
    ]);
  });
  return {
    ms: Date.now() - started,
    counts: {
      customers: d.customers.length,
      products: d.products.length,
      orders: d.orders.length,
      orderItems: d.orderItems.length,
      payments: d.payments.length,
    },
  };
}
