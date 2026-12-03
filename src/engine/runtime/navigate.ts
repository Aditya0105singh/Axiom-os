import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@/server/db";
import { listOrders } from "@/server/services/orders";
import { listPayments } from "@/server/services/payments";
import { listProducts } from "@/server/services/products";
import { rangeToDates } from "../compiler";
import type { Implementation } from "./types";
import { navigationChanges, navigationTarget, type NavChanges } from "../nav-target";

export type NavigationOutput = {
  page: string;
  href: string;
  label: string;
  filters: { key: string; label: string; value: string }[];
  total: number | null;
  /** What this step changed relative to the view the user started from. */
  changes?: NavChanges;
  preview: { id: string; primary: string; secondary: string; value?: string; href?: string }[];
};

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const openView: Implementation<NavigationOutput> = {
    async run(ctx) {
      const s = ctx.intent.scope;
      const page = s.page ?? "overview";
      const range = s.range ? rangeToDates(s.range, ctx.now) : undefined;
      const target = navigationTarget(s);
      const filters = target.filters;
      const qs = new URLSearchParams(target.params).toString();
      const changes = navigationChanges(target, ctx.appContext);
      const withQs = (base: string) => (qs ? `${base}?${qs}` : base);
      let out: NavigationOutput;

      if (page === "order") {
        const [o] = await ctx.db.select({ id: schema.orders.id, number: schema.orders.number, status: schema.orders.status, total: schema.orders.total }).from(schema.orders).where(eq(schema.orders.number, s.orderNumber!));
        if (!o) throw new Error(`Order #${s.orderNumber} doesn't exist`);
        out = { page, href: `/orders/${o.number}`, label: `Order #${o.number}`, filters: [], total: 1, preview: [{ id: o.id, primary: `#${o.number}`, secondary: o.status.replace("_", " "), value: inr(o.total), href: `/orders/${o.number}` }] };
      } else if (page === "orders") {
        const r = await listOrders({ status: s.orderStatus, city: s.city, minTotal: s.minAmount, range }, { pageSize: 5 });
        out = { page, href: withQs("/orders"), label: "Orders", filters, total: r.total, preview: r.rows.map((o) => ({ id: o.id, primary: `#${o.number} · ${o.customerName}`, secondary: `${o.city} · ${o.status.replace("_", " ")}`, value: inr(o.total), href: `/orders/${o.number}` })) };
      } else if (page === "payments") {
        const r = await listPayments({ method: s.method, city: s.city, minAmount: s.minAmount, range }, { pageSize: 5 });
        out = { page, href: withQs("/payments"), label: "Payments", filters, total: r.total, preview: r.rows.map((p) => ({ id: p.id, primary: `${p.id} · ${p.customerName}`, secondary: `${p.method.toUpperCase()} · ${p.status.replace("_", " ")}`, value: inr(p.amount), href: `/orders/${p.orderNumber}` })) };
      } else if (page === "products") {
        const r = await listProducts({ category: s.category, q: s.productQuery, maxPrice: s.maxPrice }, { pageSize: 5 });
        out = { page, href: withQs("/products"), label: "Products", filters, total: r.total, preview: r.rows.map((p) => ({ id: p.id, primary: p.name, secondary: `${p.sku} · ${p.category}`, value: inr(p.price) })) };
      } else {
        const label = { overview: "Overview", approvals: "Approvals", audit: "Audit trail", workspace: "Intent workspace" }[page] ?? "Overview";
        out = { page, href: `/${page === "overview" ? "overview" : page}`, label, filters: [], total: null, preview: [] };
      }

      out.changes = changes;
      return {
        output: out,
        summary: !changes.openedPage
          ? `Stayed on ${out.label}; ${[changes.set.length && `set ${changes.set.join(", ").toLowerCase()}`, changes.cleared.length && `cleared ${changes.cleared.join(", ")}`].filter(Boolean).join("; ") || "no change"}${out.total == null ? "" : `: ${out.total.toLocaleString("en-IN")} result${out.total === 1 ? "" : "s"}`}`
          : out.total == null ? `Opened ${out.label}` : `${out.label}${filters.length ? ` filtered by ${filters.map((f) => f.label.toLowerCase()).join(", ")}` : ""}: ${out.total.toLocaleString("en-IN")} result${out.total === 1 ? "" : "s"}`,
        resourceType: page,
        resourceIds: out.preview.map((p) => p.id),
      };
    },
    async verify(_ctx, r) {
      const o = r.output;
      const allowed = /^\/(overview|orders(\/\d{5})?|payments|products|approvals|audit|workspace)(\?[\w=&%.:\-+]*)?$/.test(o.href);
      return {
        passed: allowed && (o.total == null || o.preview.length === Math.min(5, o.total)),
        detail: allowed ? `Destination ${o.href.split("?")[0]} is an allowed in-app route; preview consistent with ${o.total ?? "n/a"} results` : `Refused unexpected destination ${o.href}`,
      };
    },
};

export const navigateImpl: Record<string, Implementation<NavigationOutput>> = {
  "app.navigate": openView,
  // Same resolution and postcondition; the planner only chooses it when the user is already on the destination page.
  "app.refine_filters": openView,
};
