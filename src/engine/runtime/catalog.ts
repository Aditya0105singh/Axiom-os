import "server-only";
import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { schema } from "@/server/db";
import { listProducts } from "@/server/services/products";
import { reportToCsv, type ReportData } from "@/server/services/reports";
import { periodDisplay } from "@/server/services/time";
import { rangeToDates } from "../compiler";
import type { Implementation, RunCtx } from "./types";

const { orders, orderItems, products, payments, reports, inventory, restockDrafts } = schema;
const SOLD = ["paid", "shipped", "delivered", "refunded"] as const;
const REVENUE = ["paid", "shipped", "delivered"] as const;

type ProductRow = Awaited<ReturnType<typeof listProducts>>["rows"][number];

const stable = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v);

const rangeOf = (ctx: RunCtx) => (ctx.intent.scope.range ? rangeToDates(ctx.intent.scope.range, ctx.now) : undefined);

/** Metric direction: which value "wins" a comparison. */
const BETTER: Record<string, "high" | "low"> = { revenue: "high", units: "high", price: "low", margin: "high", return_rate: "low", rating: "high" };
const metricValue = (p: ProductRow, m: string) =>
  m === "revenue" ? p.revenue : m === "units" ? p.units : m === "price" ? p.price : m === "margin" ? p.margin : m === "return_rate" ? p.returnRate : p.rating;

