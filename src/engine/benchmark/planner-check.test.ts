import { describe, expect, it } from "vitest";
import { compile } from "../compiler";
import { goalFor, initialFacts } from "../goals";
import { plan } from "../planner";
import { checkPlan } from "./planner-check";
import { INTENT_CASES } from "./intent-cases";
import type { Actor } from "../types";

const roles: Actor[] = [
  { id: "a", role: "analyst", name: "A" },
  { id: "o", role: "ops_manager", name: "O" },
  { id: "f", role: "finance_manager", name: "F" },
];

describe("planner vs independent brute force", () => {
  it("is valid and optimal for every compiled benchmark objective and every role", () => {
    const failures: string[] = [];
    let checked = 0;
    for (const c of INTENT_CASES) {
      const ctx = { route: "/workspace", selection: c.selection ?? [], filters: {} };
      const r = compile(c.text, ctx, new Date("2026-12-09T10:00:00Z"));
      if (r.status !== "compiled") continue;
      for (const a of roles) {
        const goal = goalFor(r.intent);
        const init = initialFacts(r.intent, ctx);
        const res = checkPlan(plan(goal, a, init), goal, a, init);
        checked++;
        if (!res.valid || !res.optimal) failures.push(`${c.id}/${a.role}: ${res.problems.join("; ")}`);
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect(failures).toEqual([]);
  });

  it("detects an invalid ordering and a non-optimal plan", () => {
    const r = compile("Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest", { route: "/", selection: [], filters: {} });
    if (r.status !== "compiled") throw new Error();
    const goal = goalFor(r.intent);
    const good = plan(goal, roles[2]);
    const swapped = { ...good, steps: [...good.steps].reverse() };
    expect(checkPlan(swapped, goal, roles[2], []).valid).toBe(false);
    const padded = { ...good, cost: good.cost + 3 };
    expect(checkPlan(padded, goal, roles[2], []).optimal).toBe(false);
  });
});
