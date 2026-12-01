import "server-only";
import { createHash } from "node:crypto";
import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { getCapability, isRegistered } from "@/engine/registry";
import type { Fact, Goal, PlanStep } from "@/engine/types";

const { workflowRuns, workflowSteps, workflowPlans, intentRequests, users, approvals, auditEvents } = schema;

export type RunListFilter = { status?: string; userId?: string; q?: string };

/** Run history. Every role can read it (it's audit data); the detail page never exposes record data beyond step outputs. */
export async function listRuns(f: RunListFilter, opts: { page?: number; pageSize?: number } = {}) {
  await dbReady();
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page ?? 1);
  const c: SQL[] = [];
  if (f.status) c.push(eq(workflowRuns.status, f.status as (typeof schema.RUN_STATUSES)[number]));
  if (f.userId) c.push(eq(workflowRuns.userId, f.userId));
  if (f.q) c.push(sql`${intentRequests.text} ilike ${"%" + f.q + "%"}`);
  const w = c.length ? and(...c) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: workflowRuns.id,
        status: workflowRuns.status,
        createdAt: workflowRuns.createdAt,
        updatedAt: workflowRuns.updatedAt,
        summary: workflowRuns.summary,
        text: intentRequests.text,
        compiled: intentRequests.compiled,
        userName: users.name,
        userTitle: users.title,
        userId: users.id,
      })
      .from(workflowRuns)
      .innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId))
      .innerJoin(users, eq(users.id, workflowRuns.userId))
      .where(w)
      .orderBy(desc(workflowRuns.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(workflowRuns).innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId)).where(w),
  ]);
  return {
    rows: rows.map((r) => {
      const s = (r.summary ?? {}) as { steps?: number; verified?: number; succeeded?: number };
      return { ...r, goal: (r.compiled as { goal?: string } | null)?.goal ?? null, steps: s.steps ?? null, verified: s.verified ?? null, durationMs: r.updatedAt.getTime() - r.createdAt.getTime() };
    }),
    total: Number(total),
    page,
    pageSize,
  };
}

export async function getRunDetail(runId: string) {
  await dbReady();
  const [r] = await db
    .select({ run: workflowRuns, intent: intentRequests, user: users, plan: workflowPlans })
    .from(workflowRuns)
    .innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId))
    .innerJoin(users, eq(users.id, workflowRuns.userId))
    .innerJoin(workflowPlans, eq(workflowPlans.id, workflowRuns.planId))
    .where(eq(workflowRuns.id, runId));
  if (!r) return null;
  const [steps, apr, events, parentApproval] = await Promise.all([
    db.select().from(workflowSteps).where(eq(workflowSteps.runId, runId)).orderBy(asc(workflowSteps.idx)),
    db.select().from(approvals).where(eq(approvals.runId, runId)).orderBy(asc(approvals.createdAt)),
    db.select().from(auditEvents).where(eq(auditEvents.runId, runId)).orderBy(asc(auditEvents.createdAt), asc(auditEvents.id)),
    db.select().from(approvals).where(eq(approvals.childRunId, runId)),
  ]);
  const people = [...new Set([...apr.map((a) => a.approverId), ...parentApproval.map((a) => a.approverId), ...parentApproval.map((a) => a.requestedBy)].filter(Boolean) as string[])];
  const names = people.length ? new Map((await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, people))).map((u) => [u.id, u.name])) : new Map<string, string>();
  return { ...r, steps, approvals: [...parentApproval, ...apr], events, names };
}

export type RunDetail = NonNullable<Awaited<ReturnType<typeof getRunDetail>>>;

/* ───────────────────────── Intent Passport ───────────────────────── */

export type PassportStatus = "achieved" | "partially_achieved" | "awaiting_approval" | "blocked" | "failed" | "stopped";

export type Passport = {
  format: "axiom.intent-passport/v1";
  objective: string;
  interpretation: { goal: string | null; summary: string | null; provider: string };
  ids: { intent: string; plan: string; run: string };
  actor: { id: string; name: string; role: string };
  issuedAt: string;
  run: { status: string; startedAt: string; finishedAt: string };
  status: PassportStatus;
  requirements: { label: string; satisfied: boolean; by: string[] }[];
  workflow: { capability: string; title: string; status: string; verification: "passed" | "failed" | "not applicable"; detail: string | null; durationMs: number | null }[];
  approvals: { id: string; kind: string; decision: string; by: string | null; note: string | null; decidedAt: string | null }[];
  stateChanges: { action: string; resource: string | null; before: unknown; after: unknown }[];
  unresolved: string[];
  integrity: { algorithm: "sha256"; canonicalization: "sorted-keys JSON of every field except integrity"; digest: string };
};

