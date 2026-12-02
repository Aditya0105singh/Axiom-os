/** Workspace policy: a rejection must carry a reason while "Require a reason to reject" is on. */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { setPolicies } from "@/server/services/policy-settings";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, listApprovals, startRun, submitObjective } from "./pipeline";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser;

beforeAll(async () => {
  await dbReady();
  finance = (await db.select().from(schema.users).where(eq(schema.users.id, "usr_finance")))[0] as CurrentUser;
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("approval policy", () => {
  it("refuses a rejection without a reason while the policy is on, allows it when off", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    await startRun(finance, s.plan!.id);
    const [apr] = await listApprovals(finance);
    await expect(decideApproval(finance, apr.id, "rejected")).rejects.toThrow(/reason/);
    await setPolicies({ requireRejectReason: false });
    expect((await decideApproval(finance, apr.id, "rejected")).approval.decision).toBe("rejected");
  });
});
