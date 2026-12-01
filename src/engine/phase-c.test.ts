/** Counterfactuals, background execution, interrupted-run recovery and restock drafts, on embedded Postgres. */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { count, eq, like } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, getRun, startRun, submitObjective, STALE_RUN_MS } from "./pipeline";
import { simulateScenario } from "./counterfactual";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser, ops: CurrentUser, analyst: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;
const n = async (t: Parameters<typeof db.select>[0] extends never ? never : any) => Number((await db.select({ n: count() }).from(t))[0].n); // eslint-disable-line @typescript-eslint/no-explicit-any
const attempts = async (approvalId: string) =>
  Number((await db.select({ n: count() }).from(schema.gatewayAttempts).where(like(schema.gatewayAttempts.idempotencyKey, `${approvalId}:%`)))[0].n);

beforeAll(async () => {
  await dbReady();
  [finance, ops, analyst] = await Promise.all([user("usr_finance"), user("usr_ops"), user("usr_analyst")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("counterfactual re-planning", () => {
  it("re-plans around a down gateway and an absent approver, and writes nothing", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    const before = await Promise.all([n(schema.workflowRuns), n(schema.approvals), n(schema.tasks), n(schema.auditEvents)]);

    const down = await simulateScenario(finance, s.plan!.id, { gatewayDown: true });
    expect(down.diff.removed).toContain("payments.retry");
    expect(down.diff.added).toContain("approvals.delegate_retry");
    expect(down.hypothetical.pruned.find((p) => p.capability === "payments.retry")?.reason).toBe("Unavailable in scenario");

    const nobody = await simulateScenario(finance, s.plan!.id, { noApprover: true });
    expect(nobody.diff.newlyUnmet).toEqual(["Eligible payments retried and verified"]);
    expect(nobody.hypothetical.unmet[0].reason).toMatch(/No approver/);

    const capped = await simulateScenario(finance, s.plan!.id, { maxAmount: 50_000 });
    expect(capped.hypothetical.estimate!.eligible).toBeLessThan(capped.baseline.estimate!.eligible);
    expect(capped.hypothetical.estimate!.excludedByCap).toBeGreaterThan(0);

    const asAnalyst = await simulateScenario(finance, s.plan!.id, { role: "analyst" });
    expect(asAnalyst.hypothetical.steps.map((x) => x.capability)).toContain("approvals.delegate_retry");
    expect(asAnalyst.executable).toBe(false);

    expect(await Promise.all([n(schema.workflowRuns), n(schema.approvals), n(schema.tasks), n(schema.auditEvents)])).toEqual(before);
  });

  it("refuses to simulate another user's plan", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    await expect(simulateScenario(analyst, s.plan!.id, {})).rejects.toThrow(/another user/);
  });
});

describe("background execution and recovery", () => {
  it("returns immediately when scheduled, then completes when the job runs", async () => {
    const s = await submitObjective(analyst, "investigate payment failures today", { route: "/workspace" });
    let job: (() => Promise<void>) | undefined;
    const run = await startRun(analyst, s.plan!.id, { schedule: (j) => (job = j) });
    expect(run.status).toBe("running");
    expect(run.steps.every((x) => x.status === "pending")).toBe(true);
    await job!();
    expect((await getRun(analyst, run.id)).status).toBe("succeeded");
  });

  it("resumes an interrupted run exactly once and never double-charges", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    const gated = await startRun(finance, s.plan!.id);
    const gate = gated.steps.find((x) => x.capability === "approvals.request_retry")!.output as { approvalId: string; preview: { items: unknown[] } };

    // Approve, but the "process dies" before the scheduled job runs: the job is captured and dropped.
    await decideApproval(finance, gate.approvalId, "approved", undefined, { schedule: () => {} });
    await db
      .update(schema.workflowRuns)
      .set({ updatedAt: new Date(Date.now() - STALE_RUN_MS - 5_000) })
      .where(eq(schema.workflowRuns.id, gated.id));

    const recovered = await getRun(finance, gated.id); // first request after the crash recovers it
    expect(recovered.status).toBe("succeeded");
    const again = await getRun(finance, gated.id);
    expect(again.status).toBe("succeeded");
    expect(await attempts(gate.approvalId)).toBe(gate.preview.items.length);
    const resumed = await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.action, "workflow.resumed"));
    expect(resumed).toHaveLength(1);
  });

  it("doesn't touch runs whose heartbeat is fresh", async () => {
    const s = await submitObjective(analyst, "investigate payment failures today", { route: "/workspace" });
    const run = await startRun(analyst, s.plan!.id, { schedule: () => {} });
    expect((await getRun(analyst, run.id)).status).toBe("running");
  });
});

describe("restock drafts", () => {
  const OBJ = "Find products that can't fulfil paid orders and prepare replenishment requests";

  it("lets an Operations Manager draft restock orders for every shortage", async () => {
    const s = await submitObjective(ops, OBJ, { route: "/workspace" });
    expect(s.plan!.steps.map((x) => x.capability)).toContain("inventory.create_restock_draft");
    const run = await startRun(ops, s.plan!.id);
    expect(run.status).toBe("succeeded");
    const short = run.steps.find((x) => x.capability === "inventory.calculate_shortage")!.output as { shortages: unknown[] };
    const drafts = await db.select().from(schema.restockDrafts).where(eq(schema.restockDrafts.workflowRunId, run.id));
    expect(drafts).toHaveLength(short.shortages.length);
    expect(drafts.every((d) => d.status === "draft" && d.quantity > 0)).toBe(true);
  });

  it("tells an analyst why drafting isn't possible and still finds the shortages", async () => {
    const s = await submitObjective(analyst, OBJ, { route: "/workspace" });
    expect(s.plan!.ok).toBe(false);
    expect(s.plan!.unmet[0]).toMatchObject({ label: "Restock drafts prepared" });
    expect(s.plan!.unmet[0].reason).toMatch(/inventory\.write/);
    expect(s.plan!.steps.map((x) => x.capability)).toContain("inventory.calculate_shortage");
  });
});
