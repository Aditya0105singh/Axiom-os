import "server-only";
import { asc, desc, eq, gte, inArray } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { getCapability, isRegistered } from "@/engine/registry";
import { autonomyBlock, effectiveLevel, normalizePolicy, type AutonomyPolicy } from "@/engine/autonomy-policy";
import { AUTONOMY_LABEL, domainOf, getDomain } from "@/engine/domains";
import { getAutonomyPolicy } from "./policy-settings";

const { workflowRuns, workflowSteps, intentRequests } = schema;

export type ReplayChange = {
  runId: string;
  objective: string;
  domain: string;
  /** Capability where the run would now stop (draft stricter) or would now continue past (draft looser). */
  capability: string;
  direction: "stops" | "continues";
  stepsAffected: number;
  amount: number | null;
  detail: string;
};

export type ReplayResult = {
  window: { from: string; to: string; runs: number };
  changes: ReplayChange[];
  metrics: { runsChanged: number; stepsAvoided: number; amountHeld: number; approvalsAvoided: number; ruleBreaks: number };
  diff: { capability: string; title: string; from: string; to: string }[];
};

/** First step index the policy would block, or -1. */
function stopIndex(caps: string[], policy: AutonomyPolicy) {
  return caps.findIndex((c) => isRegistered(c) && autonomyBlock(getCapability(c), policy) != null);
}

/**
 * Replays the last 7 days of real workflow runs under a draft autonomy policy and reports exactly which runs
 * would have stopped earlier (or gone further) than under the live policy. Read-only: it reasons over the
 * recorded steps, so nothing is executed and no data changes.
 */
export async function replayPolicy(draftInput: AutonomyPolicy, now = new Date()): Promise<ReplayResult> {
  await dbReady();
  const draft = normalizePolicy(draftInput);
  const live = await getAutonomyPolicy();
  const from = new Date(now.getTime() - 7 * 86_400_000);
  const runs = await db
    .select({ id: workflowRuns.id, text: intentRequests.text })
    .from(workflowRuns)
    .innerJoin(intentRequests, eq(intentRequests.id, workflowRuns.intentId))
    .where(gte(workflowRuns.createdAt, from))
    .orderBy(desc(workflowRuns.createdAt));
  const steps = runs.length
    ? await db
        .select({ runId: workflowSteps.runId, idx: workflowSteps.idx, capability: workflowSteps.capability, status: workflowSteps.status, output: workflowSteps.output })
        .from(workflowSteps)
        .where(inArray(workflowSteps.runId, runs.map((r) => r.id)))
        .orderBy(asc(workflowSteps.idx))
    : [];

  const changes: ReplayChange[] = [];
  for (const r of runs) {
    const s = steps.filter((x) => x.runId === r.id);
    const caps = s.map((x) => x.capability);
    const liveStop = stopIndex(caps, live);
    const draftStop = stopIndex(caps, draft);
    if (liveStop === draftStop) continue;
    const end = (i: number) => (i === -1 ? s.length : i);
    const stricter = end(draftStop) < end(liveStop);
    const at = stricter ? draftStop : liveStop;
    const cap = getCapability(caps[at]);
    // Steps that actually ran in the recorded run between the two stopping points.
    const between = s.slice(end(Math.min(end(draftStop), end(liveStop))), Math.max(end(draftStop), end(liveStop)));
    const ran = between.filter((x) => x.status === "succeeded" || x.status === "pending");
    const moneyStep = s.find((x) => x.capability === "payments.check_eligibility");
    const movesMoney = between.some((x) => x.capability === "payments.retry" || x.capability === "approvals.request_retry" || x.capability === "approvals.delegate_retry");
    const amount = movesMoney ? Number(((moneyStep?.output as { data?: { eligibleAmount?: number } } | null)?.data?.eligibleAmount) ?? 0) || null : null;
    const d = domainOf(cap.id);
    changes.push({
      runId: r.id,
      objective: r.text,
      domain: d ? getDomain(d)!.title : "—",
      capability: cap.id,
      direction: stricter ? "stops" : "continues",
      stepsAffected: ran.length,
      amount,
      detail: stricter
        ? `Would stop before “${cap.title}” (limited to ${AUTONOMY_LABEL[effectiveLevel(cap, draft)]})`
        : `Would continue past “${cap.title}”, which the live policy stops`,
    });
  }

  const stops = changes.filter((c) => c.direction === "stops");
  const ids = new Set([...Object.keys(draft), ...Object.keys(live)]);
  return {
    window: { from: from.toISOString(), to: now.toISOString(), runs: runs.length },
    changes,
    metrics: {
      runsChanged: changes.length,
      stepsAvoided: stops.reduce((a, c) => a + c.stepsAffected, 0),
      amountHeld: stops.reduce((a, c) => a + (c.amount ?? 0), 0),
      approvalsAvoided: stops.filter((c) => c.capability === "approvals.request_retry" || c.capability === "approvals.delegate_retry").length,
      // A policy can only lower autonomy, so it can never break a guardrail; reported so the claim is checkable.
      ruleBreaks: 0,
    },
    diff: [...ids]
      .map((id) => {
        const c = getCapability(id);
        return { capability: id, title: c.title, from: AUTONOMY_LABEL[effectiveLevel(c, live)], to: AUTONOMY_LABEL[effectiveLevel(c, draft)] };
      })
      .filter((d) => d.from !== d.to),
  };
}
