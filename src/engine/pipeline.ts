import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import type { CurrentUser } from "@/server/auth/current-user";
import { suggestionsFor } from "./suggestions";
import { bindSandbox } from "@/server/db/sandbox-id";
import { can, ROLE_LABEL, type Permission } from "@/server/auth/permissions";
import type { RetryPreview } from "./runtime/retry";
import { compileObjective } from "./providers";
import { goalFor, initialFacts } from "./goals";
import { plan } from "./planner";
import { authorize } from "./policy";
import { getCapability, isRegistered } from "./registry";
import { IMPLEMENTATIONS } from "./runtime";
import { firePostconditionFault } from "./runtime/faults";
import { getEngineControl } from "@/server/services/control";
import { getPolicies } from "@/server/services/policy-settings";
import { getLifecycle, type ObjectiveStatus } from "@/server/services/lifecycle";
import { ContextSchema, CompiledIntentSchema, type AppContext, type CompileResult, type CompiledIntent } from "./intent";
import type { Actor, PlanResult, PlanStep } from "./types";

const { intentRequests, workflowPlans, workflowRuns, workflowSteps, auditEvents, approvals, users, payments } = schema;

const newId = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const actorOf = (u: CurrentUser): Actor => ({ id: u.id, role: u.role, name: u.name });

export type SubmitResult = {
  intentId: string;
  text: string;
  compile: CompileResult;
  provider: string;
  fallbackReason?: string;
  context: AppContext;
  plan?: PlanResult & { id: string; goalLabels: string[] };
  latencyMs: number;
};

/** Compile → plan → persist. Nothing executes here. */
export async function submitObjective(user: CurrentUser, text: string, rawContext: unknown): Promise<SubmitResult> {
  await dbReady();
  const t0 = performance.now();
  const context = ContextSchema.parse(rawContext ?? {});
  const { provider, fallbackReason, ...result } = await compileObjective(text, context);
  const intentId = newId("int");
  await db.insert(intentRequests).values({
    id: intentId,
    userId: user.id,
    text: text.slice(0, 400),
    context,
    compiled: result.status === "compiled" ? result.intent : result.status === "clarification" ? { partial: result.partial, clarification: result.clarification } : { reason: result.reason },
    status: result.status,
    confidence: result.confidence,
    provider,
    createdAt: new Date(),
  });
  if (result.status !== "compiled") {
    // Suggestions come from the registry, filtered to what this role can actually run.
    const compile = result.status === "unsupported" ? { ...result, suggestions: suggestionsFor(user.role) } : result;
    return { intentId, text, compile, provider, fallbackReason, context, latencyMs: Math.round(performance.now() - t0) };
  }

  const goal = goalFor(result.intent);
  const p = plan(goal, actorOf(user), initialFacts(result.intent, context));
  const planId = newId("pln");
  await db.insert(workflowPlans).values({
    id: planId,
    intentId,
    goal,
    steps: p.steps,
    alternatives: { alternatives: p.alternatives, pruned: p.pruned, unmet: p.unmet, initialFacts: p.initialFacts },
    cost: p.cost,
    expanded: p.expanded,
    createdAt: new Date(),
  });
  return {
    intentId,
    text,
    compile: result,
    provider,
    fallbackReason,
    context,
    plan: { ...p, id: planId, goalLabels: goal.requirements.map((r) => r.label) },
    latencyMs: Math.round(performance.now() - t0),
  };
}

export type StepView = {
  id: string;
  idx: number;
  capability: string;
  title: string;
  kind: string;
  status: string;
  summary: string | null;
  output: unknown;
  error: string | null;
  verification: { passed: boolean; detail: string } | null;
  authorization: string | null;
  durationMs: number | null;
};
export type RunView = {
  id: string;
  status: string;
  planId: string;
  steps: StepView[];
  summary: unknown;
  createdAt: string;
  /** The objective's status across linked runs, when it differs in scope from this run (approval or handoff involved). */
  objective?: { status: ObjectiveStatus; summary: string; rootRunId: string; runIds: string[] } | null;
};

