/**
 * The overview's headline figures must never read ₹0 for a fresh visitor, whatever the time of day:
 * they use rolling 24-hour windows, not the calendar day, which is nearly empty just after midnight IST.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { db, dbReady } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import { getOverview } from "./overview";

beforeAll(async () => {
  await dbReady();
});

describe("overview figures around midnight IST", () => {
  // 00:05 IST on 5 Dec 2026 is 18:35 UTC on 4 Dec.
  for (const [label, at] of [
    ["00:05 IST", new Date(Date.UTC(2026, 11, 4, 18, 35))],
    ["14:00 IST", new Date(Date.UTC(2026, 11, 5, 8, 30))],
  ] as const) {
    it(`a sandbox seeded at ${label} shows revenue, orders and failed payments`, async () => {
      await resetAndSeed(db, at);
      const { kpis } = await getOverview(at);
      expect(kpis.revenueToday).toBeGreaterThan(0);
      expect(kpis.ordersToday).toBeGreaterThan(0);
      expect(kpis.failedToday).toBe(27);
    });
  }
});
