/**
 * B5: every visitor has a private copy of the scenario data. A reset or a retry in one sandbox never changes
 * another sandbox or the shared database, and a sandboxed request never silently falls back to shared data.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { count, eq } from "drizzle-orm";
import { db, dbReady, ensureSandbox, isStale, resetSandbox, schema, sharedDb, SandboxNotReadyError } from "@/server/db";
import { newSandboxId, runInSandbox, signSandboxId, verifySandboxCookie } from "./sandbox-id";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, getRun, startRun, submitObjective } from "@/engine/pipeline";
import { buildPassport, getRunDetail } from "@/server/services/runs";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
const A = newSandboxId();
const B = newSandboxId();
const inA = <T>(fn: () => Promise<T>) => runInSandbox(A, fn);
const inB = <T>(fn: () => Promise<T>) => runInSandbox(B, fn);
const runs = async () => Number((await db.select({ n: count() }).from(schema.workflowRuns))[0].n);
const finance = async () => (await db.select().from(schema.users).where(eq(schema.users.id, "usr_finance")))[0] as CurrentUser;

beforeAll(async () => {
  await dbReady();
  await Promise.all([inA(() => ensureSandbox(A)), inB(() => ensureSandbox(B))]);
});

describe("visitor sandboxes", () => {
  it("signs sandbox ids and rejects forged ones", () => {
    const id = newSandboxId();
    expect(verifySandboxCookie(signSandboxId(id))).toBe(id);
    expect(verifySandboxCookie(`${id}.forged`)).toBeNull();
    expect(verifySandboxCookie(signSandboxId(id).replace(id, newSandboxId()))).toBeNull();
    expect(verifySandboxCookie("sbx_../../etc.x")).toBeNull();
  });

  it("A runs and approves the flagship; B resets; A's run and Passport are unchanged, and shared data is untouched", async () => {
    const sharedRunsBefore = await runs();
    const { runId, passportBefore } = await inA(async () => {
      const u = await finance();
      const s = await submitObjective(u, FLAGSHIP, { route: "/workspace" });
      const run = await startRun(u, s.plan!.id);
      const { approvalId } = run.steps.find((x) => x.capability === "approvals.request_retry")!.output as { approvalId: string };
      await decideApproval(u, approvalId, "approved");
      return { runId: run.id, passportBefore: buildPassport((await getRunDetail(run.id))!) };
    });

    await inB(async () => {
      expect(await runs()).toBe(0);
      await resetSandbox(B);
    });

    await inA(async () => {
      const u = await finance();
      expect((await getRun(u, runId)).status).toBe("succeeded");
      const after = buildPassport((await getRunDetail(runId))!);
      expect(after.status).toBe(passportBefore.status);
      expect(after.checks.map((c) => [c.id, c.result])).toEqual(passportBefore.checks.map((c) => [c.id, c.result]));
      expect(after.checks.every((c) => c.result !== "failed")).toBe(true);
      expect(await runs()).toBeGreaterThanOrEqual(1);
    });
    expect(await runs()).toBe(sharedRunsBefore);
    expect(await inB(runs)).toBe(0);
  });

  it("refuses to query a sandbox that isn't prepared instead of falling back to shared data", async () => {
    const ghost = newSandboxId();
    expect(() => runInSandbox(ghost, () => db.select().from(schema.payments))).toThrow(SandboxNotReadyError);
  });

  it("keeps the registry in the shared database", async () => {
    const rows = await sharedDb.select().from(schema.sandboxes);
    expect(rows.map((r) => r.id)).toEqual(expect.arrayContaining([A, B]));
  });
});

describe("stale sandbox refresh", () => {
  const H = 3_600_000;
  const now = Date.UTC(2026, 11, 5, 12);
  it("re-seeds data older than 6 h once the visitor has been away 20 min", () => {
    expect(isStale(now - 7 * H, now - 30 * 60_000, now)).toBe(true);
  });
  it("never re-seeds while the visitor is active, however old the data", () => {
    expect(isStale(now - 20 * H, now - 60_000, now)).toBe(false);
  });
  it("keeps recent data even after a long absence", () => {
    expect(isStale(now - 2 * H, now - 2 * H, now)).toBe(false);
  });
});
