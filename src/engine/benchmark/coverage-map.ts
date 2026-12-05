/**
 * SNH-WD-05 requirements → the automated tests that check them. `scripts/record-coverage.ts` runs the suites,
 * matches results to this map and writes `coverage.json`; the Evaluation Lab shows that file. A requirement is shown
 * as verified only when every matched test passed in that recorded run and at least one test matched.
 */

export type CoverageTest = { runner: "vitest" | "playwright"; file: string; /** Substring of the test's full name; omit for the whole file. */ name?: string };
export type CoverageRequirement = {
  id: string;
  requirement: string;
  /** Plain description of what the tests establish. */
  proves: string;
  tests: CoverageTest[];
  evidence: { label: string; href: string };
};

export const COVERAGE_MAP: CoverageRequirement[] = [
  {
    id: "R1",
    requirement: "Understand user intent",
    proves: "Paraphrases compile to typed goals; ambiguous or unsupported objectives ask or refuse instead of guessing.",
    tests: [
      { runner: "vitest", file: "src/engine/compiler.test.ts" },
      { runner: "vitest", file: "src/engine/edge-cases.test.ts" },
    ],
    evidence: { label: "Workspace · How AXIOM read it", href: "/workspace" },
  },
  {
    id: "R1a",
    requirement: "Official examples with context",
    proves: "“These three products”, “this payment” and “this report… last month” resolve from the page the user is on.",
    tests: [{ runner: "playwright", file: "e2e/official.spec.ts", name: "“" }],
    evidence: { label: "Products · select three · Ctrl K", href: "/products" },
  },
  {
    id: "R2",
    requirement: "Convert intent into executable actions",
    proves: "Only registered, typed capabilities are planned and executed end to end.",
    tests: [{ runner: "vitest", file: "src/engine/flows.test.ts" }],
    evidence: { label: "Intent Studio", href: "/studio" },
  },
  {
    id: "R3",
    requirement: "Validate permissions",
    proves: "Checked at plan, approval and before every write; forged steps, client-sent roles and revoked permissions are blocked.",
    tests: [
      { runner: "vitest", file: "src/engine/security.test.ts" },
      { runner: "vitest", file: "src/server/services/passport-contract.test.ts", name: "permissions are re-checked" },
    ],
    evidence: { label: "Approvals", href: "/approvals" },
  },
  {
    id: "R4",
    requirement: "Construct the shortest valid workflow",
    proves: "Planner cost equals an independent brute-force solver for every goal, role and starting state modelled.",
    tests: [
      { runner: "vitest", file: "src/engine/planner-reference.test.ts" },
      { runner: "vitest", file: "src/engine/planner.test.ts" },
    ],
    evidence: { label: "Workspace · plan, cost and rejected options", href: "/workspace" },
  },
  {
    id: "R4a",
    requirement: "Shortest path from where the user is",
    proves: "The same objective from three starting views gives a full open, a partial refine, or zero actions.",
    tests: [
      { runner: "vitest", file: "src/engine/nav-context.test.ts" },
      { runner: "playwright", file: "e2e/official.spec.ts", name: "same objective from different starting views" },
    ],
    evidence: { label: "Orders · Ctrl K · “Show delivered orders from Pune”", href: "/orders" },
  },
  {
    id: "R5",
    requirement: "Execute permitted actions",
    proves: "Approved retries charge each payment exactly once and update orders; the demo scenario's outcomes match the gateway rules.",
    tests: [
      { runner: "vitest", file: "src/engine/flows.test.ts", name: "approved retries" },
      { runner: "vitest", file: "src/server/seed/scenario.test.ts" },
    ],
    evidence: { label: "Executions", href: "/executions" },
  },
  {
    id: "R6",
    requirement: "Detect failures",
    proves: "Lost responses, outages, stale previews and a wrong postcondition are each detected.",
    tests: [
      { runner: "vitest", file: "src/engine/flows.test.ts", name: "failure handling" },
      { runner: "vitest", file: "src/engine/benchmark/challenges.test.ts" },
    ],
    evidence: { label: "Approval · Sandbox controls", href: "/approvals" },
  },
  {
    id: "R7",
    requirement: "Recover, or request clarification",
    proves: "Ledger reconciliation without double charges, exactly-once resume, and clarification for unclear objectives.",
    tests: [
      { runner: "vitest", file: "src/engine/flows.test.ts", name: "recovers from a lost gateway response" },
      { runner: "vitest", file: "src/engine/recovery-and-drafts.test.ts" },
      { runner: "vitest", file: "src/engine/edge-cases.test.ts" },
    ],
    evidence: { label: "Tasks", href: "/tasks" },
  },
  {
    id: "R8",
    requirement: "Auditable action trail",
    proves: "Signed Intent Passport verifies offline; tampered receipts are rejected; audit export needs permission.",
    tests: [
      { runner: "vitest", file: "src/server/services/passport-contract.test.ts" },
      { runner: "vitest", file: "src/engine/security.test.ts", name: "audit CSV" },
    ],
    evidence: { label: "Activity log", href: "/audit" },
  },
  {
    id: "R9",
    requirement: "Verify application state",
    proves: "Independent checks against the database; report totals reconcile; opened views are read back from the URL and rows.",
    tests: [
      { runner: "vitest", file: "src/server/services/report-totals.test.ts" },
      { runner: "vitest", file: "src/server/services/lifecycle.test.ts" },
      { runner: "playwright", file: "e2e/official.spec.ts" },
    ],
    evidence: { label: "Executions · evidence", href: "/executions" },
  },
  {
    id: "R10",
    requirement: "Guided demo runs end to end",
    proves: "The tour walks every step on real state, with the visitor's own approval, and the summary matches the expected scenario.",
    tests: [{ runner: "playwright", file: "e2e/tour.spec.ts" }],
    evidence: { label: "Help · Start guided demo", href: "/home" },
  },
  {
    id: "R11",
    requirement: "Visitors are isolated",
    proves: "One visitor's reset or demo never touches another visitor's data.",
    tests: [{ runner: "playwright", file: "e2e/sandbox.spec.ts" }],
    evidence: { label: "Settings · Sandbox", href: "/settings?tab=sandbox" },
  },
];
