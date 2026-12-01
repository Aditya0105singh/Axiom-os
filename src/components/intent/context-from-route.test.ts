import { describe, expect, it } from "vitest";
import { contextFromRoute } from "./context-from-route";

describe("contextFromRoute", () => {
  it("reads the order page and a selection parameter, ignoring malformed parts", () => {
    const c = contextFromRoute("/orders/10001", "payment:pay_000002,product:prd_0007,evil:<script>,payment:pay_000002");
    expect(c.selection).toEqual([
      { type: "order", id: "10001" },
      { type: "payment", id: "pay_000002" },
      { type: "product", id: "prd_0007" },
    ]);
  });

  it("falls back safely for external or missing routes", () => {
    expect(contextFromRoute("https://evil.example/x").route).toBe("/workspace");
    expect(contextFromRoute(undefined).selection).toEqual([]);
  });
});
