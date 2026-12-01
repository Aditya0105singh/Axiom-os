/** Usage: tsx scripts/bench-intents.ts [dev|holdout|all] [--verbose] */
import { compile } from "../src/engine/compiler";
import { INTENT_CASES } from "../src/engine/benchmark/intent-cases";
import { scoreIntent } from "../src/engine/benchmark/score-intents";

const set = process.argv[2] ?? "dev";
const verbose = process.argv.includes("--verbose");
const now = new Date();
const cases = INTENT_CASES.filter((c) => set === "all" || c.set === set);
const results = cases.map((c) => scoreIntent(c, compile(c.text, { route: "/workspace", selection: c.selection ?? [], filters: {} }, now)));
const passed = results.filter((r) => r.passed).length;
console.log(`${set}: ${passed}/${results.length} (${((passed / results.length) * 100).toFixed(1)}%)`);
for (const r of results) if (!r.passed || verbose) console.log(`${r.passed ? "  ✓" : "  ✗"} ${r.id} "${r.text}" → ${r.got}${r.problems.length ? " · " + r.problems.join("; ") : ""}`);
