import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, startRun, submitObjective } from "@/engine/pipeline";
import { buildPassport, getRunDetail, listRuns, verifyPassport } from "./runs";
import { listTasks, resolveTask } from "./tasks";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser, ops: CurrentUser, analyst: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;

beforeAll(async () => {
  await dbReady();
  [finance, ops, analyst] = await Promise.all([user("usr_finance"), user("usr_ops"), user("usr_analyst")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
});

async function flagshipDone() {
  const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
  const gated = await startRun(finance, s.plan!.id);
  const gate = gated.steps.find((x) => x.capability === "approvals.request_retry")!.output as { approvalId: string };
  return { gated, done: (await decideApproval(finance, gate.approvalId, "approved")).run! };
}

describe("Intent Passport", () => {
  it("classifies a paused run and then the completed run", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    const gated = await startRun(finance, s.plan!.id);
    expect(buildPassport((await getRunDetail(gated.id))!).status).toBe("awaiting_approval");

    const { done } = await flagshipDone();
    const p = buildPassport((await getRunDetail(done.id))!);
    expect(p.status).toBe("achieved");
    expect(p.requirements.every((r) => r.satisfied)).toBe(true);
    expect(p.approvals[0]).toMatchObject({ decision: "approved", by: finance.name });
    expect(p.stateChanges.some((c) => c.action === "payments.retry")).toBe(true);
    expect(p.unresolved).toEqual([]);
  });

  it("has a digest that detects any edit to the exported receipt", async () => {
    const { done } = await flagshipDone();
    const p = buildPassport((await getRunDetail(done.id))!);
    expect(verifyPassport(p).valid).toBe(true);
    expect(verifyPassport(JSON.parse(JSON.stringify(p))).valid).toBe(true); // survives a JSON round trip
    const edited = JSON.parse(JSON.stringify(p));
    edited.workflow[0].status = "failed";
    expect(verifyPassport(edited).valid).toBe(false);
    const forged = { ...p, actor: { ...p.actor, name: "Someone else" } };
    expect(verifyPassport(forged).valid).toBe(false);
  });

  it("reports partial achievement with the reason when a role can't do part of the objective", async () => {
    const s = await submitObjective(analyst, "Find products that can't fulfil paid orders and prepare replenishment requests", { route: "/workspace" });
    const run = await startRun(analyst, s.plan!.id);
    const p = buildPassport((await getRunDetail(run.id))!);
    expect(p.status).toBe("partially_achieved");
    expect(p.unresolved[0]).toMatch(/Restock drafts prepared.*inventory\.write/);
  });

  it("lists runs with their objective and owner", async () => {
    await flagshipDone();
    const { rows } = await listRuns({});
    expect(rows[0]).toMatchObject({ text: FLAGSHIP, userName: finance.name });
  });
});

describe("Tasks inbox", () => {
  it("only lets the assigned role resolve a task, once", async () => {
    await flagshipDone();
    const { rows } = await listTasks(finance, { status: "open", mine: true });
    expect(rows.length).toBeGreaterThan(0);
    const t = rows[0];
    expect(t.canResolve).toBe(true);
    await expect(resolveTask(ops, t.id, "not mine")).rejects.toThrow(/Only a Finance Manager/);
    await resolveTask(finance, t.id, "Customer re-paid by card");
    await expect(resolveTask(finance, t.id, "again")).rejects.toThrow(/already resolved/);
    const [row] = await db.select().from(schema.tasks).where(eq(schema.tasks.id, t.id));
    expect(row).toMatchObject({ status: "resolved", resolvedBy: finance.id, resolutionNote: "Customer re-paid by card" });
    const denied = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.action, "task.resolve"), eq(schema.auditEvents.authorization, "denied")));
    expect(denied).toHaveLength(1);
  });
});
