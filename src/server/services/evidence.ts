import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { getLifecycle, rootRunOf } from "./lifecycle";

/**
 * Evidence behind a payment objective's headline numbers. Each figure is traced to the exact records the run
 * stored when it executed (the step outputs), then those same records are read again now, so a reviewer can see
 * both what the engine saw and what is true at this moment. Nothing is recomputed from filters.
 */

const { workflowSteps, approvals, payments, orders, tasks } = schema;

export const EVIDENCE_METRICS = ["investigated", "eligible", "review", "recovered", "declined", "unresolved"] as const;
export type EvidenceMetric = (typeof EVIDENCE_METRICS)[number];

export const METRIC_LABEL: Record<EvidenceMetric, string> = {
  investigated: "Investigated",
  eligible: "Eligible for retry",
  review: "Sent to review",
  recovered: "Recovered",
  declined: "Declined on retry",
  unresolved: "Still unresolved",
};

export type EvidenceRow = {
  paymentId: string;
  orderNumber: number | null;
  customerName: string | null;
  failureCode: string | null;
  amount: number;
  /** As recorded by the run: the status or outcome at execution time, and the rule's reason when there is one. */
  then: { status: string; note: string | null };
  /** Read from the database now. */
  now: { status: string; retryCount: number; orderStatus: string; openTask: string | null } | null;
};

type Recorded = { id: string; orderNumber?: number; customerName?: string; failureCode?: string | null; amount: number; reason?: string };
type RetryRecorded = { paymentId: string; orderNumber?: number; amount: number; outcome: string; note?: string };

const dataOf = (steps: (typeof workflowSteps.$inferSelect)[], cap: string) =>
  ((steps.find((s) => s.capability === cap)?.output ?? {}) as { data?: Record<string, unknown> }).data;

export async function getEvidence(runId: string, metric: EvidenceMetric) {
  await dbReady();
  const rootId = await rootRunOf(runId);
  const life = await getLifecycle(rootId);
  if (!life?.numbers) return null;
  const rootSteps = await db.select().from(workflowSteps).where(eq(workflowSteps.runId, rootId)).orderBy(asc(workflowSteps.idx));
  const [apr] = await db.select({ childRunId: approvals.childRunId }).from(approvals).where(eq(approvals.runId, rootId)).orderBy(asc(approvals.createdAt));
  const childSteps = apr?.childRunId ? await db.select().from(workflowSteps).where(eq(workflowSteps.runId, apr.childRunId)) : [];
  const all = [...rootSteps, ...childSteps];

  const found = ((dataOf(rootSteps, "payments.find_failed")?.payments as Recorded[] | undefined) ?? []).map((p) => ({ ...p, reason: undefined }));
  const elig = dataOf(rootSteps, "payments.check_eligibility") as { eligible?: Recorded[]; ineligible?: Recorded[] } | undefined;
  const eligible = elig?.eligible ?? [];
  const ineligible = elig?.ineligible ?? [];
  const retried = (dataOf(all, "payments.retry")?.results as RetryRecorded[] | undefined) ?? [];
  const byId = new Map(found.map((p) => [p.id, p]));
  const fromRetry = (r: RetryRecorded): Recorded & { outcome: string; note?: string } => ({ ...(byId.get(r.paymentId) ?? { id: r.paymentId, amount: r.amount }), amount: r.amount, outcome: r.outcome, note: r.note });

  let picked: { rec: Recorded; status: string; note: string | null }[];
  switch (metric) {
    case "investigated":
      picked = found.map((p) => ({ rec: p, status: "failed", note: null }));
      break;
    case "eligible":
      picked = eligible.map((p) => ({ rec: p, status: "failed", note: p.reason ?? null }));
      break;
    case "review":
      picked = ineligible.map((p) => ({ rec: p, status: "failed", note: p.reason ?? null }));
      break;
    case "recovered":
    case "declined": {
      const want = metric === "recovered" ? "succeeded" : "declined";
      picked = retried.filter((r) => r.outcome === want).map((r) => ({ rec: fromRetry(r), status: want === "succeeded" ? "charged" : "declined", note: r.note ?? null }));
      break;
    }
    case "unresolved": {
      const declined = retried.filter((r) => r.outcome === "declined").map((r) => ({ rec: fromRetry(r) as Recorded, status: "declined", note: r.note ?? null }));
      const notRetried = retried.length ? [] : eligible.map((p) => ({ rec: p, status: "awaiting retry", note: "Waiting for approval" }));
      picked = [...ineligible.map((p) => ({ rec: p, status: "sent to review", note: p.reason ?? null })), ...declined, ...notRetried];
      break;
    }
  }

  const ids = picked.map((p) => p.rec.id);
  const current = ids.length
    ? await db
        .select({ id: payments.id, status: payments.status, retryCount: payments.retryCount, orderStatus: orders.status })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .where(inArray(payments.id, ids))
    : [];
  const openTasks = ids.length
    ? await db
        .select({ id: tasks.id, entityId: tasks.entityId })
        .from(tasks)
        .where(and(eq(tasks.entityType, "payment"), eq(tasks.status, "open"), inArray(tasks.entityId, ids)))
    : [];
  const nowById = new Map(current.map((c) => [c.id, c]));
  const taskBy = new Map(openTasks.map((t) => [t.entityId, t.id]));

  const rows: EvidenceRow[] = picked.map(({ rec, status, note }) => {
    const c = nowById.get(rec.id);
    return {
      paymentId: rec.id,
      orderNumber: rec.orderNumber ?? null,
      customerName: rec.customerName ?? null,
      failureCode: rec.failureCode ?? null,
      amount: rec.amount,
      then: { status, note },
      now: c ? { status: c.status, retryCount: c.retryCount, orderStatus: c.orderStatus, openTask: taskBy.get(rec.id) ?? null } : null,
    };
  });

  // The headline the user saw, from the same lifecycle the run page shows; the rows must add up to it.
  const n = life.numbers;
  const headline: Record<EvidenceMetric, { count: number; amount: number | null }> = {
    investigated: { count: n.investigated, amount: n.atRisk },
    eligible: { count: n.eligible, amount: n.eligibleAmount },
    review: { count: n.review, amount: null },
    recovered: { count: n.charged, amount: n.recovered },
    declined: { count: n.declined, amount: null },
    unresolved: { count: n.stillUnresolved, amount: null },
  };
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const h = headline[metric];
  const reconciles = rows.length === h.count && (h.amount == null || Math.abs(total - h.amount) < 0.01);
  return { rootRunId: rootId, objective: life.objective, status: life.status, metric, rows, total, headline: h, reconciles, counts: Object.fromEntries(EVIDENCE_METRICS.map((m) => [m, headline[m].count])) as Record<EvidenceMetric, number>, checkedAt: new Date() };
}
