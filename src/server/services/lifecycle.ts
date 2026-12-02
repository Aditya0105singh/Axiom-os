import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";

/**
 * Objective lifecycle: the status of what the user *asked for*, as opposed to the status of one run.
 *
 * An Analyst's "find, retry eligible, escalate the rest" ends their own run once the retries are handed to Finance:
 * the run is verified, but the objective isn't achieved until Finance approves and the retries are charged,
 * reconciled and the declines escalated. This walks the persisted links (run → approval → child run) and
 * computes one honest status from real rows. Nothing here is inferred from UI state.
 */

const { workflowRuns, workflowSteps, approvals, intentRequests, users, tasks } = schema;

export type ObjectiveStatus = "achieved" | "partially_achieved" | "awaiting_approval" | "in_progress" | "blocked" | "failed" | "stopped";
export type StageStatus = "done" | "waiting" | "running" | "pending" | "failed" | "skipped";
export type LifecycleStage = { key: string; label: string; status: StageStatus; detail: string; runId?: string; approvalId?: string };
export type LifecycleRun = { id: string; role: string; actor: string; status: string; part: "investigation" | "finance" | "single" };

export type Lifecycle = {
  rootRunId: string;
  objective: string;
  status: ObjectiveStatus;
  /** One plain sentence: why the objective has this status and what happens next. */
  summary: string;
  stages: LifecycleStage[];
  runs: LifecycleRun[];
  /** Payment-resolution numbers, read from the runs' recorded outputs (null when not a payment objective). */
  numbers: {
    investigated: number;
    atRisk: number;
    eligible: number;
    eligibleAmount: number;
    review: number;
    attempted: number;
    charged: number;
    recovered: number;
    declined: number;
    ledgerMatched: number | null;
    ledgerChecked: number | null;
    stillUnresolved: number;
  } | null;
  approval: { id: string; kind: string; decision: string; by: string | null; at: string | null; note: string | null } | null;
};

export const OBJECTIVE_LABEL: Record<ObjectiveStatus, string> = {
  achieved: "Objective achieved",
  partially_achieved: "Partially achieved",
  awaiting_approval: "Awaiting approval",
  in_progress: "In progress",
  blocked: "Blocked",
  failed: "Failed",
  stopped: "Stopped",
};

type StepRow = typeof workflowSteps.$inferSelect;
const dataOf = (steps: StepRow[], cap: string) => {
  const s = steps.find((x) => x.capability === cap);
  return s ? { step: s, data: ((s.output ?? {}) as { data?: unknown }).data as Record<string, unknown> | undefined, verified: ((s.output ?? {}) as { verification?: { passed: boolean } }).verification?.passed } : null;
};
const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** Finds the run the user's objective started with (an approved Finance handoff run points back to it). */
export async function rootRunOf(runId: string): Promise<string> {
  const [parent] = await db.select({ runId: approvals.runId }).from(approvals).where(eq(approvals.childRunId, runId));
  return parent?.runId ?? runId;
}

