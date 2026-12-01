"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth/current-user";
import { db, dbReady, schema } from "@/server/db";
import { decideApproval } from "@/engine/pipeline";
import { FAULT_MODES, getFault, setFault } from "@/server/sandbox/gateway";
import type { RetryPreview } from "@/engine/runtime/retry";
import { limited } from "@/server/security/rate-limit";

const Decision = z.object({
  approvalId: z.string().regex(/^apr_run_[a-f0-9]{16}_(retry|handoff)$/),
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(280).optional(),
  /** Continue execution in the background and let the caller poll (workspace). */
  live: z.boolean().optional(),
});

export async function decideApprovalAction(input: z.input<typeof Decision>) {
  const user = await requireUser();
  const rl = await limited("decide");
  if (rl) return { error: rl } as const;
  const p = Decision.safeParse(input);
  if (!p.success) return { error: "Invalid approval request." } as const;
  try {
    const r = await decideApproval(user, p.data.approvalId, p.data.decision, p.data.note, p.data.live ? { schedule: after, paceMs: 280 } : {});
    revalidatePath("/approvals");
    return { ok: r } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not record the decision." } as const;
  }
}

const Fault = z.object({ mode: z.enum(FAULT_MODES), remaining: z.number().int().min(0).max(20) });

/** Sandbox control: inject gateway faults so recovery can be demonstrated. */
export async function setGatewayFaultAction(input: z.input<typeof Fault>) {
  await requireUser();
  const rl = await limited("fault");
  if (rl) return { error: rl } as const;
  const p = Fault.safeParse(input);
  if (!p.success) return { error: "Invalid fault setting." } as const;
  await dbReady();
  await setFault(db, p.data.mode === "off" ? { mode: "off", remaining: 0 } : p.data);
  return { ok: await getFault(db) } as const;
}

export async function getGatewayFaultAction() {
  await requireUser();
  await dbReady();
  return getFault(db);
}

/**
 * Sandbox control: simulate another operator touching one previewed payment after the preview was shown.
 * The row's version changes, so approving the stale preview must be refused.
 */
export async function simulateConcurrentEditAction(approvalId: string) {
  await requireUser();
  const rl = await limited("fault");
  if (rl) return { error: rl } as const;
  if (!/^apr_run_[a-f0-9]{16}_(retry|handoff)$/.test(approvalId)) return { error: "Invalid approval." } as const;
  await dbReady();
  const [apr] = await db.select().from(schema.approvals).where(eq(schema.approvals.id, approvalId));
  const item = (apr?.payload as RetryPreview | null)?.items[0];
  if (!apr || apr.decision !== "pending" || !item) return { error: "Nothing to change: the approval isn't pending." } as const;
  await db
    .update(schema.payments)
    .set({ version: sql`${schema.payments.version} + 1`, updatedAt: new Date() })
    .where(eq(schema.payments.id, item.paymentId));
  return { ok: { paymentId: item.paymentId, orderNumber: item.orderNumber } } as const;
}
