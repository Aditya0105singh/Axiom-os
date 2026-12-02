import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { getRunDetail } from "./runs";
import { getLifecycle, type Lifecycle } from "./lifecycle";

export type StudioStep = {
  capability: string;
  status: string;
  attempts: number;
  output: unknown;
  summary: string | null;
  error: string | null;
  verification: { passed: boolean; detail: string } | null;
  authorization: string | null;
  durationMs: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  input: unknown;
  logs: { id: string; action: string; authorization: string; verification: string; detail: string | null; at: string }[];
};

export type StudioData = {
  mode: "run" | "plan";
  objective: string;
  intentId: string;
  planId: string;
  runId: string | null;
  runStatus: string | null;
  owner: { name: string; title: string; role: string };
  provider: string;
  goal: string | null;
  summary: string | null;
  scope: unknown;
  plan: {
    steps: { capability: string; title: string; kind: string; cost: number; approval: boolean; permission: string | null; produces: string[] }[];
    alternatives: { steps: string[]; cost: number; reason: string }[];
    pruned: { capability: string; title: string; reason: string; detail?: string }[];
    unmet: { label: string; reason: string }[];
    initialFacts: string[];
    cost: number;
    expanded: number;
    goalLabels: string[];
  };
  steps: StudioStep[];
  createdAt: string;
  /** The objective across linked runs (Analyst investigation → approval → Finance run), when there is more than one run. */
  lifecycle: Pick<Lifecycle, "rootRunId" | "status" | "summary" | "runs" | "approval"> | null;
  /** The other runs of the same objective, in order, for the "whole objective" view. */
  linked: StudioData[];
  /** True when this run continues an approved plan, so the planner had nothing to search. */
  continuation: boolean;
};

type PlanRow = typeof schema.workflowPlans.$inferSelect;
type IntentRow = typeof schema.intentRequests.$inferSelect;

function planOf(p: PlanRow) {
  const a = (p.alternatives ?? {}) as { alternatives?: StudioData["plan"]["alternatives"]; pruned?: StudioData["plan"]["pruned"]; unmet?: StudioData["plan"]["unmet"]; initialFacts?: string[] };
  return {
    steps: p.steps as StudioData["plan"]["steps"],
    alternatives: a.alternatives ?? [],
    pruned: a.pruned ?? [],
    unmet: a.unmet ?? [],
    initialFacts: a.initialFacts ?? [],
    cost: p.cost,
    expanded: p.expanded,
    goalLabels: ((p.goal as { requirements?: { label: string }[] }).requirements ?? []).map((r) => r.label),
  };
}

function base(intent: IntentRow, p: PlanRow, owner: { name: string; title: string; role: string }) {
  const c = (intent.compiled ?? {}) as { goal?: string; summary?: string; scope?: unknown };
  return { objective: intent.text, intentId: intent.id, planId: p.id, owner, provider: intent.provider, goal: c.goal ?? null, summary: c.summary ?? null, scope: c.scope ?? null, plan: planOf(p) };
}

export async function getStudio(target: { runId?: string; planId?: string }, withLinked = true): Promise<StudioData | null> {
  await dbReady();
  if (target.runId) {
    const d = await getRunDetail(target.runId);
    if (!d) return null;
    const life = await getLifecycle(d.run.id);
    const multi = !!life && life.runs.length > 1;
    const linked: StudioData[] = [];
    if (withLinked && multi) {
      for (const r of life!.runs) {
        if (r.id === d.run.id) continue;
        const other = await getStudio({ runId: r.id }, false);
        if (other) linked.push(other);
      }
    }
    return {
      mode: "run",
      lifecycle: multi ? { rootRunId: life!.rootRunId, status: life!.status, summary: life!.summary, runs: life!.runs, approval: life!.approval } : null,
      linked,
      continuation: multi && life!.rootRunId !== d.run.id,
      ...base(d.intent, d.plan, { name: d.user.name, title: d.user.title, role: d.user.role }),
      runId: d.run.id,
      runStatus: d.run.status,
      createdAt: d.run.createdAt.toISOString(),
      steps: d.steps.map((s) => {
        const o = (s.output ?? {}) as { data?: unknown; summary?: string; verification?: StudioStep["verification"]; authorization?: string; durationMs?: number };
        return {
          capability: s.capability,
          status: s.status,
          attempts: s.attempts,
          output: o.data ?? null,
          summary: o.summary ?? null,
          error: s.error,
          verification: o.verification ?? null,
          authorization: o.authorization ?? null,
          durationMs: o.durationMs ?? null,
          startedAt: s.startedAt?.toISOString() ?? null,
          finishedAt: s.finishedAt?.toISOString() ?? null,
          input: s.input,
          logs: d.events
            .filter((e) => e.stepId === s.id)
            .map((e) => ({ id: e.id, action: e.action, authorization: e.authorization, verification: e.verification, detail: e.detail, at: e.createdAt.toISOString() })),
        };
      }),
    };
  }
  if (target.planId) {
    const [p] = await db.select().from(schema.workflowPlans).where(eq(schema.workflowPlans.id, target.planId));
    if (!p) return null;
    const [intent] = await db.select().from(schema.intentRequests).where(eq(schema.intentRequests.id, p.intentId));
    const [owner] = await db.select().from(schema.users).where(eq(schema.users.id, intent.userId));
    return {
      mode: "plan",
      ...base(intent, p, { name: owner.name, title: owner.title, role: owner.role }),
      runId: null,
      runStatus: null,
      createdAt: p.createdAt.toISOString(),
      steps: [],
      lifecycle: null,
      linked: [],
      continuation: false,
    };
  }
  return null;
}

/** Most recent plan for a user (Studio/IntentLens landing when no id is given). */
export async function latestPlanFor(userId: string) {
  await dbReady();
  const [row] = await db
    .select({ planId: schema.workflowPlans.id })
    .from(schema.workflowPlans)
    .innerJoin(schema.intentRequests, eq(schema.intentRequests.id, schema.workflowPlans.intentId))
    .where(eq(schema.intentRequests.userId, userId))
    .orderBy(desc(schema.workflowPlans.createdAt))
    .limit(1);
  return row?.planId ?? null;
}

/** The user's most recent plans, newest first: the IntentLens objective picker. */
export async function recentPlansFor(userId: string, limit = 10) {
  await dbReady();
  return db
    .select({ planId: schema.workflowPlans.id, text: schema.intentRequests.text, createdAt: schema.workflowPlans.createdAt })
    .from(schema.workflowPlans)
    .innerJoin(schema.intentRequests, eq(schema.intentRequests.id, schema.workflowPlans.intentId))
    .where(eq(schema.intentRequests.userId, userId))
    .orderBy(desc(schema.workflowPlans.createdAt))
    .limit(limit);
}
