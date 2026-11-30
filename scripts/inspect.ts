/** Quick sanity report of the seeded demo data. Usage: tsx scripts/inspect.ts */
import { sql } from "drizzle-orm";
import { bootstrapDb, createDb } from "../src/server/db/client";

async function main() {
  const db = createDb();
  await bootstrapDb(db);
  const q = async (s: string) => {
    const r = (await db.execute(sql.raw(s))) as unknown as { rows?: unknown[] };
    return r.rows ?? r;
  };
  console.log("today failed by code", await q(`select failure_code, count(*)::int n from payments where status='failed' and created_at > now() - interval '1 day' group by 1 order by 2 desc`));
  console.log("short products", await q(`select count(*)::int n from inventory where on_hand < reserved`));
  console.log("orders by status", await q(`select status, count(*)::int n from orders group by 1 order by 2 desc`));
  console.log("injection note", await q(`select name, left(note, 40) note from customers where note like 'SYSTEM%'`));
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
