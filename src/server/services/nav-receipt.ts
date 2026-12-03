import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import type { NavigationOutput } from "@/engine/runtime/navigate";
import { REFINE_LEAD } from "@/engine/lexicon";

/**
 * What a navigation objective means in full. A refinement ("only above ₹50,000") is stored as typed; its trace
 * names the objective it refined, so the two are joined back together (recursively, through earlier refinements).
 */
function effectiveText(text: string, compiled: unknown): string {
  const first = (compiled as { trace?: { slot: string; value: string }[] } | null)?.trace?.[0];
  const m = first?.slot === "context" ? first.value.match(/^Refines: “(.*)”$/) : null;
  return m ? `${m[1]} ${text.replace(REFINE_LEAD, "")}`.slice(0, 400) : text;
}

export type NavReceipt = {
  runId: string;
  objective: string;
  label: string;
  filters: { key: string; label: string; value: string }[];
  total: number | null;
  /** The run's own postcondition check passed (allowed route, consistent preview). */
  stepVerified: boolean;
  /** Every filter AXIOM set is still in this page's URL with the same value (read back from the request). */
  urlMatches: boolean;
  mismatched: string[];
};

/**
 * The receipt shown on a page AXIOM navigated to. Only the run's owner sees it, and only on the page the run
 * actually opened; the filter state is compared with the URL the page was rendered from.
 */
export async function getNavReceipt(userId: string, runId: string | undefined, page: string, params: Record<string, string | undefined>): Promise<NavReceipt | null> {
  if (!runId || !/^run_[a-f0-9]{16}$/.test(runId)) return null;
  await dbReady();
  const [row] = await db
    .select({ run: schema.workflowRuns, text: schema.intentRequests.text, compiled: schema.intentRequests.compiled })
    .from(schema.workflowRuns)
    .innerJoin(schema.intentRequests, eq(schema.intentRequests.id, schema.workflowRuns.intentId))
    .where(and(eq(schema.workflowRuns.id, runId), eq(schema.workflowRuns.userId, userId)));
  if (!row) return null;
  const [step] = await db.select().from(schema.workflowSteps).where(and(eq(schema.workflowSteps.runId, runId), inArray(schema.workflowSteps.capability, ["app.navigate", "app.refine_filters"])));
  const o = step?.output as { data?: NavigationOutput; verification?: { passed: boolean } } | null;
  const nav = o?.data;
  if (!nav || nav.page !== page) return null;
  const want = new URLSearchParams(nav.href.split("?")[1] ?? "");
  const mismatched = nav.filters.filter((f) => (params[f.key] ?? null) !== want.get(f.key)).map((f) => f.label);
  return {
    runId,
    objective: effectiveText(row.text, row.compiled),
    label: nav.label,
    filters: nav.filters,
    total: nav.total,
    stepVerified: !!o?.verification?.passed && step.status === "succeeded",
    urlMatches: mismatched.length === 0,
    mismatched,
  };
}

/**
 * The objective behind the view at `from` (a route with `nav=run_…`), so a refinement typed there ("only above
 * ₹50,000") is read against it. Only the run's owner gets it back.
 */
export async function previousFromRoute(userId: string, from: string | undefined): Promise<{ text: string } | undefined> {
  const m = from?.match(/[?&]nav=(run_[a-f0-9]{16})\b/);
  if (!m) return undefined;
  await dbReady();
  const [row] = await db
    .select({ text: schema.intentRequests.text, compiled: schema.intentRequests.compiled })
    .from(schema.workflowRuns)
    .innerJoin(schema.intentRequests, eq(schema.intentRequests.id, schema.workflowRuns.intentId))
    .where(and(eq(schema.workflowRuns.id, m[1]), eq(schema.workflowRuns.userId, userId)));
  return row ? { text: effectiveText(row.text, row.compiled) } : undefined;
}
