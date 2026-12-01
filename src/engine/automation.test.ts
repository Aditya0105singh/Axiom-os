/**
 * Automation hub: the kill switch really blocks writes, and autonomy levels are derived honestly.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, count, eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { getEngineControl, setEngineControl } from "@/server/services/control";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, listApprovals, startRun, submitObjective } from "./pipeline";
import { CAPABILITIES, getCapability } from "./registry";
import { DOMAINS, capabilityAutonomy, domainAutonomy, domainOf } from "./domains";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser, ops: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;
const pause = (until: string | null = null) => setEngineControl({ paused: true, until, reason: "test", by: "usr_ops", byName: "Priya Nair", at: new Date().toISOString() });

beforeAll(async () => {
  await dbReady();
  [finance, ops] = await Promise.all([user("usr_finance"), user("usr_ops")]);
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("kill switch", () => {
  it("blocks mutating steps but still lets reads run", async () => {
    await pause();
    const s = await submitObjective(ops, "Find products that can't fulfil paid orders and prepare replenishment requests", { route: "/workspace" });
    const run = await startRun(ops, s.plan!.id);
    const write = run.steps.find((x) => x.capability === "inventory.create_restock_draft")!;
    expect(write.status).toBe("blocked");
    expect(run.steps.find((x) => x.capability === "inventory.check_stock")!.status).toBe("succeeded");
    expect(Number((await db.select({ n: count() }).from(schema.restockDrafts))[0].n)).toBe(0);
    const [denied] = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.action, "inventory.create_restock_draft"), eq(schema.auditEvents.authorization, "denied")));
    expect(denied.detail).toMatch(/Writes are paused by Priya Nair/);
  });

  it("an approval decided while paused charges nothing", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    await startRun(finance, s.plan!.id);
    const [apr] = (await listApprovals(finance)).filter((a) => a.decision === "pending");
    await pause();
    await decideApproval(finance, apr.id, "approved");
    expect(Number((await db.select({ n: count() }).from(schema.gatewayAttempts))[0].n)).toBe(0);
  });

  it("a timed pause ends on its own and a reset clears it", async () => {
    await pause(new Date(Date.now() - 1000).toISOString());
    expect((await getEngineControl()).paused).toBe(false);
    await pause();
    await resetAndSeed(db);
    expect((await getEngineControl()).paused).toBe(false);
  });
});

describe("autonomy levels", () => {
  it("every registered capability belongs to exactly one domain", () => {
    for (const c of CAPABILITIES) expect(domainOf(c.id), c.id).not.toBeNull();
    const all = DOMAINS.flatMap((d) => d.capabilities);
    expect(new Set(all).size).toBe(all.length);
  });

  it("money never moves above 'approve first', and reads never claim to write", () => {
    expect(capabilityAutonomy(getCapability("payments.retry"))).toBe("approve_first");
    for (const c of CAPABILITIES) {
      const a = capabilityAutonomy(c);
      if (!c.mutates && !c.approval) expect(["observe", "recommend"]).toContain(a);
      expect(a).not.toBe("autonomous");
    }
    expect(domainAutonomy(DOMAINS.find((d) => d.id === "payments")!)).toBe("approve_first");
  });
});
