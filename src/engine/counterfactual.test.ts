/**
 * B1 IntentLens: scenarios re-plan for real, are classified by the requirements they still meet,
 * write nothing (row counts prove it), never alter the stored plan, and never grant a role.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { simulateScenario } from "./counterfactual";
import { startRun, submitObjective } from "./pipeline";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser, analyst: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;
const planFor = async (u: CurrentUser, text = FLAGSHIP) => (await submitObjective(u, text, { route: "/workspace" })).plan!.id;

beforeAll(async () => {
  await dbReady();
  [finance, analyst] = await Promise.all([user("usr_finance"), user("usr_analyst")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("IntentLens counterfactuals", () => {
  it("no scenario: same plan", async () => {
    const r = await simulateScenario(finance, await planFor(finance), {});
    expect(r.outcome.kind).toBe("unchanged");
    expect(r.reasons).toEqual([]);
  });

  it("gateway down for Finance: same goal through a handoff, with a reason for each change", async () => {
    const r = await simulateScenario(finance, await planFor(finance), { gatewayDown: true });
    expect(r.diff.removed).toContain("payments.retry");
    expect(r.diff.added).toContain("approvals.delegate_retry");
    expect(["same_goal", "partial"]).toContain(r.outcome.kind);
    const removed = r.reasons.find((x) => x.capability === "payments.retry")!;
    expect(removed.change).toBe("removed");
    expect(removed.reason).toMatch(/gateway/i);
    const added = r.reasons.find((x) => x.capability === "approvals.delegate_retry")!;
    expect(added.reason).toMatch(/reachable/);
  });

  it("no approver as the Analyst: the retry requirement becomes unmet (partial)", async () => {
    const r = await simulateScenario(analyst, await planFor(analyst), { noApprover: true });
    expect(r.outcome.kind).toBe("partial");
    if (r.outcome.kind === "partial") expect(r.outcome.lost.join()).toMatch(/retried/i);
    expect(r.reasons.some((x) => x.change === "unmet")).toBe(true);
  });

  it("a ₹1 cap leaves nothing in scope: not possible; a ₹10k cap raises the excluded count", async () => {
    const id = await planFor(finance);
    const none = await simulateScenario(finance, id, { maxAmount: 1 });
    expect(none.outcome.kind).toBe("not_possible");
    const capped = await simulateScenario(finance, id, { maxAmount: 10_000 });
    expect(capped.hypothetical.estimate!.excludedByCap).toBeGreaterThan(0);
    expect(capped.hypothetical.estimate!.failed).toBeLessThan(capped.baseline.estimate!.failed);
  });

  it("writes nothing: 0 rows changed across 5 tables, and the stored plan is unchanged", async () => {
    const id = await planFor(finance);
    const [before] = await db.select().from(schema.workflowPlans).where(eq(schema.workflowPlans.id, id));
    for (const s of [{ gatewayDown: true }, { noApprover: true }, { maxAmount: 10_000 }, { role: "analyst" as const }, {}]) {
      const r = await simulateScenario(finance, id, s);
      expect(r.writes.tables).toHaveLength(5);
      expect(r.writes.changed).toBe(0);
    }
    const [after] = await db.select().from(schema.workflowPlans).where(eq(schema.workflowPlans.id, id));
    expect(after).toEqual(before);
  });

  it("a hypothetical role grants nothing: the Analyst's plan still can't charge when run", async () => {
    const id = await planFor(analyst);
    const r = await simulateScenario(analyst, id, { role: "finance_manager" });
    expect(r.hypothetical.steps.map((s) => s.capability)).toContain("payments.retry");
    expect(r.executable).toBe(false);
    const run = await startRun(analyst, id);
    expect(run.steps.map((s) => s.capability)).not.toContain("payments.retry");
  });
});
