import { beforeAll, describe, expect, it } from "vitest";
import { count, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { CHALLENGE_IDS, runChallenge } from "./challenges";

describe("challenge lab", () => {
  beforeAll(async () => {
    await dbReady();
  });

  it.each(CHALLENGE_IDS)("challenge %s passes in an isolated sandbox", async (id) => {
    const r = await runChallenge(id);
    if (!r.passed) console.error(id, r.actual, JSON.stringify(r.evidence));
    expect(r.passed).toBe(true);
  });

  it("never touches the shared demo database", async () => {
    const before = Number((await db.select({ n: count() }).from(schema.workflowRuns))[0].n);
    const payBefore = await db.select().from(schema.payments).where(eq(schema.payments.status, "failed"));
    await runChallenge("api_failure");
    await runChallenge("duplicate");
    expect(Number((await db.select({ n: count() }).from(schema.workflowRuns))[0].n)).toBe(before);
    expect((await db.select().from(schema.payments).where(eq(schema.payments.status, "failed"))).length).toBe(payBefore.length);
  });
});
