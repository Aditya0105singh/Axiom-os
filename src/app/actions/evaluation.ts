"use server";

import { after } from "next/server";
import { requireUser } from "@/server/auth/current-user";
import { benchmarkState, markBenchmarkFailed, runBenchmark } from "@/engine/benchmark/runner";
import { CHALLENGE_IDS, runChallenge, type ChallengeId } from "@/engine/benchmark/challenges";
import { limited } from "@/server/security/rate-limit";

const g = globalThis as unknown as { __axiomBenchBusy?: boolean };

/** Starts the full benchmark in the background (sandboxed); poll `benchmarkStateAction`. */
export async function runBenchmarkAction() {
  await requireUser();
  const rl = await limited("benchmark");
  if (rl) return { error: rl } as const;
  const { status } = await benchmarkState();
  if (status.state === "running" || g.__axiomBenchBusy) return { error: "A benchmark is already running." } as const;
  g.__axiomBenchBusy = true;
  after(async () => {
    try {
      await runBenchmark();
    } catch (e) {
      await markBenchmarkFailed(e instanceof Error ? e.message : String(e));
    } finally {
      g.__axiomBenchBusy = false;
    }
  });
  return { ok: true } as const;
}

export async function benchmarkStateAction() {
  await requireUser();
  return benchmarkState();
}

/** Runs one challenge now, in its own sandbox database. One at a time per server process. */
export async function runChallengeAction(id: string) {
  await requireUser();
  if (!CHALLENGE_IDS.includes(id as ChallengeId)) return { error: "Unknown challenge." } as const;
  const rl = await limited("challenge");
  if (rl) return { error: rl } as const;
  if (g.__axiomBenchBusy) return { error: "The sandbox is busy with another run. Try again in a few seconds." } as const;
  g.__axiomBenchBusy = true;
  try {
    return { ok: await runChallenge(id as ChallengeId) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Challenge failed to run." } as const;
  } finally {
    g.__axiomBenchBusy = false;
  }
}
