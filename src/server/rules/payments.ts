/** Pure business rules for payments. No I/O: shared by UI, planner preview and executor preconditions. */

export const RETRYABLE_CODES: ReadonlySet<string> = new Set(["gateway_timeout", "bank_unavailable", "insufficient_funds"]);
export const MAX_RETRIES = 3;

export type Eligibility = { eligible: boolean; reason: string };

export function retryEligibility(p: { status: string; failureCode: string | null; retryCount: number }, orderStatus: string): Eligibility {
  if (p.status !== "failed") return { eligible: false, reason: `Payment is ${p.status.replace("_", " ")}` };
  if (orderStatus === "cancelled") return { eligible: false, reason: "Order is cancelled" };
  if (!p.failureCode || !RETRYABLE_CODES.has(p.failureCode)) return { eligible: false, reason: "Failure is not retryable" };
  if (p.retryCount >= MAX_RETRIES) return { eligible: false, reason: `Retry limit (${MAX_RETRIES}) reached` };
  return { eligible: true, reason: "Transient failure, retries left" };
}
