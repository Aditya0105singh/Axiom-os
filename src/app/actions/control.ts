"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { db, schema } from "@/server/db";
import { getEngineControl, setEngineControl } from "@/server/services/control";
import { limited } from "@/server/security/rate-limit";

const Pause = z.object({
  duration: z.enum(["1h", "until_18", "manual"]),
  reason: z.string().trim().min(3, "Add a short reason so the team knows why.").max(280),
});

const id = () => `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

function untilFor(d: z.infer<typeof Pause>["duration"]) {
  const now = new Date();
  if (d === "1h") return new Date(now.getTime() + 3_600_000).toISOString();
  if (d === "until_18") {
    // 18:00 IST today (or tomorrow if it's already past)
    const ist = new Date(now.getTime() + 5.5 * 3_600_000);
    const target = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 18, 0) - 5.5 * 3_600_000;
    return new Date(target > now.getTime() ? target : target + 86_400_000).toISOString();
  }
  return null;
}

/** Kill switch: anyone signed in can stop writes (the safe direction). Every change is audited. */
export async function pauseEngineAction(input: z.input<typeof Pause>) {
  const user = await requireUser();
  const rl = await limited("fault");
  if (rl) return { error: rl } as const;
  const p = Pause.safeParse(input);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid request." } as const;
  const until = untilFor(p.data.duration);
  await setEngineControl({ paused: true, until, reason: p.data.reason, by: user.id, byName: user.name, at: new Date().toISOString() });
  await db.insert(schema.auditEvents).values({
    id: id(),
    actorId: user.id,
    action: "engine.pause",
    authorization: "allowed",
    verification: "n/a",
    detail: `Writes paused ${until ? `until ${until}` : "until resumed"}: ${p.data.reason}`,
    createdAt: new Date(),
  });
  revalidatePath("/", "layout");
  return { ok: { until } } as const;
}

/** Resuming needs the person who paused, or a role that can decide approvals. */
export async function resumeEngineAction() {
  const user = await requireUser();
  const c = await getEngineControl();
  if (!c.paused) return { ok: true } as const;
  if (c.by !== user.id && !can(user.role, "approvals.decide")) {
    await db.insert(schema.auditEvents).values({ id: id(), actorId: user.id, action: "engine.resume", authorization: "denied", verification: "n/a", detail: "Only the person who paused or an approver can resume", createdAt: new Date() });
    return { error: `Only ${c.byName ?? "the person who paused"} or an approver can resume writes.` } as const;
  }
  await setEngineControl({ paused: false, until: null, reason: null, by: null, byName: null, at: null });
  await db.insert(schema.auditEvents).values({ id: id(), actorId: user.id, action: "engine.resume", authorization: "allowed", verification: "n/a", detail: "Writes resumed", createdAt: new Date() });
  revalidatePath("/", "layout");
  return { ok: true } as const;
}
