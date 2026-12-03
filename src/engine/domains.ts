/**
 * Capability areas: the registered capabilities grouped by business area. Used to label and filter the
 * activity log and to describe workflows. Pure data; no behaviour depends on it.
 */
import { CAPABILITIES } from "./registry";
import type { CapabilityMeta } from "./types";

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
    capabilities: ["app.navigate", "app.refine_filters"],
    objective: "show delivered orders from Pune",
  },
];

/** Short, plain labels for compact lists. */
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
  "app.refine_filters": "Adjust filters in place",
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
