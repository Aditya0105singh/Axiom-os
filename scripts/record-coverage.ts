/**
 * Runs the test suites and records which SNH-WD-05 requirements they verified, for the Evaluation Lab.
 *
 *   npx tsx scripts/record-coverage.ts                 # Vitest + Playwright against the local dev server
 *   BASE_URL=https://… npx tsx scripts/record-coverage.ts
 *
 * Writes src/engine/benchmark/coverage.json with the date, commit, environment and per-requirement results.
 * A requirement counts as verified only if at least one mapped test ran and every mapped test passed.
 */
import { execSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { COVERAGE_MAP } from "../src/engine/benchmark/coverage-map";

const root = path.resolve(__dirname, "..");
const out = path.join(root, ".coverage-run");
mkdirSync(out, { recursive: true });
const vitestJson = path.join(out, "vitest.json");
const pwJson = path.join(out, "playwright.json");
// Relative paths for the child commands: the shell would split an absolute path that contains spaces.
const rel = (p: string) => path.relative(root, p).split(path.sep).join("/");

type Result = { runner: "vitest" | "playwright"; file: string; name: string; passed: boolean };
const results: Result[] = [];

console.log("Running Vitest…");
spawnSync("npx", ["vitest", "run", "--maxWorkers=1", "--reporter=json", "--outputFile=.coverage-run/vitest.json"], { cwd: root, stdio: "inherit", shell: true });
const v = JSON.parse(readFileSync(vitestJson, "utf8")) as { testResults: { name: string; assertionResults: { fullName: string; status: string }[] }[] };
for (const f of v.testResults) for (const a of f.assertionResults) results.push({ runner: "vitest", file: rel(f.name), name: a.fullName, passed: a.status === "passed" });

console.log("Running Playwright…");
const specs = [...new Set(COVERAGE_MAP.flatMap((r) => r.tests.filter((t) => t.runner === "playwright").map((t) => t.file)))];
spawnSync("npx", ["playwright", "test", ...specs, "--reporter=json"], {
  cwd: root,
  stdio: ["ignore", "ignore", "inherit"],
  shell: true,
  env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: pwJson },
});
type PwSuite = { title: string; file: string; specs?: { title: string; ok: boolean; tests: { results: { status: string }[] }[] }[]; suites?: PwSuite[] };
const pw = JSON.parse(readFileSync(pwJson, "utf8")) as { suites: PwSuite[] };
const walk = (s: PwSuite, trail: string[]) => {
  const t = s.title && !s.title.endsWith(".ts") ? [...trail, s.title] : trail;
  for (const sp of s.specs ?? []) {
    const ran = sp.tests.some((x) => x.results.length > 0 && x.results.every((r) => r.status !== "skipped"));
    if (ran) results.push({ runner: "playwright", file: `e2e/${s.file.replace(/^e2e[\\/]/, "")}`, name: [...t, sp.title].join(" "), passed: sp.ok });
  }
  for (const c of s.suites ?? []) walk(c, t);
};
for (const s of pw.suites) walk(s, []);

const requirements = COVERAGE_MAP.map((r) => {
  const matched = results.filter((x) => r.tests.some((t) => t.runner === x.runner && t.file === x.file && (!t.name || x.name.includes(t.name))));
  const failing = matched.filter((m) => !m.passed).map((m) => m.name);
  return { id: r.id, tests: matched.length, passed: matched.length - failing.length, verified: matched.length > 0 && failing.length === 0, failing };
});
const count = (runner: Result["runner"]) => ({ total: results.filter((r) => r.runner === runner).length, passed: results.filter((r) => r.runner === runner && r.passed).length });

let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD", { cwd: root }).toString().trim();
  if (execSync("git status --porcelain --untracked-files=no", { cwd: root }).toString().trim()) commit += " + local changes";
} catch {}

const record = {
  recordedAt: new Date().toISOString(),
  commit,
  environment: process.env.BASE_URL ?? "localhost",
  suites: { vitest: count("vitest"), playwright: count("playwright") },
  requirements,
};
writeFileSync(path.join(root, "src/engine/benchmark/coverage.json"), JSON.stringify(record, null, 2) + "\n");
console.log(`\n${requirements.filter((r) => r.verified).length} of ${requirements.length} requirements verified · vitest ${record.suites.vitest.passed}/${record.suites.vitest.total} · playwright ${record.suites.playwright.passed}/${record.suites.playwright.total}`);
for (const r of requirements.filter((x) => !x.verified)) console.log(`  not verified: ${r.id} (${r.tests ? r.failing.join("; ") : "no tests ran"})`);
