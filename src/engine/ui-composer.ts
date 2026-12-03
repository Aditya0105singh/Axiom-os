import type { CompiledIntent } from "./intent";
import type { PlanResult } from "./types";

const METRIC_LABEL: Record<string, string> = { revenue: "Revenue", units: "Units sold", price: "Price", margin: "Margin", return_rate: "Return rate", rating: "Rating" };

/**
 * UI composer. A pure, deterministic function from (compiled intent, plan, run state) to a declarative
 * workspace specification. The client renders the spec from a fixed component registry; nothing here
 * (and nothing from the compiler) can produce markup or code.
 */

export const COMPONENT_IDS = [
  "plan",
  "banner_stale",
  "banner_rejected",
  "banner_blocked",
  "approval_panel",
  "retry_outcome",
  "reconcile_report",
  "failure_breakdown",
  "handoff_card",
  "task_list",
  "eligibility_split",
  "payment_table",
  "comparison_grid",
  "report_preview",
  "shortage_table",
  "navigation_card",
  "restock_drafts",
] as const;
export type ComponentId = (typeof COMPONENT_IDS)[number];

export type TabId = "results" | "payments" | "approval" | "tasks" | "trace";
export type SpecComponent = { id: ComponentId; source?: string; priority: number; width: "full" | "half"; reason: string; tab?: TabId };
export type SpecTab = { id: TabId; label: string; count?: number };
export type SpecMetric = { label: string; value: string; tone?: "danger" | "success" | "warning" | "info" };
export type SpecAction = { label: string; href: string; external?: boolean };

export type WorkspaceSpec = {
  version: 1;
  domain: "payments" | "products" | "reports" | "inventory" | "navigation";
  phase: "planned" | "running" | "awaiting_approval" | "completed" | "stopped";
  title: string;
  subtitle: string;
  layout: "plan_first" | "results_first";
  metrics: SpecMetric[];
  components: SpecComponent[];
  actions: SpecAction[];
  /** Why the composer chose this arrangement, shown in the "workspace spec" inspector. */
  rationale: string[];
  /** When present, components are grouped into these tabs (by `component.tab`); the first is the default. */
  tabs?: SpecTab[];
};

/** Which tab a payments component belongs to once a run has produced results. */
const TAB_OF: Partial<Record<ComponentId, TabId>> = {
  approval_panel: "approval",
  handoff_card: "approval",
  task_list: "tasks",
  eligibility_split: "payments",
  payment_table: "payments",
  plan: "trace",
};

export type RunLike = { id: string; status: string; steps: { capability: string; status: string; output: unknown }[] } | null;

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const compactInr = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : inr(n));

/** Capability output → presentation component. Mirrors `ui` on the registry entries. */
const OUTPUT_COMPONENT: Record<string, { id: ComponentId; width: "full" | "half" }> = {
  "payments.retry": { id: "retry_outcome", width: "full" },
  "payments.reconcile": { id: "reconcile_report", width: "full" },
  "payments.diagnose": { id: "failure_breakdown", width: "full" },
  "approvals.delegate_retry": { id: "handoff_card", width: "full" },
  "tasks.create_review": { id: "task_list", width: "full" },
  "payments.check_eligibility": { id: "eligibility_split", width: "full" },
  "payments.find_failed": { id: "payment_table", width: "full" },
  "products.compare": { id: "comparison_grid", width: "full" },
  "reports.aggregate": { id: "report_preview", width: "full" },
  "inventory.calculate_shortage": { id: "shortage_table", width: "full" },
  "app.navigate": { id: "navigation_card", width: "full" },
  "app.refine_filters": { id: "navigation_card", width: "full" },
  "inventory.create_restock_draft": { id: "restock_drafts", width: "full" },
};

