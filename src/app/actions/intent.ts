"use server";

import { z } from "zod";
import { requireUser } from "@/server/auth/current-user";
import { startRun, submitObjective } from "@/engine/pipeline";

const TextSchema = z.string().trim().min(1).max(400);

export async function submitObjectiveAction(text: string, context: unknown) {
  const user = await requireUser();
  const parsed = TextSchema.safeParse(text);
  if (!parsed.success) return { error: "Objectives must be between 1 and 400 characters." } as const;
  try {
    return { ok: await submitObjective(user, parsed.data, context) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not process the objective." } as const;
  }
}

export async function runPlanAction(planId: string) {
  const user = await requireUser();
  if (!/^pln_[a-f0-9]{16}$/.test(planId)) return { error: "Invalid plan id." } as const;
  try {
    return { ok: await startRun(user, planId) } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Execution failed." } as const;
  }
}