export async function getLifecycle(runId: string): Promise<Lifecycle | null> {
  const rootId = await rootRunOf(runId);
  const [root] = await db
    .select({ run: workflowRuns, text: intentRequests.text, compiled: intentRequests.compiled, user: users })
    .from(workflowRuns)
    .innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId))
    .innerJoin(users, eq(users.id, workflowRuns.userId))
    .where(eq(workflowRuns.id, rootId));
  if (!root) return null;
  const rootSteps = await db.select().from(workflowSteps).where(eq(workflowSteps.runId, rootId)).orderBy(asc(workflowSteps.idx));
  const aprs = await db.select().from(approvals).where(eq(approvals.runId, rootId)).orderBy(asc(approvals.createdAt));
  const apr = aprs.at(-1) ?? null;
  const [child] = apr?.childRunId
    ? await db.select({ run: workflowRuns, user: users }).from(workflowRuns).innerJoin(users, eq(users.id, workflowRuns.userId)).where(eq(workflowRuns.id, apr.childRunId))
    : [];
  const childSteps = child ? await db.select().from(workflowSteps).where(eq(workflowSteps.runId, child.run.id)).orderBy(asc(workflowSteps.idx)) : [];
  const approver = apr?.approverId ? (await db.select({ name: users.name }).from(users).where(eq(users.id, apr.approverId)))[0]?.name ?? apr.approverId : null;

  const runs: LifecycleRun[] = [{ id: rootId, role: root.user.role, actor: root.user.name, status: root.run.status, part: child || apr?.kind === "retry_handoff" ? "investigation" : "single" }];
  if (child) runs.push({ id: child.run.id, role: child.user.role, actor: child.user.name, status: child.run.status, part: "finance" });
  const approval = apr ? { id: apr.id, kind: apr.kind, decision: apr.decision, by: approver, at: apr.decidedAt?.toISOString() ?? null, note: apr.decisionNote } : null;

  const isPayment = rootSteps.some((s) => s.capability.startsWith("payments."));
  const wantsRetry = rootSteps.some((s) => s.capability === "approvals.delegate_retry" || s.capability === "approvals.request_retry" || s.capability === "payments.retry");

  // Generic objectives (compare, report, navigate, shortages): the objective is the run.
  if (!isPayment || !wantsRetry) {
    const st = simpleStatus(root.run.status, rootSteps);
    return {
      rootRunId: rootId,
      objective: root.text,
      status: st,
      summary: st === "achieved" ? "Every step ran and passed independent verification." : `The run ended as ${root.run.status.replace("_", " ")}.`,
      stages: rootSteps.map((s) => ({ key: s.capability, label: s.capability, status: stepStage(s), detail: ((s.output ?? {}) as { summary?: string }).summary ?? s.error ?? "", runId: rootId })),
      runs,
      numbers: isPayment ? paymentNumbers(rootSteps, []) : null,
      approval,
    };
  }

  // Payment resolution: investigation (+ escalation) → approval → retries → reconciliation.
  const allSteps = [...rootSteps, ...childSteps];
  const n = paymentNumbers(rootSteps, childSteps);
  const retry = dataOf(allSteps, "payments.retry");
  const reconcile = dataOf(allSteps, "payments.reconcile");
  const review = dataOf(rootSteps, "tasks.create_review");
  const retryRunId = childSteps.some((s) => s.capability === "payments.retry") ? child!.run.id : rootId;

  // Declines must be escalated: each declined payment needs a review task (open or already handled).
  const declinedIds = ((retry?.data?.results as { paymentId: string; outcome: string }[] | undefined) ?? []).filter((r) => r.outcome === "declined").map((r) => r.paymentId);
  const declineTasks = declinedIds.length
    ? await db.select({ entityId: tasks.entityId }).from(tasks).where(and(eq(tasks.entityType, "payment"), inArray(tasks.entityId, declinedIds)))
    : [];
  const declinesEscalated = new Set(declineTasks.map((t) => t.entityId)).size === declinedIds.length;

  const stages: LifecycleStage[] = [
    stageFrom(rootSteps, "payments.find_failed", "Failed payments found", (d) => `${len(d?.payments) || num(d?.total)} failed payments`, rootId),
    stageFrom(rootSteps, "payments.check_eligibility", "Retry eligibility checked", (d) => `${len(d?.eligible)} eligible · ${len(d?.ineligible)} need review`, rootId),
    stageFrom(rootSteps, "tasks.create_review", "Ineligible cases escalated", (d) => `${num(d?.escalated) || num(d?.count)} sent to Finance review`, rootId),
  ].filter((s): s is LifecycleStage => !!s);

  const aprLabel = apr?.kind === "retry_handoff" ? "Finance approval (handoff)" : "Approval before money moves";
  if (!apr) stages.push({ key: "approval", label: aprLabel, status: "pending", detail: "Not requested yet" });
  else
    stages.push({
      key: "approval",
      label: aprLabel,
      status: apr.decision === "approved" ? "done" : apr.decision === "pending" ? "waiting" : "failed",
      detail:
        apr.decision === "approved"
          ? `Approved by ${approver ?? "an approver"}`
          : apr.decision === "pending"
            ? `Waiting for a ${apr.requiredPermission} holder to approve ${n.eligible} retries`
            : apr.decision === "rejected"
              ? `Rejected by ${approver ?? "an approver"}${apr.decisionNote ? `: ${apr.decisionNote}` : ""}`
              : "Expired: previewed records changed; plan again for a fresh preview",
      approvalId: apr.id,
    });
  stages.push(
    retry
      ? { key: "retry", label: "Eligible payments retried", status: stepStage(retry.step), detail: retry.step.status === "succeeded" ? `${n.charged} charged · ${n.declined} declined` : (retry.step.error ?? retry.step.status), runId: retryRunId }
      : { key: "retry", label: "Eligible payments retried", status: apr?.decision === "rejected" || apr?.decision === "expired" ? "skipped" : "pending", detail: "Not run yet" },
    reconcile
      ? { key: "reconcile", label: "Outcomes reconciled with the gateway", status: stepStage(reconcile.step), detail: `${n.ledgerMatched ?? 0} of ${n.ledgerChecked ?? 0} match the ledger`, runId: retryRunId }
      : { key: "reconcile", label: "Outcomes reconciled with the gateway", status: "pending", detail: "After the retries" },
  );
  if (declinedIds.length) stages.push({ key: "declines", label: "Declined retries escalated", status: declinesEscalated ? "done" : "failed", detail: `${declineTasks.length} of ${declinedIds.length} have a review task`, runId: retryRunId });

  const rootFailed = simpleStatus(root.run.status, rootSteps);
  let status: ObjectiveStatus;
  let summary: string;
  if (rootFailed === "failed" || rootFailed === "blocked") {
    status = rootFailed;
    summary = "The investigation didn't complete, so nothing was handed on.";
  } else if (root.run.status === "awaiting_approval" || apr?.decision === "pending") {
    status = "awaiting_approval";
    summary = `Investigation verified. ${n.eligible} eligible retries wait for approval; nothing has been charged.`;
  } else if (apr?.decision === "rejected" || apr?.decision === "expired" || root.run.status === "rejected" || root.run.status === "stale") {
    status = "partially_achieved";
    summary = `Investigation and escalation are done, but the retries didn't run (${apr?.decision ?? root.run.status}).`;
  } else if (["running", "planned"].includes(child?.run.status ?? root.run.status) || retry?.step.status === "running") {
    status = "in_progress";
    summary = "Approved. Retries are running now.";
  } else if (retry?.step.status === "succeeded" && retry.verified !== false && reconcile?.step.status === "succeeded" && reconcile.verified !== false && declinesEscalated && (!review || review.step.status === "succeeded")) {
    status = "achieved";
    summary = `${n.charged} recovered, ${n.declined} declined and escalated, ${n.review} sent for review. Every outcome was reconciled with the gateway ledger.`;
  } else {
    status = "partially_achieved";
    summary = "Some steps of the objective didn't complete or didn't pass verification.";
  }
  return { rootRunId: rootId, objective: root.text, status, summary, stages, runs, numbers: n, approval };
}

