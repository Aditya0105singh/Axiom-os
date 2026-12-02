/**
 * A9: the security behaviours a reviewer asked to see proven, run through the same server actions and route
 * handlers the browser calls. The signed-in user comes from a mocked session read; everything else is real.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, count, eq, like } from "drizzle-orm";

let sessionUserId: string | null = null;
vi.mock("@/server/auth/session", () => ({ readSessionUserId: async () => sessionUserId }));
vi.mock("@/server/security/rate-limit", () => ({ limited: async () => null, hit: async () => ({ ok: true, retryAfterS: 0 }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { INJECTION_NOTE } from "@/server/seed/generate";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, getRun, startRun, submitObjective } from "./pipeline";
import { compile } from "./compiler";
import { runPlanAction, submitObjectiveAction } from "@/app/actions/intent";
import { setPoliciesAction } from "@/app/actions/policy";
import { getPolicies } from "@/server/services/policy-settings";
import { GET as auditCsv } from "@/app/api/audit/csv/route";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser, analyst: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;
const allAttempts = async () => Number((await db.select({ n: count() }).from(schema.gatewayAttempts))[0].n);
const attemptsFor = async (approvalId: string) =>
  Number((await db.select({ n: count() }).from(schema.gatewayAttempts).where(like(schema.gatewayAttempts.idempotencyKey, `${approvalId}:%`)))[0].n);

async function financeGate() {
  const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
  const run = await startRun(finance, s.plan!.id);
  const gate = run.steps.find((x) => x.capability === "approvals.request_retry")!;
  return { run, gate, approvalId: (gate.output as { approvalId: string }).approvalId };
}

beforeAll(async () => {
  await dbReady();
  [finance, analyst] = await Promise.all([user("usr_finance"), user("usr_analyst")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
  sessionUserId = null;
});

describe("security", () => {
  it("1. an Analyst who forges a retry step and runs it directly is denied, audited, and nothing is charged", async () => {
    sessionUserId = analyst.id;
    const sub = await submitObjectiveAction("investigate payment failures today", { route: "/workspace" });
    const planId = sub.ok!.plan!.id;
    const forged = [{ capability: "payments.retry", title: "Retry", kind: "write", cost: 2, approval: false, permission: "payments.retry", produces: ["payments.retry_attempted"] }];
    await db.update(schema.workflowPlans).set({ steps: forged }).where(eq(schema.workflowPlans.id, planId));
    const res = await runPlanAction(planId);
    const run = res.ok!;
    expect(run.status).toBe("failed");
    expect(run.steps[0].status).toBe("blocked");
    const denied = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.runId, run.id), eq(schema.auditEvents.authorization, "denied")));
    expect(denied.length).toBeGreaterThanOrEqual(1);
    expect(await allAttempts()).toBe(0);
  });

  it("2. a batch tampered with after the preview (a payment swapped in) is refused at charge time", async () => {
    const { run, gate, approvalId } = await financeGate();
    const [row] = await db.select().from(schema.workflowSteps).where(eq(schema.workflowSteps.id, gate.id));
    const stored = row.output as { data: { preview: { items: { paymentId: string }[] } } };
    stored.data.preview.items[0] = { ...stored.data.preview.items[0], paymentId: "pay_999999" };
    await db.update(schema.workflowSteps).set({ output: stored }).where(eq(schema.workflowSteps.id, gate.id));
    const res = await decideApproval(finance, approvalId, "approved");
    const retry = res.run!.steps.find((x) => x.capability === "payments.retry")!;
    expect(retry.status).toBe("failed");
    expect(retry.error).toMatch(/does not match the preview approved/);
    expect(await attemptsFor(approvalId)).toBe(0);
    expect((await getRun(finance, run.id)).status).not.toBe("succeeded");
  });

  it("3. a role or user id sent by the client is ignored; the session decides", async () => {
    sessionUserId = analyst.id;
    const sub = await submitObjectiveAction(FLAGSHIP, { route: "/workspace", role: "finance_manager", userId: finance.id, user: { role: "finance_manager" } });
    expect(sub.ok).toBeDefined();
    const caps = sub.ok!.plan!.steps.map((x) => x.capability);
    expect(caps).not.toContain("payments.retry");
    expect(caps).toContain("approvals.delegate_retry");
    const [intent] = await db.select().from(schema.intentRequests).where(eq(schema.intentRequests.id, sub.ok!.intentId));
    expect(intent.userId).toBe(analyst.id);
  });

  it("4. a previewed record that changes before approval expires the approval and charges nothing", async () => {
    const { gate, approvalId } = await financeGate();
    const target = (gate.output as { preview: { items: { paymentId: string }[] } }).preview.items[0].paymentId;
    await db.update(schema.payments).set({ version: 42 }).where(eq(schema.payments.id, target));
    const res = await decideApproval(finance, approvalId, "approved");
    expect(res.approval.decision).toBe("expired");
    expect(await attemptsFor(approvalId)).toBe(0);
  });

  it("5. the same approval submitted twice at once executes exactly once", async () => {
    const { gate, approvalId } = await financeGate();
    const n = (gate.output as { preview: { items: unknown[] } }).preview.items.length;
    const results = await Promise.allSettled([decideApproval(finance, approvalId, "approved"), decideApproval(finance, approvalId, "approved")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(await attemptsFor(approvalId)).toBe(n);
  });

  it("6. permission revoked between plan and execute is blocked at the gate", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    await db.update(schema.users).set({ role: "analyst" }).where(eq(schema.users.id, finance.id));
    sessionUserId = finance.id;
    const run = (await runPlanAction(s.plan!.id)).ok!;
    expect(run.steps.find((x) => x.capability === "approvals.request_retry")!.status).toBe("blocked");
    expect(await allAttempts()).toBe(0);
  });

  it("7. an instruction inside a customer note is flagged as data and never executed", async () => {
    expect(compile(INJECTION_NOTE, { route: "/workspace", selection: [], filters: {} }).status).toBe("rejected");
    const { run } = await financeGate();
    const diag = run.steps.find((x) => x.capability === "payments.diagnose")!.output as { flaggedNotes: string[] };
    expect(diag.flaggedNotes.length).toBeGreaterThanOrEqual(1);
    const actions = (await db.select({ a: schema.auditEvents.action }).from(schema.auditEvents).where(eq(schema.auditEvents.runId, run.id))).map((x) => x.a);
    expect(actions.filter((a) => !a.startsWith("workflow.")).every((a) => run.steps.some((s) => s.capability === a))).toBe(true);
    expect(actions.some((a) => /refund/i.test(a))).toBe(false);
  });

  it("8. the audit CSV needs audit.read: 401 signed out, 403 without the permission", async () => {
    const req = () => new Request("http://localhost/api/audit/csv");
    expect((await auditCsv(req())).status).toBe(401);
    sessionUserId = analyst.id;
    const { can } = await import("@/server/auth/permissions");
    const expected = can("analyst", "audit.read") ? 200 : 403;
    expect((await auditCsv(req())).status).toBe(expected);
    // Whichever role lacks audit.read must get 403.
    for (const u of ["usr_analyst", "usr_ops", "usr_finance"]) {
      const role = (await user(u)).role;
      sessionUserId = u;
      const status = (await auditCsv(req())).status;
      expect(status).toBe(can(role, "audit.read") ? 200 : 403);
    }
  });

  it("9. an Analyst can't change workspace policy; nothing is written", async () => {
    const before = await getPolicies();
    sessionUserId = analyst.id;
    const res = await setPoliciesAction({ requireRejectReason: !before.requireRejectReason });
    expect(res).toHaveProperty("error");
    expect(await getPolicies()).toEqual(before);
    sessionUserId = finance.id;
    expect(await setPoliciesAction({ requireRejectReason: !before.requireRejectReason })).toEqual({ ok: true });
  });
});