async function audit(e: Omit<typeof auditEvents.$inferInsert, "id" | "createdAt">) {
  await db.insert(auditEvents).values({ ...e, id: newId("evt"), createdAt: new Date() });
}

/**
 * How a run is executed. Without `schedule` the call waits for the run (tests, API). The UI passes a scheduler
 * (Next's `after`) so execution continues after the response and the client polls `getRun` for live status.
 * `paceMs` spaces steps out for visibility; measured step durations exclude it.
 */
export type ExecOpts = { schedule?: (job: () => Promise<void>) => void; paceMs?: number };

async function launch(job: () => Promise<void>, opts: ExecOpts) {
  if (!opts.schedule) return job();
  // The background job must keep using this visitor's sandbox, whatever context the scheduler runs it in.
  opts.schedule(bindSandbox(async () => {
    try {
      await job();
    } catch (e) {
      console.error("[axiom] background run failed", e);
    }
  }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A run whose heartbeat is older than this while still "running" is treated as interrupted. */
export const STALE_RUN_MS = 60_000;

/** Creates a run for a plan and executes it until it finishes, fails or reaches an approval gate. */
export async function startRun(user: CurrentUser, planId: string, opts: ExecOpts = {}): Promise<RunView> {
  await dbReady();
  const [p] = await db.select().from(workflowPlans).where(eq(workflowPlans.id, planId));
  if (!p) throw new Error("Plan not found");
  const [intentRow] = await db.select().from(intentRequests).where(eq(intentRequests.id, p.intentId));
  if (!intentRow || intentRow.userId !== user.id) throw new Error("This plan belongs to another user or role. Submit the objective again.");
  const intent = CompiledIntentSchema.parse(intentRow.compiled);
  const context = ContextSchema.parse(intentRow.context);
  const steps = p.steps as PlanStep[];

  const runId = newId("run");
  const now = new Date();
  await db.insert(workflowRuns).values({ id: runId, planId, intentId: p.intentId, userId: user.id, status: "running", createdAt: now, updatedAt: now });
  await db.insert(workflowSteps).values(
    steps.map((s, idx) => ({ id: `${runId}_s${idx}`, runId, idx, capability: s.capability, status: "pending" as const, input: { scope: intent.scope } })),
  );
  await audit({ runId, actorId: user.id, action: "workflow.start", authorization: "n/a", verification: "n/a", detail: intent.summary });
  await launch(() => execute(runId, actorOf(user), intent, context, {}, opts.paceMs), opts);
  return getRun(user, runId);
}

async function execute(runId: string, actor: Actor, intent: CompiledIntent, appContext: AppContext, outputs: Record<string, unknown>, paceMs = 0) {
  const stepRows = await db.select().from(workflowSteps).where(eq(workflowSteps.runId, runId)).orderBy(asc(workflowSteps.idx));
  let status: (typeof schema.RUN_STATUSES)[number] = "succeeded";

  for (const step of stepRows) {
    if (step.status === "succeeded") {
      outputs[step.capability] = (step.output as { data?: unknown } | null)?.data;
      continue;
    }
    if (!isRegistered(step.capability)) {
      await failStep(runId, step.id, actor, step.capability, "Capability is not registered");
      status = "failed";
      break;
    }
    const cap = getCapability(step.capability);
    // Re-authorize at execution time: roles may have changed since planning, and plans are data.
    const decision = authorize(actor, cap, "execute");
    if (!decision.allowed) {
      await db.update(workflowSteps).set({ status: "blocked", error: decision.reason, finishedAt: new Date() }).where(eq(workflowSteps.id, step.id));
      await audit({ runId, stepId: step.id, actorId: actor.id, action: cap.id, authorization: "denied", verification: "n/a", detail: decision.reason });
      status = "failed";
      break;
    }
    // Kill switch: while writes are paused, mutating steps are blocked (reads and previews still run).
    if (cap.mutates) {
      const control = await getEngineControl();
      if (control.paused) {
        const reason = `Writes are paused${control.byName ? ` by ${control.byName}` : ""}${control.reason ? `: ${control.reason}` : ""}`;
        await db.update(workflowSteps).set({ status: "blocked", error: reason, finishedAt: new Date() }).where(eq(workflowSteps.id, step.id));
        await audit({ runId, stepId: step.id, actorId: actor.id, action: cap.id, authorization: "denied", verification: "n/a", detail: reason });
        status = "failed";
        break;
      }
    }
    const impl = IMPLEMENTATIONS[cap.id];
    if (!impl) {
      await failStep(runId, step.id, actor, cap.id, "Not available yet in this build");
      status = "failed";
      break;
    }

    await db.update(workflowSteps).set({ status: "running", startedAt: new Date(), attempts: step.attempts + 1 }).where(eq(workflowSteps.id, step.id));
    // Heartbeat: lets a later request detect a run that died mid-way and resume it.
    await db.update(workflowRuns).set({ updatedAt: new Date() }).where(eq(workflowRuns.id, runId));
    if (paceMs) await sleep(paceMs);
    const started = Date.now();
    try {
      const ctx = { db, actor, intent, appContext, runId, now: new Date(), outputs };
      const res = await impl.run(ctx);
      outputs[cap.id] = res.output;
      const fault = await firePostconditionFault(ctx, cap.id, res);
      if (fault) await audit({ runId, stepId: step.id, actorId: actor.id, action: "benchmark.fault_injected", authorization: "n/a", verification: "n/a", detail: `Wrong-postcondition fault (benchmark sandbox only): ${fault}` });
      const v = impl.verify ? await impl.verify(ctx, res) : null;
      const ms = Date.now() - started;
      const gate = cap.approval && !res.halt;
      await db
        .update(workflowSteps)
        .set({
          status: gate ? "pending" : v && !v.passed ? "failed" : "succeeded",
          output: { data: res.output, summary: res.summary, verification: v, authorization: decision.reason, durationMs: ms },
          error: v && !v.passed ? `Verification failed: ${v.detail}` : null,
          finishedAt: gate ? null : new Date(),
        })
        .where(eq(workflowSteps.id, step.id));
      await audit({
        runId,
        stepId: step.id,
        actorId: actor.id,
        action: cap.id,
        resourceType: res.resourceType,
        resourceId: res.resourceIds?.slice(0, 20).join(",") || null,
        authorization: "allowed",
        before: res.before ?? null,
        after: res.after ?? null,
        verification: v ? (v.passed ? "passed" : "failed") : "n/a",
        detail: `${res.summary}${v ? ` — ${v.detail}` : ""}`,
        durationMs: ms,
      });
      if (gate) {
        status = "awaiting_approval";
        break;
      }
      if (res.halt) {
        await db
          .update(workflowSteps)
          .set({ status: "skipped", error: `Not needed: ${res.halt}` })
          .where(and(eq(workflowSteps.runId, runId), eq(workflowSteps.status, "pending")));
        break;
      }
      if (v && !v.passed) {
        status = "failed";
        break;
      }
    } catch (e) {
      await failStep(runId, step.id, actor, cap.id, e instanceof Error ? e.message : String(e));
      status = "failed";
      break;
    }
  }

  if (status !== "succeeded" && status !== "awaiting_approval") {
    // Nothing after a failed or blocked step runs; record that explicitly.
    await db
      .update(workflowSteps)
      .set({ status: "skipped", error: "Not run: an earlier step did not complete" })
      .where(and(eq(workflowSteps.runId, runId), eq(workflowSteps.status, "pending")));
  }
  const done = await db.select({ capability: workflowSteps.capability, status: workflowSteps.status, output: workflowSteps.output }).from(workflowSteps).where(eq(workflowSteps.runId, runId)).orderBy(asc(workflowSteps.idx));
  const verified = done.filter((d) => (d.output as { verification?: { passed: boolean } } | null)?.verification?.passed).length;
  const summary = {
    steps: done.length,
    succeeded: done.filter((d) => d.status === "succeeded").length,
    verified,
    lines: done.map((d) => (d.output as { summary?: string } | null)?.summary).filter(Boolean),
  };
  await db.update(workflowRuns).set({ status, summary, updatedAt: new Date() }).where(eq(workflowRuns.id, runId));
  await audit({ runId, actorId: actor.id, action: `workflow.${status}`, authorization: "n/a", verification: "n/a", detail: `${summary.succeeded}/${summary.steps} steps, ${verified} verified` });
}

async function failStep(runId: string, stepId: string, actor: Actor, action: string, error: string) {
  await db.update(workflowSteps).set({ status: "failed", error, finishedAt: new Date() }).where(eq(workflowSteps.id, stepId));
  await audit({ runId, stepId, actorId: actor.id, action, authorization: "allowed", verification: "failed", detail: error });
}

export async function getRun(user: CurrentUser, runId: string, opts: ExecOpts = {}): Promise<RunView> {
  await recoverIfInterrupted(runId, opts);
  const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId));
  if (!run || run.userId !== user.id) throw new Error("Run not found");
  const steps = await db.select().from(workflowSteps).where(eq(workflowSteps.runId, runId)).orderBy(asc(workflowSteps.idx));
  const life = await getLifecycle(runId);
  const objective = life && (life.approval || life.runs.length > 1) ? { status: life.status, summary: life.summary, rootRunId: life.rootRunId, runIds: life.runs.map((r) => r.id) } : null;
  return {
    id: run.id,
    objective,
    status: run.status,
    planId: run.planId,
    summary: run.summary,
    createdAt: run.createdAt.toISOString(),
    steps: steps.map((s) => {
      const o = (s.output ?? {}) as { data?: unknown; summary?: string; verification?: StepView["verification"]; authorization?: string; durationMs?: number };
      const cap = isRegistered(s.capability) ? getCapability(s.capability) : null;
      return {
        id: s.id,
        idx: s.idx,
        capability: s.capability,
        title: cap?.title ?? s.capability,
        kind: cap?.kind ?? "read",
        status: s.status,
        summary: o.summary ?? null,
        output: o.data ?? null,
        error: s.error,
        verification: o.verification ?? null,
        authorization: o.authorization ?? null,
        durationMs: o.durationMs ?? null,
      };
    }),
  };
}

/* ───────────────────────── Approvals ───────────────────────── */

export type ApprovalView = {
  id: string;
  kind: "retry_gate" | "retry_handoff";
  runId: string;
  decision: string;
  reason: string | null;
  requiredPermission: string;
  requestedBy: { id: string; name: string; title: string };
  approver: { id: string; name: string } | null;
  decisionNote: string | null;
  preview: RetryPreview | null;
  createdAt: string;
  decidedAt: string | null;
  childRunId: string | null;
  canDecide: boolean;
  cannotReason: string | null;
};

export async function listApprovals(user: CurrentUser, opts: { runId?: string } = {}): Promise<ApprovalView[]> {
  await dbReady();
  const rows = await db.select().from(approvals).where(opts.runId ? eq(approvals.runId, opts.runId) : undefined).orderBy(desc(approvals.createdAt)).limit(50);
  const ids = [...new Set(rows.flatMap((r) => [r.requestedBy, r.approverId].filter(Boolean) as string[]))];
  const people = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : [];
  const who = new Map(people.map((p) => [p.id, p]));
  return rows.map((r) => {
    const allowed = can(user.role, r.requiredPermission as Permission);
    const req = who.get(r.requestedBy);
    const ap = r.approverId ? who.get(r.approverId) : undefined;
    return {
      id: r.id,
      kind: r.kind,
      runId: r.runId,
      decision: r.decision,
      reason: r.reason,
      requiredPermission: r.requiredPermission,
      requestedBy: { id: r.requestedBy, name: req?.name ?? r.requestedBy, title: req?.title ?? "" },
      approver: ap ? { id: ap.id, name: ap.name } : null,
      decisionNote: r.decisionNote,
      preview: (r.payload as RetryPreview | null) ?? null,
      createdAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      childRunId: r.childRunId,
      canDecide: r.decision === "pending" && allowed,
      cannotReason: r.decision !== "pending" ? `Already ${r.decision}` : allowed ? null : `${ROLE_LABEL[user.role]} lacks ${r.requiredPermission}`,
    };
  });
}

export type DecisionResult = { approval: ApprovalView; run: RunView | null; stale?: { paymentId: string; reason: string }[] };

/**
 * Keeps the approval's reminder task in step with the approval: once an approval is approved, rejected or
 * expired, nobody needs to act on "Approve retry of …" any more, so its open task is closed with the outcome.
 * Closing a reminder is bookkeeping only; it never changes a payment.
 */
async function closeApprovalTasks(user: CurrentUser, apr: { id: string; runId: string }, note: string) {
  const closed = await db
    .update(schema.tasks)
    .set({ status: "resolved", resolvedBy: user.id, resolvedAt: new Date(), resolutionNote: note.slice(0, 280) })
    .where(and(eq(schema.tasks.entityType, "approval"), eq(schema.tasks.entityId, apr.id), eq(schema.tasks.status, "open")))
    .returning({ id: schema.tasks.id });
  for (const t of closed) {
    await audit({ runId: apr.runId, actorId: user.id, action: "task.closed_by_approval", resourceType: "task", resourceId: t.id, authorization: "allowed", verification: "n/a", detail: note.slice(0, 280) });
  }
  return closed.length;
}

/**
 * Records an approval decision and continues the workflow.
 * - Approver must hold the required permission (checked here, not in the UI).
 * - The decision is a single atomic pending → decided transition, so double clicks can't resume twice.
 * - Before charging anything, every previewed row is re-read: if its version changed, the approval
 *   expires and the run is marked stale (the user must re-plan and see a fresh preview).
 */
export async function decideApproval(user: CurrentUser, approvalId: string, decision: "approved" | "rejected", note?: string, opts: ExecOpts = {}): Promise<DecisionResult> {
  await dbReady();
  const [apr] = await db.select().from(approvals).where(eq(approvals.id, approvalId));
  if (!apr) throw new Error("Approval not found");
  if (apr.decision !== "pending") throw new Error(`This approval is already ${apr.decision}`);
  // Workspace policy: a rejection must say why, so the requester (and the audit trail) learns something.
  if (decision === "rejected" && !note?.trim() && (await getPolicies()).requireRejectReason) {
    throw new Error("Add a reason to reject: your workspace requires a reason on every rejection.");
  }
  const actor = actorOf(user);
  if (!can(user.role, apr.requiredPermission as Permission)) {
    await audit({ runId: apr.runId, actorId: user.id, action: "approval.decide", resourceType: "approval", resourceId: apr.id, authorization: "denied", verification: "n/a", detail: `${ROLE_LABEL[user.role]} lacks ${apr.requiredPermission}` });
    throw new Error(`${ROLE_LABEL[user.role]} can't decide this approval (needs ${apr.requiredPermission})`);
  }

  const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, apr.runId));
  const [intentRow] = await db.select().from(intentRequests).where(eq(intentRequests.id, run.intentId));
  const intent = CompiledIntentSchema.parse(intentRow.compiled);
  const context = ContextSchema.parse(intentRow.context);
  const preview = apr.payload as RetryPreview;
  const cleanNote = note?.slice(0, 280) || null;

  if (decision === "approved") {
    const current = await db
      .select({ id: payments.id, version: payments.version, status: payments.status })
      .from(payments)
      .where(inArray(payments.id, preview.items.length ? preview.items.map((i) => i.paymentId) : ["__none__"]));
    const byId = new Map(current.map((c) => [c.id, c]));
    const stale = preview.items
      .filter((i) => byId.get(i.paymentId)?.version !== i.version || byId.get(i.paymentId)?.status !== "failed")
      .map((i) => {
        const c = byId.get(i.paymentId);
        return { paymentId: i.paymentId, reason: c ? `now ${c.status}, version ${c.version} (preview had ${i.version})` : "no longer exists" };
      });
    if (stale.length) {
      await db
        .update(approvals)
        .set({ decision: "expired", approverId: user.id, decidedAt: new Date(), decisionNote: `Expired: ${stale.length} record(s) changed since the preview` })
        .where(and(eq(approvals.id, apr.id), eq(approvals.decision, "pending")));
      if (apr.kind === "retry_gate") {
        await db.update(workflowRuns).set({ status: "stale", updatedAt: new Date() }).where(eq(workflowRuns.id, run.id));
        await db
          .update(workflowSteps)
          .set({ status: "skipped", error: "Not run: approval expired because data changed" })
          .where(and(eq(workflowSteps.runId, run.id), eq(workflowSteps.status, "pending")));
      }
      await audit({ runId: run.id, actorId: user.id, action: "approval.expired", resourceType: "approval", resourceId: apr.id, authorization: "allowed", verification: "failed", detail: `${stale.length} previewed record(s) changed; nothing was charged` });
      await closeApprovalTasks(user, apr, `Expired: ${stale.length} previewed record(s) changed. Plan again for a fresh preview.`);
      return {
        approval: (await listApprovals(user, { runId: run.id })).find((a) => a.id === apr.id)!,
        run: run.userId === user.id ? await getRun(user, run.id) : null,
        stale,
      };
    }
  }

  const updated = await db
    .update(approvals)
    .set({ decision, approverId: user.id, decidedAt: new Date(), decisionNote: cleanNote })
    .where(and(eq(approvals.id, apr.id), eq(approvals.decision, "pending")))
    .returning({ id: approvals.id });
  if (!updated.length) throw new Error("This approval was decided a moment ago");
  await audit({
    runId: run.id,
    actorId: user.id,
    action: `approval.${decision}`,
    resourceType: "approval",
    resourceId: apr.id,
    authorization: "allowed",
    verification: "n/a",
    detail: cleanNote ?? `${preview.items.length} payments, ₹${Math.round(preview.amount).toLocaleString("en-IN")}`,
  });
  await closeApprovalTasks(user, apr, decision === "approved" ? `Approved by ${user.name}${cleanNote ? `: ${cleanNote}` : ""}` : `Rejected by ${user.name}${cleanNote ? `: ${cleanNote}` : ""}`);

  let resultRun: RunView | null = null;

  if (apr.kind === "retry_gate") {
    const [gateStep] = await db.select().from(workflowSteps).where(and(eq(workflowSteps.runId, run.id), eq(workflowSteps.capability, "approvals.request_retry")));
    const out = (gateStep.output ?? {}) as Record<string, unknown>;
    if (decision === "rejected") {
      await db.update(workflowSteps).set({ status: "failed", error: `Rejected by ${user.name}${cleanNote ? `: ${cleanNote}` : ""}`, finishedAt: new Date() }).where(eq(workflowSteps.id, gateStep.id));
      await db.update(workflowSteps).set({ status: "skipped", error: "Not run: approval was rejected" }).where(and(eq(workflowSteps.runId, run.id), eq(workflowSteps.status, "pending")));
      await db.update(workflowRuns).set({ status: "rejected", updatedAt: new Date() }).where(eq(workflowRuns.id, run.id));
    } else {
      await db
        .update(workflowSteps)
        .set({ status: "succeeded", output: { ...out, summary: `Approved by ${user.name}`, approvedBy: user.id }, finishedAt: new Date() })
        .where(eq(workflowSteps.id, gateStep.id));
      const claimed = await db
        .update(workflowRuns)
        .set({ status: "running", updatedAt: new Date() })
        .where(and(eq(workflowRuns.id, run.id), eq(workflowRuns.status, "awaiting_approval")))
        .returning({ id: workflowRuns.id });
      if (claimed.length) {
        const [owner] = await db.select().from(users).where(eq(users.id, run.userId));
        // The run continues under its owner's identity; policy is re-checked before every step.
        await launch(() => execute(run.id, { id: owner.id, role: owner.role, name: owner.name }, intent, context, {}, opts.paceMs), opts);
      }
    }
    if (run.userId === user.id) resultRun = await getRun(user, run.id);
  } else if (decision === "approved") {
    resultRun = await startHandoffRun(user, actor, apr.id, run.intentId, intent, context, preview, opts);
  }

  return { approval: (await listApprovals(user, { runId: run.id })).find((a) => a.id === apr.id)!, run: resultRun };
}

