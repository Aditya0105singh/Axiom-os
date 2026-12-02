import "server-only";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, lt, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DateRange } from "./time";
import { retryEligibility } from "./payments";

const { orders, customers, orderItems, products, payments } = schema;

export type OrderFilter = { status?: (typeof schema.ORDER_STATUSES)[number]; q?: string; range?: DateRange; customerId?: string; city?: string; minTotal?: number };

function where(f: OrderFilter): SQL | undefined {
  const c: SQL[] = [];
  if (f.status) c.push(eq(orders.status, f.status));
  if (f.range) c.push(gte(orders.createdAt, f.range.from), lt(orders.createdAt, f.range.to));
  if (f.customerId) c.push(eq(orders.customerId, f.customerId));
  if (f.city) c.push(eq(customers.city, f.city));
  if (f.minTotal) c.push(gte(orders.total, f.minTotal));
  if (f.q) {
    const q = f.q.trim().replace(/^#/, "");
    const asNum = Number(q);
    c.push(
      or(
        ilike(customers.name, `%${q}%`),
        ilike(customers.email, `%${q}%`),
        Number.isInteger(asNum) && asNum > 0 ? eq(orders.number, asNum) : sql`false`,
      )!,
    );
  }
  return c.length ? and(...c) : undefined;
}

export async function listOrders(f: OrderFilter, opts: { page?: number; pageSize?: number } = {}) {
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page ?? 1);
  const w = where(f);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: orders.id,
        number: orders.number,
        status: orders.status,
        total: orders.total,
        createdAt: orders.createdAt,
        customerId: customers.id,
        customerName: customers.name,
        city: customers.city,
        items: sql<number>`(select coalesce(sum(${orderItems.qty}),0)::int from ${orderItems} where ${orderItems.orderId} = ${orders.id})`,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(w)
      .orderBy(desc(orders.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(orders).innerJoin(customers, eq(customers.id, orders.customerId)).where(w),
  ]);
  return { rows, total, page, pageSize };
}

export async function getOrder(idOrNumber: string) {
  const asNum = Number(idOrNumber.replace(/^#/, ""));
  const cond = Number.isInteger(asNum) && asNum > 0 ? eq(orders.number, asNum) : eq(orders.id, idOrNumber);
  const [o] = await db
    .select({ order: orders, customer: customers })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(cond)
    .limit(1);
  if (!o) return null;
  const [items, pays] = await Promise.all([
    db
      .select({ id: orderItems.id, qty: orderItems.qty, unitPrice: orderItems.unitPrice, returnedQty: orderItems.returnedQty, productId: products.id, name: products.name, sku: products.sku, category: products.category })
      .from(orderItems)
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, o.order.id)),
    db.select().from(payments).where(eq(payments.orderId, o.order.id)).orderBy(desc(payments.createdAt)),
  ]);
  const payIds = pays.map((p) => p.id);
  const none = ["__none__"];
  const [attempts, orderTasks, touched] = await Promise.all([
    db.select().from(schema.gatewayAttempts).where(inArray(schema.gatewayAttempts.paymentId, payIds.length ? payIds : none)).orderBy(asc(schema.gatewayAttempts.createdAt)),
    db
      .select()
      .from(schema.tasks)
      .where(
        or(
          and(eq(schema.tasks.entityType, "payment"), inArray(schema.tasks.entityId, payIds.length ? payIds : none)),
          and(eq(schema.tasks.entityType, "order"), eq(schema.tasks.entityId, o.order.id)),
        ),
      )
      .orderBy(desc(schema.tasks.createdAt)),
    // Runs that touched this order or one of its payments, from the audit trail (resource ids are comma-joined).
    db
      .selectDistinct({ runId: schema.auditEvents.runId })
      .from(schema.auditEvents)
      .where(
        and(
          isNotNull(schema.auditEvents.runId),
          or(...[o.order.id, ...payIds].map((id) => sql`${schema.auditEvents.resourceId} like ${`%${id}%`}`)),
        ),
      )
      .limit(20),
  ]);
  const runIds = [...new Set([...touched.map((t) => t.runId!), ...orderTasks.map((t) => t.workflowRunId).filter((x): x is string => !!x)])];
  const runs = runIds.length
    ? await db
        .select({ id: schema.workflowRuns.id, status: schema.workflowRuns.status, createdAt: schema.workflowRuns.createdAt, text: schema.intentRequests.text })
        .from(schema.workflowRuns)
        .innerJoin(schema.intentRequests, eq(schema.intentRequests.id, schema.workflowRuns.intentId))
        .where(inArray(schema.workflowRuns.id, runIds))
        .orderBy(desc(schema.workflowRuns.createdAt))
        .limit(8)
    : [];
  return {
    ...o,
    items,
    payments: pays.map((p) => ({ ...p, eligibility: retryEligibility(p, o.order.status), attempts: attempts.filter((a) => a.paymentId === p.id) })),
    tasks: orderTasks,
    runs,
  };
}

/** Fulfilment is not the same as payment: derived from the order status so the two are never conflated. */
export function fulfilmentOf(status: (typeof schema.ORDER_STATUSES)[number]): { label: string; tone: "neutral" | "info" | "success" | "danger" | "warning" } {
  switch (status) {
    case "shipped":
      return { label: "Shipped", tone: "info" };
    case "delivered":
      return { label: "Delivered", tone: "success" };
    case "cancelled":
      return { label: "Cancelled", tone: "danger" };
    case "refunded":
      return { label: "Returned · refunded", tone: "warning" };
    case "paid":
      return { label: "Ready to ship", tone: "neutral" };
    default:
      return { label: "On hold until paid", tone: "neutral" };
  }
}

/** Distinct customer cities, for the Orders city filter. */
export async function listOrderCities(): Promise<string[]> {
  const rows = await db.selectDistinct({ city: customers.city }).from(customers).orderBy(customers.city);
  return rows.map((r) => r.city).filter(Boolean) as string[];
}
