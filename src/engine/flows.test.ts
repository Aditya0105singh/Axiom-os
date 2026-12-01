/**
 * End-to-end engine tests against a real (embedded, in-memory) Postgres: the same code paths the UI uses.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, count, eq, like } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { charge, setFault } from "@/server/sandbox/gateway";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, listApprovals, startRun, submitObjective, getRun } from "./pipeline";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser, ops: CurrentUser, analyst: CurrentUser;

async function user(id: string) {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  return u as CurrentUser;
}

async function runToGate(u: CurrentUser, text = FLAGSHIP) {
  const s = await submitObjective(u, text, { route: "/workspace" });
  if (!s.plan) throw new Error(`no plan: ${s.compile.status}`);
  const run = await startRun(u, s.plan.id);
  return { s, run };
}

const stepOut = <T>(run: Awaited<ReturnType<typeof getRun>>, cap: string) => run.steps.find((x) => x.capability === cap)?.output as T;
const attemptsFor = async (approvalId: string) =>
  Number((await db.select({ n: count() }).from(schema.gatewayAttempts).where(like(schema.gatewayAttempts.idempotencyKey, `${approvalId}:%`)))[0].n);

beforeAll(async () => {
  await dbReady();
  [finance, ops, analyst] = await Promise.all([user("usr_finance"), user("usr_ops"), user("usr_analyst")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("approved retries (Finance Manager)", () => {
  it("pauses at the approval gate with a side-effect-free preview", async () => {
    const { run } = await runToGate(finance);
    expect(run.status).toBe("awaiting_approval");
    const gate = stepOut<{ approvalId: string; preview: { items: unknown[]; changes: unknown[] } }>(run, "approvals.request_retry");
    expect(gate.preview.items.length).toBeGreaterThan(5);
    expect(gate.preview.changes.length).toBe(gate.preview.items.length);
    expect(await attemptsFor(gate.approvalId)).toBe(0); // nothing charged yet
    expect(run.steps.find((x) => x.capability === "payments.retry")?.status).toBe("pending");
  });

  it("charges each approved payment exactly once, updates state and reconciles with the ledger", async () => {
    const { run } = await runToGate(finance);
    const gate = stepOut<{ approvalId: string; preview: { items: { paymentId: string }[] } }>(run, "approvals.request_retry");
    const res = await decideApproval(finance, gate.approvalId, "approved");
    const done = res.run!;
    expect(done.status).toBe("succeeded");
    const retry = stepOut<{ counts: { succeeded: number; declined: number }; results: { paymentId: string; outcome: string }[] }>(done, "payments.retry");
    expect(retry.counts.succeeded + retry.counts.declined).toBe(gate.preview.items.length);
    expect(retry.counts.succeeded).toBeGreaterThan(0);
    expect(await attemptsFor(gate.approvalId)).toBe(gate.preview.items.length);

    const ok = retry.results.find((r) => r.outcome === "succeeded")!;
    const [p] = await db.select().from(schema.payments).where(eq(schema.payments.id, ok.paymentId));
    expect(p.status).toBe("succeeded");
    const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, p.orderId));
    expect(o.status).toBe("paid");

    const rec = stepOut<{ mismatches: unknown[]; matched: number }>(done, "payments.reconcile");
    expect(rec.mismatches).toHaveLength(0);
    expect(done.steps.every((s) => s.status === "succeeded")).toBe(true);
  });

  it("can't be approved twice", async () => {
    const { run } = await runToGate(finance);
    const gate = stepOut<{ approvalId: string }>(run, "approvals.request_retry");
    await decideApproval(finance, gate.approvalId, "approved");
    await expect(decideApproval(finance, gate.approvalId, "approved")).rejects.toThrow(/already approved/);
  });

  it("deduplicates at the gateway by idempotency key", async () => {
    const a = await charge(db, { paymentId: "pay_000001", idempotencyKey: "k1", failureCode: "gateway_timeout", attemptNo: 1 });
    const b = await charge(db, { paymentId: "pay_000001", idempotencyKey: "k1", failureCode: "gateway_timeout", attemptNo: 1 });
    expect(b).toEqual({ ...a, deduplicated: true });
  });

  it("rejection stops the run and charges nothing", async () => {
    const { run } = await runToGate(finance);
    const gate = stepOut<{ approvalId: string }>(run, "approvals.request_retry");
    const res = await decideApproval(finance, gate.approvalId, "rejected", "Wait for the gateway incident to clear");
    expect(res.run!.status).toBe("rejected");
    expect(await attemptsFor(gate.approvalId)).toBe(0);
    expect(res.run!.steps.filter((s) => s.status === "skipped").map((s) => s.capability)).toEqual(["payments.retry", "payments.reconcile"]);
  });
});

describe("failure handling", () => {
  it("recovers from a lost gateway response via the ledger without charging twice", async () => {
    const { run } = await runToGate(finance);
    const gate = stepOut<{ approvalId: string; preview: { items: unknown[] } }>(run, "approvals.request_retry");
    await setFault(db, { mode: "response_lost", remaining: 3 });
    const done = (await decideApproval(finance, gate.approvalId, "approved")).run!;
    const retry = stepOut<{ counts: { recoveredResponseLost: number } }>(done, "payments.retry");
    expect(retry.counts.recoveredResponseLost).toBe(3);
    expect(await attemptsFor(gate.approvalId)).toBe(gate.preview.items.length); // exactly one charge per payment
    expect(stepOut<{ mismatches: unknown[] }>(done, "payments.reconcile").mismatches).toHaveLength(0);
    expect(done.status).toBe("succeeded");
  });

  it("retries transient gateway outages with backoff", async () => {
    const { run } = await runToGate(finance);
    const gate = stepOut<{ approvalId: string }>(run, "approvals.request_retry");
    await setFault(db, { mode: "unavailable", remaining: 2 });
    const done = (await decideApproval(finance, gate.approvalId, "approved")).run!;
    const retry = stepOut<{ counts: { recoveredUnavailable: number; gatewayUnavailable: number } }>(done, "payments.retry");
    expect(retry.counts.recoveredUnavailable).toBeGreaterThanOrEqual(1);
    expect(retry.counts.gatewayUnavailable).toBe(0);
  });

  it("expires the approval when a previewed record changed, and charges nothing", async () => {
    const { run } = await runToGate(finance);
    const gate = stepOut<{ approvalId: string; preview: { items: { paymentId: string }[] } }>(run, "approvals.request_retry");
    const target = gate.preview.items[0].paymentId;
    await db.update(schema.payments).set({ version: 99 }).where(eq(schema.payments.id, target));
    const res = await decideApproval(finance, gate.approvalId, "approved");
    expect(res.stale?.map((s) => s.paymentId)).toEqual([target]);
    expect(res.approval.decision).toBe("expired");
    expect(res.run!.status).toBe("stale");
    expect(await attemptsFor(gate.approvalId)).toBe(0);
  });
});

describe("authorization", () => {
  it("routes an Operations Manager through a Finance handoff that Finance completes", async () => {
    const { run } = await runToGate(ops);
    expect(run.status).toBe("succeeded");
    expect(run.steps.map((s) => s.capability)).toContain("approvals.delegate_retry");
    const handoff = stepOut<{ approvalId: string; preview: { items: unknown[] } }>(run, "approvals.delegate_retry");

    await expect(decideApproval(ops, handoff.approvalId, "approved")).rejects.toThrow(/needs payments\.retry/);
    const pending = await listApprovals(finance);
    expect(pending.find((a) => a.id === handoff.approvalId)?.canDecide).toBe(true);

    const res = await decideApproval(finance, handoff.approvalId, "approved");
    expect(res.run!.status).toBe("succeeded");
    expect(res.run!.steps.map((s) => s.capability)).toEqual(["payments.retry", "payments.reconcile"]);
    expect(await attemptsFor(handoff.approvalId)).toBe(handoff.preview.items.length);
  });

  it("blocks a forged plan at execution time, even if it reaches the executor", async () => {
    const s = await submitObjective(analyst, "investigate payment failures today", { route: "/workspace" });
    const forged = [{ capability: "payments.retry", title: "Retry", kind: "write", cost: 2, approval: false, permission: "payments.retry", produces: ["payments.retry_attempted"] }];
    await db.update(schema.workflowPlans).set({ steps: forged }).where(eq(schema.workflowPlans.id, s.plan!.id));
    const run = await startRun(analyst, s.plan!.id);
    expect(run.status).toBe("failed");
    expect(run.steps[0].status).toBe("blocked");
    const denied = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.runId, run.id), eq(schema.auditEvents.authorization, "denied")));
    expect(denied).toHaveLength(1);
    expect(Number((await db.select({ n: count() }).from(schema.gatewayAttempts))[0].n)).toBe(0);
  });

  it("won't run another user's plan", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    await expect(startRun(analyst, s.plan!.id)).rejects.toThrow(/another user/);
  });
});

describe("navigation", () => {
  it("compiles, plans and resolves a filtered view with real counts", async () => {
    const s = await submitObjective(analyst, "show me delivered orders from Pune", { route: "/overview" });
    expect(s.compile.status).toBe("compiled");
    expect(s.plan!.steps.map((x) => x.capability)).toEqual(["app.navigate"]);
    const run = await startRun(analyst, s.plan!.id);
    expect(run.status).toBe("succeeded");
    const out = stepOut<{ href: string; total: number; preview: unknown[] }>(run, "app.navigate");
    expect(out.href).toBe("/orders?status=delivered&city=Pune");
    const [{ n }] = await db
      .select({ n: count() })
      .from(schema.orders)
      .innerJoin(schema.customers, eq(schema.customers.id, schema.orders.customerId))
      .where(and(eq(schema.orders.status, "delivered"), eq(schema.customers.city, "Pune")));
    expect(out.total).toBe(Number(n));
    expect(run.steps[0].verification?.passed).toBe(true);
  });

  it("opens a specific order and refuses one that doesn't exist", async () => {
    const ok = await submitObjective(analyst, "open order 10001", { route: "/overview" });
    expect(stepOut<{ href: string }>(await startRun(analyst, ok.plan!.id), "app.navigate").href).toBe("/orders/10001");
    const missing = await submitObjective(analyst, "open order 99999", { route: "/overview" });
    const run = await startRun(analyst, missing.plan!.id);
    expect(run.status).toBe("failed");
    expect(run.steps[0].error).toMatch(/doesn't exist/);
  });
});

describe("selection context", () => {
  it("retries exactly the selected payments", async () => {
    const [p1, p2] = await db
      .select({ id: schema.payments.id })
      .from(schema.payments)
      .where(and(eq(schema.payments.status, "failed"), eq(schema.payments.failureCode, "gateway_timeout"), eq(schema.payments.retryCount, 0)))
      .limit(2);
    const s = await submitObjective(finance, "Retry these payments", { route: "/payments", selection: [{ type: "payment", id: p1.id }, { type: "payment", id: p2.id }] });
    expect(s.plan!.steps.map((x) => x.capability)).not.toContain("payments.find_failed"); // context replaced the search
    const run = await startRun(finance, s.plan!.id);
    const gate = stepOut<{ approvalId: string; preview: { items: { paymentId: string }[] } }>(run, "approvals.request_retry");
    expect(gate.preview.items.map((i) => i.paymentId).sort()).toEqual([p1.id, p2.id].sort());
  });

  it("stops cleanly when nothing selected is eligible, without an empty approval", async () => {
    const [p] = await db.select({ id: schema.payments.id }).from(schema.payments).where(eq(schema.payments.failureCode, "fraud_suspected")).limit(1);
    const s = await submitObjective(finance, "Retry this payment", { route: "/payments", selection: [{ type: "payment", id: p.id }] });
    const run = await startRun(finance, s.plan!.id);
    expect(run.status).toBe("succeeded");
    expect(run.steps.find((x) => x.capability === "payments.retry")?.status).toBe("skipped");
    const apr = await db.select().from(schema.approvals).where(eq(schema.approvals.runId, run.id));
    expect(apr).toHaveLength(0);
  });
});