/** Deterministic JSON: object keys sorted, so the digest is reproducible from the exported file. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v as object)
    .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
    .join(",")}}`;
}

export function digestOf(p: Omit<Passport, "integrity">) {
  return createHash("sha256").update(canonical(p)).digest("hex");
}

/** A receipt for one run: what was asked, what was planned, who approved, what changed, what was verified. */
export function buildPassport(d: RunDetail): Passport {
  const goal = d.plan.goal as Goal;
  const succeeded = d.steps.filter((s) => s.status === "succeeded");
  const facts = new Set<Fact>((d.plan.alternatives as { initialFacts?: Fact[] } | null)?.initialFacts ?? []);
  for (const s of succeeded) if (isRegistered(s.capability)) getCapability(s.capability).produces.forEach((f) => facts.add(f));
  const requirements = goal.requirements.map((r) => {
    const by = succeeded.filter((s) => isRegistered(s.capability) && getCapability(s.capability).produces.some((f) => r.anyOf.includes(f))).map((s) => s.capability);
    return { label: r.label, satisfied: r.anyOf.some((f) => facts.has(f)), by };
  });
  const verificationOf = (o: unknown) => {
    const v = (o as { verification?: { passed: boolean } } | null)?.verification;
    return v ? (v.passed ? "passed" : "failed") : "not applicable";
  };
  const workflow = d.steps.map((s) => {
    const o = (s.output ?? {}) as { summary?: string; durationMs?: number };
    return { capability: s.capability, title: isRegistered(s.capability) ? getCapability(s.capability).title : s.capability, status: s.status, verification: verificationOf(s.output) as Passport["workflow"][number]["verification"], detail: s.error ?? o.summary ?? null, durationMs: o.durationMs ?? null };
  });
  const unmet = ((d.plan.alternatives as { unmet?: { label: string; reason: string }[] } | null)?.unmet ?? []).map((u) => `${u.label}: ${u.reason}`);
  const unresolved = [
    ...unmet,
    ...requirements.filter((r) => !r.satisfied && !unmet.some((u) => u.startsWith(r.label))).map((r) => `${r.label}: not reached`),
    ...d.steps.filter((s) => s.status === "failed" || s.status === "blocked").map((s) => `${s.capability} ${s.status}: ${s.error ?? ""}`.trim()),
    ...workflow.filter((w) => w.verification === "failed").map((w) => `${w.capability}: verification failed`),
  ];
  const all = requirements.every((r) => r.satisfied);
  const some = requirements.some((r) => r.satisfied);
  const status: PassportStatus =
    d.run.status === "awaiting_approval"
      ? "awaiting_approval"
      : d.steps.some((s) => s.status === "blocked")
        ? "blocked"
        : d.run.status === "failed"
          ? "failed"
          : d.run.status === "stale" || d.run.status === "rejected"
            ? "stopped"
            : all && unresolved.length === 0
              ? "achieved"
              : some
                ? "partially_achieved"
                : "failed";
  const body: Omit<Passport, "integrity"> = {
    format: "axiom.intent-passport/v1",
    objective: d.intent.text,
    interpretation: { goal: (d.intent.compiled as { goal?: string } | null)?.goal ?? null, summary: (d.intent.compiled as { summary?: string } | null)?.summary ?? null, provider: d.intent.provider },
    ids: { intent: d.intent.id, plan: d.plan.id, run: d.run.id },
    actor: { id: d.user.id, name: d.user.name, role: d.user.role },
    issuedAt: d.run.updatedAt.toISOString(),
    run: { status: d.run.status, startedAt: d.run.createdAt.toISOString(), finishedAt: d.run.updatedAt.toISOString() },
    status,
    requirements,
    workflow,
    approvals: d.approvals.map((a) => ({ id: a.id, kind: a.kind, decision: a.decision, by: a.approverId ? (d.names.get(a.approverId) ?? a.approverId) : null, note: a.decisionNote, decidedAt: a.decidedAt?.toISOString() ?? null })),
    stateChanges: d.events.filter((e) => e.before != null || e.after != null).map((e) => ({ action: e.action, resource: e.resourceType, before: e.before, after: e.after })),
    unresolved,
  };
  return { ...body, integrity: { algorithm: "sha256", canonicalization: "sorted-keys JSON of every field except integrity", digest: digestOf(body) } };
}

/** Recomputes the digest of a (possibly exported and edited) passport. */
export function verifyPassport(p: Passport) {
  const { integrity, ...body } = p;
  const recomputed = digestOf(body);
  return { valid: recomputed === integrity?.digest, recomputed, claimed: integrity?.digest ?? null };
}

export type PlanRowForGraph = { steps: PlanStep[]; alternatives: { steps: string[]; cost: number; reason: string }[]; pruned: { capability: string; title: string; reason: string; detail?: string }[] };
