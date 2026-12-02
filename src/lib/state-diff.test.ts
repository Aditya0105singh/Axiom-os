import { describe, expect, it } from "vitest";
import { diffStates } from "./state-diff";

describe("diffStates", () => {
  it("diffs lists of records by id: a retried payment goes failed → succeeded and attempts 0 → 1", () => {
    const before = [{ id: "pay_1", status: "failed", retryCount: 0, version: 3 }, { id: "pay_2", status: "failed", retryCount: 1, version: 1 }];
    const after = [{ id: "pay_1", status: "succeeded", retryCount: 1, version: 4, outcome: "succeeded" }, { id: "pay_2", status: "failed", retryCount: 1, version: 1, outcome: "stale" }];
    const d = diffStates(before, after);
    expect(d).toContainEqual({ record: "pay_1", field: "status", before: "failed", after: "succeeded" });
    expect(d).toContainEqual({ record: "pay_1", field: "retryCount", before: 0, after: 1 });
    expect(d.filter((x) => x.record === "pay_2").map((x) => x.field)).toEqual(["outcome"]);
  });
  it("diffs single objects and handles a missing side", () => {
    expect(diffStates(null, { report: "rep_1" })).toEqual([{ record: null, field: "report", before: undefined, after: "rep_1" }]);
    expect(diffStates({ a: 1 }, { a: 1 })).toEqual([]);
  });
});
