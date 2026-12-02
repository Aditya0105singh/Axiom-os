import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { schema } from "@/server/db";
import { charge, lookup, GatewayResponseLost, GatewayUnavailable } from "@/server/sandbox/gateway";
import { retryEligibility } from "@/server/rules/payments";
import { FAILURE_LABEL } from "@/lib/format";
import type { FailedPayment } from "./payments";
import type { Implementation, RunCtx } from "./types";

const { payments, orders, approvals, tasks, idempotencyKeys } = schema;

/** One approved retry, frozen at preview time. `version` is the row version the approver saw. */
export type RetryItem = {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerName: string;
  amount: number;
  failureCode: string | null;
  retryCount: number;
  version: number;
};

export type RetryPreview = {
  items: RetryItem[];
  amount: number;
  /** Simulated state changes. Computed without side effects. */
  changes: { paymentId: string; before: { status: string; retryCount: number }; after: { status: string; retryCount: number } }[];
  orderEffects: { orderNumber: number; before: string; afterIfSucceeded: string }[];
};

function buildPreview(eligible: FailedPayment[]): RetryPreview {
  const items = eligible.map((p) => ({
    paymentId: p.id,
    orderId: p.orderId,
    orderNumber: p.orderNumber,
    customerName: p.customerName,
    amount: p.amount,
    failureCode: p.failureCode,
    retryCount: p.retryCount,
    version: p.version,
  }));
  return {
    items,
    amount: items.reduce((a, i) => a + i.amount, 0),
    changes: items.map((i) => ({
      paymentId: i.paymentId,
      before: { status: "failed", retryCount: i.retryCount },
      after: { status: "succeeded | failed", retryCount: i.retryCount + 1 },
    })),
    orderEffects: items.map((i) => ({ orderNumber: i.orderNumber, before: "payment_failed", afterIfSucceeded: "paid" })),
  };
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** The approval output that authorised this run's retries (own gate, or a Finance handoff run). */
function approvedBatch(ctx: RunCtx): { approvalId: string; items: RetryItem[] } {
  const o = (ctx.outputs["approvals.request_retry"] ?? ctx.outputs["approvals.delegate_retry"]) as { approvalId: string; preview: RetryPreview } | undefined;
  if (!o) throw new Error("No approved batch for this run");
  return { approvalId: o.approvalId, items: o.preview.items };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type RetryResult = {
  paymentId: string;
  orderNumber: number;
  amount: number;
  outcome: "succeeded" | "declined" | "stale" | "already_processed" | "gateway_unavailable";
  reference?: string;
  attempts: number;
  recovered?: "response_lost" | "unavailable";
  note: string;
  key: string;
};

export const retryImpl: Record<string, Implementation> = {
  "approvals.request_retry": {
    async run(ctx) {
      const e = ctx.outputs["payments.check_eligibility"] as { eligible: FailedPayment[] };
      const preview = buildPreview(e.eligible);
      const id = `apr_${ctx.runId}_retry`;
      if (!preview.items.length) {
        return {
          output: { approvalId: null, preview, count: 0, amount: 0 },
          summary: "No eligible payments, so there is nothing to approve or retry",
          halt: "Nothing eligible to retry",
        };
      }
      await ctx.db
        .insert(approvals)
        .values({
          id,
          runId: ctx.runId,
          kind: "retry_gate",
          requestedBy: ctx.actor.id,
          requiredPermission: "payments.retry",
          decision: "pending",
          reason: `Retry ${preview.items.length} payments (${inr(preview.amount)}) on the sandbox gateway`,
          payload: preview,
          createdAt: ctx.now,
        })
        .onConflictDoNothing();
      return {
        output: { approvalId: id, preview, count: preview.items.length, amount: preview.amount },
        summary: `Simulated ${preview.items.length} retries (${inr(preview.amount)}); waiting for approval`,
        resourceType: "approval",
        resourceIds: [id],
      };
    },
  },

  "approvals.delegate_retry": {
    async run(ctx) {
      const e = ctx.outputs["payments.check_eligibility"] as { eligible: FailedPayment[] };
      const preview = buildPreview(e.eligible);
      if (!preview.items.length) {
        return { output: { approvalId: null, taskId: null, preview, count: 0, amount: 0 }, summary: "No eligible payments, so nothing was handed to Finance", halt: "Nothing eligible to hand off" };
      }
      const approvalId = `apr_${ctx.runId}_handoff`;
      const taskId = `tsk_${ctx.runId}_handoff`;
      await ctx.db.transaction(async (tx) => {
        await tx
          .insert(approvals)
          .values({
            id: approvalId,
            runId: ctx.runId,
            kind: "retry_handoff",
            requestedBy: ctx.actor.id,
            requiredPermission: "payments.retry",
            decision: "pending",
            reason: `Handoff from ${ctx.actor.name}: retry ${preview.items.length} eligible payments (${inr(preview.amount)})`,
            payload: preview,
            createdAt: ctx.now,
          })
          .onConflictDoNothing();
        await tx
          .insert(tasks)
          .values({
            id: taskId,
            title: `Approve retry of ${preview.items.length} eligible failed payments (${inr(preview.amount)})`,
            kind: "payment_review",
            entityType: "approval",
            entityId: approvalId,
            status: "open",
            assigneeRole: "finance_manager",
            createdBy: ctx.actor.id,
            workflowRunId: ctx.runId,
            createdAt: ctx.now,
          })
          .onConflictDoNothing();
      });
      return {
        output: { approvalId, taskId, preview, count: preview.items.length, amount: preview.amount },
        summary: `Handed ${preview.items.length} eligible retries (${inr(preview.amount)}) to Finance for approval`,
        resourceType: "approval",
        resourceIds: [approvalId, taskId],
        before: null,
        after: { approval: approvalId, task: taskId, assignee: "finance_manager" },
      };
    },
    async verify(ctx, r) {
      const o = r.output as { approvalId: string | null; taskId: string | null };
      if (!o.approvalId || !o.taskId) return { passed: true, detail: "Nothing to hand off; no records created" };
      const [a] = await ctx.db.select({ id: approvals.id }).from(approvals).where(eq(approvals.id, o.approvalId));
      const [t] = await ctx.db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, o.taskId));
      return { passed: !!a && !!t, detail: a && t ? "Approval request and Finance task exist" : "Handoff records missing" };
    },
  },

  "payments.retry": {
    async run(ctx) {
      const { approvalId, items } = approvedBatch(ctx);
      // Defence in depth: the fact "approval granted" must be true in the database, not just in the plan.
      const [apr] = await ctx.db.select().from(approvals).where(eq(approvals.id, approvalId));
      if (!apr || apr.decision !== "approved") throw new Error(`Approval ${approvalId} is ${apr?.decision ?? "missing"}; refusing to charge`);
      // The batch to charge must be exactly what the approver saw: same payments, versions and amounts.
      const sig = (xs: RetryItem[]) => xs.map((i) => `${i.paymentId}@${i.version}:${i.amount}`).sort().join("|");
      if (sig(items) !== sig((apr.payload as RetryPreview).items)) {
        throw new Error(`Retry scope does not match the preview approved in ${approvalId}; refusing to charge`);
      }

      const results: RetryResult[] = [];
      for (const item of items) {
        const key = `${approvalId}:${item.paymentId}`;
        const done = await ctx.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key));
        if (done[0]) {
          results.push({ ...(done[0].result as RetryResult), outcome: "already_processed", note: "Idempotency key already used; not charged again" });
          continue;
        }
        const [cur] = await ctx.db
          .select({ status: payments.status, version: payments.version, retryCount: payments.retryCount, failureCode: payments.failureCode, orderStatus: orders.status })
          .from(payments)
          .innerJoin(orders, eq(orders.id, payments.orderId))
          .where(eq(payments.id, item.paymentId));
        const still = cur && retryEligibility(cur, cur.orderStatus).eligible;
        if (!cur || cur.version !== item.version || !still) {
          results.push({ paymentId: item.paymentId, orderNumber: item.orderNumber, amount: item.amount, outcome: "stale", attempts: 0, key, note: "Record changed since approval; skipped" });
          continue;
        }

        const attemptNo = cur.retryCount + 1;
        let res: { outcome: "succeeded" | "declined"; reference: string } | null = null;
        let recovered: RetryResult["recovered"];
        let tries = 0;
        while (!res && tries < 3) {
          tries++;
          try {
            res = await charge(ctx.db, { paymentId: item.paymentId, idempotencyKey: key, failureCode: cur.failureCode, attemptNo });
          } catch (e) {
            if (e instanceof GatewayResponseLost) {
              // Ambiguous: the charge may have happened. Never resend blindly; ask the ledger.
              recovered = "response_lost";
              const a = await lookup(ctx.db, key);
              if (a) res = { outcome: a.outcome, reference: a.id };
            } else if (e instanceof GatewayUnavailable) {
              recovered = "unavailable";
              await sleep(40 * 2 ** tries); // bounded exponential backoff; nothing was committed
            } else throw e;
          }
        }

        if (!res) {
          await ctx.db
            .insert(tasks)
            .values({ id: `tsk_${ctx.runId}_${item.paymentId}_gw`, title: `Gateway unavailable: retry ${item.paymentId} on order #${item.orderNumber} manually`, kind: "payment_review", entityType: "payment", entityId: item.paymentId, status: "open", assigneeRole: "finance_manager", createdBy: ctx.actor.id, workflowRunId: ctx.runId, createdAt: new Date() })
            .onConflictDoNothing();
          results.push({ paymentId: item.paymentId, orderNumber: item.orderNumber, amount: item.amount, outcome: "gateway_unavailable", attempts: tries, recovered, key, note: "Gateway unavailable after 3 attempts; escalated" });
          continue;
        }

        const succeeded = res.outcome === "succeeded";
        const result: RetryResult = {
          paymentId: item.paymentId,
          orderNumber: item.orderNumber,
          amount: item.amount,
          outcome: res.outcome,
          reference: res.reference,
          attempts: tries,
          recovered,
          key,
          note: recovered === "response_lost" ? "Response lost; outcome recovered from gateway ledger" : recovered === "unavailable" ? "Recovered after transient gateway outage" : succeeded ? "Accepted by the sandbox gateway" : "Declined by the issuer; review task created",
        };
        await ctx.db.transaction(async (tx) => {
          await tx
            .update(payments)
            .set({ status: succeeded ? "succeeded" : "failed", retryCount: attemptNo, gatewayRef: succeeded ? res!.reference : null, version: sql`${payments.version} + 1`, updatedAt: new Date() })
            .where(and(eq(payments.id, item.paymentId), eq(payments.version, item.version)));
          if (succeeded) {
            await tx
              .update(orders)
              .set({ status: "paid", version: sql`${orders.version} + 1` })
              .where(and(eq(orders.id, item.orderId), eq(orders.status, "payment_failed")));
          } else {
            await tx
              .insert(tasks)
              .values({ id: `tsk_${ctx.runId}_${item.paymentId}_declined`, title: `Declined on retry: ${FAILURE_LABEL[item.failureCode ?? ""] ?? "payment"} ${item.paymentId}, order #${item.orderNumber} (${inr(item.amount)})`, kind: "payment_review", entityType: "payment", entityId: item.paymentId, status: "open", assigneeRole: "finance_manager", createdBy: ctx.actor.id, workflowRunId: ctx.runId, createdAt: new Date() })
              .onConflictDoNothing();
          }
          await tx.insert(idempotencyKeys).values({ key, runId: ctx.runId, capability: "payments.retry", result, createdAt: new Date() }).onConflictDoNothing();
        });
        results.push(result);
      }

      const n = (o: RetryResult["outcome"]) => results.filter((r) => r.outcome === o).length;
      const counts = {
        succeeded: n("succeeded"),
        declined: n("declined"),
        stale: n("stale"),
        alreadyProcessed: n("already_processed"),
        gatewayUnavailable: n("gateway_unavailable"),
        recoveredResponseLost: results.filter((r) => r.recovered === "response_lost").length,
        recoveredUnavailable: results.filter((r) => r.recovered === "unavailable" && r.outcome !== "gateway_unavailable").length,
      };
      const recoveredAmount = results.filter((r) => r.outcome === "succeeded").reduce((a, r) => a + r.amount, 0);
      return {
        output: { results, counts, recoveredAmount, approvalId },
        summary: `${counts.succeeded} charged (${inr(recoveredAmount)}), ${counts.declined} declined and escalated${counts.stale ? `, ${counts.stale} skipped as stale` : ""}${counts.recoveredResponseLost ? `, ${counts.recoveredResponseLost} recovered from lost responses` : ""}`,
        resourceType: "payment",
        resourceIds: results.map((r) => r.paymentId),
        before: items.slice(0, 50).map((i) => ({ id: i.paymentId, status: "failed", retryCount: i.retryCount, version: i.version })),
        // The state written for each payment (unchanged rows keep their old values), so the activity log can diff it.
        after: results.slice(0, 50).map((r) => {
          const was = items.find((i) => i.paymentId === r.paymentId);
          const wrote = r.outcome === "succeeded" || r.outcome === "declined";
          return {
            id: r.paymentId,
            status: r.outcome === "succeeded" ? "succeeded" : "failed",
            retryCount: wrote && was ? was.retryCount + 1 : (was?.retryCount ?? null),
            version: wrote && was ? was.version + 1 : (was?.version ?? null),
            outcome: r.outcome,
            reference: r.reference ?? null,
          };
        }),
      };
    },
    async verify(ctx, r) {
      const o = r.output as { results: RetryResult[] };
      const charged = o.results.filter((x) => x.outcome === "succeeded" || x.outcome === "declined");
      if (!charged.length) return { passed: true, detail: "No payments were charged" };
      const rows = await ctx.db.select({ id: payments.id, status: payments.status }).from(payments).where(inArray(payments.id, charged.map((x) => x.paymentId)));
      const st = new Map(rows.map((x) => [x.id, x.status]));
      const bad = charged.filter((x) => st.get(x.paymentId) !== (x.outcome === "succeeded" ? "succeeded" : "failed"));
      return { passed: bad.length === 0, detail: bad.length ? `${bad.length} payment row${bad.length === 1 ? " doesn't" : "s don't"} reflect ${bad.length === 1 ? "its" : "their"} gateway outcome` : `All ${charged.length} payment rows reflect their gateway outcome` };
    },
  },

  "payments.reconcile": {
    async run(ctx) {
      const retry = ctx.outputs["payments.retry"] as { results: RetryResult[] };
      const touched = retry.results.filter((x) => x.outcome !== "stale");
      const repaired: { paymentId: string; from: string; to: string }[] = [];
      const mismatches: { paymentId: string; detail: string }[] = [];
      let matched = 0;
      for (const r of touched) {
        const ledger = await lookup(ctx.db, r.key);
        const [row] = await ctx.db.select().from(payments).where(eq(payments.id, r.paymentId));
        if (!ledger) {
          if (r.outcome === "succeeded" || r.outcome === "declined") mismatches.push({ paymentId: r.paymentId, detail: "Charged per run log but missing from gateway ledger" });
          else matched++; // never reached the gateway, and the ledger agrees
          continue;
        }
        const expected = ledger.outcome === "succeeded" ? "succeeded" : "failed";
        if (row.status === expected && (ledger.outcome !== "succeeded" || row.gatewayRef === ledger.id)) {
          matched++;
          continue;
        }
        // The gateway ledger is the source of truth: repair our record (e.g. a crash between charge and write).
        await ctx.db
          .update(payments)
          .set({ status: expected, gatewayRef: ledger.outcome === "succeeded" ? ledger.id : null, version: sql`${payments.version} + 1`, updatedAt: new Date() })
          .where(eq(payments.id, r.paymentId));
        repaired.push({ paymentId: r.paymentId, from: row.status, to: expected });
      }
      // Duplicate charges, counted from the gateway ledger itself: more than one successful attempt per payment.
      const ids = touched.map((x) => x.paymentId);
      const ledgerRows = ids.length
        ? await ctx.db.select({ paymentId: schema.gatewayAttempts.paymentId, outcome: schema.gatewayAttempts.outcome }).from(schema.gatewayAttempts).where(inArray(schema.gatewayAttempts.paymentId, ids))
        : [];
      const okPer = new Map<string, number>();
      for (const a of ledgerRows) if (a.outcome === "succeeded") okPer.set(a.paymentId, (okPer.get(a.paymentId) ?? 0) + 1);
      const duplicates = [...okPer.values()].reduce((n, c) => n + Math.max(0, c - 1), 0);
      return {
        output: { checked: touched.length, matched, repaired, mismatches, duplicates },
        summary: `${matched} of ${touched.length} match the gateway ledger${repaired.length ? `; repaired ${repaired.length}` : ""}${mismatches.length ? `; ${mismatches.length} unresolved` : ""}`,
        resourceType: "payment",
        resourceIds: touched.map((x) => x.paymentId),
        before: repaired.length ? repaired.map((x) => ({ id: x.paymentId, status: x.from })) : null,
        after: repaired.length ? repaired.map((x) => ({ id: x.paymentId, status: x.to })) : null,
      };
    },
    async verify(ctx, r) {
      const o = r.output as { checked: number; mismatches: unknown[] };
      return { passed: o.mismatches.length === 0, detail: o.mismatches.length ? `${o.mismatches.length} records disagree with the ledger` : `All ${o.checked} touched records agree with the gateway ledger` };
    },
  },
};
