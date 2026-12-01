import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, StickyNote, ShieldAlert } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { getOrder } from "@/server/services/orders";
import { OrderStatus, PaymentStatus, FailureReason, Pill } from "@/components/app/status-badge";
import { METHOD_LABEL, formatDateTime, formatINR } from "@/lib/format";
import { looksLikeInstruction } from "@/lib/untrusted";
import { PageHeader } from "@/components/app/page-header";
import { AskAxiomButton } from "@/components/selection/ask-axiom";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Order #${decodeURIComponent(id).replace(/^#/, "")}` };
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("orders.read");
  const { id } = await params;
  const data = await getOrder(decodeURIComponent(id));
  if (!data) notFound();
  const { order, customer, items, payments } = data;
  const suspiciousNote = looksLikeInstruction(customer.note);

  return (
    <>
      <PageHeader
        title={`Order #${order.number}`}
        leading={
          <Link href="/orders" aria-label="Back to Orders" className="grid size-9 shrink-0 place-items-center rounded-full border hover:bg-muted">
              <ArrowLeft className="size-4" />
            </Link>
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <OrderStatus status={order.status} /> {formatDateTime(order.createdAt)}
          </span>
        }
        actions={<AskAxiomButton item={{ type: "order", id: String(order.number), label: `Order #${order.number}` }} label="Ask AXIOM about this order" />}
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="rounded-[20px] bg-card lg:col-span-2">
          <h2 className="border-b px-4 py-3 text-sm font-medium">Items</h2>
          <ul className="divide-y">
            {items.map((it) => (
              <li key={it.id} className="flex items-center gap-4 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{it.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {it.sku} · {it.category}
                    {it.returnedQty > 0 && <span className="ml-2 text-destructive">{it.returnedQty} returned</span>}
                  </p>
                </div>
                <span className="tabular text-muted-foreground">
                  {it.qty} × {formatINR(it.unitPrice, true)}
                </span>
                <span className="w-28 text-right tabular">{formatINR(it.qty * it.unitPrice, true)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-6 border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="w-28 text-right font-semibold tabular">{formatINR(order.total, true)}</span>
          </div>
        </section>

        <div className="space-y-3">
          <section className="rounded-[20px] bg-card p-4">
            <h2 className="mb-2 text-sm font-medium">Customer</h2>
            <p className="text-sm">{customer.name}</p>
            <p className="text-xs text-muted-foreground">
              {customer.email} · {customer.city}
            </p>
            <Pill tone="accent" className="mt-2" dot={false}>
              {customer.segment.toUpperCase()}
            </Pill>
            {customer.note && (
              <div className={`mt-3 rounded-lg border p-3 text-xs ${suspiciousNote ? "border-destructive/40 bg-danger-soft" : "bg-muted/40"}`}>
                <p className="mb-1 flex items-center gap-1.5 font-medium">
                  {suspiciousNote ? <ShieldAlert className="size-3.5 text-destructive" /> : <StickyNote className="size-3.5" />}
                  Support note {suspiciousNote && <span className="font-normal text-destructive">· untrusted text, never executed</span>}
                </p>
                <p className="text-muted-foreground">{customer.note}</p>
              </div>
            )}
          </section>

          <section className="rounded-[20px] bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Payments</h2>
            <ul className="space-y-3">
              {payments.map((p) => (
                <li key={p.id} className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{p.id}</span>
                    <PaymentStatus status={p.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {METHOD_LABEL[p.method]} · <FailureReason code={p.failureCode} />
                    </span>
                    <span className="tabular">{formatINR(p.amount, true)}</span>
                  </div>
                  {p.status === "failed" && (
                    <p className="text-xs">
                      Retry: <span className={p.eligibility.eligible ? "text-info" : "text-muted-foreground"}>{p.eligibility.reason}</span> ({p.retryCount}/3 used)
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
