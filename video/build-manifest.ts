/**
 * Demo Evidence Manifest: every number the video, captions and deck use, with where it came from.
 *
 *   npx tsx video/build-manifest.ts            # reads the live deployment (BASE_URL to override)
 *   BENCH=1 npx tsx video/build-manifest.ts    # first re-runs the full benchmark there, so results match this build
 *
 * Sources: the Golden Demo Scenario's rules (src/server/seed/expected.ts), the deployed planner (read from the
 * workspace a fresh visitor sees), the deployed Evaluation Lab's latest benchmark export, the measured
 * interaction study and the recorded coverage run. Values observed while recording are added by video/record.ts.
 */
import { chromium, type Page } from "@playwright/test";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expectedOutcomes } from "../src/server/seed/expected";
import { SCENARIO } from "../src/server/seed/scenario";
import { TOUR_OBJECTIVE } from "../src/lib/tour/scenario";
import measured from "../src/engine/benchmark/measured-interactions.json";
import coverage from "../src/engine/benchmark/coverage.json";

const BASE_URL = process.env.BASE_URL ?? "https://axiom-os-one.vercel.app";
export const MANIFEST = path.join(__dirname, "demo-evidence.json");

async function signIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await page.waitForURL("**/home");
}

async function readPlan(page: Page, objective: string) {
  await page.goto(`/workspace?q=${encodeURIComponent(objective)}`);
  await page.getByText("Why this plan").first().waitFor({ timeout: 60_000 });
  const t = await page.locator("main").innerText();
  const num = (label: string) => Number(new RegExp(`${label}\\s+(\\d+)`).exec(t)?.[1]);
  return {
    steps: num("Steps"),
    cost: num("Plan cost"),
    statesExplored: num("States explored"),
    ruledOut: num("Ruled out"),
    ruledOutReasons: [...t.matchAll(/Your role can't run ([^\n]+)|([^\n]+ · Not needed on the cheapest path)/g)].map((m) => (m[1] ?? m[2]).trim()),
  };
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "msedge" });
  const ctx = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1536, height: 864 } });
  const page = await ctx.newPage();
  await signIn(page, /Aarav Mehta/);

  if (process.env.BENCH) {
    console.log("Running the full benchmark on", BASE_URL, "…");
    await page.goto("/evaluation");
    await page.getByRole("button", { name: "Run full benchmark" }).click();
    await page.getByRole("button", { name: /Running/ }).waitFor();
    await page.getByRole("button", { name: "Run full benchmark" }).waitFor({ timeout: 330_000 });
  }
  const bench = await (await page.request.get("/api/evaluation/results?format=json")).json();
  const analystPlan = await readPlan(page, TOUR_OBJECTIVE);
  await browser.close();

  const e = expectedOutcomes(new Date());
  const cat = (id: string) => {
    const c = bench.categories.find((c: { id: string }) => c.id === id);
    if (!c) throw new Error(`benchmark category ${id} missing`);
    return { ...c, total: c.total ?? c.n };
  };
  const set = (id: string) => bench.intents.find((c: { set: string }) => c.set === id);
  const orders = measured.tasks.find((t) => t.id === "orders")!;
  let commit = "unknown";
  try {
    commit = execSync("git rev-parse --short HEAD", { cwd: path.resolve(__dirname, "..") }).toString().trim();
  } catch {}

  const manifest = {
    generatedAt: new Date().toISOString(),
    deployment: BASE_URL,
    repoCommit: commit,
    dataset: {
      version: SCENARIO.version,
      seed: SCENARIO.seed,
      referenceClock: "relative to each visitor's sandbox seed time (see /data)",
      totals: e.totals,
      source: "src/server/seed/expected.ts — derived from the seeded data and the written gateway rules, not from the app",
    },
    payments: {
      failed: e.failed,
      amountAtRisk: e.failedAmount,
      eligible: e.eligible,
      eligibleAmount: e.eligibleAmount,
      excludedForReview: e.review,
      excludedAmount: e.reviewAmount,
      recovered: e.recovered,
      recoveredAmount: e.recoveredAmount,
      declinedOnRetry: e.declinedOnRetry,
      remainingFailures: e.failed - e.recovered,
      reviewTasks: e.reviewTasks,
      byCause: e.byCode,
      lostResponsesInjected: 3,
      duplicateCharges: 0,
      duplicateChargesSource: "idempotency invariant; the recording asserts the run page shows \"0 duplicates in the gateway ledger\"",
      source: "expected outcomes; the recording asserts the app shows the same values",
    },
    planner: { objective: TOUR_OBJECTIVE, role: "Operations Analyst", ...analystPlan, source: `read from ${BASE_URL}/workspace as a fresh visitor` },
    navigation: {
      task: orders.task,
      manualActions: orders.manual!.actions,
      axiomActions: orders.axiom.actions,
      reductionPct: Math.round((1 - orders.axiom.actions / orders.manual!.actions) * 1000) / 10,
      measuredAt: measured.measuredAt,
      measuredOn: measured.baseURL,
      method: measured.method,
      source: "src/engine/benchmark/measured-interactions.json (e2e/interactions.spec.ts, RUN_MEASURE=1); the recording shows the same two actions",
    },
    benchmark: {
      runId: bench.runId,
      build: bench.version,
      finishedAt: bench.finishedAt,
      environment: bench.environment,
      unseenIntent: { passed: set("holdout2").passed, total: set("holdout2").total },
      devSet: { passed: set("dev").passed, total: set("dev").total },
      clarification: { passed: cat("clarification").passed, total: cat("clarification").total },
      unsupported: { passed: cat("unsupported").passed, total: cat("unsupported").total },
      plannerValidity: { passed: cat("planner_valid").passed, total: cat("planner_valid").total },
      plannerOptimality: { passed: cat("planner_optimal").passed, total: cat("planner_optimal").total },
      authorization: { passed: cat("authorization").passed, total: cat("authorization").total, note: "role matrix plus forged-plan checks; the Evaluation Lab tile the video shows" },
      permissions: bench.permissions,
      challenges: { passed: bench.challenges.filter((c: { passed: boolean }) => c.passed).length, total: bench.challenges.length, list: bench.challenges.map((c: { title: string; passed: boolean }) => ({ title: c.title, passed: c.passed })) },
      latencyMs: bench.latency,
      source: `${BASE_URL}/api/evaluation/results?format=json`,
    },
    coverage: {
      recordedAt: coverage.recordedAt,
      commit: coverage.commit,
      environment: coverage.environment,
      verified: coverage.requirements.filter((r) => r.verified).length,
      total: coverage.requirements.length,
      suites: coverage.suites,
      source: "src/engine/benchmark/coverage.json (scripts/record-coverage.ts)",
    },
    observedDuringRecording: {} as Record<string, unknown>,
  };
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Wrote ${path.relative(process.cwd(), MANIFEST)}`);
  console.log(JSON.stringify({ planner: manifest.planner, benchmark: { unseen: manifest.benchmark.unseenIntent, permissions: manifest.benchmark.permissions, challenges: manifest.benchmark.challenges.passed + "/" + manifest.benchmark.challenges.total, build: manifest.benchmark.build } }, null, 1));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