export const catalogImpl: Record<string, Implementation> = {
  "products.resolve": {
    async run(ctx) {
      const s = ctx.intent.scope;
      const pinned = s.productIds?.length ? s.productIds : ctx.appContext.selection.filter((x) => x.type === "product").map((x) => x.id);
      const { rows } = await listProducts(
        pinned.length ? { ids: pinned } : { category: s.category, q: s.productQuery },
        { pageSize: pinned.length || s.topN || 3, sort: s.rankBy ?? "revenue", range: rangeOf(ctx) },
      );
      return {
        output: { productIds: rows.map((r) => r.id), products: rows.map((r) => ({ id: r.id, name: r.name, sku: r.sku, category: r.category })), rankedBy: s.rankBy ?? "revenue" },
        summary: `Resolved ${rows.length} product${rows.length === 1 ? "" : "s"}: ${rows.map((r) => r.name).join(", ")}`,
        resourceType: "product",
        resourceIds: rows.map((r) => r.id),
      };
    },
    async verify(ctx, r) {
      const ids = (r.output as { productIds: string[] }).productIds;
      const [{ n }] = await ctx.db.select({ n: count() }).from(products).where(inArray(products.id, ids.length ? ids : ["__none__"]));
      const wanted = ctx.intent.scope.productIds?.length ?? ctx.intent.scope.topN ?? 3;
      return { passed: Number(n) === ids.length && ids.length >= Math.min(2, wanted), detail: `${n} of ${ids.length} resolved products exist; at least 2 needed to compare` };
    },
  },

  "products.compare": {
    async run(ctx) {
      const ids = (ctx.outputs["products.resolve"] as { productIds: string[] } | undefined)?.productIds ?? ctx.intent.scope.productIds ?? [];
      const { rows } = await listProducts({ ids }, { pageSize: ids.length || 1, sort: ctx.intent.scope.rankBy ?? "revenue", range: rangeOf(ctx) });
      const metrics = ctx.intent.scope.metrics ?? ["revenue", "units", "price", "margin", "return_rate", "rating"];
      const leaders: Record<string, string> = {};
      for (const m of metrics) {
        const sorted = [...rows].sort((a, b) => (BETTER[m] === "high" ? metricValue(b, m) - metricValue(a, m) : metricValue(a, m) - metricValue(b, m)));
        if (sorted[0]) leaders[m] = sorted[0].id;
      }
      // No overall winner: metrics have no agreed weighting, so each metric names its own leader.
      const resolved = ctx.outputs["products.resolve"] as { rankedBy?: string } | undefined;
      const pinned = !!ctx.intent.scope.productIds?.length || ctx.appContext.selection.some((x) => x.type === "product");
      const selectedBy = pinned ? { kind: "selection" as const } : { kind: "ranking" as const, metric: resolved?.rankedBy ?? ctx.intent.scope.rankBy ?? "revenue", top: rows.length };
      const nameOf = (id: string) => rows.find((r) => r.id === id)?.name ?? id;
      return {
        output: {
          metrics,
          better: BETTER,
          products: rows.map((p) => ({ id: p.id, name: p.name, sku: p.sku, category: p.category, brand: p.brand, revenue: p.revenue, units: p.units, price: p.price, margin: p.margin, return_rate: p.returnRate, rating: p.rating, reviewCount: p.reviewCount, onHand: p.onHand })),
          leaders,
          selectedBy,
          period: rangeOf(ctx)?.label ?? "All time",
        },
        summary: rows.length
          ? `Compared ${rows.length} products on ${metrics.length} metrics: ${metrics.map((m) => `${m.replace("_", " ")} led by ${nameOf(leaders[m])}`).join("; ")}`
          : "Nothing to compare",
        resourceType: "product",
        resourceIds: rows.map((r) => r.id),
      };
    },
    async verify(_ctx, r) {
      const o = r.output as { products: Record<string, unknown>[]; metrics: string[] };
      const complete = o.products.every((p) => o.metrics.every((m) => typeof p[m] === "number" && Number.isFinite(p[m] as number)));
      return { passed: o.products.length >= 2 && complete, detail: `${o.products.length} products × ${o.metrics.length} metrics computed` };
    },
  },

  "reports.aggregate": {
    async run(ctx) {
      const r = rangeOf(ctx)!;
      const cat = ctx.intent.scope.category;
      const inRange = and(gte(orders.createdAt, r.from), lt(orders.createdAt, r.to));
      const catCond = cat ? eq(products.category, cat) : undefined;
      const [totals] = await ctx.db
        .select({
          revenuePaise: sql<string>`coalesce(sum(round(${orders.total} * 100)) filter (where ${inArray(orders.status, [...REVENUE])}),0)::bigint`,
          orders: sql<number>`count(*) filter (where ${inArray(orders.status, [...REVENUE])})::int`,
          refunds: sql<number>`count(*) filter (where ${eq(orders.status, "refunded")})::int`,
          refundPaise: sql<string>`coalesce(sum(round(${orders.total} * 100)) filter (where ${eq(orders.status, "refunded")}),0)::bigint`,
          cancelled: sql<number>`count(*) filter (where ${eq(orders.status, "cancelled")})::int`,
        })
        .from(orders)
        .where(cat ? and(inRange, sql`exists (select 1 from ${orderItems} oi join ${products} p on p.id = oi.product_id where oi.order_id = ${orders.id} and p.category = ${cat})`) : inRange);
      const byCategory = await ctx.db
        .select({
          category: products.category,
          revenuePaise: sql<string>`coalesce(sum(${orderItems.qty} * round(${orderItems.unitPrice} * 100)) filter (where ${inArray(orders.status, [...REVENUE])}),0)::bigint`,
          units: sql<number>`coalesce(sum(${orderItems.qty}) filter (where ${inArray(orders.status, [...SOLD])}),0)::int`,
          returned: sql<number>`coalesce(sum(${orderItems.returnedQty}),0)::int`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .innerJoin(products, eq(products.id, orderItems.productId))
        .where(and(inRange, catCond))
        .groupBy(products.category)
        .orderBy(sql`2 desc`);
      const [fail] = await ctx.db
        .select({ n: count(), paise: sql<string>`coalesce(sum(round(${payments.amount} * 100)),0)::bigint` })
        .from(payments)
        .where(and(eq(payments.status, "failed"), gte(payments.createdAt, r.from), lt(payments.createdAt, r.to)));
      // Money is summed in integer paise and converted once, so category lines add up to the headline exactly.
      const categories = byCategory.map(({ revenuePaise, ...c }) => ({ ...c, revenuePaise: Number(revenuePaise), revenue: Number(revenuePaise) / 100, returnRate: c.units ? c.returned / c.units : 0 }));
      const revenuePaise = Number(totals.revenuePaise);
      const revenue = revenuePaise / 100;
      const report = {
        title: `Sales report${cat ? ` · ${cat}` : ""} · ${r.label}`,
        period: { label: r.label, display: periodDisplay(r.from, r.to), timezone: "Asia/Kolkata", from: r.from.toISOString(), to: r.to.toISOString() },
        filters: { revenueStatuses: [...REVENUE], soldStatuses: [...SOLD], category: cat ?? null },
        revenue,
        revenuePaise,
        orders: totals.orders,
        aov: totals.orders ? Math.round(revenuePaise / totals.orders) / 100 : 0,
        refunds: totals.refunds,
        refundAmount: Number(totals.refundPaise) / 100,
        cancelled: totals.cancelled,
        failedPayments: Number(fail.n),
        failedAmount: Number(fail.paise) / 100,
        categories,
      };
      return { output: report, summary: `${report.title}: ₹${Math.round(revenue).toLocaleString("en-IN")} from ${report.orders} orders` };
    },
    async verify(ctx, r) {
      const o = r.output as { revenuePaise: number; period: { from: string; to: string; timezone: string }; filters: { revenueStatuses: string[] }; categories: { revenuePaise: number }[] };
      const range = rangeOf(ctx)!;
      const checks = [
        { ok: o.period.from === range.from.toISOString() && o.period.to === range.to.toISOString() && o.period.timezone === "Asia/Kolkata", what: "period and timezone (IST)" },
        { ok: o.filters.revenueStatuses.join() === REVENUE.join(), what: "status filter (paid, shipped, delivered)" },
      ];
      if (!ctx.intent.scope.category) {
        const lines = o.categories.reduce((a, c) => a + c.revenuePaise, 0);
        checks.push({ ok: lines === o.revenuePaise, what: `categories sum to the total (₹${(lines / 100).toLocaleString("en-IN")} = ₹${(o.revenuePaise / 100).toLocaleString("en-IN")})` });
      }
      const failed = checks.filter((c) => !c.ok);
      return { passed: failed.length === 0, detail: failed.length ? `Failed: ${failed.map((c) => c.what).join("; ")}` : `Checked ${checks.map((c) => c.what).join("; ")}` };
    },
  },

  "reports.export": {
    async run(ctx) {
      const data = ctx.outputs["reports.aggregate"] as { title: string };
      const id = `rpt_${ctx.runId}`;
      await ctx.db
        .insert(reports)
        .values({ id, userId: ctx.actor.id, title: data.title, params: { scope: ctx.intent.scope }, data, workflowRunId: ctx.runId, createdAt: ctx.now })
        .onConflictDoNothing();
      const format = ctx.intent.scope.exportFormat ?? "csv";
      return {
        output: { reportId: id, format, csvUrl: `/api/reports/${id}/csv`, viewUrl: `/reports/${id}` },
        summary: `Saved "${data.title}" (${format.toUpperCase()})`,
        resourceType: "report",
        resourceIds: [id],
        before: null,
        after: { report: id },
      };
    },
    async verify(ctx, r) {
      const o = r.output as { reportId: string };
      const [row] = await ctx.db.select({ data: reports.data }).from(reports).where(eq(reports.id, o.reportId));
      const agg = ctx.outputs["reports.aggregate"] as ReportData;
      const stored = row?.data as ReportData | undefined;
      if (!stored) return { passed: false, detail: "Report not found after export" };
      // jsonb does not keep key order, so compare a key-sorted form plus the CSV itself.
      const same = stable(stored) === stable(agg) && reportToCsv(stored) === reportToCsv(agg);
      return { passed: same, detail: same ? "Stored report and its CSV match the figures on screen" : "Stored report differs from the computed figures" };
    },
  },

  "inventory.check_stock": {
    async run(ctx) {
      const cat = ctx.intent.scope.category;
      const rows = await ctx.db
        .select({ id: products.id, name: products.name, sku: products.sku, category: products.category, onHand: inventory.onHand, reserved: inventory.reserved, reorderPoint: inventory.reorderPoint })
        .from(inventory)
        .innerJoin(products, eq(products.id, inventory.productId))
        .where(cat ? eq(products.category, cat) : undefined);
      return { output: { stock: rows, total: rows.length }, summary: `Checked stock for ${rows.length} products`, resourceType: "product", resourceIds: [] };
    },
    async verify(ctx, r) {
      const cat = ctx.intent.scope.category;
      const [{ n }] = await ctx.db.select({ n: count() }).from(products).where(cat ? eq(products.category, cat) : undefined);
      const got = (r.output as { total: number }).total;
      return { passed: Number(n) === got, detail: `Stock read for ${got} of ${n} products in scope` };
    },
  },

  "inventory.create_restock_draft": {
    async run(ctx) {
      const { shortages } = ctx.outputs["inventory.calculate_shortage"] as { shortages: { id: string; name: string; sku: string; shortBy: number; affectedOrders: number }[] };
      if (!shortages.length) return { output: { drafts: [], units: 0, cost: 0 }, summary: "No shortages, so no restock drafts were needed", halt: "Nothing to restock" };
      const stock = await ctx.db
        .select({ id: products.id, cost: products.cost, reorderPoint: inventory.reorderPoint })
        .from(products)
        .innerJoin(inventory, eq(inventory.productId, products.id))
        .where(inArray(products.id, shortages.map((x) => x.id)));
      const byId = new Map(stock.map((x) => [x.id, x]));
      const rows = shortages.map((sh) => {
        const p = byId.get(sh.id)!;
        const quantity = sh.shortBy + p.reorderPoint; // cover paid orders, then restore the buffer
        return {
          id: `rsd_${ctx.runId}_${sh.id}`,
          productId: sh.id,
          quantity,
          unitCost: p.cost,
          reason: `Short ${sh.shortBy} for ${sh.affectedOrders} paid order(s); +${p.reorderPoint} reorder buffer`,
          status: "draft" as const,
          createdBy: ctx.actor.id,
          workflowRunId: ctx.runId,
          createdAt: ctx.now,
        };
      });
      await ctx.db.insert(restockDrafts).values(rows).onConflictDoNothing();
      const cost = rows.reduce((a, r) => a + r.quantity * r.unitCost, 0);
      return {
        output: { drafts: rows.map((r) => ({ ...r, name: shortages.find((x) => x.id === r.productId)!.name, sku: shortages.find((x) => x.id === r.productId)!.sku, total: r.quantity * r.unitCost })), units: rows.reduce((a, r) => a + r.quantity, 0), cost },
        summary: `Drafted ${rows.length} restock orders (${rows.reduce((a, r) => a + r.quantity, 0)} units, ₹${Math.round(cost).toLocaleString("en-IN")} at cost)`,
        resourceType: "restock_draft",
        resourceIds: rows.map((r) => r.id),
        before: null,
        after: rows.map((r) => ({ id: r.id, product: r.productId, quantity: r.quantity })),
      };
    },
    async verify(ctx, r) {
      const o = r.output as { drafts: { id: string }[] };
      if (!o.drafts.length) return { passed: true, detail: "No drafts expected" };
      const [{ n }] = await ctx.db.select({ n: count() }).from(restockDrafts).where(eq(restockDrafts.workflowRunId, ctx.runId));
      return { passed: Number(n) === o.drafts.length, detail: `${n} drafts stored for this run, expected ${o.drafts.length}` };
    },
  },

  "inventory.calculate_shortage": {
    async run(ctx) {
      const { stock } = ctx.outputs["inventory.check_stock"] as { stock: { id: string; name: string; sku: string; category: string; onHand: number; reserved: number }[] };
      const short = stock.filter((s) => s.onHand < s.reserved).map((s) => ({ ...s, shortBy: s.reserved - s.onHand }));
      const ids = short.map((s) => s.id);
      const affected = ids.length
        ? await ctx.db
            .select({ productId: orderItems.productId, orders: sql<number>`count(distinct ${orders.id})::int` })
            .from(orderItems)
            .innerJoin(orders, eq(orders.id, orderItems.orderId))
            .where(and(inArray(orderItems.productId, ids), eq(orders.status, "paid")))
            .groupBy(orderItems.productId)
        : [];
      const byId = new Map(affected.map((a) => [a.productId, a.orders]));
      const rows = short.map((s) => ({ ...s, affectedOrders: byId.get(s.id) ?? 0 })).sort((a, b) => b.shortBy - a.shortBy);
      return {
        output: { shortages: rows, units: rows.reduce((a, r) => a + r.shortBy, 0), orders: rows.reduce((a, r) => a + r.affectedOrders, 0) },
        summary: rows.length ? `${rows.length} products short by ${rows.reduce((a, r) => a + r.shortBy, 0)} units across ${rows.reduce((a, r) => a + r.affectedOrders, 0)} paid orders` : "No shortages",
        resourceType: "product",
        resourceIds: ids,
      };
    },
    async verify(ctx, r) {
      const o = r.output as { shortages: unknown[] };
      const cat = ctx.intent.scope.category;
      const [{ n }] = await ctx.db
        .select({ n: count() })
        .from(inventory)
        .innerJoin(products, eq(products.id, inventory.productId))
        .where(and(sql`${inventory.onHand} < ${inventory.reserved}`, cat ? eq(products.category, cat) : undefined));
      return { passed: Number(n) === o.shortages.length, detail: `Independent query finds ${n} short products; step found ${o.shortages.length}` };
    },
  },
};
