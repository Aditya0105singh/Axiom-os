import { describe, expect, it } from "vitest";
import { DISTINCT_PERMISSIONS, PERMISSION_LABEL, ROLES, can, roleSummary } from "./permissions";

describe("role summaries", () => {
  it("say exactly what the permission matrix allows and denies", () => {
    for (const r of ROLES) {
      const s = roleSummary(r);
      for (const p of DISTINCT_PERMISSIONS) {
        expect(s.can.includes(PERMISSION_LABEL[p])).toBe(can(r, p));
        expect(s.cannot.includes(PERMISSION_LABEL[p])).toBe(!can(r, p));
      }
    }
    expect(roleSummary("analyst").can).not.toContain(PERMISSION_LABEL["payments.retry"]);
    expect(roleSummary("finance_manager").cannot).toContain(PERMISSION_LABEL["inventory.write"]);
  });
});