/** An approved Finance handoff becomes a new run owned by the approver: retry, then reconcile. */
async function startHandoffRun(user: CurrentUser, actor: Actor, approvalId: string, intentId: string, intent: CompiledIntent, context: AppContext, preview: RetryPreview, opts: ExecOpts = {}) {
  const steps = ["payments.retry", "payments.reconcile"].map((id) => {
    const c = getCapability(id);
    return { capability: c.id, title: c.title, kind: c.kind, cost: c.cost, approval: c.approval, permission: c.permission, produces: c.produces };
  });
  const planId = newId("pln");
  await db.insert(workflowPlans).values({
    id: planId,
    intentId,
    goal: { requirements: [{ label: "Eligible payments retried and verified", anyOf: ["payments.outcome_verified"] }] },
    steps,
    alternatives: { alternatives: [], pruned: [], unmet: [], initialFacts: ["payments.eligibility_checked", "approval.retry_granted"], handoffOf: approvalId },
    cost: steps.reduce((a, s) => a + s.cost, 0),
    expanded: 0,
    createdAt: new Date(),
  });
  const runId = newId("run");
  const now = new Date();
  await db.insert(workflowRuns).values({ id: runId, planId, intentId, userId: user.id, status: "running", createdAt: now, updatedAt: now });
  await db.insert(workflowSteps).values(steps.map((s, idx) => ({ id: `${runId}_s${idx}`, runId, idx, capability: s.capability, status: "pending" as const, input: { approvalId } })));
  await db.update(approvals).set({ childRunId: runId }).where(eq(approvals.id, approvalId));
  await audit({ runId, actorId: user.id, action: "workflow.start", authorization: "n/a", verification: "n/a", detail: `Finance handoff ${approvalId} approved by ${user.name}` });
  await launch(() => execute(runId, actor, intent, context, { "approvals.delegate_retry": { approvalId, preview } }, opts.paceMs), opts);
  return getRun(user, runId);
}

