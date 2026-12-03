"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db, dbReady, dropSandbox, ensureSandbox, resetSandbox, schema } from "@/server/db";
import { usingPglite } from "@/server/db/client";
import { createSession, enterDemoSandbox, leaveDemoSandbox, readSandboxCookies } from "@/server/auth/session";
import { runInSandbox } from "@/server/db/sandbox-id";
import { limited } from "@/server/security/rate-limit";
import { getCurrentUser } from "@/server/auth/current-user";
import { getFault } from "@/server/sandbox/gateway";
import { getLifecycle } from "@/server/services/lifecycle";
import { TOUR_OBJECTIVE, type TourFacts } from "@/lib/tour/scenario";

/**
 * Starts (or restarts) the guided demo in a brand-new sandbox seeded from the Golden Demo Scenario at this moment.
 * The visitor's own sandbox is set aside, untouched, and comes back on Exit. Another visitor's data is never involved.
 * The demo begins as the Operations Analyst, through the same session mechanism as the login page.
 */
export async function startGuidedDemo() {
  await dbReady();
  const rl = await limited("signin");
  if (rl) return { error: rl };
  const { demo, previousDemo } = await enterDemoSandbox();
  await ensureSandbox(demo);
  // Embedded Postgres clones sandboxes from a template seeded earlier; re-anchor the demo's clock to now.
  if (usingPglite()) await resetSandbox(demo);
  if (previousDemo) void dropSandbox(previousDemo).catch(() => {});
  await runInSandbox(demo, async () => {
    const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, "usr_analyst")).limit(1);
    if (!u) throw new Error("Demo account missing");
  });
  await createSession("usr_analyst");
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/** Ends the guided demo: back to the visitor's own sandbox, and the demo's copy is discarded. */
export async function exitGuidedDemo() {
  const { discard, restored, homeUser } = await leaveDemoSandbox();
  if (discard) void dropSandbox(discard).catch(() => {});
  await ensureSandbox(restored);
  // Back to the account the visitor had before the demo (the demo switches to Finance along the way).
  // A visitor who only ever used the demo has no account of their own to return to: they stay the Analyst.
  const known = homeUser
    ? await runInSandbox(restored, async () => (await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, homeUser)).limit(1))[0]?.id)
    : undefined;
  await createSession(known ?? "usr_analyst");
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/** Whether this browser is inside a guided demo sandbox right now. */
export async function guidedDemoActive() {
  const { current, demo } = await readSandboxCookies();
  return !!demo && current === demo;
}

/**
 * What the guided tour needs to know about this sandbox, read from recorded state only: the latest run of the
 * tour's objective (the one the visitor started, not a Finance child run), its approval, and how the retries ended.
 */
export async function tourFacts(): Promise<TourFacts> {
  await dbReady();
  const user = await getCurrentUser();
  const demo = await guidedDemoActive();
  const fault = await getFault(db);
  if (!user) return { demo, role: null, run: null, fault };
  const { workflowRuns, intentRequests, approvals, workflowSteps } = schema;
  const children = new Set(
    (await db.select({ id: approvals.childRunId }).from(approvals).where(isNotNull(approvals.childRunId))).map((r) => r.id),
  );
  const candidates = await db
    .select({ id: workflowRuns.id, status: workflowRuns.status })
    .from(workflowRuns)
    .innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId))
    .where(eq(intentRequests.text, TOUR_OBJECTIVE))
    .orderBy(desc(workflowRuns.createdAt))
    .limit(10);
  const root = candidates.find((c) => !children.has(c.id));
  if (!root) return { demo, role: user.role, run: null, fault };
  const [apr] = await db.select().from(approvals).where(eq(approvals.runId, root.id)).orderBy(desc(approvals.createdAt)).limit(1);
  const [child] = apr?.childRunId ? await db.select({ status: workflowRuns.status }).from(workflowRuns).where(eq(workflowRuns.id, apr.childRunId)) : [];
  const [retry] = apr?.childRunId
    ? await db
        .select({ output: workflowSteps.output })
        .from(workflowSteps)
        .where(and(eq(workflowSteps.runId, apr.childRunId), eq(workflowSteps.capability, "payments.retry")))
    : [];
  const counts = ((retry?.output as { data?: { counts?: Record<string, number> } } | null)?.data?.counts ?? {}) as Record<string, number>;
  const life = await getLifecycle(root.id);
  return {
    demo,
    role: user.role,
    fault,
    run: {
      id: root.id,
      status: root.status,
      approvalId: apr?.id ?? null,
      decision: apr?.decision ?? null,
      childRunId: apr?.childRunId ?? null,
      childStatus: child?.status ?? null,
      lifecycle: life?.status ?? null,
      charged: counts.succeeded ?? 0,
      declined: counts.declined ?? 0,
      recoveredFromLostResponses: counts.recoveredResponseLost ?? 0,
      recoveredAfterOutage: counts.recoveredUnavailable ?? 0,
    },
  };
}
