import "server-only";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { ROLE_LABEL, can } from "@/server/auth/permissions";
import type { CurrentUser } from "@/server/auth/current-user";
import { DOMAINS, shortLabel, autonomySplit, capabilityAutonomy, domainAutonomy, domainCapabilities, domainOf, getDomain, type DomainDef, type DomainId } from "@/engine/domains";
import { getCapability } from "@/engine/registry";
import { paymentStats } from "./payments";
import { resolveRange } from "./time";
import { getEngineControl } from "./control";
import { getAutonomyPolicy } from "./policy-settings";
import { autonomyBlock, effectiveLevel } from "@/engine/autonomy-policy";

const { workflowSteps, workflowRuns, approvals, auditEvents, tasks, products, inventory, restockDrafts, reports, intentRequests, users } = schema;

type StepRow = { id: string; runId: string; capability: string; status: string; output: unknown; error: string | null; finishedAt: Date | null; startedAt: Date | null };

export type DomainEvent = { at: string; text: string; tone: "waiting" | "auto" | "failed" | "blocked"; runId: string };
export type DomainCard = {
  id: DomainId;
  title: string;
  description: string;
  status: { kind: "needs" | "active" | "idle"; count?: number };
  stats: { label: string; value: number }[];
  latest: DomainEvent | null;
  autonomy: string;
  autonomyLevel: number;
};

const LEVEL = { observe: 1, recommend: 2, draft: 3, approve_first: 4, autonomous: 5 } as const;

function eventOf(s: StepRow, pendingRunIds: Set<string>): DomainEvent | null {
  const at = (s.finishedAt ?? s.startedAt)?.toISOString();
  if (!at) return null;
  const summary = (s.output as { summary?: string } | null)?.summary ?? s.error ?? getCapability(s.capability).title;
  const tone: DomainEvent["tone"] =
    s.status === "pending" || pendingRunIds.has(s.runId) ? "waiting" : s.status === "blocked" ? "blocked" : s.status === "failed" ? "failed" : "auto";
  return { at, text: summary, tone, runId: s.runId };
}

async function recentSteps(since: Date) {
  return db
    .select({
      id: workflowSteps.id,
      runId: workflowSteps.runId,
      capability: workflowSteps.capability,
      status: workflowSteps.status,
      output: workflowSteps.output,
      error: workflowSteps.error,
      finishedAt: workflowSteps.finishedAt,
      startedAt: workflowSteps.startedAt,
    })
    .from(workflowSteps)
    .where(gte(workflowSteps.startedAt, since))
    .orderBy(desc(workflowSteps.startedAt));
}

