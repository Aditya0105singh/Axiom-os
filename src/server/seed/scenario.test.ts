/**
 * The Golden Demo Scenario, checked end to end. Expected values are worked out here from the scenario definition
 * and the generated rows (plain arithmetic, not the app's services); the app's own queries must then agree.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { generateDataset } from "./generate";
import { INCIDENT_FAILED, SCENARIO } from "./scenario";
import { RETRYABLE_CODES } from "@/server/rules/payments";
import { decideOutcome } from "@/server/sandbox/gateway";
import { failureBreakdown, paymentStats } from "@/server/services/payments";
import { resolveRange } from "@/server/services/time";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, startRun, submitObjective } from "@/engine/pipeline";

const DAY = 86_400_000;
const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
const expectedEligible = SCENARIO.incident.failures.filter((f) => RETRYABLE_CODES.has(f.code)).reduce((a, f) => a + f.count, 0);

describe("Golden Demo Scenario: generated rows", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  const d = generateDataset(now);
  const recentFailed = d.payments.filter((p) => p.status === "failed" && now.getTime() - p.createdAt.getTime() < DAY);

  it(`has exactly ${INCIDENT_FAILED} failed payments in the last 24 hours, with the scenario's causes`, () => {
    expect(recentFailed).toHaveLength(INCIDENT_FAILED);
    for (const f of SCENARIO.incident.failures) expect(recentFailed.filter((p) => p.failureCode === f.code), f.code).toHaveLength(f.count);
  });

  it("places every incident failure 20 minutes to 12 hours before the reference clock", () => {
    for (const p of recentFailed) {
      const age = now.getTime() - p.createdAt.getTime();
      expect(age).toBeGreaterThanOrEqual(20 * 60_000 - 90_000);
      expect(age).toBeLessThanOrEqual(SCENARIO.incident.windowHours * 3_600_000);
    }
  });

  it("starts the incident payments unretried, on orders still awaiting payment", () => {
    const status = new Map(d.orders.map((o) => [o.id, o.status]));
    for (const p of recentFailed) {
      expect(p.retryCount).toBe(0);
      expect(status.get(p.orderId)).toBe("payment_failed");
    }
  });

  it("is identical for any reference clock, apart from the timestamps", () => {
    const later = generateDataset(new Date(now.getTime() + 5 * DAY));
    expect(later.payments.map((p) => [p.id, p.status, p.failureCode, p.amount])).toEqual(d.payments.map((p) => [p.id, p.status, p.failureCode, p.amount]));
  });
});

describe("Golden Demo Scenario: what the app reports", () => {
  let analyst: CurrentUser;
  let finance: CurrentUser;
  const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;
  const now = new Date();
  const d = generateDataset(now);
  const recent = d.payments.filter((p) => p.status === "failed" && now.getTime() - p.createdAt.getTime() < DAY);
  const expectedAmount = recent.reduce((a, p) => a + p.amount, 0);
  const eligible = recent.filter((p) => RETRYABLE_CODES.has(p.failureCode ?? ""));

  beforeAll(async () => {
    await dbReady();
    await resetAndSeed(db, now);
    analyst = await user("usr_analyst");
    finance = await user("usr_finance");
  });

  it("Home and Payments count the same failures, eligibility and amount", async () => {
    const s = await paymentStats(resolveRange("24h"));
    expect(s.failed).toBe(INCIDENT_FAILED);
    expect(s.eligible).toBe(expectedEligible);
    expect(s.review).toBe(INCIDENT_FAILED - expectedEligible);
    expect(Math.abs(s.failedAmount - expectedAmount)).toBeLessThan(0.01);
    const causes = await failureBreakdown(resolveRange("24h"));
    for (const f of SCENARIO.incident.failures) expect(causes.find((c) => c.code === f.code)?.count, f.code).toBe(f.count);
  });

  it("the flagship run's outcomes match what the sandbox gateway rules predict", async () => {
    const plan = (await submitObjective(analyst, FLAGSHIP, { route: "/workspace" })).plan!;
    const run = await startRun(analyst, plan.id);
    const { approvalId } = run.steps.find((x) => x.capability === "approvals.delegate_retry")!.output as { approvalId: string };
    const decided = await decideApproval(finance, approvalId, "approved");
    expect(decided.run).toBeTruthy();
    const after = await db.select().from(schema.payments);
    const byId = new Map(after.map((p) => [p.id, p]));
    const predictedOk = eligible.filter((p) => decideOutcome(p.id, p.failureCode ?? null, 1) === "succeeded");
    for (const p of eligible) {
      const want = decideOutcome(p.id, p.failureCode ?? null, 1) === "succeeded" ? "succeeded" : "failed";
      expect(byId.get(p.id)?.status, p.id).toBe(want);
    }
    // Review tasks about payments (the approval's own reminder task is bookkeeping, not a case).
    const tasks = (await db.select().from(schema.tasks)).filter((t) => t.entityType === "payment");
    // One review task per payment that can't be retried, plus one per payment the issuer declined on retry.
    expect(tasks.length).toBe(INCIDENT_FAILED - expectedEligible + (eligible.length - predictedOk.length));

    // Evidence drilldown: every headline figure is backed by exactly the records the run stored, and they add up.
    const { getEvidence, EVIDENCE_METRICS } = await import("@/server/services/evidence");
    const want = { investigated: INCIDENT_FAILED, eligible: expectedEligible, review: INCIDENT_FAILED - expectedEligible, recovered: predictedOk.length, declined: eligible.length - predictedOk.length, unresolved: INCIDENT_FAILED - predictedOk.length };
    for (const m of EVIDENCE_METRICS) {
      const ev = (await getEvidence(run.id, m))!;
      expect(ev.reconciles, m).toBe(true);
      expect(ev.rows.length, m).toBe(want[m]);
    }
    const rec = (await getEvidence(run.id, "recovered"))!;
    expect(rec.rows.every((r) => r.now?.status === "succeeded" && r.now.orderStatus === "paid")).toBe(true);
    const dec = (await getEvidence(run.id, "declined"))!;
    expect(dec.rows.every((r) => r.now?.status === "failed" && r.now.openTask)).toBe(true);
  });
});

describe("expected outcomes (data page)", () => {
  it("agree with the scenario definition", async () => {
    const { expectedOutcomes } = await import("./expected");
    const e = expectedOutcomes(new Date("2026-12-03T10:00:00Z"));
    expect(e.failed).toBe(INCIDENT_FAILED);
    expect(e.eligible).toBe(expectedEligible);
    expect(e.recovered + e.declinedOnRetry).toBe(e.eligible);
    expect(e.reviewTasks).toBe(e.review + e.declinedOnRetry);
    // Pinned: the numbers the data page, docs and demo narration use. A change here must be deliberate.
    expect({ recovered: e.recovered, declined: e.declinedOnRetry, tasks: e.reviewTasks, shortages: e.shortages, pune: e.deliveredPune }).toEqual({
      recovered: 15,
      declined: 5,
      tasks: 12,
      shortages: 8,
      pune: 350,
    });
  });
});
