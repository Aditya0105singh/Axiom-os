/**
 * Product comparison: picking the products and comparing them are separate steps, each metric names its own leader
 * (no overall winner without a weighting), and "compare these three" uses exactly the products the user selected.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { startRun, submitObjective } from "@/engine/pipeline";

let analyst: CurrentUser;
beforeAll(async () => {
  await dbReady();
  await resetAndSeed(db);
  analyst = (await db.select().from(schema.users).where(eq(schema.users.id, "usr_analyst")))[0] as CurrentUser;
});

type Out = { products: { id: string }[]; leaders: Record<string, string>; metrics: string[]; selectedBy: { kind: string; metric?: string }; overall?: unknown };
async function compare(text: string, selection: { type: "product"; id: string }[] = []) {
  const s = await submitObjective(analyst, text, { route: "/products", selection });
  const run = await startRun(analyst, s.plan!.id);
  return run.steps.find((x) => x.capability === "products.compare")!.output as Out;
}

describe("comparison", () => {
  it("names a leader per metric and no overall winner", async () => {
    const o = await compare("Compare our top 3 best-selling headphones by revenue and rating");
    expect(o.overall).toBeUndefined();
    expect(o.products).toHaveLength(3);
    for (const m of o.metrics) expect(o.products.map((p) => p.id)).toContain(o.leaders[m]);
    expect(o.selectedBy.kind).toBe("ranking");
  });

  it("'compare these three' uses exactly the selected products", async () => {
    const picks = await db.select({ id: schema.products.id }).from(schema.products).orderBy(asc(schema.products.id)).limit(3);
    const sel = picks.map((p) => ({ type: "product" as const, id: p.id }));
    const o = await compare("Compare these three", sel);
    expect(o.products.map((p) => p.id).sort()).toEqual(picks.map((p) => p.id).sort());
    expect(o.selectedBy.kind).toBe("selection");
  });
});
