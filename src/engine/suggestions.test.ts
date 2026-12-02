import { describe, expect, it } from "vitest";
import { compile } from "./compiler";
import { suggestionsFor } from "./suggestions";

const ctx = { route: "/workspace", selection: [], filters: {} };

describe("unsupported-objective suggestions (A10)", () => {
  it("never suggests a retry to an Analyst; Finance gets it", () => {
    expect(suggestionsFor("analyst").some((s) => /retry eligible ones and escalate/.test(s))).toBe(false);
    expect(suggestionsFor("finance_manager").some((s) => /retry eligible ones and escalate/.test(s))).toBe(true);
  });

  it("gives one example per area, and every example compiles", () => {
    for (const role of ["analyst", "ops_manager", "finance_manager"] as const) {
      const list = suggestionsFor(role);
      expect(list).toHaveLength(4);
      for (const s of list) expect(compile(s, ctx).status).toBe("compiled");
    }
  });

  it("only managers who can write inventory are offered restock drafting", () => {
    expect(suggestionsFor("ops_manager").some((s) => /draft restock/.test(s))).toBe(true);
    expect(suggestionsFor("analyst").some((s) => /draft restock/.test(s))).toBe(false);
  });
});
