import type { AppContext, CompiledIntent } from "./intent";
import type { Fact, Goal, GoalRequirement } from "./types";
import { navigationChanges, navigationTarget } from "./nav-target";

const req = (label: string, ...anyOf: Fact[]): GoalRequirement => ({ label, anyOf });

/** Maps a compiled intent to planner goal requirements. Deterministic and exhaustive over goal kinds. */
export function goalFor(intent: CompiledIntent): Goal {
  const o = new Set(intent.outcomes);
  const r: GoalRequirement[] = [];
  switch (intent.goal) {
    case "investigate_payment_failures":
    case "resolve_payment_failures":
      r.push(req("Failed payments identified", "payments.failed_identified"));
      if (o.has("diagnose") || intent.goal === "investigate_payment_failures") r.push(req("Causes diagnosed", "payments.failures_diagnosed"));
      if (o.has("check_eligibility") || o.has("retry") || o.has("escalate")) r.push(req("Retry eligibility checked", "payments.eligibility_checked"));
      if (o.has("retry")) r.push(req("Eligible payments retried and verified", "payments.outcome_verified", "payments.retry_delegated"));
      if (o.has("escalate")) r.push(req("Unresolved cases escalated", "tasks.unresolved_escalated"));
      break;
    case "compare_products":
      r.push(req("Comparison ready", "comparison.ready"));
      break;
    case "sales_report":
      r.push(req("Report figures computed", "report.aggregated"));
      if (o.has("export")) r.push(req("Report exported", "report.exported"));
      break;
    case "inventory_shortages":
      r.push(req("Shortages identified", "inventory.shortages_computed"));
      if (o.has("restock")) r.push(req("Restock drafts prepared", "restock.drafted"));
      break;
    case "navigate":
      r.push(req("View opened with the requested filters", "app.view_resolved"));
      break;
  }
  return { requirements: r };
}

/**
 * Facts already true before planning, derived from application context and the intent.
 * Example: if the user has payments selected, "failed payments identified" holds and no search step is needed.
 */
export function initialFacts(intent: CompiledIntent, ctx: AppContext): Fact[] {
  const f: Fact[] = [];
  const isPayment = intent.goal === "investigate_payment_failures" || intent.goal === "resolve_payment_failures";
  if (isPayment && (intent.scope.paymentIds?.length || ctx.selection.some((s) => s.type === "payment"))) f.push("payments.failed_identified");
  if (intent.goal === "compare_products" && (intent.scope.productIds?.length ?? 0) >= 2) f.push("products.resolved");
  if (intent.goal === "navigate") {
    // Where the user already is decides the shortest path: a different page needs the full view opened, the same page
    // only the differing filters, and an identical view nothing at all.
    const c = navigationChanges(navigationTarget(intent.scope), ctx);
    if (!c.openedPage) {
      f.push("app.on_target_page");
      if (!c.set.length && !c.cleared.length) f.push("app.view_resolved");
    }
  }
  return f;
}
