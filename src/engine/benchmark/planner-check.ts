import { CAPABILITIES } from "../registry";
import { authorize } from "../policy";
import type { Actor, CapabilityMeta, Fact, Goal, PlanResult } from "../types";

/**
 * Independent verification of the planner (shares no search code with it).
 *  - Validity: replay the plan; every step must be permitted and have its preconditions met, and a plan
 *    marked complete must satisfy every goal requirement.
 *  - Optimality: brute-force every subset of permitted capabilities; the cheapest subset that can be ordered
 *    to reach the goal is the true optimum. The planner's cost must equal it (or both must find none).
 */
export type PlanCheck = { valid: boolean; optimal: boolean; plannerCost: number | null; bruteCost: number | null; problems: string[]; subsets: number };

const satisfied = (goal: Goal, facts: Set<Fact>) => goal.requirements.every((r) => r.anyOf.some((f) => facts.has(f)));

export function checkPlan(p: PlanResult, goal: Goal, actor: Actor, initial: Fact[], pool: CapabilityMeta[] = CAPABILITIES): PlanCheck {
  const problems: string[] = [];
  const facts = new Set<Fact>(initial);
  const byId = new Map(pool.map((c) => [c.id, c]));
  for (const s of p.steps) {
    const c = byId.get(s.capability);
    if (!c) {
      problems.push(`unregistered step ${s.capability}`);
      continue;
    }
    if (!authorize(actor, c, "plan").allowed) problems.push(`step ${c.id} not permitted for ${actor.role}`);
    const missing = c.requires.filter((f) => !facts.has(f));
    if (missing.length) problems.push(`step ${c.id} runs before ${missing.join(", ")}`);
    c.produces.forEach((f) => facts.add(f));
  }
  if (p.ok && !satisfied(goal, facts)) problems.push("plan marked complete but goal not satisfied");

  // Brute force over permitted capabilities.
  const permitted = pool.filter((c) => authorize(actor, c, "plan").allowed);
  let best: number | null = null;
  const total = 1 << permitted.length;
  for (let m = 0; m < total; m++) {
    const chosen = permitted.filter((_, i) => m & (1 << i));
    const cost = chosen.reduce((a, c) => a + c.cost, 0);
    if (best !== null && cost >= best) continue;
    const have = new Set<Fact>(initial);
    const left = [...chosen];
    let progress = true;
    while (left.length && progress) {
      progress = false;
      for (let i = left.length - 1; i >= 0; i--) {
        if (left[i].requires.every((f) => have.has(f))) {
          left[i].produces.forEach((f) => have.add(f));
          left.splice(i, 1);
          progress = true;
        }
      }
    }
    if (!left.length && satisfied(goal, have)) best = cost;
  }

  const plannerCost = p.ok ? p.cost : null;
  const optimal = plannerCost === best;
  if (!optimal) problems.push(`planner cost ${plannerCost ?? "none"} vs brute-force optimum ${best ?? "none"}`);
  return { valid: problems.filter((x) => !x.startsWith("planner cost")).length === 0, optimal, plannerCost, bruteCost: best, problems, subsets: total };
}
