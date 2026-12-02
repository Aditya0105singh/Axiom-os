import "server-only";
import { and, count, desc, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm";
import { schema } from "@/server/db";
import { retryEligibility, RETRYABLE_CODES } from "@/server/rules/payments";
import { looksLikeInstruction } from "@/lib/untrusted";
import { FAILURE_LABEL } from "@/lib/format";
import { rangeToDates } from "../compiler";
import type { Implementation, RunCtx } from "./types";

const { payments, orders, customers, tasks } = schema;
const LIMIT = 200;

export type FailedPayment = {
  id: string;
  orderId: string;
  orderNumber: number;
  orderStatus: string;
  customerName: string;
  amount: number;
  method: string;
  failureCode: string | null;
  retryCount: number;
  version: number;
  createdAt: string;
  /** Free-text support note looks like an instruction. Shown as a warning only; never interpreted. */
  untrustedNote: boolean;
};

function scopeWhere(ctx: RunCtx): SQL {
  const s = ctx.intent.scope;
  const c: SQL[] = [eq(payments.status, "failed")];
  const pinned = ctx.intent.scope.paymentIds?.length ? ctx.intent.scope.paymentIds : ctx.appContext.selection.filter((x) => x.type === "payment").map((x) => x.id);
  if (pinned.length) c.push(inArray(payments.id, pinned));
  else if (s.orderNumber) c.push(eq(orders.number, s.orderNumber));
  else if (s.range) {
    const r = rangeToDates(s.range, ctx.now);
    c.push(gte(payments.createdAt, r.from), lt(payments.createdAt, r.to));
  }
  if (s.failureCodes?.length) c.push(inArray(payments.failureCode, s.failureCodes));
  if (s.minAmount) c.push(gte(payments.amount, s.minAmount));
  if (s.method) c.push(eq(payments.method, s.method));
  if (s.city) c.push(eq(customers.city, s.city));
  return and(...c)!;
}

export async function loadFailed(ctx: RunCtx) {
  const rows = await ctx.db
    .select({
      id: payments.id,
      orderId: orders.id,
      orderNumber: orders.number,
      orderStatus: orders.status,
      customerName: customers.name,
      note: customers.note,
      amount: payments.amount,
      method: payments.method,
      failureCode: payments.failureCode,
      retryCount: payments.retryCount,
      version: payments.version,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(scopeWhere(ctx))
    .orderBy(desc(payments.createdAt))
    .limit(LIMIT);
  return rows.map(({ note, createdAt, ...r }) => ({ ...r, createdAt: createdAt.toISOString(), untrustedNote: looksLikeInstruction(note) })) as FailedPayment[];
}

export const failedOf = (ctx: RunCtx) => (ctx.outputs["payments.find_failed"] as { payments: FailedPayment[] } | undefined)?.payments;

/** When the plan skipped the search step (context supplied the payments), load them on first use. */
async function failed(ctx: RunCtx) {
  const have = failedOf(ctx);
  if (have) return have;
  const rows = await loadFailed(ctx);
  ctx.outputs["payments.find_failed"] = { payments: rows, total: rows.length, amount: rows.reduce((a, p) => a + p.amount, 0), fromContext: true };
  return rows;
}

const EXPLAIN: Record<string, { meaning: string; action: string }> = {
  gateway_timeout: { meaning: "The gateway didn't answer in time; the bank may never have seen the charge.", action: "Safe to retry once the gateway recovers." },
  bank_unavailable: { meaning: "The issuing bank was unreachable or in maintenance.", action: "Retry; most succeed within hours." },
  insufficient_funds: { meaning: "The customer's account couldn't cover the amount.", action: "Retry once; then ask the customer for another method." },
  card_declined: { meaning: "The issuer declined the card for a non-specific reason.", action: "Don't retry; ask the customer to re-pay." },
  expired_card: { meaning: "The card on file has expired.", action: "Don't retry; needs a new payment method." },
  fraud_suspected: { meaning: "Risk checks flagged the payment.", action: "Never auto-retry; route to Finance review." },
};

export const paymentsImpl: Record<string, Implementation> = {
  "payments.find_failed": {
    async run(ctx) {
      const rows = await loadFailed(ctx);
      const amount = rows.reduce((a, p) => a + p.amount, 0);
      return {
        output: { payments: rows, total: rows.length, amount, truncated: rows.length === LIMIT },
        summary: `Found ${rows.length} failed payment${rows.length === 1 ? "" : "s"} worth ₹${Math.round(amount).toLocaleString("en-IN")}`,
        resourceType: "payment",
        resourceIds: rows.map((r) => r.id),
      };
    },
    async verify(ctx, r) {
      const [{ n }] = await ctx.db
        .select({ n: count() })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .innerJoin(customers, eq(customers.id, orders.customerId))
        .where(scopeWhere(ctx));
      const got = (r.output as { total: number }).total;
      const expected = Math.min(Number(n), LIMIT);
      return { passed: got === expected, detail: `Independent count query returned ${n}; step returned ${got}` };
    },
  },

  "payments.diagnose": {
    async run(ctx) {
      const rows = await failed(ctx);
      const groups = new Map<string, { code: string; count: number; amount: number }>();
      for (const p of rows) {
        const code = p.failureCode ?? "unknown";
        const g = groups.get(code) ?? { code, count: 0, amount: 0 };
        g.count++;
        g.amount += p.amount;
        groups.set(code, g);
      }
      const causes = [...groups.values()]
        .sort((a, b) => b.count - a.count)
        .map((g) => ({
          ...g,
          label: FAILURE_LABEL[g.code] ?? g.code,
          retryable: RETRYABLE_CODES.has(g.code),
          share: rows.length ? g.count / rows.length : 0,
          ...(EXPLAIN[g.code] ?? { meaning: "Unknown cause.", action: "Review manually." }),
        }));
      const top = causes[0];
      const flagged = rows.filter((p) => p.untrustedNote).map((p) => p.id);
      return {
        output: { causes, total: rows.length, flaggedNotes: flagged },
        summary: top ? `Top cause: ${top.label} (${top.count} of ${rows.length})` : "No failures to diagnose",
      };
    },
    async verify(_ctx, r) {
      const o = r.output as { causes: { count: number }[]; total: number };
      const sum = o.causes.reduce((a, c) => a + c.count, 0);
      return { passed: sum === o.total, detail: `Causes account for ${sum} of ${o.total} failures` };
    },
  },

  "payments.check_eligibility": {
    async run(ctx) {
      const rows = await failed(ctx);
      const eligible: (FailedPayment & { reason: string })[] = [];
      const ineligible: (FailedPayment & { reason: string })[] = [];
      for (const p of rows) {
        const e = retryEligibility({ status: "failed", failureCode: p.failureCode, retryCount: p.retryCount }, p.orderStatus);
        (e.eligible ? eligible : ineligible).push({ ...p, reason: e.reason });
      }
      const sum = (a: FailedPayment[]) => a.reduce((x, p) => x + p.amount, 0);
      return {
        output: { eligible, ineligible, eligibleAmount: sum(eligible), ineligibleAmount: sum(ineligible) },
        summary: `${eligible.length} eligible for retry, ${ineligible.length} need review`,
        resourceType: "payment",
        resourceIds: rows.map((r) => r.id),
      };
    },
    async verify(ctx, r) {
      const o = r.output as { eligible: FailedPayment[]; ineligible: FailedPayment[] };
      const total = (failedOf(ctx) ?? []).length;
      return { passed: o.eligible.length + o.ineligible.length === total, detail: `Every one of ${total} payments classified exactly once` };
    },
  },

  "tasks.create_review": {
    async run(ctx) {
      const e = ctx.outputs["payments.check_eligibility"] as { ineligible: (FailedPayment & { reason: string })[] };
      const rows = e.ineligible.map((p) => ({
        id: `tsk_${ctx.runId}_${p.id}`,
        title: `Review ${FAILURE_LABEL[p.failureCode ?? ""] ?? "failed"} payment ${p.id} on order #${p.orderNumber} (₹${Math.round(p.amount).toLocaleString("en-IN")})`,
        kind: "payment_review" as const,
        entityType: "payment",
        entityId: p.id,
        status: "open" as const,
        assigneeRole: "finance_manager",
        createdBy: ctx.actor.id,
        workflowRunId: ctx.runId,
        createdAt: ctx.now,
      }));
      // One open review per payment: if an earlier run already escalated a payment and nobody has resolved it yet,
      // don't open a second task for the same case. Deterministic ids + ON CONFLICT also make a re-run idempotent.
      const already = rows.length
        ? await ctx.db
            .select({ id: tasks.id, title: tasks.title, entityId: tasks.entityId })
            .from(tasks)
            .where(and(eq(tasks.entityType, "payment"), eq(tasks.status, "open"), inArray(tasks.entityId, rows.map((r) => r.entityId)), sql`${tasks.id} not like ${`tsk_${ctx.runId}_%`}`))
        : [];
      const covered = new Set(already.map((a) => a.entityId));
      const fresh = rows.filter((r) => !covered.has(r.entityId));
      if (fresh.length) await ctx.db.insert(tasks).values(fresh).onConflictDoNothing();
      return {
        output: {
          created: fresh.map((r) => ({ id: r.id, title: r.title, paymentId: r.entityId })),
          alreadyOpen: already.map((a) => ({ id: a.id, title: a.title, paymentId: a.entityId! })),
          count: fresh.length,
          escalated: rows.length,
        },
        summary: !rows.length
          ? "Nothing to escalate"
          : already.length
            ? `Escalated ${rows.length} payments to Finance review (${fresh.length} new tasks, ${already.length} already had an open review)`
            : `Escalated ${rows.length} payments to Finance review`,
        resourceType: "task",
        resourceIds: fresh.map((r) => r.id),
        before: null,
        after: { tasks: fresh.length, alreadyOpen: already.length, assignee: "finance_manager" },
      };
    },
    async verify(ctx, r) {
      const o = r.output as { count: number; escalated: number; created: { paymentId: string }[]; alreadyOpen: { paymentId: string }[] };
      const [{ n }] = await ctx.db.select({ n: count() }).from(tasks).where(and(eq(tasks.workflowRunId, ctx.runId), sql`${tasks.id} not like '%_handoff'`));
      // Independent check: every escalated payment now has exactly one open review task.
      const ids = [...o.created, ...o.alreadyOpen].map((x) => x.paymentId);
      const open = ids.length
        ? await ctx.db.select({ entityId: tasks.entityId }).from(tasks).where(and(eq(tasks.entityType, "payment"), eq(tasks.status, "open"), inArray(tasks.entityId, ids)))
        : [];
      const perPayment = new Set(open.map((x) => x.entityId));
      const passed = Number(n) === o.count && perPayment.size === o.escalated && open.length === o.escalated;
      return { passed, detail: `${n} new review tasks for this run (expected ${o.count}); ${perPayment.size}/${o.escalated} escalated payments have exactly one open review` };
    },
  },
};
