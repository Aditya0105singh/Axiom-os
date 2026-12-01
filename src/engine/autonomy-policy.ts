/**
 * Autonomy policy: per-capability limits a manager can set *below* what a capability is built to do.
 * Raising is impossible by construction (a limit above the built-in maximum is clamped), so the policy can
 * only make AXIOM more conservative. Read and compute steps are not editable: limiting them has no
 * enforceable meaning. Pure module: storage lives in server/services/policy-settings.ts.
 */
import { z } from "zod";
import { CAPABILITIES, getCapability } from "./registry";
import { AUTONOMY, AUTONOMY_LABEL, capabilityAutonomy, type Autonomy } from "./domains";
import type { CapabilityMeta } from "./types";

export type AutonomyPolicy = Partial<Record<string, Autonomy>>;

export const AutonomyPolicySchema = z.record(z.string().regex(/^[a-z_]+\.[a-z_]+$/), z.enum(AUTONOMY));

const rank = (a: Autonomy) => AUTONOMY.indexOf(a);

/** Capabilities a policy may limit: anything that writes or gates a write. */
export function isEditable(c: CapabilityMeta) {
  return c.mutates || c.approval;
}

export const EDITABLE = CAPABILITIES.filter(isEditable);

/** Levels offered in the UI for this capability: Observe … its built-in maximum. */
export function allowedLevels(c: CapabilityMeta): Autonomy[] {
  const max = rank(capabilityAutonomy(c));
  return AUTONOMY.filter((a) => rank(a) <= max);
}

/** Effective level: the policy's limit clamped to the built-in maximum (never higher). */
export function effectiveLevel(c: CapabilityMeta, policy: AutonomyPolicy): Autonomy {
  const max = capabilityAutonomy(c);
  const set = isEditable(c) ? policy[c.id] : undefined;
  return set && rank(set) < rank(max) ? set : max;
}

/**
 * Why the executor must not run this step under the policy, or null when it may.
 * A write or gate limited below its built-in level stops there; earlier read steps still run.
 */
export function autonomyBlock(c: CapabilityMeta, policy: AutonomyPolicy): string | null {
  if (!isEditable(c)) return null;
  const level = effectiveLevel(c, policy);
  if (level === capabilityAutonomy(c)) return null;
  return `Autonomy for “${c.title}” is limited to ${AUTONOMY_LABEL[level]} in Settings, so this step stops here`;
}

/** Keeps only editable capabilities and levels they actually allow; drops entries equal to the default. */
export function normalizePolicy(input: AutonomyPolicy): AutonomyPolicy {
  const out: AutonomyPolicy = {};
  for (const [id, level] of Object.entries(input)) {
    const c = CAPABILITIES.find((x) => x.id === id);
    if (!c || !isEditable(c) || !level) continue;
    if (!allowedLevels(c).includes(level)) continue;
    if (level !== capabilityAutonomy(c)) out[id] = level;
  }
  return out;
}

export function describeChange(id: string, from: Autonomy, to: Autonomy) {
  return `${getCapability(id).title}: ${AUTONOMY_LABEL[from]} → ${AUTONOMY_LABEL[to]}`;
}
