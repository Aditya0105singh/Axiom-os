/**
 * Automation domains: the registered capabilities grouped by business area, with an autonomy level
 * derived from what each capability is allowed to do (never configured to look better than it is).
 */
import { CAPABILITIES } from "./registry";
import { authorize } from "./policy";
import type { Actor, CapabilityMeta } from "./types";

export const AUTONOMY = ["observe", "recommend", "draft", "approve_first", "autonomous"] as const;
export type Autonomy = (typeof AUTONOMY)[number];
export const AUTONOMY_LABEL: Record<Autonomy, string> = {
  observe: "Observe",
  recommend: "Recommend",
  draft: "Draft",
  approve_first: "Approve first",
  autonomous: "Autonomous",
};
export const AUTONOMY_SUMMARY: Record<Autonomy, string> = {
  observe: "Observe",
  recommend: "Recommend",
  draft: "Draft",
  approve_first: "Execute with approval",
  autonomous: "Autonomous",
};

/** Autonomy a capability actually has in this build. */
/** True when the capability needs a fact that only an approval step produces (it can't run unapproved). */
export function behindApproval(c: CapabilityMeta) {
  return CAPABILITIES.some((g) => g.approval && g.produces.some((f) => c.requires.includes(f)));
}

export function capabilityAutonomy(c: CapabilityMeta): Autonomy {
  if (c.approval || behindApproval(c)) return "approve_first";
  // Writes whose effect stays inside AXIOM (tasks, drafts, exports, handoffs) and need no sign-off.
  if (c.mutates) return "draft";
  if (c.kind === "compute" || c.kind === "validate") return "recommend";
  return "observe";
}

export type DomainId = "payments" | "escalations" | "catalog" | "stock" | "reports" | "navigation";

export type DomainDef = {
  id: DomainId;
  title: string;
  description: string;
  mission: string;
  capabilities: string[];
  /** Objective to plan from this domain's page. */
  objective: string;
};

export const DOMAINS: DomainDef[] = [
  {
    id: "payments",
    title: "Payment recovery",
    description: "Finds failed payments, explains why and retries the safe ones.",
    mission: "Recovers failed payments without ever charging twice: diagnose, retry only what the rules allow, reconcile every outcome.",
    capabilities: ["payments.find_failed", "payments.diagnose", "payments.check_eligibility", "approvals.request_retry", "payments.retry", "payments.reconcile"],
    objective: "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest",
  },
  {
    id: "escalations",
    title: "Escalations",
    description: "Hands work to the right role and opens review tasks.",
    mission: "Routes everything AXIOM can't or shouldn't do on its own to a named person, with the evidence attached.",
    capabilities: ["approvals.delegate_retry", "tasks.create_review"],
    objective: "escalate today's non-retryable payment failures to finance",
  },
  {
    id: "catalog",
    title: "Catalog insights",
    description: "Resolves products and compares them on sales and ratings.",
    mission: "Answers catalog questions from live order lines, revenue, ratings and return rates.",
    capabilities: ["products.resolve", "products.compare"],
    objective: "Compare our top 3 best-selling headphones by revenue and rating",
  },
  {
    id: "stock",
    title: "Stock & replenishment",
    description: "Detects shortages against paid orders and drafts restocks.",
    mission: "Keeps paid orders shippable: finds products short of reserved stock and drafts sized replenishment orders.",
    capabilities: ["inventory.check_stock", "inventory.calculate_shortage", "inventory.create_restock_draft"],
    objective: "Find products that can't fulfil paid orders and prepare replenishment requests",
  },
  {
    id: "reports",
    title: "Reports",
    description: "Aggregates sales and exports reports with evidence.",
    mission: "Builds reports from the same queries the pages use and exports them with a link back to the run that made them.",
    capabilities: ["reports.aggregate", "reports.export"],
    objective: "Prepare last month's sales report and export it",
  },
  {
    id: "navigation",
    title: "Navigation",
    description: "Opens the right page with the right filters.",
    mission: "Turns a request like “delivered orders from Pune” into the filtered page, instead of a series of clicks.",
    capabilities: ["app.navigate"],
    objective: "show delivered orders from Pune",
  },
];

/** Short labels for compact lists (hero panels), in the reference's terse style. */
export const SHORT_LABEL: Record<string, string> = {
  "payments.find_failed": "Find failed payments",
  "payments.diagnose": "Diagnose failures",
  "payments.check_eligibility": "Check retry rules",
  "approvals.request_retry": "Request approval",
  "payments.retry": "Retry payments",
  "payments.reconcile": "Reconcile outcomes",
  "approvals.delegate_retry": "Hand off to Finance",
  "tasks.create_review": "Open review tasks",
  "products.resolve": "Find products",
  "products.compare": "Compare products",
  "reports.aggregate": "Build reports",
  "reports.export": "Export reports",
  "inventory.check_stock": "Check stock",
  "inventory.calculate_shortage": "Spot shortages",
  "inventory.create_restock_draft": "Draft restocks",
  "app.navigate": "Open filtered views",
};
export const shortLabel = (c: CapabilityMeta) => SHORT_LABEL[c.id] ?? c.title;

