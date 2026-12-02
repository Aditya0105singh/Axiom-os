import { describe, expect, it } from "vitest";
import { redact } from "./redact";

describe("redact", () => {
  it("masks emails and Indian mobile numbers, keeps ids and amounts", () => {
    expect(redact("Contacted asha.k@example.in on +91 98765 43210 about pay_0012 ₹45,000")).toBe("Contacted [email] on [phone] about pay_0012 ₹45,000");
    expect(redact(null)).toBeNull();
  });
});
