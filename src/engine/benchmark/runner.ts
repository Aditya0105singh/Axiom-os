import "server-only";
import { count, desc, eq, and, sql } from "drizzle-orm";
import { db, dbReady, schema, sharedDb, withIsolatedDb } from "@/server/db";
import { BENCH_SIZE, resetAndSeed } from "@/server/seed/load";
import { ROLE_PERMISSIONS, ROLES, PERMISSIONS, can } from "@/server/auth/permissions";
import { CAPABILITIES } from "../registry";
import { authorize } from "../policy";
import { compile } from "../compiler";
import { goalFor, initialFacts } from "../goals";
import { plan } from "../planner";
import { INTENT_CASES } from "./intent-cases";
import { scoreIntent, type CaseResult } from "./score-intents";
import { CHALLENGE_IDS, runChallenge, type ChallengeResult } from "./challenges";
import { interactionStudy, type InteractionTask } from "./interactions";
import { retryEligibility } from "@/server/rules/payments";

export type IntentSetScore = { set: string; label: string; passed: number; total: number; failures: CaseResult[]; note: string };
export type BenchmarkSummary = {
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  environment: string;
  /** Short git SHA of the build that produced this run (null when unknown). */
  version?: string | null;
  intents: IntentSetScore[];
  /** All intent cases (every set) grouped by what they exercise. */
  intentKinds?: { kind: string; passed: number; total: number }[];
  latency: { compileP50: number; compileP95: number; planP50: number; planP95: number; samples: number };
  permissions: { checks: number; passed: number };
  challenges: ChallengeResult[];
  interactions: InteractionTask[];
};

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] * 100) / 100 : 0;
};

const SET_INFO: Record<string, { label: string; note: string }> = {
  dev: { label: "Dev set", note: "Phrasings the compiler was tuned against. Expect ~100%; included as a regression guard." },
  holdout: { label: "Holdout v1 (spent)", note: "Scored once at 85% before two safety fixes were made from it; now partly tuned, shown for transparency." },
  holdout2: { label: "Holdout v2", note: "Written before the final round of compiler changes; first scored at 95% (38/40). One miss (H2-040, a bare \"retry everything\" that should ask which payments) was fixed afterwards; every other case is untouched." },
};

