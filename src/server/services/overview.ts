import "server-only";
import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { resolveRange, startOfDayIST } from "./time";
import { failureBreakdown, paymentStats } from "./payments";

const { orders, payments, inventory, customers } = schema;
const REVENUE_STATUSES = ["paid", "shipped", "delivered"] as const;
const DAY = 86_400_000;

async function revenueBetween(from: Date, to: Date) {
  const [r] = await db
    .select({ revenue: sql<number>`coalesce(sum(${orders.total}),0)::float`, n: count() })
    .from(orders)
    .where(and(inArray(orders.status, [...REVENUE_STATUSES]), gte(orders.createdAt, from), lt(orders.createdAt, to)));
  return { revenue: Number(r.revenue), orders: Number(r.n) };
}

export async function getOverview(now = new Date()) {
  const today = resolveRange("today", now);
  const last24 = resolveRange("24h", now);
  const sevenFrom = new Date(now.getTime() - 7 * DAY);
  const prevSevenFrom = new Date(now.getTime() - 14 * DAY);

  // Rolling 24-hour windows, not the calendar day: just after midnight IST "today" would read ₹0 for any visitor.
  const [todayRev, yRev, week, prevWeek, failedToday, shortages, series, failures, recent, split] = await Promise.all([
    revenueBetween(last24.from, now),
    revenueBetween(new Date(last24.from.getTime() - DAY), last24.from),
    revenueBetween(sevenFrom, now),
    revenueBetween(prevSevenFrom, sevenFrom),
    db
      .select({ n: count(), amount: sql<number>`coalesce(sum(${payments.amount}),0)::float` })
      .from(payments)
      .where(and(eq(payments.status, "failed"), gte(payments.createdAt, last24.from))),
    db.select({ n: count() }).from(inventory).where(sql`${inventory.onHand} < ${inventory.reserved}`),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${orders.createdAt} at time zone 'Asia/Kolkata'), 'YYYY-MM-DD')`,
        revenue: sql<number>`coalesce(sum(${orders.total}) filter (where ${inArray(orders.status, [...REVENUE_STATUSES])}),0)::float`,
        orders: count(),
        failed: sql<number>`count(*) filter (where ${inArray(orders.status, ["payment_failed", "cancelled"])})::int`,
      })
      .from(orders)
      .where(gte(orders.createdAt, startOfDayIST(new Date(now.getTime() - 29 * DAY))))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    failureBreakdown(last24),
    db
      .select({ id: orders.id, number: orders.number, status: orders.status, total: orders.total, createdAt: orders.createdAt, customerName: customers.name })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .orderBy(desc(orders.createdAt))
      .limit(8),
    paymentStats(last24),
  ]);

  const delta = (a: number, b: number) => (b === 0 ? null : (a - b) / b);
  return {
    kpis: {
      revenueToday: todayRev.revenue,
      revenueTodayDelta: delta(todayRev.revenue, yRev.revenue),
      ordersToday: todayRev.orders,
      revenue7d: week.revenue,
      revenue7dDelta: delta(week.revenue, prevWeek.revenue),
      failedToday: Number(failedToday[0].n),
      failedTodayAmount: Number(failedToday[0].amount),
      shortages: Number(shortages[0].n),
    },
    series: series.map((s) => ({ day: s.day, revenue: Number(s.revenue), orders: Number(s.orders), failed: Number(s.failed) })),
    failures,
    /** Same rule as Payments and the engine: reason, retry limit and order state. */
    split: { eligible: split.eligible, eligibleAmount: split.eligibleAmount, eligibleCodes: split.eligibleCodes, review: split.review, reviewAmount: split.reviewAmount, reviewCodes: split.reviewCodes },
    recent,
    range: today,
  };
}