export async function getAutomationOverview(user: CurrentUser) {
  await dbReady();
  const today = resolveRange("today");
  const day = new Date(Date.now() - 86_400_000);
  const [steps, approvalRows, [verif], runsToday, [{ openTasks }], [{ shortages }], [{ drafts }], [{ reportsN }], [{ productsN }], pay, control] = await Promise.all([
    recentSteps(new Date(Date.now() - 30 * 86_400_000)),
    db.select({ id: approvals.id, runId: approvals.runId, decision: approvals.decision, kind: approvals.kind }).from(approvals),
    db
      .select({
        passed: sql<number>`count(*) filter (where ${auditEvents.verification} = 'passed')::int`,
        failed: sql<number>`count(*) filter (where ${auditEvents.verification} = 'failed')::int`,
      })
      .from(auditEvents)
      .where(gte(auditEvents.createdAt, today.from)),
    db.select({ id: workflowRuns.id, status: workflowRuns.status }).from(workflowRuns).where(gte(workflowRuns.createdAt, today.from)),
    db.select({ openTasks: count() }).from(tasks).where(and(eq(tasks.status, "open"), eq(tasks.assigneeRole, user.role))),
    db.select({ shortages: count() }).from(inventory).where(sql`${inventory.onHand} < ${inventory.reserved}`),
    db.select({ drafts: count() }).from(restockDrafts),
    db.select({ reportsN: count() }).from(reports),
    db.select({ productsN: count() }).from(products),
    paymentStats(resolveRange("24h")),
    getEngineControl(),
  ]);
  const policy = await getAutonomyPolicy();
  const levelOf = (c: Parameters<typeof effectiveLevel>[0]) => effectiveLevel(c, policy);
  const pending = approvalRows.filter((a) => a.decision === "pending");
  const pendingRunIds = new Set(pending.map((a) => a.runId));
  const gatedRuns = new Set(approvalRows.map((a) => a.runId));
  const stepsToday = steps.filter((s) => s.startedAt && s.startedAt >= today.from && s.status === "succeeded");
  const finishedRunsToday = runsToday.filter((r) => r.status !== "running");
  const unattended = finishedRunsToday.filter((r) => !gatedRuns.has(r.id)).length;
  const decided = approvalRows.filter((a) => a.decision === "approved" || a.decision === "rejected");

  const byDomain = (id: DomainId) => steps.filter((s) => domainOf(s.capability) === id);
  const todayCount = (id: DomainId, cap?: string) => byDomain(id).filter((s) => s.startedAt! >= today.from && s.status === "succeeded" && (!cap || s.capability === cap)).length;
  const active = (id: DomainId) => byDomain(id).some((s) => s.startedAt! >= day);

  const stats: Record<DomainId, { label: string; value: number }[]> = {
    payments: [
      { label: "Failed in 24h", value: pay.failed },
      { label: "Eligible for retry", value: pay.eligible },
    ],
    escalations: [
      { label: "Open tasks for you", value: Number(openTasks) },
      { label: "Handoffs pending", value: pending.filter((a) => a.kind === "retry_handoff").length },
    ],
    catalog: [
      { label: "Products watched", value: Number(productsN) },
      { label: "Comparisons today", value: todayCount("catalog", "products.compare") },
    ],
    stock: [
      { label: "Short vs paid orders", value: Number(shortages) },
      { label: "Restock drafts", value: Number(drafts) },
    ],
    reports: [
      { label: "Reports saved", value: Number(reportsN) },
      { label: "Exports today", value: todayCount("reports", "reports.export") },
    ],
    navigation: [
      { label: "Views opened today", value: todayCount("navigation") },
      { label: "Views opened, 30 days", value: byDomain("navigation").filter((s) => s.status === "succeeded").length },
    ],
  };
  const needs: Partial<Record<DomainId, number>> = { payments: pending.length, escalations: Number(openTasks) };

  const cards: DomainCard[] = DOMAINS.map((d) => {
    const level = domainAutonomy(d, levelOf);
    const latestStep = byDomain(d.id)[0];
    const n = needs[d.id] ?? 0;
    return {
      id: d.id,
      title: d.title,
      description: d.description,
      status: n > 0 ? { kind: "needs", count: n } : active(d.id) ? { kind: "active" } : { kind: "idle" },
      stats: stats[d.id],
      latest: latestStep ? eventOf(latestStep, pendingRunIds) : null,
      autonomy: level,
      autonomyLevel: LEVEL[level],
    };
  });

  const split = autonomySplit({ id: user.id, role: user.role, name: user.name });
  return {
    control,
    hero: {
      actionsToday: stepsToday.length,
      runsToday: finishedRunsToday.length,
      unattendedPct: finishedRunsToday.length ? unattended / finishedRunsToday.length : null,
      verifiedPct: verif.passed + verif.failed ? verif.passed / (verif.passed + verif.failed) : null,
      overridePct: decided.length ? decided.filter((a) => a.decision === "rejected").length / decided.length : null,
      awaiting: pending.length,
      domainsActive: cards.filter((c) => c.status.kind !== "idle").length,
    },
    own: split.own.filter((c) => !autonomyBlock(c, policy)).map(shortLabel),
    // Things this role can't do alone: gated by an approval, limited by policy, or needing another role.
    asks: [
      ...split.own.filter((c) => autonomyBlock(c, policy)).map((c) => ({ label: shortLabel(c), tag: "limited" })),
      ...split.asks.map((a) => ({ label: shortLabel(a.cap), tag: a.why === "another role" ? "other role" : autonomyBlock(a.cap, policy) ? "limited" : null })),
      { label: "Approve sensitive actions", tag: can(user.role, "approvals.decide") ? null : "other role" },
    ],
    cards,
    role: ROLE_LABEL[user.role],
  };
}

