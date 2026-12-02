import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { canonical, passportDigest } from "@/lib/passport-canonical";
import { passportKeyId, signDigest, verifyDigest } from "./passport-key";
import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { getCapability, isRegistered } from "@/engine/registry";
import type { Fact, Goal, PlanStep } from "@/engine/types";
import { getLifecycle, type Lifecycle, type ObjectiveStatus } from "./lifecycle";

const { workflowRuns, workflowSteps, workflowPlans, intentRequests, users, approvals, auditEvents, gatewayAttempts, payments } = schema;

export type RunListFilter = { status?: string; userId?: string; q?: string; role?: string; since?: Date };

/** Run history. Every role can read it (it's audit data); the detail page never exposes record data beyond step outputs. */
export async function listRuns(f: RunListFilter, opts: { page?: number; pageSize?: number } = {}) {
  await dbReady();
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page ?? 1);
  const c: SQL[] = [];
  if (f.status) c.push(eq(workflowRuns.status, f.status as (typeof schema.RUN_STATUSES)[number]));
  if (f.userId) c.push(eq(workflowRuns.userId, f.userId));
  if (f.q) c.push(sql`${intentRequests.text} ilike ${"%" + f.q + "%"}`);
  if (f.role) c.push(eq(users.role, f.role as (typeof schema.users.$inferSelect)["role"]));
  if (f.since) c.push(sql`${workflowRuns.createdAt} >= ${f.since}`);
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
    db.select({ total: count() }).from(workflowRuns).innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId)).innerJoin(users, eq(users.id, workflowRuns.userId)).where(w),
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
  // Evidence for the Intent Contract: what the sandbox gateway recorded for this run's approvals, and the stored
  // state of every payment those approvals covered (re-read now, independently of the run's own step outputs).
  const lineage = [...parentApproval, ...apr];
  const attempts = lineage.length
    ? await db
        .select({ paymentId: gatewayAttempts.paymentId, key: gatewayAttempts.idempotencyKey, outcome: gatewayAttempts.outcome })
        .from(gatewayAttempts)
        .where(sql`${sql.join(lineage.map((a) => sql`${gatewayAttempts.idempotencyKey} like ${a.id + ":%"}`), sql` or `)}`)
    : [];
  const coveredIds = [...new Set(lineage.flatMap((a) => ((a.payload as { items?: { paymentId: string }[] } | null)?.items ?? []).map((i) => i.paymentId)))];
  const paymentState = coveredIds.length ? await db.select({ id: payments.id, status: payments.status }).from(payments).where(inArray(payments.id, coveredIds)) : [];
  const people = [...new Set([...apr.map((a) => a.approverId), ...parentApproval.map((a) => a.approverId), ...parentApproval.map((a) => a.requestedBy)].filter(Boolean) as string[])];
  const names = people.length ? new Map((await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, people))).map((u) => [u.id, u.name])) : new Map<string, string>();
  const lifecycle = await getLifecycle(runId);
  return { ...r, steps, approvals: lineage, events, names, evidence: { attempts, paymentState }, lifecycle, checkedAt: new Date() };
}

export type RunDetail = NonNullable<Awaited<ReturnType<typeof getRunDetail>>>;

/* ───────────────────────── Intent Passport ───────────────────────── */

/** The objective's status (see lifecycle.ts): what was asked for, not just whether this one run finished. */
export type PassportStatus = ObjectiveStatus;

