"use server";

import { after } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/current-user";
import { ROLES } from "@/server/auth/permissions";
import { getRun, startRun, submitObjective } from "@/engine/pipeline";
import { simulateScenario } from "@/engine/counterfactual";
import { limited } from "@/server/security/rate-limit";

const TextSchema = z.string().trim().min(1).max(400);
/** Steps are paced for visibility in the UI only; recorded durations exclude the pacing. */
const UI_PACE_MS = 280;

export async function submitObjectiveAction(text: string, context: unknown) {
  const user = await requireUser();
  const rl = await limited("objective");
  if (rl) return { error: rl } as const;
  const parsed = TextSchema.safeParse(text);
  if (!parsed.success) return { error: "Objectives must be between 1 and 400 characters." } as const;
  try {
    return { ok: await submitObjective(user, parsed.data, context) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not process the objective." } as const;
  }
}

/** Starts a run in the background and returns immediately; poll `getRunAction` for live status. */
export async function runPlanAction(planId: string, opts: { live?: boolean } = {}) {
  const user = await requireUser();
  const rl = await limited("run");
  if (rl) return { error: rl } as const;
  if (!/^pln_[a-f0-9]{16}$/.test(planId)) return { error: "Invalid plan id." } as const;
  try {
    return { ok: await startRun(user, planId, opts.live ? { schedule: after, paceMs: UI_PACE_MS } : {}) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Execution failed." } as const;
  }
}

export async function getRunAction(runId: string) {
  const user = await requireUser();
  if (!/^run_[a-f0-9]{16}$/.test(runId)) return { error: "Invalid run id." } as const;
  try {
    return { ok: await getRun(user, runId, { schedule: after, paceMs: UI_PACE_MS }) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Run not found." } as const;
  }
}

const ScenarioSchema = z.object({
  gatewayDown: z.boolean().optional(),
  noApprover: z.boolean().optional(),
  maxAmount: z.number().positive().max(1e8).optional(),
  role: z.enum(ROLES).optional(),
});

/** IntentLens: re-plan under hypothetical conditions. Read-only; nothing it returns can be executed. */
export async function simulateScenarioAction(planId: string, scenario: z.input<typeof ScenarioSchema>) {
  const user = await requireUser();
  const rl = await limited("scenario");
  if (rl) return { error: rl } as const;
  const s = ScenarioSchema.safeParse(scenario);
  if (!/^pln_[a-f0-9]{16}$/.test(planId) || !s.success) return { error: "Invalid scenario." } as const;
  try {
    return { ok: await simulateScenario(user, planId, s.data) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Simulation failed." } as const;
  }
}

/**
 * Command-palette preview: how the deterministic rules compiler reads the text right now.
 * Read-only (nothing is stored, no plan is made, the language-model fallback is never called).
 */
export async function previewObjectiveAction(text: string, from?: string, sel?: string) {
  const user = await requireUser();
  if (await limited("preview")) return null;
  const t = String(text ?? "").slice(0, 400);
  if (t.trim().length < 3) return null;
  const { compile } = await import("@/engine/compiler");
  const { previousFromRoute } = await import("@/server/services/nav-receipt");
  const previous = await previousFromRoute(user.id, typeof from === "string" ? from.slice(0, 300) : undefined);
  const { contextFromRoute } = await import("@/components/intent/context-from-route");
  // The page the palette was opened on is context ("this order"), exactly as the workspace will read it.
  const route = typeof from === "string" ? from.slice(0, 300) : undefined;
  const r = compile(t, { ...contextFromRoute(route, typeof sel === "string" ? sel.slice(0, 2000) : undefined), ...(previous && { previous }) });
  if (r.status === "compiled") {
    const writes = r.intent.outcomes.some((o) => o === "retry" || o === "escalate" || o === "restock" || o === "export");
    return { status: r.status, summary: r.intent.summary, goal: r.intent.goal, confidence: r.confidence, period: r.intent.scope.range?.label ?? null, writes } as const;
  }
  if (r.status === "clarification") return { status: r.status, summary: r.clarification.question, goal: null, confidence: r.confidence, period: null, writes: false } as const;
  return { status: r.status, summary: r.reason, goal: null, confidence: r.confidence, period: null, writes: false } as const;
}

/** What the command palette shows before anything is typed: your recent objectives and suggestions your role can run. */
export async function paletteHomeAction() {
  const user = await requireUser();
  const { listRuns } = await import("@/server/services/runs");
  const { suggestionsFor } = await import("@/engine/suggestions");
  const { rows } = await listRuns({ userId: user.id }, { pageSize: 12 });
  const recent = [...new Set(rows.map((r) => r.text))].slice(0, 4);
  return { recent, suggestions: suggestionsFor(user.role).filter((s) => !recent.includes(s)).slice(0, 4) };
}

/**
 * Payments for the "which payment do you mean?" picker: the most recent failed ones, or one looked up by id or
 * order number. Read-only, and gated by payments.read like the Payments page.
 */
export async function findPaymentsForPickerAction(query?: string) {
  const { requirePermission } = await import("@/server/auth/current-user");
  await requirePermission("payments.read");
  const { listPayments } = await import("@/server/services/payments");
  const q = (query ?? "").trim().toLowerCase();
  const id = q.match(/^pay_\d{6}$/)?.[0];
  const orderNo = q.match(/^#?(\d{5})$/)?.[1];
  const { rows } = id
    ? await listPayments({ ids: [id] }, { pageSize: 1 })
    : orderNo
      ? await (async () => {
          const { db, schema } = await import("@/server/db");
          const { eq } = await import("drizzle-orm");
          const [o] = await db.select({ id: schema.orders.id }).from(schema.orders).where(eq(schema.orders.number, Number(orderNo)));
          return o ? listPayments({ orderId: o.id }, { pageSize: 5 }) : { rows: [] };
        })()
      : await listPayments({ status: "failed" }, { pageSize: 5, sort: "newest" });
  return rows.slice(0, 5).map((p) => ({
    id: p.id,
    orderNumber: p.orderNumber,
    amount: p.amount,
    status: p.status,
    failureCode: p.failureCode,
    eligible: p.eligibility.eligible,
    eligibilityReason: p.eligibility.reason,
    createdAt: p.createdAt.toISOString(),
  }));
}

/** IntentLens with nothing to analyse: plans the flagship objective as the signed-in user, then opens the lens. */
export async function planFlagshipForLensAction() {
  const user = await requireUser();
  const rl = await limited("objective");
  if (rl) return { error: rl } as const;
  const { redirect } = await import("next/navigation");
  const s = await submitObjective(user, "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest", { route: "/intentlens" });
  if (!s.plan) return { error: "Could not plan the flagship objective." } as const;
  redirect(`/intentlens?plan=${s.plan.id}`);
}
