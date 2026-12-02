import "server-only";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { sharedDb as db, dbReady, schema } from "@/server/db";

/** Requests allowed per window for each guarded action. Keys are per client IP unless `global`. */
export const LIMITS = {
  signin: { max: 20, windowS: 60 },
  objective: { max: 30, windowS: 60 },
  run: { max: 20, windowS: 60 },
  scenario: { max: 40, windowS: 60 },
  preview: { max: 120, windowS: 60 },
  decide: { max: 20, windowS: 60 },
  task: { max: 30, windowS: 60 },
  fault: { max: 20, windowS: 60 },
  challenge: { max: 12, windowS: 300 },
  benchmark: { max: 3, windowS: 600 },
  reset: { max: 3, windowS: 300 },
  resetGlobal: { max: 1, windowS: 20, global: true },
  api: { max: 60, windowS: 60 },
} as const satisfies Record<string, { max: number; windowS: number; global?: boolean }>;

export type LimitName = keyof typeof LIMITS;

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/**
 * Atomic fixed-window counter in Postgres: one upsert per call, so it holds across serverless instances.
 * Returns `{ ok: false, retryAfterS }` once the window's budget is spent.
 */
export async function hit(name: LimitName, ip?: string) {
  const l: { max: number; windowS: number; global?: boolean } = LIMITS[name];
  const key = l.global ? name : `${name}:${ip ?? (await clientIp())}`;
  await dbReady();
  const t = schema.rateLimits;
  const rows = await db.execute<{ count: number; window_start: Date | string }>(sql`
    insert into ${t} (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when ${t.windowStart} < now() - make_interval(secs => ${l.windowS}) then 1 else ${t.count} + 1 end,
      window_start = case when ${t.windowStart} < now() - make_interval(secs => ${l.windowS}) then now() else ${t.windowStart} end
    returning count, window_start`);
  const row = (Array.isArray(rows) ? rows[0] : (rows as unknown as { rows: { count: number; window_start: Date | string }[] }).rows[0])!;
  const count = Number(row.count);
  if (count <= l.max) return { ok: true as const };
  const started = new Date(row.window_start).getTime();
  return { ok: false as const, retryAfterS: Math.max(1, Math.ceil((started + l.windowS * 1000 - Date.now()) / 1000)) };
}

/** Convenience for server actions: returns a user-facing error, or null when allowed. */
export async function limited(name: LimitName): Promise<string | null> {
  const r = await hit(name);
  return r.ok ? null : `Too many requests. This public demo is rate limited; try again in ${r.retryAfterS} s.`;
}