export function getDomain(id: string) {
  return DOMAINS.find((d) => d.id === id) ?? null;
}

export function domainOf(capabilityId: string): DomainId | null {
  return DOMAINS.find((d) => d.capabilities.includes(capabilityId))?.id ?? null;
}

const byId = new Map(CAPABILITIES.map((c) => [c.id, c]));

export function domainCapabilities(d: DomainDef) {
  return d.capabilities.map((id) => byId.get(id)).filter((c): c is CapabilityMeta => Boolean(c));
}

/** Highest autonomy any capability in the domain has (optionally after a policy's limits). */
export function domainAutonomy(d: DomainDef, levelOf: (c: CapabilityMeta) => Autonomy = capabilityAutonomy): Autonomy {
  return domainCapabilities(d)
    .map(levelOf)
    .reduce<Autonomy>((a, b) => (AUTONOMY.indexOf(b) > AUTONOMY.indexOf(a) ? b : a), "observe");
}

/** Splits capabilities into what runs unattended for this actor and what needs a person first. */
export function autonomySplit(actor: Actor) {
  const own: CapabilityMeta[] = [];
  const asks: { cap: CapabilityMeta; why: string }[] = [];
  for (const c of CAPABILITIES) {
    if (c.kind === "approval") continue;
    const allowed = authorize(actor, c, "plan").allowed;
    const gated = behindApproval(c);
    if (!allowed) asks.push({ cap: c, why: "another role" });
    else if (gated) asks.push({ cap: c, why: "approval" });
    else own.push(c);
  }
  return { own, asks };
}

/**
 * Guardrails: hard limits each domain can never cross. Every "on" entry is enforced in code (the `where`
 * names the place); "off" entries are behaviours AXIOM deliberately does not have. They are shown
 * read-only because they are rules, not preferences.
 */
export type Guardrail = { title: string; detail: string; on: boolean; where: string };

export const GUARDRAILS: Record<DomainId, Guardrail[]> = {
  payments: [
    { title: "Retry transient failures only", detail: "Gateway timeout, bank unavailable, insufficient funds", on: true, where: "rules/payments.ts" },
    { title: "Never more than 3 retries", detail: "Per payment, counted on the row", on: true, where: "rules/payments.ts" },
    { title: "Reconcile before any re-charge", detail: "Lost gateway responses are checked by idempotency key first", on: true, where: "runtime/payments.ts" },
    { title: "Expire stale previews", detail: "If a previewed payment changes, the approval expires", on: true, where: "pipeline.ts" },
    { title: "Retry declined or flagged cards", detail: "Card declined, expired card and fraud go to review", on: false, where: "rules/payments.ts" },
  ],
  escalations: [
    { title: "Route to a role, not a guess", detail: "Tasks are assigned to the role that can act", on: true, where: "runtime/retry.ts" },
    { title: "Only the assignee resolves", detail: "Other roles are denied and the attempt is audited", on: true, where: "services/tasks.ts" },
    { title: "Approver owns the follow-up run", detail: "Handoffs execute under the approver's permissions", on: true, where: "pipeline.ts" },
    { title: "Close tasks automatically", detail: "A person always resolves with a note", on: false, where: "services/tasks.ts" },
  ],
  catalog: [
    { title: "Read-only", detail: "Catalog capabilities never write", on: true, where: "registry.ts" },
    { title: "Count completed sales only", detail: "Paid, shipped, delivered and refunded order lines", on: true, where: "services/products.ts" },
    { title: "Refuse what it can't answer", detail: "Out-of-scope requests get “not supported”, never a guess", on: true, where: "compiler.ts" },
  ],
  stock: [
    { title: "Size drafts from real shortages", detail: "Shortage against paid orders plus the reorder buffer", on: true, where: "runtime/catalog.ts" },
    { title: "Drafts stay drafts", detail: "Nothing is sent to a supplier", on: true, where: "runtime/catalog.ts" },
    { title: "Ops Manager only", detail: "Requires inventory.write", on: true, where: "permissions.ts" },
    { title: "Submit purchase orders automatically", detail: "Not supported by design", on: false, where: "registry.ts" },
  ],
  reports: [
    { title: "Same queries as the pages", detail: "Numbers match what Orders and Products show", on: true, where: "services/reports.ts" },
    { title: "Exports link to their run", detail: "Every saved report points to the execution that made it", on: true, where: "runtime/catalog.ts" },
    { title: "Requires reports.export", detail: "Checked at plan time and before the write", on: true, where: "policy.ts" },
  ],
  navigation: [
    { title: "Registered pages only", detail: "Filters are validated against each page's schema", on: true, where: "runtime/navigate.ts" },
    { title: "Never writes", detail: "Opening a view changes no data", on: true, where: "registry.ts" },
  ],
};
