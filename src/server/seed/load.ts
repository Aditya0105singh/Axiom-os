import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as S from "../db/schema";
import { generateDataset } from "./generate";

type DB = PostgresJsDatabase<typeof S>;

const ALL_TABLES = [
  "benchmark_results",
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
  await db.execute(sql.raw(`TRUNCATE ${ALL_TABLES.map((t) => `"${t}"`).join(", ")} CASCADE`));
  await insertChunked(db, S.users, d.users);
  await insertChunked(db, S.customers, d.customers);
  await insertChunked(db, S.products, d.products);
  await insertChunked(db, S.inventory, d.inventory);
  await insertChunked(db, S.orders, d.orders);
  await insertChunked(db, S.orderItems, d.orderItems);
  await insertChunked(db, S.payments, d.payments);
  await db.insert(S.demoSettings).values([
    { key: "seeded_at", value: now.toISOString() },
    { key: "gateway_fault", value: { mode: "off" } },
  ]);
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
