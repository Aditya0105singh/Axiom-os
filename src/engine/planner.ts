import { CAPABILITIES } from "./registry";
import { authorize } from "./policy";
import { FACTS, type Actor, type CapabilityMeta, type Fact, type Goal, type PlanAlternative, type PlanResult, type PlanStep, type PrunedAction } from "./types";

const BIT = new Map<Fact, number>(FACTS.map((f, i) => [f, 1 << i]));
const mask = (facts: readonly Fact[]) => facts.reduce((m, f) => m | BIT.get(f)!, 0);
const factsOf = (m: number) => FACTS.filter((f) => (m & BIT.get(f)!) !== 0);

type Node = { state: number; cost: number; path: CapabilityMeta[] };

/** State-expansion budget per search. The modelled state space is far smaller (see the reference-solver test). */
export const MAX_EXPANSIONS = 5000;
const MAX_ALTERNATIVES = 3;

/** Facts that could matter for this goal: goal facts plus, transitively, the preconditions of their producers. */
function relevantFacts(goal: Goal, pool: CapabilityMeta[]): Set<Fact> {
  const rel = new Set<Fact>(goal.requirements.flatMap((r) => r.anyOf));
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of pool) {
      if (c.produces.some((f) => rel.has(f))) {
        for (const r of c.requires) {
          if (!rel.has(r)) {
            rel.add(r);
            grew = true;
          }
        }
      }
    }
  }
  return rel;
}

function satisfied(goal: Goal, state: number) {
  return goal.requirements.every((r) => r.anyOf.some((f) => state & BIT.get(f)!));
}

/** Smallest-cost-first priority queue (binary heap). */
class Heap {
  private a: Node[] = [];
  get size() {
    return this.a.length;
  }
  push(n: Node) {
    const a = this.a;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].cost <= a[i].cost) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): Node | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].cost < a[m].cost) m = l;
        if (r < a.length && a[r].cost < a[m].cost) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** Uniform-cost search over abstract fact states. Returns goal-reaching paths in cost order. */
function search(goal: Goal, start: number, actions: CapabilityMeta[], limit: number, budget = MAX_EXPANSIONS) {
  const heap = new Heap();
  heap.push({ state: start, cost: 0, path: [] });
  const best = new Map<number, number>();
  const found: Node[] = [];
  let expanded = 0;
  while (heap.size && expanded < budget) {
    const n = heap.pop()!;
    if ((best.get(n.state) ?? Infinity) < n.cost) continue;
    if (satisfied(goal, n.state)) {
      found.push(n);
      if (found.length >= limit) break;
      continue; // a satisfied state needs no further steps
    }
    expanded++;
    for (const a of actions) {
      const req = mask(a.requires);
      const prod = mask(a.produces);
      if ((n.state & req) !== req) continue; // precondition unmet
      if ((n.state & prod) === prod) continue; // adds nothing
      const next = n.state | prod;
      const cost = n.cost + a.cost;
      if (cost < (best.get(next) ?? Infinity)) {
        best.set(next, cost);
        heap.push({ state: next, cost, path: [...n.path, a] });
      }
    }
  }
  // Stopped with work left and nothing found: the budget ran out, which proves nothing about reachability.
  return { found, expanded, exhausted: expanded >= budget && heap.size > 0 && found.length === 0 };
}

/**
 * Orders a chosen path for execution: any valid topological order works, so prefer running everything
 * that doesn't wait on a human decision first. A run then pauses for approval only once, at the end.
 */
function schedule(path: CapabilityMeta[], start: number): CapabilityMeta[] {
  const gated = new Set<Fact>();
  for (const c of path) if (c.approval) c.produces.forEach((f) => gated.add(f));
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of path) {
      if (!c.requires.some((f) => gated.has(f))) continue;
      for (const f of c.produces) {
        if (!gated.has(f)) {
          gated.add(f);
          changed = true;
        }
      }
    }
  }
  const waits = (c: CapabilityMeta) => (c.approval || c.requires.some((f) => gated.has(f)) ? 1 : 0);
  const out: CapabilityMeta[] = [];
  const rest = [...path];
  let state = start;
  while (rest.length) {
    const ready = rest.filter((c) => (state & mask(c.requires)) === mask(c.requires));
    const pick = (ready.length ? ready : rest).reduce((a, b) => (waits(b) < waits(a) ? b : a));
    out.push(pick);
    rest.splice(rest.indexOf(pick), 1);
    state |= mask(pick.produces);
  }
  return out;
}

const toStep = (c: CapabilityMeta): PlanStep => ({
  capability: c.id,
  title: c.title,
  kind: c.kind,
  cost: c.cost,
  approval: c.approval,
  permission: c.permission,
  produces: c.produces,
});

/**
 * Plans the cheapest valid workflow for `goal` given the actor's permissions and the facts that already hold.
 * Optimality is relative to the registered capabilities, the fact model and the declared costs.
 */