export type Passport = {
  format: "axiom.intent-passport/v1";
  objective: string;
  interpretation: { goal: string | null; summary: string | null; provider: string };
  ids: { intent: string; plan: string; run: string };
  actor: { id: string; name: string; role: string };
  issuedAt: string;
  run: { status: string; startedAt: string; finishedAt: string };
  /** Status of the whole objective across linked runs (Analyst investigation → Finance approval → retries). */
  status: PassportStatus;
  /** The linked runs, approval and stage-by-stage outcome this status was computed from. */
  objectiveLifecycle: Pick<Lifecycle, "rootRunId" | "summary" | "stages" | "runs" | "numbers" | "approval"> | null;
  requirements: { label: string; satisfied: boolean; by: string[]; handedOff?: boolean }[];
  workflow: { capability: string; title: string; status: string; verification: "passed" | "failed" | "not applicable"; detail: string | null; durationMs: number | null }[];
  approvals: { id: string; kind: string; decision: string; by: string | null; note: string | null; decidedAt: string | null }[];
  stateChanges: { action: string; resource: string | null; before: unknown; after: unknown }[];
  unresolved: string[];
  /** What the run promised before it started: the terms the outcome is checked against. */
  contract: {
    objective: string;
    scope: unknown;
    requiredApprovals: { capability: string; permission: string | null }[];
    successConditions: string[];
    constraints: string[];
  };
  /** Conditions re-checked against the database when the passport is issued (not taken from step outputs). */
  checks: { id: string; label: string; result: "passed" | "failed" | "not applicable"; detail: string }[];
  checkedAt: string;
  integrity: {
    algorithm: "sha256";
    canonicalization: "sorted-keys JSON of every field except integrity";
    digest: string;
    /**
     * Ed25519 signature (base64) of the digest with AXIOM's private key. Anyone can verify it with the public key
     * at /.well-known/axiom-passport.pub. Receipts issued before v2 carry a legacy HMAC-SHA256 signature instead.
     */
    signature: { algorithm: "ed25519"; keyId: string; value: string; publicKey: string } | { algorithm: "hmac-sha256"; keyId: string; value: string };
  };
};

export { canonical };

export function digestOf(p: Omit<Passport, "integrity">) {
  return passportDigest(p);
}

export const PASSPORT_PUBLIC_KEY_PATH = "/.well-known/axiom-passport.pub";

/**
 * Legacy (v1) signature: HMAC-SHA256 with a key derived from SESSION_SECRET. Only this server could check it.
 * Kept so receipts downloaded before the switch to Ed25519 still verify; new receipts are never signed this way.
 */
const LEGACY_KEY_ID = "axiom-passport-1";
function legacyHmac(digest: string) {
  const secret = process.env.SESSION_SECRET ?? "axiom-local-dev-secret-change-me-0123456789";
  return createHmac("sha256", createHash("sha256").update(`axiom.passport.v1|${secret}`).digest()).update(digest).digest("hex");
}
/** Test helper: signs a digest the old way, to prove legacy receipts still verify. */
export const legacySignatureFor = (digest: string) => ({ algorithm: "hmac-sha256" as const, keyId: LEGACY_KEY_ID, value: legacyHmac(digest) });

function checksFailed(d: RunDetail) {
  const { attempts, paymentState } = d.evidence;
  const ok = new Map<string, number>();
  for (const a of attempts) if (a.outcome === "succeeded") ok.set(a.paymentId, (ok.get(a.paymentId) ?? 0) + 1);
  const attempted = new Set(attempts.map((a) => a.paymentId));
  return [...ok.values()].some((n) => n > 1) || paymentState.some((p) => attempted.has(p.id) && ok.has(p.id) !== (p.status === "succeeded"));
}

