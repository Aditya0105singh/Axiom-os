import "server-only";
import { and, asc, count, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DateRange } from "./time";

const { payments, orders, customers } = schema;

export { RETRYABLE_CODES, MAX_RETRIES, retryEligibility, type Eligibility } from "@/server/rules/payments";
import { RETRYABLE_CODES, retryEligibility } from "@/server/rules/payments";

export type PaymentFilter = {
  status?: (typeof schema.PAYMENT_STATUSES)[number];
  failureCode?: (typeof schema.FAILURE_CODES)[number];
  range?: DateRange;
  orderId?: string;
  ids?: string[];
  method?: (typeof schema.payments.$inferSelect)["method"];
  minAmount?: number;
  city?: string;
};

function where(f: PaymentFilter): SQL | undefined {
  const c: SQL[] = [];
  if (f.status) c.push(eq(payments.status, f.status));
  if (f.failureCode) c.push(eq(payments.failureCode, f.failureCode));
  if (f.range) c.push(gte(payments.createdAt, f.range.from), lt(payments.createdAt, f.range.to));
  if (f.orderId) c.push(eq(payments.orderId, f.orderId));
  if (f.method) c.push(eq(payments.method, f.method));
  if (f.minAmount) c.push(gte(payments.amount, f.minAmount));
  if (f.city) c.push(eq(customers.city, f.city));
  if (f.ids) c.push(sql`${payments.id} in ${f.ids.length ? f.ids : ["__none__"]}`);
  return c.length ? and(...c) : undefined;
}

export type PaymentRow = Awaited<ReturnType<typeof listPayments>>["rows"][number];

export async function listPayments(f: PaymentFilter, opts: { page?: number; pageSize?: number; sort?: "newest" | "amount" } = {}) {
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page ?? 1);
  const w = where(f);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: payments.id,
        orderId: payments.orderId,
        orderNumber: orders.number,
        orderStatus: orders.status,
        customerId: customers.id,
        customerName: customers.name,
        amount: payments.amount,
        method: payments.method,
        status: payments.status,
        failureCode: payments.failureCode,
        retryCount: payments.retryCount,
        gatewayRef: payments.gatewayRef,
        version: payments.version,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
      })
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(w)
      .orderBy(opts.sort === "amount" ? desc(payments.amount) : desc(payments.createdAt), asc(payments.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(payments).innerJoin(orders, eq(orders.id, payments.orderId)).innerJoin(customers, eq(customers.id, orders.customerId)).where(w),
  ]);
  return {
    rows: rows.map((r) => ({ ...r, eligibility: retryEligibility(r, r.orderStatus) })),
    total,
    page,
    pageSize,
  };
}

export async function failureBreakdown(range: DateRange) {
  const rows = await db
    .select({ code: payments.failureCode, n: count(), amount: sql<number>`coalesce(sum(${payments.amount}),0)::float` })
    .from(payments)
    .where(and(eq(payments.status, "failed"), gte(payments.createdAt, range.from), lt(payments.createdAt, range.to)))
    .groupBy(payments.failureCode)
    .orderBy(desc(count()));
  return rows.map((r) => ({ code: r.code ?? "unknown", count: Number(r.n), amount: Number(r.amount), retryable: RETRYABLE_CODES.has(r.code ?? "") }));
}

export async function getPayment(id: string) {
  const { rows } = await listPayments({ ids: [id] }, { pageSize: 1 });
  return rows[0] ?? null;
}
