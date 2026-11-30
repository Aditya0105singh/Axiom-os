import { describe, expect, it } from "vitest";
import { plan } from "./planner";
import { goalFor, initialFacts } from "./goals";
import { compile } from "./compiler";
import { authorize } from "./policy";
import { getCapability, CAPABILITIES } from "./registry";
import type { Actor } from "./types";
import type { AppContext } from "./intent";

const ctx: AppContext = { route: "/", selection: [], filters: {} };
const analyst: Actor = { id: "usr_analyst", role: "analyst", name: "A" };
const ops: Actor = { id: "usr_ops", role: "ops_manager", name: "O" };
const finance: Actor = { id: "usr_finance", role: "finance_manager", name: "F" };

function planFor(text: string, actor: Actor, context = ctx) {
  const r = compile(text, context, new Date("2026-12-09T10:00:00Z"));
  if (r.status !== "compiled") throw new Error(r.status);
  return plan(goalFor(r.intent), actor, initialFacts(r.intent, context));
}
const ids = (p: ReturnType<typeof planFor>) => p.steps.map((s) => s.capability);

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";

describe("planner", () => {
  it("gives a Finance Manager the direct, approved retry path", () => {
    const p = planFor(FLAGSHIP, finance);
    expect(p.ok).toBe(true);
    expect(ids(p)).toEqual(
      expect.arrayContaining(["payments.find_failed", "payments.diagnose", "payments.check_eligibility", "approvals.request_retry", "payments.retry", "payments.reconcile", "tasks.create_review"]),
    );
    expect(ids(p)).not.toContain("approvals.delegate_retry");
    // Approval comes before the write; reconcile after it.
    expect(ids(p).indexOf("approvals.request_retry")).toBeLessThan(ids(p).indexOf("payments.retry"));
    expect(ids(p).indexOf("payments.retry")).toBeLessThan(ids(p).indexOf("payments.reconcile"));
    expect(p.alternatives.some((a) => a.steps.includes("approvals.delegate_retry"))).toBe(true);
    // Escalation doesn't wait on approval, so it is scheduled before the approval gate.
    expect(ids(p).indexOf("tasks.create_review")).toBeLessThan(ids(p).indexOf("approvals.request_retry"));
  });

  it("routes an Operations Manager through a Finance handoff instead", () => {
    const p = planFor(FLAGSHIP, ops);
    expect(p.ok).toBe(true);
    expect(ids(p)).toContain("approvals.delegate_retry");
    expect(ids(p)).not.toContain("payments.retry");
    expect(p.pruned.find((x) => x.capability === "payments.retry")?.reason).toBe("Not permitted");
  });

  it("never plans a step the actor isn't allowed to run", () => {
    for (const actor of [analyst, ops, finance]) {
      for (const s of planFor(FLAGSHIP, actor).steps) {
        expect(authorize(actor, getCapability(s.capability), "plan").allowed).toBe(true);
      }
    }
  });

  it("uses context to skip the search step", () => {
    const p = planFor("why did this payment fail", analyst, { route: "/payments", selection: [{ type: "payment", id: "pay_000001" }], filters: {} });
    expect(ids(p)).not.toContain("payments.find_failed");
    expect(ids(p)).toContain("payments.diagnose");
  });

  it("plans the minimal comparison and report workflows", () => {
    expect(ids(planFor("Compare our top 3 best-selling headphones by revenue and rating", analyst))).toEqual(["products.resolve", "products.compare"]);
    expect(ids(planFor("Prepare last month's sales report and export it", analyst))).toEqual(["reports.aggregate", "reports.export"]);
    expect(ids(planFor("investigate payment failures today", analyst))).toEqual(["payments.find_failed", "payments.diagnose"]);
  });

  it("reports unmet requirements honestly when nothing permitted can reach them", () => {
    const noTasks = CAPABILITIES.filter((c) => c.id !== "approvals.delegate_retry");
    const r = compile(FLAGSHIP, ctx, new Date("2026-12-09T10:00:00Z"));
    if (r.status !== "compiled") throw new Error();
    const p = plan(goalFor(r.intent), analyst, [], noTasks);
    expect(p.ok).toBe(false);
    expect(p.unmet[0].label).toMatch(/retried/);
    expect(p.unmet[0].reason).toMatch(/lacks payments.retry/);
    expect(p.steps.length).toBeGreaterThan(0); // still does the parts it can
  });

  it("returns the cheapest plan (cost equals the sum of step costs)", () => {
    const p = planFor(FLAGSHIP, finance);
    expect(p.cost).toBe(p.steps.reduce((a, s) => a + s.cost, 0));
    for (const alt of p.alternatives) expect(alt.cost).toBeGreaterThanOrEqual(p.cost);
  });
});

describe("policy", () => {
  it("matches the role matrix", () => {
    const retry = getCapability("payments.retry");
    expect(authorize(analyst, retry, "execute").allowed).toBe(false);
    expect(authorize(ops, retry, "execute").allowed).toBe(false);
    expect(authorize(finance, retry, "execute").allowed).toBe(true);
    expect(authorize(finance, retry, "approve").allowed).toBe(false); // writes aren't approvable steps
  });
});
