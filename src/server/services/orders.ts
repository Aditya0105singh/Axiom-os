import "server-only";
import { and, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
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
  return {
    ...o,
    items,
    payments: pays.map((p) => ({ ...p, eligibility: retryEligibility(p, o.order.status) })),
  };
}

/** Distinct customer cities, for the Orders city filter. */
export async function listOrderCities(): Promise<string[]> {
  const rows = await db.selectDistinct({ city: customers.city }).from(customers).orderBy(customers.city);
  return rows.map((r) => r.city).filter(Boolean) as string[];
}
