/**
 * An approval and its reminder task share one lifecycle: once Finance decides (or the approval expires), the
 * "Approve retry of …" task is no longer open. Running the same objective twice never duplicates review tasks.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, startRun, submitObjective } from "@/engine/pipeline";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let analyst: CurrentUser;
let finance: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;

beforeAll(async () => {
  await dbReady();
  analyst = await user("usr_analyst");
  finance = await user("usr_finance");
});
beforeEach(async () => {
  await resetAndSeed(db);
});

async function analystHandoff() {
  const s = await submitObjective(analyst, FLAGSHIP, { route: "/workspace" });
  const run = await startRun(analyst, s.plan!.id);
  const out = run.steps.find((x) => x.capability === "approvals.delegate_retry")!.output as { approvalId: string; taskId: string };
  return { run, ...out };
}
const task = async (id: string) => (await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)))[0];

describe("approval ↔ task lifecycle", () => {
  it("opens a reminder task for Finance when the analyst hands off", async () => {
    const h = await analystHandoff();
    expect((await task(h.taskId)).status).toBe("open");
  });

  it("closes the reminder when Finance approves", async () => {
    const h = await analystHandoff();
    await decideApproval(finance, h.approvalId, "approved");
    const t = await task(h.taskId);
    expect(t.status).toBe("resolved");
    expect(t.resolvedBy).toBe(finance.id);
    expect(t.resolutionNote).toMatch(/^Approved by/);
    const ev = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.action, "task.closed_by_approval"), eq(schema.auditEvents.resourceId, h.taskId)));
    expect(ev).toHaveLength(1);
  });

  it("closes the reminder with the reason when Finance rejects", async () => {
    const h = await analystHandoff();
    await decideApproval(finance, h.approvalId, "rejected", "Customer asked us to wait");
    const t = await task(h.taskId);
    expect(t.status).toBe("resolved");
    expect(t.resolutionNote).toContain("Customer asked us to wait");
  });

  it("closes the reminder as expired when a previewed payment changed", async () => {
    const h = await analystHandoff();
    const [apr] = await db.select().from(schema.approvals).where(eq(schema.approvals.id, h.approvalId));
    const first = (apr.payload as { items: { paymentId: string }[] }).items[0].paymentId;
    await db.update(schema.payments).set({ version: 999 }).where(eq(schema.payments.id, first));
    const r = await decideApproval(finance, h.approvalId, "approved");
    expect(r.stale?.length).toBeGreaterThan(0);
    expect((await task(h.taskId)).resolutionNote).toMatch(/^Expired/);
  });

  it("an analyst who can't decide leaves the reminder open", async () => {
    const h = await analystHandoff();
    await expect(decideApproval(analyst, h.approvalId, "approved")).rejects.toThrow();
    expect((await task(h.taskId)).status).toBe("open");
  });

  it("running the same objective twice doesn't duplicate open review tasks per payment", async () => {
    await analystHandoff();
    const open = async () => db.select().from(schema.tasks).where(and(eq(schema.tasks.status, "open"), eq(schema.tasks.entityType, "payment")));
    const before = new Set((await open()).map((t) => t.entityId));
    await analystHandoff();
    const after = (await open()).map((t) => t.entityId);
    expect(after.length).toBe(new Set(after).size);
    expect(new Set(after)).toEqual(before);
  });
});
