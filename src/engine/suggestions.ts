import { can, type Role } from "@/server/auth/permissions";
import { getCapability } from "./registry";

/**
 * One example objective per area, each tied to the registered capability that does its most privileged work.
 * The list a user sees is filtered by what their role may actually run, so it never suggests a dead end.
 */
const EXAMPLES: { area: string; capability: string; text: string }[] = [
  { area: "Payments", capability: "payments.retry", text: "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest" },
  { area: "Payments", capability: "approvals.delegate_retry", text: "Find why payments failed in the last 24 hours and hand eligible retries to Finance" },
  { area: "Payments", capability: "payments.diagnose", text: "Why did today's payments fail?" },
  { area: "Products", capability: "products.compare", text: "Compare our top 3 best-selling headphones by revenue, price, return rate and rating" },
  { area: "Reports", capability: "reports.export", text: "Prepare last month's sales report with category performance and refunds, and export it" },
  { area: "Inventory", capability: "inventory.create_restock_draft", text: "Find stock shortages for paid orders and draft restock orders" },
  { area: "Inventory", capability: "inventory.calculate_shortage", text: "Which products can't fulfil paid orders right now?" },
];

export function suggestionsFor(role: Role): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of EXAMPLES) {
    if (seen.has(e.area)) continue;
    const perm = getCapability(e.capability).permission;
    if (perm && !can(role, perm)) continue;
    seen.add(e.area);
    out.push(e.text);
  }
  return out;
}