/** Base priority per domain: what matters most for this kind of objective (higher = earlier). */
const PRIORITY: Record<WorkspaceSpec["domain"], Partial<Record<ComponentId, number>>> = {
  payments: { retry_outcome: 90, reconcile_report: 88, failure_breakdown: 80, handoff_card: 75, eligibility_split: 60, task_list: 55, payment_table: 50 },
  products: { comparison_grid: 90 },
  reports: { report_preview: 90 },
  inventory: { restock_drafts: 95, shortage_table: 90 },
  navigation: { navigation_card: 90 },
};

function domainOf(i: CompiledIntent): WorkspaceSpec["domain"] {
  if (i.goal === "compare_products") return "products";
  if (i.goal === "sales_report") return "reports";
  if (i.goal === "inventory_shortages") return "inventory";
  if (i.goal === "navigate") return "navigation";
  return "payments";
}

const TITLE: Record<CompiledIntent["goal"], string> = {
  investigate_payment_failures: "Payment investigation",
  resolve_payment_failures: "Payment resolution",
  compare_products: "Product comparison",
  sales_report: "Sales report",
  inventory_shortages: "Stock shortages",
  navigate: "Navigation",
};

export function composeWorkspace(intent: CompiledIntent, plan: PlanResult & { id?: string }, run: RunLike): WorkspaceSpec {
  const domain = domainOf(intent);
  const out = (cap: string) => run?.steps.find((s) => s.capability === cap)?.output as Record<string, unknown> | undefined;
  const rationale: string[] = [];
  const components: SpecComponent[] = [];

  const phase: WorkspaceSpec["phase"] = !run
    ? "planned"
    : run.status === "running"
      ? "running"
      : run.status === "awaiting_approval"
        ? "awaiting_approval"
        : run.status === "succeeded"
          ? "completed"
          : "stopped";

  // 1. Phase decides the arrangement.
  if (phase === "planned") {
    components.push({ id: "plan", priority: 100, width: "full", reason: "Nothing has run yet: the plan is the primary content" });
    rationale.push("Before execution the workspace leads with the plan so it can be reviewed.");
  } else {
    if (run!.status === "stale") components.push({ id: "banner_stale", priority: 120, width: "full", reason: "Approval expired; user must re-plan" });
    if (run!.status === "rejected") components.push({ id: "banner_rejected", priority: 120, width: "full", reason: "Approval was rejected" });
    if (run!.status === "failed") components.push({ id: "banner_blocked", priority: 120, width: "full", reason: "A step failed or was blocked" });
    if (phase === "awaiting_approval" && out("approvals.request_retry")) {
      components.push({ id: "approval_panel", source: "approvals.request_retry", priority: 110, width: "full", reason: "A human decision is the only thing blocking progress" });
      rationale.push("Run is paused at an approval gate, so the approval panel is pinned to the top.");
    }
    for (const s of run!.steps) {
      const c = OUTPUT_COMPONENT[s.capability];
      if (!c || !s.output) continue;
      // Suppress redundant views: the eligibility split already lists every failed payment.
      if (c.id === "payment_table" && out("payments.check_eligibility")) continue;
      components.push({ id: c.id, source: s.capability, priority: PRIORITY[domain][c.id] ?? 10, width: c.width, reason: `Output of ${s.capability}` });
    }
    if (phase === "running") components.push({ id: "plan", priority: 115, width: "full", reason: "While the run is live, the step list (live status per step) leads" });
    else components.push({ id: "plan", priority: 5, width: "full", reason: "Execution log moves below the results once the run has produced them" });
    rationale.push(phase === "completed" ? "Run completed: outcomes and verification lead, diagnostics follow." : "Results so far are shown in order of relevance to the objective.");
  }
  components.sort((a, b) => b.priority - a.priority);

  // 2. Metrics strip from real outputs.
  const metrics: SpecMetric[] = [];
  if (domain === "payments") {
    const f = out("payments.find_failed") as { total?: number; amount?: number } | undefined;
    const e = out("payments.check_eligibility") as { eligible?: unknown[]; ineligible?: unknown[] } | undefined;
    const r = out("payments.retry") as { counts?: { succeeded: number; declined: number }; recoveredAmount?: number } | undefined;
    const rec = out("payments.reconcile") as { matched?: number; checked?: number } | undefined;
    // Outcome metrics lead once they exist; investigation metrics fill the remaining slots.
    if (r?.counts) metrics.push({ label: "Recovered", value: compactInr(r.recoveredAmount ?? 0), tone: "success" }, { label: "Charged / declined", value: `${r.counts.succeeded} / ${r.counts.declined}` });
    if (rec?.checked != null) metrics.push({ label: "Ledger match", value: `${rec.matched}/${rec.checked}`, tone: rec.matched === rec.checked ? "success" : "danger" });
    // Amounts are named for what they are: investigated / at risk before anything runs; "Recovered" only after a charge.
    if (f?.total != null) metrics.push({ label: "Investigated", value: String(f.total), tone: "danger" }, { label: "At risk (investigated)", value: compactInr(f.amount ?? 0) });
    if (e?.eligible) metrics.push({ label: "Eligible to retry", value: String(e.eligible.length), tone: "info" }, { label: "Awaiting review", value: String(e.ineligible?.length ?? 0) });
  } else if (domain === "products") {
    const c = out("products.compare") as { products?: { id: string; name: string }[]; leaders?: Record<string, string>; metrics?: string[] } | undefined;
    if (c?.products) {
      metrics.push({ label: "Products", value: String(c.products.length) });
      // One leader per metric; there's no weighting that would justify an overall winner.
      for (const m of (c.metrics ?? []).slice(0, 3)) {
        const lead = c.products.find((p) => p.id === c.leaders?.[m]);
        if (lead) metrics.push({ label: `${METRIC_LABEL[m] ?? m} leader`, value: lead.name });
      }
    }
  } else if (domain === "reports") {
    const a = out("reports.aggregate") as { revenue?: number; orders?: number; aov?: number; refunds?: number } | undefined;
    if (a?.revenue != null) metrics.push({ label: "Revenue", value: compactInr(a.revenue), tone: "success" }, { label: "Orders", value: String(a.orders) }, { label: "Avg. order", value: compactInr(a.aov ?? 0) }, { label: "Refunds", value: String(a.refunds) });
  } else if (domain === "navigation") {
    const n = (out("app.navigate") ?? out("app.refine_filters")) as { label?: string; total?: number | null; filters?: unknown[] } | undefined;
    if (n?.label) metrics.push({ label: "Destination", value: n.label, tone: "info" }, { label: "Filters applied", value: String(n.filters?.length ?? 0) });
    if (n?.total != null) metrics.push({ label: "Matching records", value: n.total.toLocaleString("en-IN") });
  } else {
    const s = out("inventory.calculate_shortage") as { shortages?: unknown[]; units?: number; orders?: number } | undefined;
    if (s?.shortages) metrics.push({ label: "Short products", value: String(s.shortages.length), tone: s.shortages.length ? "danger" : "success" }, { label: "Units missing", value: String(s.units) }, { label: "Orders affected", value: String(s.orders) });
  }
  if (!metrics.length) metrics.push({ label: "Steps", value: String(plan.steps.length) }, { label: "Plan cost", value: String(plan.cost) }, { label: "States explored", value: String(plan.expanded) });

  // 3. Task-specific navigation: where the user would go next, prefiltered.
  const actions: SpecAction[] = [];
  const s = intent.scope;
  if (domain === "payments") {
    const range = s.range?.key ?? "24h";
    actions.push({ label: "Failed payments in Payments", href: `/payments?status=failed&range=${range}` });
    if (out("approvals.delegate_retry") || out("approvals.request_retry")) actions.push({ label: "Approvals", href: "/approvals" });
  } else if (domain === "products") {
    actions.push({ label: `${s.category ?? "All"} products by ${s.rankBy ?? "revenue"}`, href: `/products?${new URLSearchParams({ ...(s.category && { category: s.category }), ...(s.rankBy && s.rankBy !== "revenue" && { sort: s.rankBy }) })}` });
  } else if (domain === "reports") {
    const e = out("reports.export") as { viewUrl?: string; csvUrl?: string } | undefined;
    if (e?.viewUrl) actions.push({ label: "Open printable report", href: e.viewUrl }, { label: "Download CSV", href: e.csvUrl!, external: true });
    actions.push({ label: "Orders in this period", href: `/orders?range=${s.range?.key ?? "30d"}` });
  } else if (domain === "navigation") {
    const n = (out("app.navigate") ?? out("app.refine_filters")) as { href?: string; label?: string } | undefined;
    if (n?.href) actions.push({ label: `Open ${n.label}`, href: n.href });
  } else {
    actions.push({ label: "Products with shortages", href: `/products?stock=short${s.category ? `&category=${s.category}` : ""}` });
  }
  actions.push({ label: "Intent Studio", href: run ? `/studio?run=${run.id}` : `/studio?plan=${plan.id ?? ""}` });
  if (plan.id) actions.push({ label: "IntentLens", href: `/intentlens?plan=${plan.id}` });
  if (run) actions.push({ label: "Execution & Intent Passport", href: `/executions/${run.id}` }, { label: "Audit trail for this run", href: `/audit?run=${run.id}` });

  const subtitle =
    phase === "planned"
      ? plan.steps.length
        ? "Workflow ready for review"
        : "Already satisfied · no actions needed"
      : phase === "running"
        ? `Running · ${run!.steps.filter((s) => s.status === "succeeded").length} of ${run!.steps.length} steps done and verified so far`
        : phase === "awaiting_approval"
        ? "Paused for approval · nothing has been charged"
        : phase === "completed"
          ? "Completed and verified against the database"
          : run!.status === "stale"
            ? "Stopped: data changed after the preview"
            : run!.status === "rejected"
              ? "Stopped: approval rejected"
              : "Stopped: a step did not complete";

  // 4. Payment runs produce many views: group them into tabs so the outcome fits on one screen.
  let tabs: SpecTab[] | undefined;
  if (domain === "payments" && phase !== "planned" && phase !== "running") {
    for (const c of components) c.tab = TAB_OF[c.id] ?? "results";
    const f = out("payments.find_failed") as { total?: number } | undefined;
    const t = out("tasks.create_review") as { count?: number; alreadyOpen?: unknown[] } | undefined;
    // Review tasks for this objective: the ones just created plus any already open for the same payments.
    const taskCount = t ? (t.count ?? 0) + (t.alreadyOpen?.length ?? 0) : undefined;
    const has = (id: TabId) => components.some((c) => c.tab === id);
    const all: SpecTab[] = [
      { id: "results", label: "Results" },
      { id: "payments", label: "Payments", count: f?.total },
      { id: "approval", label: "Approval", count: components.filter((c) => c.tab === "approval").length },
      { id: "tasks", label: "Review tasks", count: taskCount },
      { id: "trace", label: "Trace" },
    ];
    tabs = all.filter((x) => has(x.id));
    // An approval waiting on this user is the thing to look at first.
    if (phase === "awaiting_approval" && has("approval")) tabs = [tabs.find((x) => x.id === "approval")!, ...tabs.filter((x) => x.id !== "approval")];
    if (!has("results")) tabs = tabs.filter((x) => x.id !== "results");
    rationale.push("Payment results are grouped into tabs (outcome, payments, approval, review tasks, trace) so each fits on a screen.");
  }

  return {
    version: 1,
    domain,
    phase,
    title: TITLE[intent.goal],
    subtitle,
    layout: phase === "planned" ? "plan_first" : "results_first",
    metrics: metrics.slice(0, 6),
    components,
    actions,
    rationale,
    ...(tabs && { tabs }),
  };
}
