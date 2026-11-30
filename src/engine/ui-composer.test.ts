import { describe, expect, it } from "vitest";
import { compile } from "./compiler";
import { goalFor, initialFacts } from "./goals";
import { plan } from "./planner";
import { composeWorkspace, COMPONENT_IDS, type RunLike } from "./ui-composer";
import type { Actor } from "./types";

const finance: Actor = { id: "usr_finance", role: "finance_manager", name: "F" };
const ctx = { route: "/workspace", selection: [], filters: {} };

function setup(text: string, actor = finance) {
  const r = compile(text, ctx, new Date("2026-12-09T10:00:00Z"));
  if (r.status !== "compiled") throw new Error(r.status);
  const p = plan(goalFor(r.intent), actor, initialFacts(r.intent, ctx));
  return { intent: r.intent, plan: p };
}

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
const step = (capability: string, status: string, output: unknown = {}) => ({ capability, status, output });

describe("ui composer", () => {
  it("leads with the plan before anything runs", () => {
    const { intent, plan: p } = setup(FLAGSHIP);
    const s = composeWorkspace(intent, p, null);
    expect(s.phase).toBe("planned");
    expect(s.layout).toBe("plan_first");
    expect(s.components.map((c) => c.id)).toEqual(["plan"]);
    expect(s.title).toBe("Payment resolution");
  });

  it("pins the approval panel to the top while a run is paused", () => {
    const { intent, plan: p } = setup(FLAGSHIP);
    const run: RunLike = {
      id: "run_x",
      status: "awaiting_approval",
      steps: [
        step("payments.find_failed", "succeeded", { total: 27, amount: 2_388_728 }),
        step("payments.diagnose", "succeeded"),
        step("payments.check_eligibility", "succeeded", { eligible: new Array(20), ineligible: new Array(7) }),
        step("approvals.request_retry", "pending", { approvalId: "apr", preview: { items: [] } }),
      ],
    };
    const s = composeWorkspace(intent, p, run);
    expect(s.components[0].id).toBe("approval_panel");
    expect(s.components.at(-1)!.id).toBe("plan");
    // The eligibility split already lists every payment, so the plain table is suppressed.
    expect(s.components.map((c) => c.id)).not.toContain("payment_table");
    expect(s.metrics.find((m) => m.label === "Eligible to retry")?.value).toBe("20");
    expect(s.actions.some((a) => a.href === "/approvals")).toBe(true);
  });

  it("puts outcomes and verification first once a run completes", () => {
    const { intent, plan: p } = setup(FLAGSHIP);
    const run: RunLike = {
      id: "run_y",
      status: "succeeded",
      steps: [
        step("payments.find_failed", "succeeded", { total: 27, amount: 1 }),
        step("payments.diagnose", "succeeded"),
        step("payments.check_eligibility", "succeeded", { eligible: [], ineligible: [] }),
        step("payments.retry", "succeeded", { counts: { succeeded: 14, declined: 6 }, recoveredAmount: 961_453 }),
        step("payments.reconcile", "succeeded", { matched: 20, checked: 20 }),
      ],
    };
    const ids = composeWorkspace(intent, p, run).components.map((c) => c.id);
    expect(ids.slice(0, 3)).toEqual(["retry_outcome", "reconcile_report", "failure_breakdown"]);
    expect(composeWorkspace(intent, p, run).metrics.find((m) => m.label === "Ledger match")).toMatchObject({ value: "20/20", tone: "success" });
  });

  it("produces a different workspace for each domain", () => {
    const domains = ["Compare our top 3 best-selling headphones by revenue and rating", "Prepare last month's sales report", "show stock shortages", FLAGSHIP].map(
      (t) => composeWorkspace(setup(t).intent, setup(t).plan, null).domain,
    );
    expect(new Set(domains).size).toBe(4);
  });

  it("only ever references registered components", () => {
    const { intent, plan: p } = setup("Prepare last month's sales report and export it");
    const run: RunLike = { id: "r", status: "succeeded", steps: [step("reports.aggregate", "succeeded", { revenue: 1, orders: 1, aov: 1, refunds: 0 }), step("reports.export", "succeeded", { viewUrl: "/reports/x", csvUrl: "/api/x" })] };
    const s = composeWorkspace(intent, p, run);
    for (const c of s.components) expect(COMPONENT_IDS).toContain(c.id);
    expect(s.actions.map((a) => a.label)).toContain("Download CSV");
  });

  it("surfaces a stopped run with a banner first", () => {
    const { intent, plan: p } = setup(FLAGSHIP);
    const s = composeWorkspace(intent, p, { id: "r", status: "stale", steps: [] });
    expect(s.phase).toBe("stopped");
    expect(s.components[0].id).toBe("banner_stale");
  });
});
