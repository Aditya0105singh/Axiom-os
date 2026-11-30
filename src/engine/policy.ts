import { can, ROLE_LABEL } from "@/server/auth/permissions";
import type { Actor, CapabilityMeta } from "./types";

export type Phase = "plan" | "approve" | "execute";
export type Decision = { allowed: boolean; reason: string; rule: string };

/**
 * Policy engine. Pure function of (actor, capability, phase). Called by the planner (to prune),
 * by the approval step (to check the approver) and by the executor immediately before each step.
 * Identity and role always come from the server session, never from client context or the compiler.
 */
export function authorize(actor: Actor, cap: CapabilityMeta, phase: Phase): Decision {
  if (phase === "approve" && cap.kind !== "approval") {
    return { allowed: false, rule: "approval_scope", reason: "Only approval steps can be approved" };
  }
  if (cap.permission && !can(actor.role, cap.permission)) {
    return { allowed: false, rule: "role_permission", reason: `${ROLE_LABEL[actor.role]} lacks ${cap.permission}` };
  }
  return {
    allowed: true,
    rule: cap.permission ? "role_permission" : "signed_in",
    reason: cap.permission ? `${ROLE_LABEL[actor.role]} has ${cap.permission}` : "Any signed-in user",
  };
}