export function plan(
  goal: Goal,
  actor: Actor,
  initial: Fact[] = [],
  pool: CapabilityMeta[] = CAPABILITIES,
  opts: { unavailable?: { capability: string; reason: string }[]; maxExpansions?: number } = {},
): PlanResult {
  const pruned: PrunedAction[] = [];
  // Scenario constraints (IntentLens): capabilities that exist but can't be used under the hypothetical conditions.
  const fullPool = pool; // kept for explaining blockers, including scenario-unavailable capabilities
  const off = new Map((opts.unavailable ?? []).map((u) => [u.capability, u.reason]));
  if (off.size) {
    for (const c of pool) if (off.has(c.id)) pruned.push({ capability: c.id, title: c.title, reason: "Unavailable in scenario", detail: off.get(c.id) });
    pool = pool.filter((c) => !off.has(c.id));
  }
  const relevant = relevantFacts(goal, pool);
  const candidates: CapabilityMeta[] = [];
  for (const c of pool) {
    if (!c.produces.some((f) => relevant.has(f))) continue; // irrelevant: not shown, keeps the list meaningful
    const d = authorize(actor, c, "plan");
    if (!d.allowed) {
      pruned.push({ capability: c.id, title: c.title, reason: "Not permitted", detail: d.reason });
      continue;
    }
    candidates.push(c);
  }

  const start = mask(initial);
  const budget = opts.maxExpansions ?? MAX_EXPANSIONS;
  const { found, expanded, exhausted } = search(goal, start, candidates, MAX_ALTERNATIVES + 1, budget);

  if (found.length) {
    const [best, ...rest] = found;
    const seen = new Set([best.path.map((p) => p.id).join(">")]);
    const alternatives: PlanAlternative[] = [];
    for (const alt of rest) {
      const key = alt.path.map((p) => p.id).join(">");
      if (seen.has(key)) continue;
      seen.add(key);
      const extra = alt.path.filter((p) => !best.path.includes(p)).map((p) => p.title);
      alternatives.push({
        steps: alt.path.map((p) => p.id),
        cost: alt.cost,
        reason: `Costs ${alt.cost - best.cost} more${extra.length ? ` (uses ${extra.join(", ")})` : ""}`,
      });
    }
    for (const c of candidates) {
      if (!best.path.includes(c) && !alternatives.some((a) => a.steps.includes(c.id))) {
        const already = c.produces.every((f) => start & BIT.get(f)!);
        pruned.push({
          capability: c.id,
          title: c.title,
          reason: already ? "Already satisfied by context" : "Not needed on the cheapest path",
        });
      }
    }
    return {
      ok: true,
      steps: schedule(best.path, start).map(toStep),
      cost: best.cost,
      expanded,
      initialFacts: factsOf(start),
      finalFacts: factsOf(best.state),
      alternatives,
      pruned,
      unmet: [],
    };
  }

  // No complete plan: work out which requirements are unreachable and plan for the rest.
  let reach = start;
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of candidates) {
      const req = mask(c.requires);
      if ((reach & req) === req && (reach | mask(c.produces)) !== reach) {
        reach |= mask(c.produces);
        grew = true;
      }
    }
  }
  const unmet: { label: string; reason: string }[] = [];
  const reachable = goal.requirements.filter((r) => {
    if (r.anyOf.some((f) => reach & BIT.get(f)!)) return true;
    // Walk the whole dependency chain: a requirement can be blocked by a step several hops upstream.
    const chain = relevantFacts({ requirements: [r] }, fullPool);
    const blockers = pruned.filter((p) => fullPool.find((c) => c.id === p.capability)?.produces.some((f) => chain.has(f)));
    unmet.push({
      label: r.label,
      reason: blockers.length ? blockers.map((b) => `${b.title}: ${b.detail ?? b.reason}`).join("; ") : "No registered capability can achieve this",
    });
    return false;
  });
  if (exhausted && unmet.length === 0) {
    // Every requirement is reachable by fixpoint, yet the search ran out of budget first.
    unmet.push({ label: "Complete workflow", reason: `Search stopped at its budget of ${budget.toLocaleString("en-IN")} states before finding a plan; the objective is not proven unreachable` });
  }
  const partial = reachable.length && !exhausted ? search({ requirements: reachable }, start, candidates, 1, budget) : { found: [], expanded: 0 };
  const p = partial.found[0];
  return {
    ok: false,
    steps: p ? schedule(p.path, start).map(toStep) : [],
    cost: p?.cost ?? 0,
    expanded: expanded + partial.expanded,
    initialFacts: factsOf(start),
    finalFacts: factsOf(p?.state ?? start),
    alternatives: [],
    pruned,
    unmet,
    ...(exhausted ? { budgetExhausted: true } : {}),
  };
}
