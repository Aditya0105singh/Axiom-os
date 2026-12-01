import "server-only";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import type { CurrentUser } from "@/server/auth/current-user";
import { ROLE_LABEL, ROLES, type Role } from "@/server/auth/permissions";
import { retryEligibility } from "@/server/rules/payments";
import { CompiledIntentSchema, ContextSchema, type CompiledIntent } from "./intent";
import { goalFor, initialFacts } from "./goals";
import { plan } from "./planner";
import { loadFailed } from "./runtime/payments";
import type { PlanResult } from "./types";

/**
 * IntentLens counterfactuals. "What would AXIOM do if…?" — re-plans the same objective under hypothetical
 * conditions and estimates the affected records with read-only queries.
 *  - Never writes to the database, never creates runs, approvals or tasks.
 *  - A hypothetical role only changes the *plan shown*; it grants nothing and the result is not executable.
 */
export type Scenario = {
  gatewayDown?: boolean;
  noApprover?: boolean;
  maxAmount?: number;
  role?: Role;
};

export type Estimate = { failed: number; failedAmount: number; eligible: number; eligibleAmount: number; excludedByCap: number } | null;

export type ScenarioSide = {
  steps: { capability: string; title: string; kind: string; approval: boolean }[];
  cost: number;
  ok: boolean;
  unmet: { label: string; reason: string }[];
  pruned: { capability: string; title: string; reason: string; detail?: string }[];
  alternatives: number;
  estimate: Estimate;
};

export type ScenarioResult = {
  objective: string;
  scenario: Scenario;
  conditions: string[];
  baseline: ScenarioSide;
  hypothetical: ScenarioSide;
  diff: { added: string[]; removed: string[]; costDelta: number; newlyUnmet: string[]; resolvedUnmet: string[] };
  executable: false;
  snapshotAt: string;
};

function constraints(s: Scenario) {
  const unavailable: { capability: string; reason: string }[] = [];
  const conditions: string[] = [];
  if (s.gatewayDown) {
    unavailable.push({ capability: "payments.retry", reason: "Payment gateway is down: no charges can be attempted" });
    conditions.push("Payment gateway unavailable");
  }
  if (s.noApprover) {
    for (const c of ["approvals.request_retry", "approvals.delegate_retry"]) unavailable.push({ capability: c, reason: "No approver is available to sign off" });
    conditions.push("No approver available");
  }
  if (s.maxAmount) conditions.push(`Only payments up to ₹${s.maxAmount.toLocaleString("en-IN")}`);
  if (s.role) conditions.push(`Planned as ${ROLE_LABEL[s.role]} (hypothetical, grants nothing)`);
  return { unavailable, conditions };
}

async function estimate(intent: CompiledIntent, maxAmount: number | undefined, now: Date): Promise<Estimate> {
  if (intent.goal !== "investigate_payment_failures" && intent.goal !== "resolve_payment_failures") return null;
  const rows = await loadFailed({ db, intent, appContext: { route: "/", selection: [], filters: {} }, actor: { id: "", role: "analyst", name: "" }, runId: "estimate", now, outputs: {} });
  const inCap = maxAmount ? rows.filter((r) => r.amount <= maxAmount) : rows;
  const eligible = inCap.filter((r) => retryEligibility({ status: "failed", failureCode: r.failureCode, retryCount: r.retryCount }, r.orderStatus).eligible);
  const sum = (a: { amount: number }[]) => Math.round(a.reduce((x, r) => x + r.amount, 0));
  return { failed: inCap.length, failedAmount: sum(inCap), eligible: eligible.length, eligibleAmount: sum(eligible), excludedByCap: rows.length - inCap.length };
}

function side(p: PlanResult, est: Estimate): ScenarioSide {
  return {
    steps: p.steps.map((s) => ({ capability: s.capability, title: s.title, kind: s.kind, approval: s.approval })),
    cost: p.cost,
    ok: p.ok,
    unmet: p.unmet,
    pruned: p.pruned.filter((x) => x.reason !== "Not needed on the cheapest path"),
    alternatives: p.alternatives.length,
    estimate: est,
  };
}

export async function simulateScenario(user: CurrentUser, planId: string, scenario: Scenario, now = new Date()): Promise<ScenarioResult> {
  await dbReady();
  const [p] = await db.select().from(schema.workflowPlans).where(eq(schema.workflowPlans.id, planId));
  if (!p) throw new Error("Plan not found");
  const [intentRow] = await db.select().from(schema.intentRequests).where(eq(schema.intentRequests.id, p.intentId));
  if (!intentRow || intentRow.userId !== user.id) throw new Error("This plan belongs to another user");
  if (scenario.role && !ROLES.includes(scenario.role)) throw new Error("Unknown role");

  const intent = CompiledIntentSchema.parse(intentRow.compiled);
  const ctx = ContextSchema.parse(intentRow.context);
  const goal = goalFor(intent);
  const init = initialFacts(intent, ctx);
  const me = { id: user.id, role: user.role, name: user.name };
  const { unavailable, conditions } = constraints(scenario);

  const base = plan(goal, me, init);
  const hypo = plan(goal, { ...me, role: scenario.role ?? user.role }, init, undefined, { unavailable });
  const [be, he] = await Promise.all([estimate(intent, undefined, now), estimate(intent, scenario.maxAmount, now)]);

  const bIds = base.steps.map((s) => s.capability);
  const hIds = hypo.steps.map((s) => s.capability);
  const bUnmet = base.unmet.map((u) => u.label);
  const hUnmet = hypo.unmet.map((u) => u.label);
  return {
    objective: intentRow.text,
    scenario,
    conditions,
    baseline: side(base, be),
    hypothetical: side(hypo, he),
    diff: {
      added: hIds.filter((x) => !bIds.includes(x)),
      removed: bIds.filter((x) => !hIds.includes(x)),
      costDelta: hypo.cost - base.cost,
      newlyUnmet: hUnmet.filter((x) => !bUnmet.includes(x)),
      resolvedUnmet: bUnmet.filter((x) => !hUnmet.includes(x)),
    },
    executable: false,
    snapshotAt: now.toISOString(),
  };
}
