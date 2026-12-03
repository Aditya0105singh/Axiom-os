/**
 * The guided demo, defined once. The in-app tour renders these steps, the Playwright tour test walks them, and the
 * demo recording follows the same test, so the three can't drift apart. Plain data: no React, no server code.
 *
 * Each step names the problem-statement requirement it demonstrates, the real UI element it points at
 * (`data-tour`), where it happens, and what must be true in the database before Next is allowed (`gate`).
 * Steps never fake an outcome: a gate is satisfied only by state the app itself recorded.
 */

export const TOUR_OBJECTIVE = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
export const TOUR_NAV_OBJECTIVE = "Show delivered orders from Pune";
export const TOUR_NAV_VIEW = "/orders?status=delivered&city=Pune";

/** Facts the tour reads from the server (see `tourFacts` in app/actions/demo.ts). */
export type TourFacts = {
  demo: boolean;
  role: string | null;
  run: {
    id: string;
    status: string;
    approvalId: string | null;
    decision: string | null;
    childRunId: string | null;
    childStatus: string | null;
    lifecycle: string | null;
    charged: number;
    declined: number;
    recoveredFromLostResponses: number;
    recoveredAfterOutage: number;
  } | null;
  fault: { mode: string; remaining: number };
};

export type TourGate = "run_handed_off" | "finance_role" | "approved_and_finished";

export type TourStep = {
  id: string;
  /** "SNH-WD-05 · <requirement>" */
  req: string;
  title: string;
  /** At most two sentences. */
  body: string;
  /** The `data-tour` anchor to outline. */
  target: string;
  /** Where the step happens. Functions receive the facts so later steps can open the recorded run. */
  route: (f: TourFacts) => string;
  /** Path the step considers "already here", so returning to a step never reloads (and never re-runs) anything. */
  path: string;
  /** What the visitor does; shown until the gate is met. */
  action?: string;
  gate?: TourGate;
  /** Earlier gate that must hold before this step can be opened directly. */
  needs?: TourGate;
};

const enc = encodeURIComponent;
const runOf = (f: TourFacts) => f.run?.id ?? "";

export const TOUR_STEPS: TourStep[] = [
  {
    id: "objective",
    req: "SNH-WD-05 · Intent interpretation",
    title: "State an objective",
    body: "The operator writes what they want in plain language, not which pages to open. This one spans investigation, a money-moving action and escalation.",
    target: "objective",
    route: () => `/workspace?q=${enc(TOUR_OBJECTIVE)}`,
    path: "/workspace",
  },
  {
    id: "interpretation",
    req: "SNH-WD-05 · Intent interpretation",
    title: "How AXIOM read it",
    body: "The objective is compiled into a typed goal: scope, time window, actions and constraints, each with the words it came from. Anything ambiguous becomes a question instead of a guess.",
    target: "interpretation",
    route: () => `/workspace?q=${enc(TOUR_OBJECTIVE)}`,
    path: "/workspace",
  },
  {
    id: "workflow",
    req: "SNH-WD-05 · Workflow construction",
    title: "The shortest valid workflow",
    body: "A planner searches registered capabilities for the cheapest sequence that reaches the goal under your permissions. The cost of each step and the options it rejected are shown with the plan.",
    target: "workflow",
    route: () => `/workspace?q=${enc(TOUR_OBJECTIVE)}`,
    path: "/workspace",
  },
  {
    id: "whatif",
    req: "SNH-WD-05 · Executable actions",
    title: "Preview before anything runs",
    body: "IntentLens simulates the plan against current records with no writes: how many payments, how much money, and what would change.",
    target: "whatif",
    route: () => `/workspace?q=${enc(TOUR_OBJECTIVE)}`,
    path: "/workspace",
  },
  {
    id: "permissions",
    req: "SNH-WD-05 · Permission validation",
    title: "An Analyst can't move money",
    body: "As Operations Analyst you may investigate and escalate, so the plan hands the retries to Finance instead of charging. Run it to record the investigation and the handoff.",
    target: "run",
    route: () => `/workspace?q=${enc(TOUR_OBJECTIVE)}`,
    path: "/workspace",
    action: "Click Run",
    gate: "run_handed_off",
  },
  {
    id: "finance",
    req: "SNH-WD-05 · Permission validation",
    title: "Finance reviews the request",
    body: "The Finance Manager sees the exact payments, amount and record versions captured at preview. Nothing has been charged yet.",
    target: "approval",
    route: (f) => `/approvals?id=${f.run?.approvalId ?? ""}&f=all`,
    path: "/approvals",
    action: "Switch to Finance Manager",
    gate: "finance_role",
    needs: "run_handed_off",
  },
  {
    id: "recovery",
    req: "SNH-WD-05 · Failure detection & recovery",
    title: "Approve under a gateway fault",
    body: "Inject lost responses from Sandbox controls, then approve: charges commit but replies are lost, and AXIOM reads the gateway ledger instead of charging twice.",
    target: "sandbox-controls",
    route: (f) => `/approvals?id=${f.run?.approvalId ?? ""}&f=all`,
    path: "/approvals",
    action: "Open Sandbox controls, choose Lost responses ×3, then Approve",
    gate: "approved_and_finished",
    needs: "finance_role",
  },
  {
    id: "results",
    req: "SNH-WD-05 · State verification",
    title: "Results, traced to records",
    body: "Each figure comes from the runs' recorded outputs and was checked by an independent query. Open any figure to see the payments behind it, then and now.",
    target: "lifecycle",
    route: (f) => `/executions/${runOf(f)}`,
    path: "/executions/",
    needs: "approved_and_finished",
  },
  {
    id: "passport",
    req: "SNH-WD-05 · Auditable action trail",
    title: "Intent Passport and audit",
    body: "The passport ties the objective to every step, approval and verification result, and is signed so it can be checked offline. Every write also has an audit event with before and after state.",
    target: "passport",
    route: (f) => `/executions/${runOf(f)}#passport`,
    path: "/executions/",
    needs: "approved_and_finished",
  },
  {
    id: "navigation",
    req: "SNH-WD-05 · Intent-based navigation",
    title: "Same objective, different starting points",
    body: `From Home, "${TOUR_NAV_OBJECTIVE}" opens Orders with both filters; from a partly filtered view it applies only what is missing. From the exact view, shown here, the shortest workflow is no action at all.`,
    target: "zero-action",
    route: () => `/workspace?${new URLSearchParams({ q: TOUR_NAV_OBJECTIVE, from: TOUR_NAV_VIEW })}`,
    path: "/workspace",
  },
  {
    id: "evaluation",
    req: "SNH-WD-05 · Evaluation",
    title: "Measured, not claimed",
    body: "The Evaluation Lab shows results produced by the benchmark runner, and which problem-statement requirements were verified in the last recorded run.",
    target: "coverage",
    route: () => "/evaluation#coverage",
    path: "/evaluation",
  },
];

export function gateMet(g: TourGate | undefined, f: TourFacts | null): boolean {
  if (!g) return true;
  if (!f) return false;
  const r = f.run;
  switch (g) {
    case "run_handed_off":
      return !!r && !!r.approvalId && ["awaiting_approval", "succeeded"].includes(r.status);
    case "finance_role":
      return gateMet("run_handed_off", f) && (f.role === "finance_manager" || r?.decision === "approved");
    case "approved_and_finished":
      return !!r && r.decision === "approved" && !!r.childStatus && !["running", "planned"].includes(r.childStatus);
  }
}
