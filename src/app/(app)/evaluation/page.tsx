import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";
import { benchmarkState } from "@/engine/benchmark/runner";
import { CHALLENGES, CHALLENGE_IDS } from "@/engine/benchmark/challenges";
import { INTENT_CASES } from "@/engine/benchmark/intent-cases";
import { CAPABILITIES } from "@/engine/registry";
import { PageHeader } from "@/components/app/page-header";
import { EvaluationLab } from "./evaluation-lab";
import { Coverage } from "./coverage";

export const metadata: Metadata = { title: "Evaluation Lab" };
// The benchmark runs in after() from a server action on this page; give it room on serverless.
export const maxDuration = 300;

export default async function EvaluationPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  await requireUser();
  const state = await benchmarkState();
  const challenges = CHALLENGE_IDS.map((id) => ({ id, ...CHALLENGES[id] }));
  const sets = ["dev", "holdout", "holdout2"].map((s) => ({ set: s, n: INTENT_CASES.filter((c) => c.set === s).length }));
  return (
    <div className="w-full">
      <PageHeader
        title="Evaluation Lab"
        description="Reproducible tests of understanding, planning, execution and safety. Database challenges run on a throwaway copy of the data."
      />
      <Coverage />
      <EvaluationLab tab={tab === "challenges" || tab === "method" ? tab : "results"} initial={state} challenges={challenges} sets={sets} capabilities={CAPABILITIES.length} />
    </div>
  );
}
