import { describe, expect, it } from "vitest";
import { plan } from "./planner";
import { goalFor, initialFacts } from "./goals";
import { compile } from "./compiler";
import { navigationChanges, navigationTarget } from "./nav-target";
import type { Actor } from "./types";
import type { AppContext } from "./intent";

const analyst: Actor = { id: "usr_analyst", role: "analyst", name: "A" };
const OBJECTIVE = "Show delivered orders from Pune";

function planFrom(route: string, filters: Record<string, string> = {}) {
  const context: AppContext = { route, selection: [], filters };
  const r = compile(OBJECTIVE, context, new Date("2026-12-09T10:00:00Z"));
  if (r.status !== "compiled") throw new Error(r.status);
  const target = navigationTarget(r.intent.scope);
  return { p: plan(goalFor(r.intent), analyst, initialFacts(r.intent, context)), target, changes: navigationChanges(target, context) };
}

describe("same objective, different starting views", () => {
  it("targets the orders page with status and city filters", () => {
    const { target } = planFrom("/home");
    expect(target.path).toBe("/orders");
    expect(target.params).toMatchObject({ status: "delivered", city: "Pune" });
  });

  it("from another page: opens the view with every filter", () => {
    const { p, changes } = planFrom("/home");
    expect(p.ok).toBe(true);
    expect(p.steps.map((s) => s.capability)).toEqual(["app.navigate"]);
    expect(p.cost).toBe(2);
    expect(changes).toMatchObject({ openedPage: true, set: ["Status", "City"] });
  });

  it("already on Orders: only applies the missing filters, and says the full open was costlier", () => {
    const { p, changes } = planFrom("/orders", { status: "delivered" });
    expect(p.steps.map((s) => s.capability)).toEqual(["app.refine_filters"]);
    expect(p.cost).toBe(1);
    expect(p.alternatives.some((a) => a.steps.includes("app.navigate")) || p.pruned.some((x) => x.capability === "app.navigate")).toBe(true);
    expect(changes).toEqual({ openedPage: false, set: ["City"], cleared: [] });
  });

  it("on Orders with unrelated filters: clears them as part of the refine step", () => {
    const { p, changes } = planFrom("/orders", { status: "delivered", city: "Pune", min: "50000" });
    expect(p.steps.map((s) => s.capability)).toEqual(["app.refine_filters"]);
    expect(changes).toEqual({ openedPage: false, set: [], cleared: ["min"] });
  });

  it("view already matches: zero actions, zero cost", () => {
    const { p, changes } = planFrom("/orders", { status: "delivered", city: "Pune" });
    expect(p.ok).toBe(true);
    expect(p.steps).toEqual([]);
    expect(p.cost).toBe(0);
    expect(p.initialFacts).toContain("app.view_resolved");
    expect(changes).toEqual({ openedPage: false, set: [], cleared: [] });
  });
});
