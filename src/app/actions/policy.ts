"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { db, schema } from "@/server/db";
import { AutonomyPolicySchema, describeChange, effectiveLevel, normalizePolicy } from "@/engine/autonomy-policy";
import { getCapability } from "@/engine/registry";
import { getAutonomyPolicy, getPolicies, setAutonomyPolicy, setPolicies } from "@/server/services/policy-settings";
import { replayPolicy } from "@/server/services/policy-replay";
import { limited } from "@/server/security/rate-limit";

const evt = () => `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const MANAGERS_ONLY = "Only a manager (a role that can decide approvals) can change automation policy.";

/** Replays the last 7 days under a draft policy. Read-only, so any signed-in user may run it. */
export async function replayPolicyAction(draft: unknown) {
  await requireUser();
  const rl = await limited("scenario");
  if (rl) return { error: rl } as const;
  const p = AutonomyPolicySchema.safeParse(draft);
  if (!p.success) return { error: "Invalid draft policy." } as const;
  return { ok: await replayPolicy(p.data) } as const;
}

/** Publishes a draft autonomy policy. Managers only; every changed limit is audited. */
export async function publishPolicyAction(draft: unknown) {
  const user = await requireUser();
  if (!can(user.role, "approvals.decide")) return { error: MANAGERS_ONLY } as const;
  const rl = await limited("fault");
  if (rl) return { error: rl } as const;
  const p = AutonomyPolicySchema.safeParse(draft);
  if (!p.success) return { error: "Invalid draft policy." } as const;
  const before = await getAutonomyPolicy();
  const next = normalizePolicy(p.data);
  const changed = [...new Set([...Object.keys(before), ...Object.keys(next)])]
    .map((id) => ({ id, from: effectiveLevel(getCapability(id), before), to: effectiveLevel(getCapability(id), next) }))
    .filter((c) => c.from !== c.to);
  await setAutonomyPolicy(next);
  if (changed.length) {
    await db.insert(schema.auditEvents).values({
      id: evt(),
      actorId: user.id,
      action: "policy.autonomy",
      authorization: "allowed",
      verification: "n/a",
      before,
      after: next,
      detail: changed.map((c) => describeChange(c.id, c.from, c.to)).join("; "),
      createdAt: new Date(),
    });
  }
  revalidatePath("/", "layout");
  return { ok: { changed: changed.length } } as const;
}

const PoliciesSchema = z.object({ requireRejectReason: z.boolean() });

export async function setPoliciesAction(input: z.input<typeof PoliciesSchema>) {
  const user = await requireUser();
  if (!can(user.role, "approvals.decide")) return { error: MANAGERS_ONLY } as const;
  const p = PoliciesSchema.safeParse(input);
  if (!p.success) return { error: "Invalid policy." } as const;
  const before = await getPolicies();
  await setPolicies(p.data);
  await db.insert(schema.auditEvents).values({
    id: evt(),
    actorId: user.id,
    action: "policy.workspace",
    authorization: "allowed",
    verification: "n/a",
    before,
    after: p.data,
    detail: `Require a reason on rejections: ${p.data.requireRejectReason ? "on" : "off"}`,
    createdAt: new Date(),
  });
  revalidatePath("/settings");
  return { ok: true } as const;
}
