import type { Permission, Role } from "@/server/auth/permissions";

/**
 * Abstract facts describe what is known/done in the current workflow. The planner searches over
 * sets of facts; capabilities declare which facts they require and which they produce.
 */
export const FACTS = [
  "payments.failed_identified",
  "payments.failures_diagnosed",
  "payments.eligibility_checked",
  "approval.retry_granted",
  "payments.retry_attempted",
  "payments.outcome_verified",
  "payments.retry_delegated",
  "tasks.unresolved_escalated",
  "products.resolved",
  "comparison.ready",
  "report.aggregated",
  "report.exported",
  "inventory.stock_checked",
  "inventory.shortages_computed",
  "orders.resolved",
  "app.on_target_page",
  "app.view_resolved",
  "restock.drafted",
] as const;
export type Fact = (typeof FACTS)[number];

/** Plain-language names for facts, for summaries. The ids stay visible in tooltips and technical views. */
export const FACT_LABEL: Record<Fact, string> = {
  "payments.failed_identified": "Failed payments identified",
  "payments.failures_diagnosed": "Failure causes diagnosed",
  "payments.eligibility_checked": "Retry eligibility checked",
  "approval.retry_granted": "Retry approved",
  "payments.retry_attempted": "Retries attempted",
  "payments.outcome_verified": "Retry outcomes verified",
  "payments.retry_delegated": "Retries handed to Finance",
  "tasks.unresolved_escalated": "Unresolved cases escalated",
  "products.resolved": "Products selected",
  "comparison.ready": "Comparison ready",
  "report.aggregated": "Report figures computed",
  "report.exported": "Report exported",
  "inventory.stock_checked": "Stock checked",
  "inventory.shortages_computed": "Shortages computed",
  "orders.resolved": "Orders found",
  "app.on_target_page": "You're already on the destination page",
  "app.view_resolved": "View already shows the requested filters",
  "restock.drafted": "Restocks drafted",
};

export type CapabilityKind = "read" | "compute" | "validate" | "write" | "verify" | "approval" | "generate";
export type Risk = "none" | "low" | "medium" | "high";

/** Static, declarative description of an operation AXIOM can perform. Pure data: safe for client and tests. */
export type CapabilityMeta = {
  id: string;
  title: string;
  description: string;
  kind: CapabilityKind;
  /** Permission the acting user needs. `null` means any signed-in user. */
  permission: Permission | null;
  requires: Fact[];
  produces: Fact[];
  /** Planning cost: roughly user-visible effort + risk. Lower is preferred. */
  cost: number;
  risk: Risk;
  /** Pauses the run for an explicit human decision before this step executes. */
  approval: boolean;
  idempotent: boolean;
  /** Mutates application state (drives simulation, idempotency and audit before/after capture). */
  mutates: boolean;
  /** Registered UI components that can present this step's output. */
  ui: string[];
  sandbox?: boolean;
};

/** A goal is a conjunction of requirements; each requirement is satisfied by any one of its facts. */
export type GoalRequirement = { label: string; anyOf: Fact[] };
export type Goal = { requirements: GoalRequirement[] };

export type PlanStep = { capability: string; title: string; kind: CapabilityKind; cost: number; approval: boolean; permission: Permission | null; produces: Fact[] };

export type PrunedAction = { capability: string; title: string; reason: string; detail?: string };

export type PlanAlternative = { steps: string[]; cost: number; reason: string };

export type PlanResult =
  | {
      ok: true;
      steps: PlanStep[];
      cost: number;
      expanded: number;
      initialFacts: Fact[];
      finalFacts: Fact[];
      alternatives: PlanAlternative[];
      pruned: PrunedAction[];
      unmet: [];
    }
  | {
      ok: false;
      steps: PlanStep[];
      cost: number;
      expanded: number;
      initialFacts: Fact[];
      finalFacts: Fact[];
      alternatives: PlanAlternative[];
      pruned: PrunedAction[];
      /** Requirements no permitted sequence can satisfy, with the reason. */
      unmet: { label: string; reason: string }[];
      /**
       * The search stopped at its state budget before finding a complete plan. That is "not found within the
       * budget", not "proven unreachable"; the unmet list says so instead of blaming a missing capability.
       */
      budgetExhausted?: boolean;
    };

export type Actor = { id: string; role: Role; name: string };
