import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DateRange } from "./time";

const { products, inventory, orderItems, orders } = schema;

const SOLD_STATUSES = ["paid", "shipped", "delivered", "refunded"] as const;

export type ProductFilter = { category?: string; q?: string; ids?: string[]; shortOnly?: boolean; maxPrice?: number };
export type ProductSort = "revenue" | "units" | "rating" | "price" | "name";

function where(f: ProductFilter): SQL | undefined {
  const c: SQL[] = [];
  if (f.category) c.push(eq(products.category, f.category));
  if (f.q) c.push(or(ilike(products.name, `%${f.q}%`), ilike(products.sku, `%${f.q}%`), ilike(products.brand, `%${f.q}%`))!);
  if (f.ids) c.push(inArray(products.id, f.ids.length ? f.ids : ["__none__"]));
  if (f.maxPrice) c.push(lte(products.price, f.maxPrice));
  if (f.shortOnly) c.push(sql`${inventory.onHand} < ${inventory.reserved}`);
  return c.length ? and(...c) : undefined;
}

/** Sales metrics per product, computed from order lines (optionally within a date range). */
function salesSubquery(range?: DateRange) {
  const conds: SQL[] = [inArray(orders.status, [...SOLD_STATUSES])];
  if (range) conds.push(sql`${orders.createdAt} >= ${range.from} and ${orders.createdAt} < ${range.to}`);
  return db
    .select({
      productId: orderItems.productId,
      units: sql<number>`sum(${orderItems.qty})::int`.as("units"),
      returned: sql<number>`sum(${orderItems.returnedQty})::int`.as("returned"),
      revenue: sql<number>`sum(${orderItems.qty} * ${orderItems.unitPrice})::float`.as("revenue"),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(...conds))
    .groupBy(orderItems.productId)
    .as("sales");
}

export async function listProducts(
  f: ProductFilter,
  opts: { page?: number; pageSize?: number; sort?: ProductSort; range?: DateRange } = {},
) {
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page ?? 1);
  const sales = salesSubquery(opts.range);
  const w = where(f);
  const revenue = sql<number>`coalesce(${sales.revenue}, 0)`;
  const units = sql<number>`coalesce(${sales.units}, 0)`;
  const order =
    opts.sort === "units"
      ? desc(units)
      : opts.sort === "rating"
        ? desc(products.rating)
        : opts.sort === "price"
          ? desc(products.price)
          : opts.sort === "name"
            ? asc(products.name)
            : desc(revenue);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        brand: products.brand,
        category: products.category,
        price: products.price,
        cost: products.cost,
        rating: products.rating,
        reviewCount: products.reviewCount,
        onHand: inventory.onHand,
        reserved: inventory.reserved,
        reorderPoint: inventory.reorderPoint,
        units: sql<number>`coalesce(${sales.units}, 0)::int`,
        returned: sql<number>`coalesce(${sales.returned}, 0)::int`,
        revenue: sql<number>`coalesce(${sales.revenue}, 0)::float`,
      })
      .from(products)
      .innerJoin(inventory, eq(inventory.productId, products.id))
      .leftJoin(sales, eq(sales.productId, products.id))
      .where(w)
      .orderBy(order, asc(products.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(products).innerJoin(inventory, eq(inventory.productId, products.id)).where(w),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r,
      revenue: Number(r.revenue),
      returnRate: r.units > 0 ? r.returned / r.units : 0,
      margin: r.price > 0 ? (r.price - r.cost) / r.price : 0,
      shortage: Math.max(0, r.reserved - r.onHand),
    })),
    total,
    page,
    pageSize,
  };
}

export async function listCategories() {
  const rows = await db.select({ category: products.category, n: count() }).from(products).groupBy(products.category).orderBy(products.category);
  return rows.map((r) => ({ category: r.category, count: Number(r.n) }));
}

/** Product inspector: metrics row, paid orders waiting on it, and restock drafts. */
export async function inspectProduct(id: string) {
  const { rows } = await listProducts({ ids: [id] }, { pageSize: 1 });
  const p = rows[0];
  if (!p) return null;
  const [waiting, drafts] = await Promise.all([
    db
      .select({ number: orders.number, qty: orderItems.qty, createdAt: orders.createdAt })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orderItems.productId, id), eq(orders.status, "paid")))
      .orderBy(desc(orders.createdAt))
      .limit(8),
    db.select().from(schema.restockDrafts).where(eq(schema.restockDrafts.productId, id)).orderBy(desc(schema.restockDrafts.createdAt)).limit(5),
  ]);
  return { product: p, waiting, drafts };
}
