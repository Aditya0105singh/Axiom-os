import { describe, expect, it } from "vitest";
import { retryEligibility, MAX_RETRIES } from "./payments";

const failed = (code: string | null, retryCount = 0) => ({ status: "failed", failureCode: code, retryCount });

describe("retryEligibility", () => {
  it("allows transient failures with retries left", () => {
    for (const code of ["gateway_timeout", "bank_unavailable", "insufficient_funds"]) {
      expect(retryEligibility(failed(code), "payment_failed").eligible).toBe(true);
    }
  });

  it("blocks non-retryable failure codes", () => {
    for (const code of ["card_declined", "expired_card", "fraud_suspected", null]) {
      expect(retryEligibility(failed(code), "payment_failed").eligible).toBe(false);
    }
  });

  it("blocks when the retry limit is reached", () => {
    const r = retryEligibility(failed("gateway_timeout", MAX_RETRIES), "payment_failed");
    expect(r).toEqual({ eligible: false, reason: `Retry limit (${MAX_RETRIES}) reached` });
  });

  it("blocks when the order is cancelled or the payment is not failed", () => {
    expect(retryEligibility(failed("gateway_timeout"), "cancelled").eligible).toBe(false);
    expect(retryEligibility({ status: "succeeded", failureCode: null, retryCount: 0 }, "paid").eligible).toBe(false);
  });
});
