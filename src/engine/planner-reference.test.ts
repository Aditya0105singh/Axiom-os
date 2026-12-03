import { describe, expect, it } from "vitest";
import { plan } from "./planner";
import { CAPABILITIES } from "./registry";
import { authorize } from "./policy";
import { FACTS, type Actor, type CapabilityMeta, type Fact, type Goal } from "./types";

/**
 * An independent reference solver for "shortest valid workflow". It shares no code with the planner's search:
 * instead of uniform-cost search over states it tries every subset of the permitted, goal-relevant capabilities,
 * keeps the subsets that can run in some order from the start state (each step's preconditions met by the start
 * facts or earlier steps) and reach the goal, and takes the cheapest. Facts only accumulate, so a plan never
 * needs an action twice, and the cheapest valid subset is the optimum the planner must match.
 */
function reference(goal: Goal, actor: Actor, start: Fact[]) {
  const need = new Set<Fact>(goal.requirements.flatMap((r) => r.anyOf));
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of CAPABILITIES) {
      if (!c.produces.some((f) => need.has(f))) continue;
      for (const r of c.requires) {
        if (need.has(r)) continue;
        need.add(r);
        grew = true;
      }
    }
  }
  const pool = CAPABILITIES.filter((c) => c.produces.some((f) => need.has(f)) && authorize(actor, c, "plan").allowed);
  let best: { cost: number; set: CapabilityMeta[] } | null = null;
  for (let m = 0; m < 1 << pool.length; m++) {
    const set = pool.filter((_, i) => m & (1 << i));
    const facts = new Set<Fact>(start);
    const left = [...set];
    for (let moved = true; moved && left.length; ) {
      moved = false;
      for (let i = left.length - 1; i >= 0; i--) {
        if (left[i].requires.every((f) => facts.has(f))) {
          left[i].produces.forEach((f) => facts.add(f));
          left.splice(i, 1);
          moved = true;
        }
      }
    }
    if (left.length) continue; // some step could never run
    if (!goal.requirements.every((r) => r.anyOf.some((f) => facts.has(f)))) continue;
    const cost = set.reduce((s, c) => s + c.cost, 0);
    if (!best || cost < best.cost) best = { cost, set };
  }
  return best;
}

const req = (label: string, ...anyOf: Fact[]) => ({ label, anyOf });
const GOALS: Record<string, Goal> = {
  investigate: { requirements: [req("a", "payments.failed_identified"), req("b", "payments.failures_diagnosed")] },
  eligibility: { requirements: [req("a", "payments.failed_identified"), req("b", "payments.eligibility_checked")] },
  resolve: {
    requirements: [
      req("a", "payments.failed_identified"),
      req("b", "payments.failures_diagnosed"),
      req("c", "payments.eligibility_checked"),
      req("d", "payments.outcome_verified", "payments.retry_delegated"),
      req("e", "tasks.unresolved_escalated"),
    ],
  },
  retryOnly: { requirements: [req("a", "payments.outcome_verified", "payments.retry_delegated")] },
  compare: { requirements: [req("a", "comparison.ready")] },
  report: { requirements: [req("a", "report.aggregated")] },
  reportExport: { requirements: [req("a", "report.aggregated"), req("b", "report.exported")] },
  shortages: { requirements: [req("a", "inventory.shortages_computed")] },
  restock: { requirements: [req("a", "inventory.shortages_computed"), req("b", "restock.drafted")] },
  navigate: { requirements: [req("a", "app.view_resolved")] },
};
const ACTORS: Actor[] = [
  { id: "a", role: "analyst", name: "A" },
  { id: "o", role: "ops_manager", name: "O" },
  { id: "f", role: "finance_manager", name: "F" },
];

/** Starting states: empty, every single fact, and 40 seeded random combinations. */
function starts(): Fact[][] {
  const out: Fact[][] = [[], ...FACTS.map((f) => [f])];
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let i = 0; i < 40; i++) out.push(FACTS.filter(() => rnd() < 0.25));
  return out;
}

describe("planner vs. independent reference solver", () => {
  const S = starts();
  for (const [name, goal] of Object.entries(GOALS)) {
    it(`${name}: same optimal cost and reachability for every role and starting state`, () => {
      let compared = 0;
      for (const actor of ACTORS) {
        for (const start of S) {
          const p = plan(goal, actor, start);
          const r = reference(goal, actor, start);
          const where = `${name} · ${actor.role} · start [${start.join(", ")}]`;
          expect(p.ok, where).toBe(r !== null);
          if (r && p.ok) {
            expect(p.cost, where).toBe(r.cost);
            // The plan itself is valid: costs add up and each step's preconditions hold when it runs.
            expect(p.steps.reduce((s, x) => s + x.cost, 0), where).toBe(p.cost);
            const facts = new Set<Fact>(start);
            for (const s of p.steps) {
              const cap = CAPABILITIES.find((c) => c.id === s.capability)!;
              expect(cap.requires.every((f) => facts.has(f)), `${where} · ${s.capability}`).toBe(true);
              expect(authorize(actor, cap, "plan").allowed, `${where} · ${s.capability}`).toBe(true);
              cap.produces.forEach((f) => facts.add(f));
            }
          }
          compared++;
        }
      }
      expect(compared).toBe(ACTORS.length * S.length);
    });
  }
});

describe("search budget", () => {
  it("running out of budget is reported as such, not as an impossible objective", () => {
    const p = plan(GOALS.resolve, ACTORS[2], [], CAPABILITIES, { maxExpansions: 1 });
    expect(p.ok).toBe(false);
    if (p.ok) return;
    expect(p.budgetExhausted).toBe(true);
    expect(p.unmet.map((u) => u.reason).join(" ")).toMatch(/not proven unreachable/);
    expect(p.unmet.map((u) => u.reason).join(" ")).not.toMatch(/No registered capability/);
  });

  it("a genuinely blocked objective is not blamed on the budget", () => {
    const p = plan(GOALS.restock, ACTORS[0], []);
    expect(p.ok).toBe(false);
    if (p.ok) return;
    expect(p.budgetExhausted).toBeUndefined();
    expect(p.unmet.length).toBeGreaterThan(0);
  });

  it("the default budget is far above what any modelled goal needs", () => {
    for (const goal of Object.values(GOALS)) for (const a of ACTORS) expect(plan(goal, a, []).expanded).toBeLessThan(500);
  });
});
