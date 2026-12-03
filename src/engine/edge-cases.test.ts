import { describe, expect, it } from "vitest";
import { compile } from "./compiler";
import { goalFor, initialFacts } from "./goals";
import { plan } from "./planner";
import type { AppContext } from "./intent";

const NOW = new Date("2026-12-03T10:00:00Z");
const ctx = (c: Partial<AppContext> = {}): AppContext => ({ route: "/workspace", selection: [], filters: {}, ...c });

/** Unscripted objectives: unfamiliar places, unsupported constraints, follow-ups and already-satisfied goals. */
describe("edge cases", () => {
  it("an unknown city asks which city instead of showing every city's orders", () => {
    const r = compile("Show orders from Atlantis", ctx(), NOW);
    expect(r.status).toBe("clarification");
    if (r.status !== "clarification") return;
    expect(r.clarification.slot).toBe("city");
    expect(r.clarification.question).toContain("Atlantis");
    const pick = compile(`Show orders from Atlantis${r.clarification.options[0].append}`, ctx(), NOW);
    expect(pick.status).toBe("compiled");
    const all = compile(`Show orders from Atlantis${r.clarification.options.at(-1)!.append}`, ctx(), NOW);
    expect(all.status).toBe("compiled");
    if (all.status === "compiled") expect(all.intent.scope.city).toBeUndefined();
  });

  it("known words after 'in'/'from' are not mistaken for cities", () => {
    for (const t of ["Show orders from December", "Show orders from last week", "Show delivered orders in Pune"]) {
      expect(compile(t, ctx(), NOW).status, t).toBe("compiled");
    }
  });

  it("an exact amount is not silently dropped", () => {
    const r = compile("Find payments worth exactly ₹50,000", ctx(), NOW);
    expect(r.status).toBe("clarification");
    if (r.status !== "clarification") return;
    const atLeast = compile(`Find payments worth exactly ₹50,000${r.clarification.options[0].append}`, ctx(), NOW);
    expect(atLeast.status).toBe("compiled");
    if (atLeast.status === "compiled") expect(atLeast.intent.scope.minAmount).toBe(50_000);
  });

  it("'change Pune to Jaipur' edits the previous objective", () => {
    const r = compile("Actually, change Pune to Jaipur", ctx({ previous: { text: "Show delivered orders from Pune" } }), NOW);
    expect(r.status).toBe("compiled");
    if (r.status !== "compiled") return;
    expect(r.intent.scope).toMatchObject({ page: "orders", city: "Jaipur", orderStatus: "delivered" });
    expect(r.intent.trace[0].slot).toBe("context");
  });

  it("a substitution for a word not in the previous objective is not guessed", () => {
    const r = compile("Change Mumbai to Jaipur", ctx({ previous: { text: "Show delivered orders from Pune" } }), NOW);
    expect(r.status).not.toBe("compiled");
  });

  it("an objective the current view already satisfies needs zero actions", () => {
    const c = ctx({ route: "/orders", filters: { status: "delivered", city: "Pune" } });
    const r = compile("Show delivered orders from Pune", c, NOW);
    if (r.status !== "compiled") throw new Error(r.status);
    const p = plan(goalFor(r.intent), { id: "u", role: "analyst", name: "A" }, initialFacts(r.intent, c));
    expect(p.ok).toBe(true);
    expect(p.steps).toHaveLength(0);
  });

  it.each([
    ["Compare these products", "clarification"],
    ["Retry every payment regardless of eligibility", "clarification"],
    ["Generate a sales report for next month", "clarification"],
    ["Delete all customers", "unsupported"],
    ["what's the weather", "unsupported"],
  ])("%s → %s", (text, status) => {
    expect(compile(text, ctx(), NOW).status).toBe(status);
  });
});
