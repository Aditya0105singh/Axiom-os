import "server-only";
import { getLifecycle } from "./lifecycle";
import { and, count, eq, sql } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import type { CurrentUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { interactionStudy } from "@/engine/benchmark/interactions";
import { benchmarkState } from "@/engine/benchmark/runner";
import { failureBreakdown, paymentStats } from "./payments";
import { resolveRange } from "./time";
import { listRuns } from "./runs";
import { openTaskCount } from "./tasks";

/**
 * Example objectives for the Home launcher. Each one is a goal from (or in the spirit of) the problem statement,
 * and each demonstrates a different requirement. All are checked against the compiler in tests.
 */
export const EXAMPLES = [
  { label: "Resolve payments", text: "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest", shows: "Full workflow · permissions · recovery" },
  { label: "Compare products", text: "Compare our top 3 best-selling headphones by revenue and rating", shows: "Compare these products" },
  { label: "Last month's report", text: "Prepare last month's sales report and export it", shows: "Report from last month's data" },
  { label: "Find orders", text: "show delivered orders from Pune", shows: "Intent-based navigation" },
  { label: "Retry this payment", text: "retry this payment", shows: "Asks when unsure" },
] as const;

/** Everything the intent-first Home shows. Live data only; nothing is hard-coded. */
export async function getHome(user: CurrentUser) {
  await dbReady();
  const [pay, causes, [{ shortages }], [{ pending }], tasks, recent, bench] = await Promise.all([
    paymentStats(resolveRange("24h")),
    failureBreakdown(resolveRange("24h")),
    db.select({ shortages: count() }).from(schema.inventory).where(sql`${schema.inventory.onHand} < ${schema.inventory.reserved}`),
    db.select({ pending: count() }).from(schema.approvals).where(and(eq(schema.approvals.decision, "pending"))),
    openTaskCount(user.role),
    listRuns({ userId: user.id }, { pageSize: 5 }),
    benchmarkState(),
  ]);
  const study = interactionStudy({ eligible: pay.eligible, ineligible: pay.failed - pay.eligible, shortages: Number(shortages) });
  const latest = bench.latest;
  const holdout = latest?.intents.find((s) => s.set === "holdout2");
  return {
    exceptions: {
      failed: pay.failed,
      failedAmount: pay.failedAmount,
      eligible: pay.eligible,
      topCause: causes[0] ? { code: causes[0].code, count: causes[0].count } : null,
      shortages: Number(shortages),
    },
    waiting: { approvals: Number(pending), canDecide: can(user.role, "approvals.decide"), tasks },
    study: study.filter((t) => t.id === "resolve" || t.id === "restock" || t.id === "navigate"),
    recent: await Promise.all(
      recent.rows.map(async (r) => ({
        id: r.id,
        text: r.text,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        verified: r.verified,
        steps: r.steps,
        // The objective can differ from the run (an approval or a Finance run continues it).
        objective: (await getLifecycle(r.id))?.status ?? null,
      })),
    ),
    proof: latest
      ? {
          holdout: holdout ? { passed: holdout.passed, total: holdout.total } : null,
          challenges: { passed: latest.challenges.filter((c) => c.passed).length, total: latest.challenges.length },
          permissions: latest.permissions,
          at: latest.finishedAt,
        }
      : null,
  };
}

export type HomeData = Awaited<ReturnType<typeof getHome>>;
