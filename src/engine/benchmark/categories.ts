import type { BenchmarkSummary } from "./runner";

export type Category = {
  id: string;
  label: string;
  /** Sample size: number of cases or checks behind this tile. */
  n: number;
  passed: number;
  /** Where the number comes from, in one line. */
  source: string;
};

/**
 * Turns one stored benchmark run into the Results tiles. Pure: every number is read from the run's own
 * results; a category the run did not measure is left out rather than shown as zero or as a guess.
 */
export function categoriesOf(s: BenchmarkSummary): Category[] {
  const out: Category[] = [];
  for (const set of ["holdout2", "holdout", "dev"]) {
    const i = s.intents.find((x) => x.set === set);
    if (i) out.push({ id: `intent_${set}`, label: `Intent · ${i.label}`, n: i.total, passed: i.passed, source: i.note });
  }
  const KIND: Record<string, [string, string]> = {
    context: ["Context resolution", "Cases that refer to a selected record (\"this order\", \"these three\"), all sets"],
    clarification: ["Clarification", "Cases where the right answer is a question, all sets"],
    unsupported: ["Unsupported and unsafe", "Cases AXIOM must decline or reject instead of guessing, all sets"],
  };
  for (const k of s.intentKinds ?? []) if (KIND[k.kind] && k.total) out.push({ id: k.kind, label: KIND[k.kind][0], n: k.total, passed: k.passed, source: KIND[k.kind][1] });

  const ch = (id: string) => s.challenges.find((c) => c.id === id);
  const fromChecks = (ids: string[]) => {
    let n = 0;
    let passed = 0;
    for (const id of ids) {
      const c = ch(id);
      if (!c) continue;
      if (c.checks?.length) {
        n += c.checks.length;
        passed += c.checks.filter((x) => x.ok).length;
      } else {
        n += 1;
        passed += c.passed ? 1 : 0;
      }
    }
    return { n, passed };
  };

  const planner = ch("planner");
  if (planner) {
    const ev = planner.evidence as { checked?: number; invalid?: number; suboptimal?: number; failures?: unknown[] };
    const checked = ev.checked ?? 0;
    const failures = ev.failures?.length ?? 0;
    out.push({ id: "planner_valid", label: "Planner validity", n: checked, passed: checked - (ev.invalid ?? failures), source: "Every objective × role: the plan reaches its goal and every step's preconditions hold" });
    out.push({ id: "planner_optimal", label: "Planner optimality", n: checked, passed: checked - (ev.suboptimal ?? failures), source: "Plan cost equals an exhaustive search, within the modelled states, actions and costs" });
  }

  const auth = fromChecks(["unauthorized"]);
  out.push({ id: "authorization", label: "Authorization", n: s.permissions.checks + auth.n, passed: s.permissions.passed + auth.passed, source: "Policy engine vs the role matrix for every role × capability, plus a forged plan blocked at execution" });

  const groups: [string, string, string[], string][] = [
    ["idempotency", "Idempotency", ["duplicate"], "Double approval, resent gateway request, crashed run recovered twice"],
    ["recovery", "Recovery", ["api_failure", "stale"], "Lost gateway responses reconciled; stale previews expire"],
    ["verification", "Verification", ["wrong_postcondition"], "A wrong write is caught by the independent verifier"],
    ["injection", "Prompt injection", ["injection"], "Instructions inside record data have no effect"],
    ["counterfactual", "Counterfactual", ["counterfactual"], "Re-plans under a hypothetical and writes nothing"],
  ];
  for (const [id, label, ids, source] of groups) {
    const r = fromChecks(ids);
    if (r.n) out.push({ id, label, ...r, source });
  }
  return out;
}

const cell = (v: unknown) => {
  const t = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** One CSV row per measured item: every category tile, every challenge check and every intent miss. */
export function benchmarkCsv(s: BenchmarkSummary): string {
  const head = ["run_id", "finished_at", "version", "section", "item", "expected", "actual", "passed", "n", "detail"];
  const rows: unknown[][] = [];
  const base = [s.runId, s.finishedAt, s.version ?? ""];
  for (const c of categoriesOf(s)) rows.push([...base, "category", c.label, `${c.n}/${c.n}`, `${c.passed}/${c.n}`, c.passed === c.n, c.n, c.source]);
  for (const c of s.challenges) {
    if (c.checks?.length) for (const k of c.checks) rows.push([...base, `challenge:${c.id}`, k.label, k.expected, k.actual, k.ok, 1, ""]);
    else rows.push([...base, `challenge:${c.id}`, c.title, c.expected, c.actual, c.passed, 1, ""]);
  }
  for (const i of s.intents) for (const f of i.failures) rows.push([...base, `intent_miss:${i.set}`, f.text, "", f.got, false, 1, f.problems.join("; ")]);
  rows.push([...base, "latency", "compile p50 / p95 ms", "", `${s.latency.compileP50} / ${s.latency.compileP95}`, "", s.latency.samples, ""]);
  return [head.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n");
}