function paymentNumbers(rootSteps: StepRow[], childSteps: StepRow[]): NonNullable<Lifecycle["numbers"]> {
  const all = [...rootSteps, ...childSteps];
  const found = dataOf(rootSteps, "payments.find_failed")?.data;
  const elig = dataOf(rootSteps, "payments.check_eligibility")?.data;
  const retry = dataOf(all, "payments.retry")?.data as { results?: unknown[]; counts?: { succeeded?: number; declined?: number }; recoveredAmount?: number } | undefined;
  const rec = dataOf(all, "payments.reconcile")?.data as { matched?: number; checked?: number } | undefined;
  const eligible = (elig?.eligible as { amount: number }[] | undefined) ?? [];
  const review = len(elig?.ineligible);
  const declined = retry?.counts?.declined ?? 0;
  return {
    investigated: len(found?.payments) || num(found?.total),
    atRisk: num(found?.amount),
    eligible: eligible.length,
    eligibleAmount: eligible.reduce((a, p) => a + (p.amount ?? 0), 0),
    review,
    attempted: len(retry?.results),
    charged: retry?.counts?.succeeded ?? 0,
    recovered: retry?.recoveredAmount ?? 0,
    declined,
    ledgerMatched: rec?.matched ?? null,
    ledgerChecked: rec?.checked ?? null,
    stillUnresolved: review + declined + (retry ? 0 : eligible.length),
  };
}

function stepStage(s: StepRow): StageStatus {
  const v = ((s.output ?? {}) as { verification?: { passed: boolean } }).verification;
  if (s.status === "succeeded") return v && !v.passed ? "failed" : "done";
  if (s.status === "running") return "running";
  if (s.status === "failed" || s.status === "blocked") return "failed";
  if (s.status === "skipped") return "skipped";
  return "pending";
}

function stageFrom(steps: StepRow[], cap: string, label: string, detail: (d: Record<string, unknown> | undefined) => string, runId: string): LifecycleStage | null {
  const x = dataOf(steps, cap);
  if (!x) return null;
  return { key: cap, label, status: stepStage(x.step), detail: x.step.status === "succeeded" ? detail(x.data) : (x.step.error ?? x.step.status), runId };
}

function simpleStatus(runStatus: string, steps: StepRow[]): ObjectiveStatus {
  if (steps.some((s) => s.status === "blocked")) return "blocked";
  if (runStatus === "failed") return "failed";
  if (runStatus === "awaiting_approval") return "awaiting_approval";
  if (runStatus === "stale" || runStatus === "rejected") return "stopped";
  if (runStatus === "running" || runStatus === "planned") return "in_progress";
  const verifiedBad = steps.some((s) => s.status === "succeeded" && ((s.output ?? {}) as { verification?: { passed: boolean } }).verification?.passed === false);
  if (runStatus === "succeeded" && !verifiedBad) return "achieved";
  return "partially_achieved";
}