/**
 * Interrupted-run recovery. If a run is still "running" but its heartbeat is stale (the process died or the
 * platform froze it), one request claims it atomically, resets the in-flight step and re-executes from there.
 * Every write step is idempotent (idempotency keys, deterministic ids, ledger reconciliation), so re-running
 * the interrupted step can't double-charge or duplicate records.
 */
export async function recoverIfInterrupted(runId: string, opts: ExecOpts = {}) {
  const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId));
  if (!run || run.status !== "running" || Date.now() - run.updatedAt.getTime() < STALE_RUN_MS) return false;
  const claimed = await db
    .update(workflowRuns)
    .set({ updatedAt: new Date() })
    .where(and(eq(workflowRuns.id, runId), eq(workflowRuns.status, "running"), eq(workflowRuns.updatedAt, run.updatedAt)))
    .returning({ id: workflowRuns.id });
  if (!claimed.length) return false;
  await db.update(workflowSteps).set({ status: "pending" }).where(and(eq(workflowSteps.runId, runId), eq(workflowSteps.status, "running")));
  const [intentRow] = await db.select().from(intentRequests).where(eq(intentRequests.id, run.intentId));
  const [owner] = await db.select().from(users).where(eq(users.id, run.userId));
  const [p] = await db.select().from(workflowPlans).where(eq(workflowPlans.id, run.planId));
  const handoffOf = (p?.alternatives as { handoffOf?: string } | null)?.handoffOf;
  const seed: Record<string, unknown> = {};
  if (handoffOf) {
    const [a] = await db.select().from(approvals).where(eq(approvals.id, handoffOf));
    if (a) seed["approvals.delegate_retry"] = { approvalId: a.id, preview: a.payload };
  }
  await audit({ runId, actorId: owner.id, action: "workflow.resumed", authorization: "n/a", verification: "n/a", detail: `Heartbeat was ${Math.round((Date.now() - run.updatedAt.getTime()) / 1000)}s old; resuming from the interrupted step` });
  await launch(
    () => execute(runId, { id: owner.id, role: owner.role, name: owner.name }, CompiledIntentSchema.parse(intentRow.compiled), ContextSchema.parse(intentRow.context), seed, opts.paceMs),
    opts,
  );
  return true;
}
