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

/**
 * Totals for the Payments metric strip, the overview's action queue and Home, all from the one eligibility
 * rule the engine uses (reason, retry limit, order state), so no two screens can disagree on "eligible".
 */
export async function paymentStats(range: DateRange) {
  const rows = await db
    .select({ status: payments.status, failureCode: payments.failureCode, retryCount: payments.retryCount, orderStatus: orders.status, amount: payments.amount })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(gte(payments.createdAt, range.from), lt(payments.createdAt, range.to)));
  let succeeded = 0, failed = 0, eligible = 0, failedAmount = 0, processedAmount = 0, eligibleAmount = 0;
  const eligibleCodes = new Set<string>();
  const reviewCodes = new Set<string>();
  for (const r of rows) {
    processedAmount += r.amount;
    if (r.status === "succeeded") succeeded++;
    if (r.status === "failed") {
      failed++;
      failedAmount += r.amount;
      if (retryEligibility(r, r.orderStatus).eligible) {
        eligible++;
        eligibleAmount += r.amount;
        eligibleCodes.add(r.failureCode ?? "unknown");
      } else reviewCodes.add(r.failureCode ?? "unknown");
    }
  }
  return {
    processed: rows.length,
    processedAmount,
    succeeded,
    failed,
    failedAmount,
    eligible,
    eligibleAmount,
    eligibleCodes: [...eligibleCodes],
    review: failed - eligible,
    reviewAmount: failedAmount - eligibleAmount,
    reviewCodes: [...reviewCodes],
    successRate: rows.length ? succeeded / rows.length : 0,
  };
}

/** Everything the inspector shows for one payment: the row, gateway attempts and audit events that touched it. */
export async function inspectPayment(id: string) {
  const p = await getPayment(id);
  if (!p) return null;
  const [attempts, events] = await Promise.all([
    db.select().from(schema.gatewayAttempts).where(eq(schema.gatewayAttempts.paymentId, id)).orderBy(asc(schema.gatewayAttempts.createdAt)),
    db
      .select({ id: schema.auditEvents.id, action: schema.auditEvents.action, runId: schema.auditEvents.runId, verification: schema.auditEvents.verification, authorization: schema.auditEvents.authorization, detail: schema.auditEvents.detail, createdAt: schema.auditEvents.createdAt })
      .from(schema.auditEvents)
      .where(and(eq(schema.auditEvents.resourceType, "payment"), sql`${schema.auditEvents.resourceId} ~ ${`(^|,)${id}(,|$)`}`))
      .orderBy(desc(schema.auditEvents.createdAt))
      .limit(12),
  ]);
  return { payment: p, attempts, events };
}