/** Runs every suite. Database suites run in throwaway sandboxes; results are stored in the shared database. */
export async function runBenchmark(): Promise<BenchmarkSummary> {
  await dbReady();
  const runId = `bench_${Date.now().toString(36)}`;
  const t0 = Date.now();
  const startedAt = new Date().toISOString();
  await setStatus({ state: "running", runId, startedAt, step: "intents" });

  // 1. Intent understanding + latency
  const compileMs: number[] = [];
  const planMs: number[] = [];
  const results: CaseResult[] = [];
  for (const c of INTENT_CASES) {
    const ctx = { route: "/workspace", selection: c.selection ?? [], filters: {} };
    const a = performance.now();
    const r = compile(c.text, ctx);
    compileMs.push(performance.now() - a);
    if (r.status === "compiled") {
      const b = performance.now();
      plan(goalFor(r.intent), { id: "x", role: "finance_manager", name: "x" }, initialFacts(r.intent, ctx));
      planMs.push(performance.now() - b);
    }
    results.push(scoreIntent(c, r));
  }
  const intents: IntentSetScore[] = ["holdout2", "holdout", "dev"].map((set) => {
    const rs = results.filter((r) => r.set === set);
    return { set, label: SET_INFO[set].label, note: SET_INFO[set].note, passed: rs.filter((r) => r.passed).length, total: rs.length, failures: rs.filter((r) => !r.passed) };
  });

  // 2. Permission matrix: policy engine vs the declared role matrix, for every role × capability.
  let checks = 0;
  let pOk = 0;
  for (const role of ROLES) {
    for (const c of CAPABILITIES) {
      checks++;
      const expect = c.permission === null || ROLE_PERMISSIONS[role].has(c.permission);
      if (authorize({ id: "x", role, name: "x" }, c, "execute").allowed === expect) pOk++;
    }
    for (const p of PERMISSIONS) {
      checks++;
      if (can(role, p) === ROLE_PERMISSIONS[role].has(p)) pOk++;
    }
  }

  // 3. Challenges (each database challenge in its own sandbox)
  const challenges: ChallengeResult[] = [];
  for (const id of CHALLENGE_IDS) {
    await setStatus({ state: "running", runId, startedAt, step: id });
    challenges.push(await runChallenge(id));
  }

  // 4. Interaction study, sized from the same sandbox dataset
  const sizes = await withIsolatedDb(
    (s) => resetAndSeed(s, new Date(), BENCH_SIZE),
    async () => {
      const rows = await db
        .select({ status: schema.payments.status, failureCode: schema.payments.failureCode, retryCount: schema.payments.retryCount, orderStatus: schema.orders.status })
        .from(schema.payments)
        .innerJoin(schema.orders, eq(schema.orders.id, schema.payments.orderId))
        .where(and(eq(schema.payments.status, "failed"), sql`${schema.payments.createdAt} > now() - interval '1 day'`));
      const eligible = rows.filter((r) => retryEligibility(r, r.orderStatus).eligible).length;
      const [{ n }] = await db.select({ n: count() }).from(schema.inventory).where(sql`${schema.inventory.onHand} < ${schema.inventory.reserved}`);
      return { eligible, ineligible: rows.length - eligible, shortages: Number(n) };
    },
  );

  const summary: BenchmarkSummary = {
    runId,
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - t0,
    environment: `Fresh in-memory Postgres per database challenge, seeded by the same generator (${BENCH_SIZE.orders.toLocaleString("en-IN")} orders). Node ${process.version}.`,
    version: process.env.AXIOM_VERSION || null,
    intents,
    intentKinds: (["context", "clarification", "unsupported"] as const).map((kind) => {
      const rs = results.filter((r) => r.kind === kind);
      return { kind, passed: rs.filter((r) => r.passed).length, total: rs.length };
    }),
    latency: { compileP50: pct(compileMs, 50), compileP95: pct(compileMs, 95), planP50: pct(planMs, 50), planP95: pct(planMs, 95), samples: compileMs.length },
    permissions: { checks, passed: pOk },
    challenges,
    interactions: interactionStudy(sizes),
  };

  const now = new Date();
  const rows = [
    ...results.map((r) => ({ runId, caseId: r.id, category: `intent:${r.set}`, passed: r.passed, detail: { text: r.text, got: r.got, problems: r.problems }, durationMs: 0, createdAt: now })),
    ...challenges.map((c) => ({ runId, caseId: c.id, category: "challenge", passed: c.passed, detail: { actual: c.actual, evidence: c.evidence }, durationMs: c.durationMs, createdAt: now })),
  ];
  for (let i = 0; i < rows.length; i += 200) await sharedDb.insert(schema.benchmarkResults).values(rows.slice(i, i + 200)).onConflictDoNothing();
  await sharedDb.insert(schema.demoSettings).values({ key: "benchmark_latest", value: summary }).onConflictDoUpdate({ target: schema.demoSettings.key, set: { value: summary } });
  await setStatus({ state: "done", runId, startedAt, finishedAt: summary.finishedAt });
  return summary;
}

type Status = { state: "idle" | "running" | "done" | "failed"; runId?: string; startedAt?: string; finishedAt?: string; step?: string; error?: string };

async function setStatus(s: Status) {
  await sharedDb.insert(schema.demoSettings).values({ key: "benchmark_status", value: s }).onConflictDoUpdate({ target: schema.demoSettings.key, set: { value: s } });
}

export async function benchmarkState(): Promise<{ status: Status; latest: BenchmarkSummary | null }> {
  await dbReady();
  const rows = await sharedDb.select().from(schema.demoSettings).where(sql`${schema.demoSettings.key} in ('benchmark_status', 'benchmark_latest')`);
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const status = (get("benchmark_status") as Status | undefined) ?? { state: "idle" };
  // A run that stopped reporting for 3 minutes is treated as failed (process died mid-benchmark).
  if (status.state === "running" && status.startedAt && Date.now() - new Date(status.startedAt).getTime() > 180_000) status.state = "failed";
  // Ignore a stored summary that doesn't have the current shape (older format or hand-edited row).
  const latest = get("benchmark_latest") as Partial<BenchmarkSummary> | undefined;
  const valid = latest && Array.isArray(latest.intents) && Array.isArray(latest.challenges) && latest.permissions && latest.latency;
  return { status, latest: valid ? (latest as BenchmarkSummary) : null };
}

export async function markBenchmarkFailed(error: string) {
  await setStatus({ state: "failed", error, finishedAt: new Date().toISOString() });
}

export async function recentBenchmarkRuns(limit = 5) {
  await dbReady();
  return sharedDb
    .select({ runId: schema.benchmarkResults.runId, n: count(), passed: sql<number>`count(*) filter (where ${schema.benchmarkResults.passed})::int`, at: sql<string>`max(${schema.benchmarkResults.createdAt})` })
    .from(schema.benchmarkResults)
    .groupBy(schema.benchmarkResults.runId)
    .orderBy(desc(sql`max(${schema.benchmarkResults.createdAt})`))
    .limit(limit);
}
