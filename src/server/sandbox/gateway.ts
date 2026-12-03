import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../db/schema";

type DB = PostgresJsDatabase<typeof schema>;

/**
 * Sandbox payment gateway. No real money, but real semantics:
 *  - deterministic outcomes per (payment, attempt) so demos and tests are reproducible;
 *  - deduplication by idempotency key, like production gateways;
 *  - injectable faults, including the dangerous "charge committed but response lost" case.
 * Its ledger (`gateway_attempts`) is the source of truth used for reconciliation.
 */

export const FAULT_MODES = ["off", "unavailable", "response_lost"] as const;
export type FaultMode = (typeof FAULT_MODES)[number];
export type FaultSetting = { mode: FaultMode; remaining: number };

export class GatewayUnavailable extends Error {
  constructor() {
    super("Sandbox gateway unavailable (503). Nothing was charged.");
  }
}
export class GatewayResponseLost extends Error {
  constructor() {
    super("Sandbox gateway timed out after accepting the request. Outcome unknown.");
  }
}

/** Chance that a retry of each retryable failure is accepted; the outcome per payment is fixed by a hash. */
export const SUCCESS_RATE: Record<string, number> = { gateway_timeout: 0.85, bank_unavailable: 0.75, insufficient_funds: 0.4 };

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function decideOutcome(paymentId: string, failureCode: string | null, attemptNo: number): "succeeded" | "declined" {
  return hash(`${paymentId}#${attemptNo}`) < (SUCCESS_RATE[failureCode ?? ""] ?? 0) ? "succeeded" : "declined";
}

export async function getFault(db: DB): Promise<FaultSetting> {
  const [row] = await db.select().from(schema.demoSettings).where(eq(schema.demoSettings.key, "gateway_fault"));
  const v = (row?.value ?? {}) as Partial<FaultSetting>;
  return { mode: FAULT_MODES.includes(v.mode as FaultMode) ? (v.mode as FaultMode) : "off", remaining: Number(v.remaining ?? 0) };
}

export async function setFault(db: DB, f: FaultSetting) {
  await db
    .insert(schema.demoSettings)
    .values({ key: "gateway_fault", value: f })
    .onConflictDoUpdate({ target: schema.demoSettings.key, set: { value: f } });
}

async function consumeFault(db: DB): Promise<FaultMode> {
  const f = await getFault(db);
  if (f.mode === "off" || f.remaining <= 0) return "off";
  await setFault(db, { mode: f.remaining - 1 > 0 ? f.mode : "off", remaining: f.remaining - 1 });
  return f.mode;
}

export type ChargeResult = { outcome: "succeeded" | "declined"; reference: string; deduplicated: boolean };

export async function lookup(db: DB, idempotencyKey: string) {
  const [a] = await db.select().from(schema.gatewayAttempts).where(eq(schema.gatewayAttempts.idempotencyKey, idempotencyKey));
  return a ?? null;
}

export async function charge(
  db: DB,
  req: { paymentId: string; idempotencyKey: string; failureCode: string | null; attemptNo: number },
): Promise<ChargeResult> {
  const existing = await lookup(db, req.idempotencyKey);
  if (existing) return { outcome: existing.outcome, reference: existing.id, deduplicated: true };

  const fault = await consumeFault(db);
  if (fault === "unavailable") throw new GatewayUnavailable();

  const outcome = decideOutcome(req.paymentId, req.failureCode, req.attemptNo);
  const id = `gw_sbx_${Math.floor(hash(req.idempotencyKey) * 1e12).toString(36)}`;
  await db
    .insert(schema.gatewayAttempts)
    .values({ id, paymentId: req.paymentId, idempotencyKey: req.idempotencyKey, outcome, responseLost: fault === "response_lost", createdAt: new Date() })
    .onConflictDoNothing();
  if (fault === "response_lost") throw new GatewayResponseLost();
  return { outcome, reference: id, deduplicated: false };
}
