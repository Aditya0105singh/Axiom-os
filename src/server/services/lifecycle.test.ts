/**
 * Objective lifecycle: a verified Analyst run that hands retries to Finance does NOT mean the objective is achieved.
 * The status follows the real chain of rows: investigation → approval → Finance run → reconciliation → escalations.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, startRun, submitObjective } from "@/engine/pipeline";
import { getLifecycle } from "./lifecycle";
import { buildPassport, getRunDetail } from "./runs";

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

async function analystRun() {
  const s = await submitObjective(analyst, FLAGSHIP, { route: "/workspace" });
  const run = await startRun(analyst, s.plan!.id);
  const { approvalId } = run.steps.find((x) => x.capability === "approvals.delegate_retry")!.output as { approvalId: string };
  return { run, approvalId };
}
const passportOf = async (runId: string) => buildPassport((await getRunDetail(runId))!);

describe("objective lifecycle", () => {
  it("analyst run is verified, but the objective waits for Finance", async () => {
    const { run } = await analystRun();
    expect(run.status).toBe("succeeded");
    const life = (await getLifecycle(run.id))!;
    expect(life.status).toBe("awaiting_approval");
    expect(life.numbers!.charged).toBe(0);
    expect(life.stages.find((s) => s.key === "approval")!.status).toBe("waiting");
    expect(life.stages.find((s) => s.key === "retry")!.status).toBe("pending");
    expect((await passportOf(run.id)).status).toBe("awaiting_approval");
  });

  it("after Finance approves and the retries reconcile, both runs show one achieved objective", async () => {
    const { run, approvalId } = await analystRun();
    const res = await decideApproval(finance, approvalId, "approved");
    const financeRun = res.run!;
    const fromAnalyst = (await getLifecycle(run.id))!;
    const fromFinance = (await getLifecycle(financeRun.id))!;
    expect(fromFinance.rootRunId).toBe(run.id);
    expect(fromAnalyst.runs.map((r) => r.id)).toEqual([run.id, financeRun.id]);
    expect(fromAnalyst.status).toBe("achieved");
    const n = fromAnalyst.numbers!;
    expect(n.charged + n.declined).toBe(n.eligible);
    expect(n.ledgerMatched).toBe(n.ledgerChecked);
    expect(n.stillUnresolved).toBe(n.review + n.declined);
    expect(fromAnalyst.approval).toMatchObject({ decision: "approved", by: finance.name });
    const p = await passportOf(financeRun.id);
    expect(p.status).toBe("achieved");
    expect(p.objectiveLifecycle!.rootRunId).toBe(run.id);
  });

  it("a rejected handoff leaves the objective partially achieved, with nothing charged", async () => {
    const { run, approvalId } = await analystRun();
    await decideApproval(finance, approvalId, "rejected", "Hold until Monday");
    const life = (await getLifecycle(run.id))!;
    expect(life.status).toBe("partially_achieved");
    expect(life.numbers!.charged).toBe(0);
    expect(life.stages.find((s) => s.key === "retry")!.status).toBe("skipped");
  });

  it("Finance running the objective itself goes straight to achieved after its own approval", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    const gated = await startRun(finance, s.plan!.id);
    expect((await getLifecycle(gated.id))!.status).toBe("awaiting_approval");
    const { approvalId } = gated.steps.find((x) => x.capability === "approvals.request_retry")!.output as { approvalId: string };
    await decideApproval(finance, approvalId, "approved");
    expect((await getLifecycle(gated.id))!.status).toBe("achieved");
  });

  it("read-only objectives are achieved when their run is verified", async () => {
    const s = await submitObjective(analyst, "Compare our top 3 best-selling headphones by revenue and rating", { route: "/products" });
    const run = await startRun(analyst, s.plan!.id);
    const life = (await getLifecycle(run.id))!;
    expect(life.status).toBe("achieved");
    expect(life.runs).toHaveLength(1);
  });
});
