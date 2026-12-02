import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";
import { benchmarkState } from "@/engine/benchmark/runner";
import { CHALLENGES, CHALLENGE_IDS } from "@/engine/benchmark/challenges";
import { INTENT_CASES } from "@/engine/benchmark/intent-cases";
import { CAPABILITIES } from "@/engine/registry";
import { PageHeader } from "@/components/app/page-header";
import { EvaluationLab } from "./evaluation-lab";

export const metadata: Metadata = { title: "Evaluation Lab" };
// The benchmark runs in after() from a server action on this page; give it room on serverless.
export const maxDuration = 300;

export default async function EvaluationPage() {
  await requireUser();
  const state = await benchmarkState();
  const challenges = CHALLENGE_IDS.map((id) => ({ id, ...CHALLENGES[id] }));
  const sets = ["dev", "holdout", "holdout2"].map((s) => ({ set: s, n: INTENT_CASES.filter((c) => c.set === s).length }));
  return (
    <div className="w-full">
      <PageHeader
        title="Evaluation & Challenge Lab"
        description="Test AXIOM yourself. Every number here is produced by code you can run; each database challenge runs in a throwaway copy of the data, so the demo data you are looking at stays untouched."
      />
      <EvaluationLab initial={state} challenges={challenges} sets={sets} capabilities={CAPABILITIES.length} />
    </div>
  );
}
