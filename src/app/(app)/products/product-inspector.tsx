import Link from "next/link";
import { inspectProduct } from "@/server/services/products";
import { InspectorShell, Field } from "@/components/inspector/inspector-shell";
import { formatDateTime, formatINR, formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function ProductInspector({ id, closeHref }: { id: string; closeHref: string }) {
  const data = await inspectProduct(id);
  if (!data) {
    return (
      <InspectorShell title="Product not found" closeHref={closeHref}>
        <p className="text-muted-foreground">No product with id {id}.</p>
      </InspectorShell>
    );
  }
  const { product: p, waiting, drafts } = data;
  const available = p.onHand - p.reserved;
  const fill = p.reserved > 0 ? Math.min(1, p.onHand / p.reserved) : 1;
  return (
    <InspectorShell
      title={p.name}
      closeHref={closeHref}
      subtitle={
        <span className="font-mono">
          {p.sku} · {p.brand} · {p.category}
        </span>
      }
    >
      <section className={cn("rounded-lg border px-3 py-2.5", p.shortage > 0 && "border-destructive/40 bg-danger-soft")}>
        <div className="flex items-baseline justify-between">
          <p className="text-xs font-medium">{p.shortage > 0 ? `Short by ${formatNumber(p.shortage)} units` : "Stock covers paid orders"}</p>
          <p className="text-[11px] text-muted-foreground tabular">
            {formatNumber(p.onHand)} on hand · {formatNumber(p.reserved)} reserved
          </p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`On hand covers ${Math.round(fill * 100)}% of reserved units`}>
          <div className={cn("h-full rounded-full", p.shortage > 0 ? "bg-destructive" : "bg-success")} style={{ width: `${fill * 100}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Available after reservations: <span className="tabular">{formatNumber(available)}</span> · reorder point {formatNumber(p.reorderPoint)}
        </p>
        {p.shortage > 0 && (
          <Link
            href={`/workspace?${new URLSearchParams({ q: "Find products that can't fulfil paid orders and prepare replenishment requests", from: "/products" })}`}
            className="mt-2 inline-flex h-7 items-center rounded-md bg-primary px-2.5 text-xs text-primary-foreground"
          >
            Plan restock with AXIOM
          </Link>
        )}
      </section>

      <dl className="divide-y rounded-lg border px-3">
        <Field label="Price">{formatINR(p.price)}</Field>
        <Field label="Unit cost">{formatINR(p.cost)}</Field>
        <Field label="Margin">{formatPercent(p.margin)}</Field>
        <Field label="Units sold">{formatNumber(p.units)}</Field>
        <Field label="Revenue">{formatINR(p.revenue)}</Field>
        <Field label="Return rate">{formatPercent(p.returnRate)}</Field>
        <Field label="Rating">
          {p.rating.toFixed(1)} <span className="text-muted-foreground">({formatNumber(p.reviewCount)} reviews)</span>
        </Field>
      </dl>

      <section>
        <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Paid orders waiting on this product</h3>
        {waiting.length ? (
          <ul className="divide-y rounded-lg border text-xs">
            {waiting.map((w) => (
              <li key={w.number}>
                <Link href={`/orders/${w.number}`} className="flex items-center gap-2 px-3 py-2 hover:bg-muted/40">
                  <span className="font-mono">#{w.number}</span>
                  <span className="text-muted-foreground">× {w.qty}</span>
                  <span className="ml-auto text-muted-foreground">{formatRelative(w.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No paid orders are waiting.</p>
        )}
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Restock drafts</h3>
        {drafts.length ? (
          <ul className="divide-y rounded-lg border text-xs">
            {drafts.map((d) => (
              <li key={d.id} className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{formatNumber(d.quantity)} units</span>
                  <span className="rounded bg-muted px-1.5 text-[10px] capitalize">{d.status}</span>
                  <span className="ml-auto tabular text-muted-foreground">{formatINR(d.quantity * d.unitCost)}</span>
                </div>
                <p className="mt-0.5 text-muted-foreground">{d.reason}</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {formatDateTime(d.createdAt)}
                  {d.workflowRunId && (
                    <>
                      {" · "}
                      <Link href={`/executions/${d.workflowRunId}`} className="text-primary hover:underline">
                        {d.workflowRunId}
                      </Link>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No restock drafts yet.</p>
        )}
      </section>
    </InspectorShell>
  );
}