/** A receipt for one run: what was asked, what was planned, who approved, what changed, what was verified. */
export function buildPassport(d: RunDetail): Passport {
  const goal = d.plan.goal as Goal;
  const succeeded = d.steps.filter((s) => s.status === "succeeded");
  const facts = new Set<Fact>((d.plan.alternatives as { initialFacts?: Fact[] } | null)?.initialFacts ?? []);
  for (const s of succeeded) if (isRegistered(s.capability)) getCapability(s.capability).produces.forEach((f) => facts.add(f));
  // A requirement met only by handing it to Finance ("retry delegated") is not met until the Finance run has
  // actually retried and reconciled; the lifecycle says whether that has happened.
  const retryStage = d.lifecycle?.stages.find((x) => x.key === "retry");
  const requirements = goal.requirements.map((r) => {
    const by = succeeded.filter((s) => isRegistered(s.capability) && getCapability(s.capability).produces.some((f) => r.anyOf.includes(f))).map((s) => s.capability);
    const direct = r.anyOf.some((f) => f !== "payments.retry_delegated" && facts.has(f));
    const handedOff = !direct && r.anyOf.includes("payments.retry_delegated") && facts.has("payments.retry_delegated");
    if (handedOff) {
      const done = retryStage?.status === "done";
      return { label: r.label, satisfied: done, by: done ? [...by, "payments.retry (Finance run)"] : by, handedOff: true };
    }
    return { label: r.label, satisfied: direct || r.anyOf.some((f) => facts.has(f)), by };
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
    ...requirements
      .filter((r) => !r.satisfied && !unmet.some((u) => u.startsWith(r.label)))
      .map((r) => ("handedOff" in r ? `${r.label}: handed to Finance, ${d.lifecycle?.approval?.decision === "pending" ? "awaiting approval" : "not completed"}` : `${r.label}: not reached`)),
    ...d.steps.filter((s) => s.status === "failed" || s.status === "blocked").map((s) => `${s.capability} ${s.status}: ${s.error ?? ""}`.trim()),
    ...workflow.filter((w) => w.verification === "failed").map((w) => `${w.capability}: verification failed`),
  ];
  const all = requirements.every((r) => r.satisfied);
  const some = requirements.some((r) => r.satisfied);
  const runStatus: PassportStatus =
    d.run.status === "awaiting_approval"
      ? "awaiting_approval"
      : d.steps.some((s) => s.status === "blocked")
        ? "blocked"
        : d.run.status === "failed"
          ? "failed"
          : d.run.status === "stale" || d.run.status === "rejected"
            ? "stopped"
            : all && unresolved.length === 0 && !checksFailed(d)
              ? "achieved"
              : some
                ? "partially_achieved"
                : "failed";
  // The objective can be further along (or less finished) than this run: an Analyst run that hands retries to
  // Finance is complete, but the objective waits on the approval and the Finance run. A failed contract check
  // never lets either read "achieved".
  const life = d.lifecycle;
  let status: PassportStatus = life && (life.runs.length > 1 || life.approval) ? life.status : runStatus;
  if (runStatus === "failed" || runStatus === "blocked") status = runStatus;
  if (status === "achieved" && (checksFailed(d) || unresolved.length > 0)) status = "partially_achieved";
  const planSteps = (d.plan.steps as PlanStep[] | null) ?? [];
  const capsInPlan = planSteps.map((s) => s.capability).filter(isRegistered);
  const contract: Passport["contract"] = {
    objective: d.intent.text,
    scope: (d.intent.compiled as { scope?: unknown } | null)?.scope ?? null,
    requiredApprovals: capsInPlan.filter((c) => getCapability(c).approval).map((c) => ({ capability: c, permission: getCapability(c).permission })),
    successConditions: goal.requirements.map((r) => r.label),
    constraints: [
      "Every step runs with the requester's own permissions, re-checked before each write",
      ...(capsInPlan.some((c) => c.startsWith("payments.") || c.startsWith("approvals."))
        ? ["Only transient failures are retried, at most 3 attempts per payment", "Money moves only after a named person approves", "A lost gateway response is reconciled before any re-charge"]
        : []),
      ...(capsInPlan.some((c) => getCapability(c).mutates) ? [] : ["Read-only: no business record is changed"]),
    ],
  };
  const writes = d.steps.filter((s) => s.status === "succeeded" && isRegistered(s.capability) && getCapability(s.capability).mutates);
  const unauthorizedWrites = writes.filter((s) => !d.events.some((e) => e.stepId === s.id && e.authorization === "allowed"));
  const verificationFailures = workflow.filter((w) => w.verification === "failed").length;
  const verifiedSteps = workflow.filter((w) => w.verification === "passed").length;
  const { attempts, paymentState } = d.evidence;
  const successByPayment = new Map<string, number>();
  for (const a of attempts) if (a.outcome === "succeeded") successByPayment.set(a.paymentId, (successByPayment.get(a.paymentId) ?? 0) + 1);
  const duplicates = [...successByPayment.values()].filter((n) => n > 1).length;
  const attempted = new Set(attempts.map((a) => a.paymentId));
  const mismatched = paymentState.filter((p) => attempted.has(p.id) && (successByPayment.has(p.id) !== (p.status === "succeeded")));
  const approved = d.approvals.some((a) => a.decision === "approved");
  const money = attempts.length > 0;
  const checks: Passport["checks"] = [
    { id: "authorized_writes", label: "Every write was authorized at execution time", result: writes.length ? (unauthorizedWrites.length ? "failed" : "passed") : "not applicable", detail: writes.length ? `${writes.length - unauthorizedWrites.length} of ${writes.length} writes have an allowed authorization decision in the audit trail` : "This run changed no business records" },
    { id: "independent_verification", label: "Completed steps passed independent verification", result: verificationFailures ? "failed" : verifiedSteps ? "passed" : "not applicable", detail: `${verifiedSteps} verified, ${verificationFailures} failed` },
    { id: "approval_before_money", label: "Money moved only after an approval", result: money ? (approved ? "passed" : "failed") : "not applicable", detail: money ? `${attempts.length} gateway attempt${attempts.length === 1 ? "" : "s"} under an approved request` : "No payment was sent to the gateway" },
    { id: "no_duplicate_charges", label: "No payment was charged twice", result: money ? (duplicates ? "failed" : "passed") : "not applicable", detail: money ? `${successByPayment.size} payment${successByPayment.size === 1 ? "" : "s"} charged, ${duplicates} duplicate${duplicates === 1 ? "" : "s"} in the gateway ledger` : "No payment was sent to the gateway" },
    { id: "ledger_matches_state", label: "Stored payment state matches the gateway ledger", result: money ? (mismatched.length ? "failed" : "passed") : "not applicable", detail: money ? `${attempted.size - mismatched.length} of ${attempted.size} attempted payments match, re-read from the database now` : "No payment was sent to the gateway" },
  ];

  const body: Omit<Passport, "integrity"> = {
    format: "axiom.intent-passport/v1",
    objective: d.intent.text,
    interpretation: { goal: (d.intent.compiled as { goal?: string } | null)?.goal ?? null, summary: (d.intent.compiled as { summary?: string } | null)?.summary ?? null, provider: d.intent.provider },
    ids: { intent: d.intent.id, plan: d.plan.id, run: d.run.id },
    actor: { id: d.user.id, name: d.user.name, role: d.user.role },
    issuedAt: d.run.updatedAt.toISOString(),
    run: { status: d.run.status, startedAt: d.run.createdAt.toISOString(), finishedAt: d.run.updatedAt.toISOString() },
    status,
    objectiveLifecycle: life ? { rootRunId: life.rootRunId, summary: life.summary, stages: life.stages, runs: life.runs, numbers: life.numbers, approval: life.approval } : null,
    requirements,
    workflow,
    approvals: d.approvals.map((a) => ({ id: a.id, kind: a.kind, decision: a.decision, by: a.approverId ? (d.names.get(a.approverId) ?? a.approverId) : null, note: a.decisionNote, decidedAt: a.decidedAt?.toISOString() ?? null })),
    stateChanges: d.events.filter((e) => e.before != null || e.after != null).map((e) => ({ action: e.action, resource: e.resourceType, before: e.before, after: e.after })),
    unresolved: [...unresolved, ...checks.filter((c) => c.result === "failed").map((c) => `Contract check failed: ${c.label}`)],
    contract,
    checks,
    checkedAt: d.checkedAt.toISOString(),
  };
  const digest = digestOf(body);
  return {
    ...body,
    integrity: {
      algorithm: "sha256",
      canonicalization: "sorted-keys JSON of every field except integrity",
      digest,
      signature: { algorithm: "ed25519", keyId: passportKeyId(), value: signDigest(digest), publicKey: PASSPORT_PUBLIC_KEY_PATH },
    },
  };
}

/**
 * Checks an exported passport. `digestMatches`: the contents are unchanged since the digest was computed.
 * `signatureValid`: the recomputed digest carries AXIOM's signature, so editing the contents and recomputing the
 * digest is still rejected. Ed25519 receipts can be checked by anyone with the public key; legacy HMAC receipts only
 * here. Neither proves the underlying database wasn't changed afterwards; the checks were true at checkedAt.
 */
export function verifyPassport(p: Passport) {
  const { integrity, ...body } = p;
  const recomputed = digestOf(body);
  const digestMatches = recomputed === integrity?.digest;
  const sig = integrity?.signature;
  let signatureValid = false;
  if (sig?.algorithm === "ed25519") {
    signatureValid = verifyDigest(recomputed, String(sig.value ?? ""));
  } else if (sig?.algorithm === "hmac-sha256") {
    try {
      const expected = Buffer.from(legacyHmac(recomputed), "hex");
      const given = Buffer.from(String(sig.value ?? ""), "hex");
      signatureValid = given.length === expected.length && timingSafeEqual(given, expected);
    } catch {
      signatureValid = false;
    }
  }
  return {
    valid: digestMatches && signatureValid,
    digestMatches,
    signatureValid,
    algorithm: sig?.algorithm ?? null,
    legacy: sig?.algorithm === "hmac-sha256",
    keyId: sig?.keyId ?? null,
    recomputed,
    claimed: integrity?.digest ?? null,
  };
}

export type PlanRowForGraph = { steps: PlanStep[]; alternatives: { steps: string[]; cost: number; reason: string }[]; pruned: { capability: string; title: string; reason: string; detail?: string }[] };
