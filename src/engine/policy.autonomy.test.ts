/**
 * Autonomy policy: limits can only lower autonomy, are enforced by the executor, and the sandbox replay
 * reports exactly which recorded runs a draft would have stopped.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { count, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { setAutonomyPolicy, setPolicies } from "@/server/services/policy-settings";
import { replayPolicy } from "@/server/services/policy-replay";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, listApprovals, startRun, submitObjective } from "./pipeline";
import { getCapability } from "./registry";
import { allowedLevels, autonomyBlock, effectiveLevel, EDITABLE, normalizePolicy } from "./autonomy-policy";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
const RESTOCK = "Find products that can't fulfil paid orders and prepare replenishment requests";
let finance: CurrentUser, ops: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;
const run = async (u: CurrentUser, text: string) => {
  const s = await submitObjective(u, text, { route: "/workspace" });
  return startRun(u, s.plan!.id);
};

beforeAll(async () => {
  await dbReady();
  [finance, ops] = await Promise.all([user("usr_finance"), user("usr_ops")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("policy model", () => {
  it("can only lower autonomy: a limit above the built-in level is clamped or dropped", () => {
    const draft = getCapability("inventory.create_restock_draft");
    expect(effectiveLevel(draft, { [draft.id]: "autonomous" })).toBe("draft");
    expect(normalizePolicy({ [draft.id]: "autonomous" })).toEqual({});
    expect(allowedLevels(getCapability("payments.retry"))).not.toContain("autonomous");
  });

  it("only writes and gates are editable; reads are never blocked", () => {
    expect(EDITABLE.every((c) => c.mutates || c.approval)).toBe(true);
    expect(autonomyBlock(getCapability("payments.find_failed"), { "payments.find_failed": "observe" })).toBeNull();
  });
});

describe("enforcement", () => {
  it("a restock draft limited to Recommend is blocked and nothing is written", async () => {
    await setAutonomyPolicy({ "inventory.create_restock_draft": "recommend" });
    const r = await run(ops, RESTOCK);
    expect(r.steps.find((s) => s.capability === "inventory.create_restock_draft")!.status).toBe("blocked");
    expect(r.steps.find((s) => s.capability === "inventory.calculate_shortage")!.status).toBe("succeeded");
    expect(Number((await db.select({ n: count() }).from(schema.restockDrafts))[0].n)).toBe(0);
  });

  it("payments limited below Approve first never reach the approval gate", async () => {
    await setAutonomyPolicy({ "approvals.request_retry": "draft" });
    const r = await run(finance, FLAGSHIP);
    expect(r.steps.find((s) => s.capability === "approvals.request_retry")!.status).toBe("blocked");
    expect((await listApprovals(finance)).length).toBe(0);
  });

  it("rejecting without a reason is refused while the policy is on, allowed when off", async () => {
    await run(finance, FLAGSHIP);
    const [apr] = await listApprovals(finance);
    await expect(decideApproval(finance, apr.id, "rejected")).rejects.toThrow(/reason/);
    await setPolicies({ requireRejectReason: false });
    const res = await decideApproval(finance, apr.id, "rejected");
    expect(res.approval.decision).toBe("rejected");
  });
});

describe("sandbox replay", () => {
  it("reports the runs a stricter draft would stop, with the money held back, without changing data", async () => {
    await run(finance, FLAGSHIP);
    await run(ops, RESTOCK);
    const before = Number((await db.select({ n: count() }).from(schema.auditEvents))[0].n);
    const r = await replayPolicy({ "approvals.request_retry": "recommend" });
    expect(r.window.runs).toBe(2);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0].direction).toBe("stops");
    expect(r.metrics.amountHeld).toBeGreaterThan(0);
    expect(r.diff).toEqual([expect.objectContaining({ capability: "approvals.request_retry", from: "Approve first", to: "Recommend" })]);
    expect(Number((await db.select({ n: count() }).from(schema.auditEvents))[0].n)).toBe(before);
    expect((await replayPolicy({})).changes).toHaveLength(0);
  });
});
