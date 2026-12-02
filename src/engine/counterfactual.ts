import "server-only";
import { count, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import type { CurrentUser } from "@/server/auth/current-user";
import { ROLE_LABEL, ROLES, type Role } from "@/server/auth/permissions";
import { retryEligibility } from "@/server/rules/payments";
import { CompiledIntentSchema, ContextSchema, type CompiledIntent } from "./intent";
import { goalFor, initialFacts } from "./goals";
import { plan } from "./planner";
import { loadFailed } from "./runtime/payments";
import { getCapability, isRegistered } from "./registry";
import type { Goal, PlanResult } from "./types";

/**
 * IntentLens counterfactuals. "What would AXIOM do if…?" — re-plans the same objective under hypothetical
 * conditions and estimates the affected records with read-only queries.
 *  - Never writes to the database, never creates runs, approvals or tasks (and proves it with row counts).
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
  steps: { capability: string; title: string; kind: string; approval: boolean; permission: string | null }[];
  cost: number;
  /** Planner search states expanded for this side. */
  expanded: number;
  requirements: { label: string; met: boolean }[];
  ok: boolean;
  unmet: { label: string; reason: string }[];
  pruned: { capability: string; title: string; reason: string; detail?: string }[];
  alternatives: number;
  estimate: Estimate;
};

/**
 * How the scenario's outcome compares with the plan's, judged by the goal requirements each one meets
 * (never by cost alone: a cheaper plan that achieves less is not "better").
 */
export type OutcomeClass =
  | { kind: "unchanged"; label: string }
  | { kind: "same_goal"; label: string }
  | { kind: "partial"; label: string; lost: string[] }
  | { kind: "not_possible"; label: string; reason: string };

export type ChangeReason = { capability: string; title: string; change: "added" | "removed" | "unmet"; reason: string };

/** Row counts of the tables a simulation could conceivably touch, taken before and after it. */
export type WriteProof = { tables: { table: string; before: number; after: number }[]; changed: number };

export type ScenarioResult = {
  objective: string;
  goal: string;
  outcome: OutcomeClass;
  reasons: ChangeReason[];
  writes: WriteProof;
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

function side(p: PlanResult, goal: Goal, est: Estimate): ScenarioSide {
  const unmet = new Set(p.unmet.map((u) => u.label));
  return {
    steps: p.steps.map((s) => ({ capability: s.capability, title: s.title, kind: s.kind, approval: s.approval, permission: s.permission })),
    cost: p.cost,
    expanded: p.expanded,
    requirements: goal.requirements.map((r) => ({ label: r.label, met: !unmet.has(r.label) })),
    ok: p.ok,
    unmet: p.unmet,
    pruned: p.pruned.filter((x) => x.reason !== "Not needed on the cheapest path"),
    alternatives: p.alternatives.length,
    estimate: est,
  };
}

const PROOF_TABLES = [
  ["payments", schema.payments],
  ["approvals", schema.approvals],
  ["tasks", schema.tasks],
  ["workflow_runs", schema.workflowRuns],
  ["audit_events", schema.auditEvents],
] as const;

async function rowCounts() {
  const out: { table: string; n: number }[] = [];
  for (const [table, t] of PROOF_TABLES) out.push({ table, n: Number((await db.select({ n: count() }).from(t))[0].n) });
  return out;
}

export function classify(goal: Goal, base: ScenarioSide, hypo: ScenarioSide, sameSteps: boolean, scenario: Scenario): OutcomeClass {
  const total = goal.requirements.length;
  const metH = hypo.requirements.filter((r) => r.met).length;
  // An objective that acts on payments has nothing to act on if the scenario leaves none in scope.
  if (hypo.estimate && base.estimate && base.estimate.failed > 0 && hypo.estimate.failed === 0) {
    return {
      kind: "not_possible",
      label: "Not possible",
      reason: scenario.maxAmount ? `No failed payment is at or below ₹${scenario.maxAmount.toLocaleString("en-IN")}, so there is nothing to act on` : "No failed payments are in scope",
    };
  }
  if (total > 0 && metH === 0) return { kind: "not_possible", label: "Not possible", reason: hypo.unmet[0]?.reason ?? "No requirement of this objective can be met" };
  if (metH < total) {
    return { kind: "partial", label: `Partial: ${metH} of ${total} requirements`, lost: hypo.requirements.filter((r) => !r.met).map((r) => r.label) };
  }
  if (sameSteps) return { kind: "unchanged", label: "Same plan" };
  return { kind: "same_goal", label: "Same goal, different route" };
}

/** One line per difference, built from planner and policy output only. */
function explain(goal: Goal, base: PlanResult, hypo: PlanResult, scenario: Scenario): ChangeReason[] {
  const bIds = new Set(base.steps.map((s) => s.capability));
  const hIds = new Set(hypo.steps.map((s) => s.capability));
  const title = (c: string) => (isRegistered(c) ? getCapability(c).title : c);
  const out: ChangeReason[] = [];
  const blocked = [...bIds].filter((c) => !hIds.has(c) && hypo.pruned.some((p) => p.capability === c && (p.reason === "Not permitted" || p.reason === "Unavailable in scenario")));
  for (const c of bIds) {
    if (hIds.has(c)) continue;
    const pr = hypo.pruned.find((p) => p.capability === c && p.reason !== "Not needed on the cheapest path");
    const why = !pr
      ? blocked.length
        ? `only useful together with ${blocked.join(", ")}, which can't run here`
        : "no longer on the cheapest valid path"
      : pr.reason === "Not permitted"
        ? `not permitted for ${scenario.role ? ROLE_LABEL[scenario.role] : "this role"}${pr.detail ? ` (${pr.detail})` : ""}`
        : `${pr.detail ?? pr.reason}`;
    out.push({ capability: c, title: title(c), change: "removed", reason: why });
  }
  for (const st of hypo.steps) {
    if (bIds.has(st.capability)) continue;
    const req = goal.requirements.find((r) => r.anyOf.some((f) => st.produces.includes(f)));
    out.push({ capability: st.capability, title: st.title, change: "added", reason: req ? `needed to keep "${req.label}" reachable` : "needed by a later step on the new path" });
  }
  for (const u of hypo.unmet) {
    if (!base.unmet.some((b) => b.label === u.label)) out.push({ capability: "", title: u.label, change: "unmet", reason: u.reason });
  }
  return out;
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

  const before = await rowCounts();
  const base = plan(goal, me, init);
  const hypo = plan(goal, { ...me, role: scenario.role ?? user.role }, init, undefined, { unavailable });
  const [be, he] = await Promise.all([estimate(intent, undefined, now), estimate(intent, scenario.maxAmount, now)]);
  const after = await rowCounts();
  const writes: WriteProof = {
    tables: before.map((b, i) => ({ table: b.table, before: b.n, after: after[i].n })),
    changed: before.reduce((a, b, i) => a + Math.abs(after[i].n - b.n), 0),
  };

  const bSide = side(base, goal, be);
  const hSide = side(hypo, goal, he);
  const bIds = base.steps.map((s) => s.capability);
  const hIds = hypo.steps.map((s) => s.capability);
  const bUnmet = base.unmet.map((u) => u.label);
  const hUnmet = hypo.unmet.map((u) => u.label);
  return {
    objective: intentRow.text,
    goal: intent.goal,
    outcome: classify(goal, bSide, hSide, bIds.join() === hIds.join(), scenario),
    reasons: explain(goal, base, hypo, scenario),
    writes,
    scenario,
    conditions,
    baseline: bSide,
    hypothetical: hSide,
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
