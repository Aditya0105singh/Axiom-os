"use server";

import { after } from "next/server";
import { requirePermission } from "@/server/auth/current-user";
import { getStudio } from "@/server/services/studio";
import { recoverIfInterrupted } from "@/engine/pipeline";

/** Live refresh for Intent Studio while a run executes (read-only, audit permission). */
export async function getStudioAction(runId: string) {
  await requirePermission("audit.read");
  if (!/^run_[a-f0-9]{16}$/.test(runId)) return { error: "Invalid run id." } as const;
  await recoverIfInterrupted(runId, { schedule: after, paceMs: 280 });
  const d = await getStudio({ runId });
  return d ? ({ ok: d } as const) : ({ error: "Run not found." } as const);
}
