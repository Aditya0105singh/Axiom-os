/**
 * "Eligible for retry" means the same thing on every screen: the overview's action queue, the Payments metric strip
 * and the engine's eligibility step all count with one rule (reason, retry limit, order state).
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { startRun, submitObjective } from "@/engine/pipeline";
import { RETRYABLE_CODES } from "@/server/rules/payments";
import { getOverview } from "./overview";
import { paymentStats } from "./payments";
import { resolveRange } from "./time";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let analyst: CurrentUser;

beforeAll(async () => {
  await dbReady();
  analyst = (await db.select().from(schema.users).where(eq(schema.users.id, "usr_analyst")))[0] as CurrentUser;
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("one eligibility rule everywhere", () => {
  it("overview, Payments and the engine agree, even when a retryable reason has hit its retry limit", async () => {
    const now = new Date();
    // Make the reason-only count and the full rule differ: exhaust one transient failure's retries.
    const [victim] = await db
      .select({ id: schema.payments.id })
      .from(schema.payments)
      .where(and(eq(schema.payments.status, "failed"), inArray(schema.payments.failureCode, [...RETRYABLE_CODES] as ("gateway_timeout" | "bank_unavailable" | "insufficient_funds")[])))
      .limit(1);
    await db.update(schema.payments).set({ retryCount: 3 }).where(eq(schema.payments.id, victim.id));

    const overview = await getOverview(now);
    const stats = await paymentStats(resolveRange("24h", now));
    const s = await submitObjective(analyst, FLAGSHIP, { route: "/workspace" });
    const run = await startRun(analyst, s.plan!.id);
    const engine = run.steps.find((x) => x.capability === "payments.check_eligibility")!.output as { eligible: unknown[]; ineligible: unknown[] };

    expect(overview.split.eligible).toBe(stats.eligible);
    expect(stats.eligible).toBe(engine.eligible.length);
    expect(overview.split.review).toBe(engine.ineligible.length);
    // The old reason-only count would have included the exhausted payment.
    const reasonOnly = overview.failures.filter((f) => f.retryable).reduce((a, f) => a + f.count, 0);
    expect(reasonOnly).toBeGreaterThan(overview.split.eligible);
  });
});