export async function getDomainDetail(id: string, user: CurrentUser) {
  const d = getDomain(id);
  if (!d) return null;
  await dbReady();
  const caps = domainCapabilities(d);
  const ids = caps.map((c) => c.id);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const today = resolveRange("today");
  const [steps, approvalRows] = await Promise.all([
    db
      .select({
        id: workflowSteps.id,
        runId: workflowSteps.runId,
        capability: workflowSteps.capability,
        status: workflowSteps.status,
        output: workflowSteps.output,
        error: workflowSteps.error,
        finishedAt: workflowSteps.finishedAt,
        startedAt: workflowSteps.startedAt,
      })
      .from(workflowSteps)
      .where(and(inArray(workflowSteps.capability, ids), gte(workflowSteps.startedAt, since)))
      .orderBy(desc(workflowSteps.startedAt)),
    db.select({ runId: approvals.runId, decision: approvals.decision, createdAt: approvals.createdAt }).from(approvals),
  ]);
  const policy = await getAutonomyPolicy();
  const gated = new Set(approvalRows.map((a) => a.runId));
  const pendingRuns = new Set(approvalRows.filter((a) => a.decision === "pending").map((a) => a.runId));
  const todays = steps.filter((s) => s.startedAt! >= today.from);
  const succeeded = todays.filter((s) => s.status === "succeeded").length;
  const failed = todays.filter((s) => s.status === "failed" || s.status === "blocked").length;
  // Waiting = approvals still pending for runs that touched this domain today (one per run, not per step).
  const waitingRuns = new Set(todays.filter((s) => pendingRuns.has(s.runId)).map((s) => s.runId));
  const waiting = waitingRuns.size;
  const oldest = approvalRows.filter((a) => a.decision === "pending" && waitingRuns.has(a.runId)).reduce<Date | null>((m, a) => (!m || a.createdAt < m ? a.createdAt : m), null);
  const oldestMin = oldest ? Math.max(1, Math.round((Date.now() - oldest.getTime()) / 60_000)) : null;

  // Actions per day, last 30 days: automatic vs part of a run that needed approval.
  const days: { day: string; automatic: number; approval: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const start = new Date(today.from.getTime() - i * 86_400_000);
    const end = new Date(start.getTime() + 86_400_000);
    const inDay = steps.filter((s) => s.startedAt! >= start && s.startedAt! < end && s.status !== "pending");
    days.push({
      day: start.toISOString(),
      automatic: inDay.filter((s) => !gated.has(s.runId)).length,
      approval: inDay.filter((s) => gated.has(s.runId)).length,
    });
  }

  // Recent decisions: the latest runs that touched this domain, with who started them.
  const runIds = [...new Set(steps.map((s) => s.runId))].slice(0, 6);
  const runs = runIds.length
    ? await db
        .select({ id: workflowRuns.id, status: workflowRuns.status, createdAt: workflowRuns.createdAt, text: intentRequests.text, userName: users.name })
        .from(workflowRuns)
        .innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId))
        .innerJoin(users, eq(users.id, workflowRuns.userId))
        .where(inArray(workflowRuns.id, runIds))
        .orderBy(desc(workflowRuns.createdAt))
    : [];

  return {
    domain: d,
    autonomy: domainAutonomy(d, (c) => effectiveLevel(c, policy)),
    capabilities: caps.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      autonomy: effectiveLevel(c, policy),
      limited: effectiveLevel(c, policy) !== capabilityAutonomy(c),
      permission: c.permission,
      mutates: c.mutates,
      lastRun: steps.find((s) => s.capability === c.id)?.startedAt?.toISOString() ?? null,
    })),
    today: { total: todays.length, succeeded, failed, waiting, oldestMin },
    days,
    decisions: runs.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), gated: gated.has(r.id), pending: pendingRuns.has(r.id) })),
    role: user.role,
  };
}

export type DomainDetail = NonNullable<Awaited<ReturnType<typeof getDomainDetail>>>;
export type AutomationOverview = Awaited<ReturnType<typeof getAutomationOverview>>;
export { DOMAINS, type DomainDef };
