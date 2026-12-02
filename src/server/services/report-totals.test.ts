/**
 * A8: the sales report's numbers reconcile. Money is summed in paise, categories add up to the headline
 * exactly, the CSV carries the same figures as the screen, and "last month" in January means December.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { startRun, submitObjective } from "@/engine/pipeline";
import { getReport, reportToCsv, type ReportData } from "./reports";
import { periodDisplay, resolveRange } from "./time";

let manager: CurrentUser;
beforeAll(async () => {
  await dbReady();
  manager = (await db.select().from(schema.users).where(eq(schema.users.id, "usr_ops")))[0] as CurrentUser;
});
beforeEach(async () => {
  await resetAndSeed(db);
});

describe("sales report totals", () => {
  it("categories sum to the headline in paise, verify passes, and the CSV matches the screen", async () => {
    const s = await submitObjective(manager, "Prepare last month's sales report with category performance and refunds, and export it as CSV", { route: "/workspace" });
    expect(s.compile.status).toBe("compiled");
    const run = await startRun(manager, s.plan!.id);
    if (run.status !== "succeeded") throw new Error(JSON.stringify(run.steps.map((x) => [x.capability, x.status, x.verification, x.error])))
    const agg = run.steps.find((x) => x.capability === "reports.aggregate")!;
    expect(agg.verification?.passed).toBe(true);
    const d = agg.output as ReportData;
    expect(Number.isInteger(d.revenuePaise)).toBe(true);
    expect(d.categories.reduce((a, c) => a + c.revenuePaise!, 0)).toBe(d.revenuePaise);
    expect(d.revenue).toBe(d.revenuePaise! / 100);
    expect(d.period.display).toMatch(/^\d{1,2}–\d{1,2} [A-Z][a-z]{2} \d{4} · IST$/);

    const exp = run.steps.find((x) => x.capability === "reports.export")!;
    expect(exp.verification?.passed).toBe(true);
    const stored = (await getReport((exp.output as { reportId: string }).reportId))!;
    const csv = reportToCsv(stored.data);
    expect(csv).toContain(`Revenue (INR),${d.revenue.toFixed(2)}`);
    expect(csv).toContain(`Orders,${d.orders}`);
    for (const c of d.categories) expect(csv).toContain(`${c.category},${c.revenue.toFixed(2)},${c.units}`);
    expect(csv).toContain(d.period.display!);
  });
});

describe("report period", () => {
  it("last month, asked in January, is December of the previous year", () => {
    const r = resolveRange("last_month", new Date("2027-01-15T06:00:00Z"));
    expect(r.from.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(r.label).toBe("December 2026");
    expect(periodDisplay(r.from, r.to)).toBe("1–31 Dec 2026 · IST");
  });

  it("just after midnight IST on 1 Jan still counts as January", () => {
    const r = resolveRange("last_month", new Date("2026-12-31T18:45:00Z"));
    expect(r.label).toBe("December 2026");
  });

  it("November is 1–30 Nov", () => {
    const r = resolveRange("last_month", new Date("2026-12-02T06:00:00Z"));
    expect(periodDisplay(r.from, r.to)).toBe("1–30 Nov 2026 · IST");
  });
});
