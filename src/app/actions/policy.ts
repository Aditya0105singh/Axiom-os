"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { db, schema } from "@/server/db";
import { getPolicies, setPolicies } from "@/server/services/policy-settings";

const evt = () => `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
const MANAGERS_ONLY = "Only a manager (a role that can decide approvals) can change workspace policy.";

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
