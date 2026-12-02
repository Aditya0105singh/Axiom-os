import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@/server/db";
import type { RunCtx, StepResult } from "./types";

/**
 * Benchmark-only fault: "wrong postcondition". Armed for one run id (which only the challenge knows, inside its
 * throwaway sandbox), it fires once after the named step's write and leaves one row in a state that contradicts
 * what the step reported. The step's own code is untouched, so the verifier is the only thing that can catch it.
 */
const g = globalThis as unknown as { __axiomPostFaults?: Map<string, string> };
const armed = (g.__axiomPostFaults ??= new Map());

export function armPostconditionFault(runId: string, capability: string) {
  armed.set(runId, capability);
}
export function disarmPostconditionFault(runId: string) {
  armed.delete(runId);
}

/** Returns a description of what was corrupted, or null when no fault is armed for this run and step. */
export async function firePostconditionFault(ctx: RunCtx, capability: string, res: StepResult): Promise<string | null> {
  if (armed.get(ctx.runId) !== capability) return null;
  armed.delete(ctx.runId);
  if (capability !== "payments.retry") return null;
  const results = (res.output as { results?: { paymentId: string; outcome: string }[] }).results ?? [];
  const hit = results.find((r) => r.outcome === "succeeded") ?? results.find((r) => r.outcome === "declined");
  if (!hit) return null;
  const to = hit.outcome === "succeeded" ? "failed" : "succeeded";
  await ctx.db.update(schema.payments).set({ status: to }).where(eq(schema.payments.id, hit.paymentId));
  return `${hit.paymentId}: gateway said ${hit.outcome}, row forced to ${to}`;
}
