import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, StickyNote, ShieldAlert } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { fulfilmentOf, getOrder } from "@/server/services/orders";
import { OrderStatus, PaymentStatus, FailureReason, Pill } from "@/components/app/status-badge";
import { RunStatus } from "@/components/app/run-status";
import { METHOD_LABEL, formatDateTime, formatINR } from "@/lib/format";
import { looksLikeInstruction } from "@/lib/untrusted";
import { PageHeader } from "@/components/app/page-header";
import { AskAxiomInline } from "@/components/selection/ask-axiom";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Order #${decodeURIComponent(id).replace(/^#/, "")}` };
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("orders.read");
  const { id } = await params;
  const data = await getOrder(decodeURIComponent(id));
  if (!data) notFound();
  const { order, customer, items, payments, tasks, runs } = data;
  const suspiciousNote = looksLikeInstruction(customer.note);
  const latest = payments[0];
  const fulfilment = fulfilmentOf(order.status);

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
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Order</span> <OrderStatus status={order.status} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Payment</span> {latest ? <PaymentStatus status={latest.status} /> : <Pill>None</Pill>}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Fulfilment</span> <Pill tone={fulfilment.tone}>{fulfilment.label}</Pill>
            </span>
            <span className="text-xs text-muted-foreground">Placed {formatDateTime(order.createdAt)}</span>
          </span>
        }
      />

      <div className="grid items-start gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <AskAxiomInline
            title="Ask AXIOM about this order"
            item={{ type: "order", id: String(order.number), label: `Order #${order.number}` }}
            extra={[["Escalate", "Escalate this order's payment for review"]]}
          />

          <section className="rounded-[20px] bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Items</h2>
            <ul className="divide-y">
              {items.map((it) => (
                <li key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-[min(100%,14rem)]">
                    <p className="truncate font-medium">{it.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {it.sku} · {it.category}
                      {it.returnedQty > 0 && <span className="ml-2 text-destructive">{it.returnedQty} returned</span>}
                    </p>
                  </div>
                  <span className="tabular whitespace-nowrap text-muted-foreground">
                    {it.qty} × {formatINR(it.unitPrice, true)}
                  </span>
                  <span className="ml-auto w-28 whitespace-nowrap text-right tabular">{formatINR(it.qty * it.unitPrice, true)}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-6 border-t px-4 py-3 text-sm">
              <span className="text-muted-foreground">Total</span>
              <span className="w-28 text-right font-semibold tabular">{formatINR(order.total, true)}</span>
            </div>
          </section>

          <section className="rounded-[20px] bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Linked runs and tasks</h2>
            {runs.length === 0 && tasks.length === 0 ? (
              <p className="px-4 py-3 text-xs text-muted-foreground">No AXIOM run has touched this order yet, and no review task is open for it.</p>
            ) : (
              <ul className="divide-y text-sm">
                {runs.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                    <Link href={`/executions/${r.id}`} className="min-w-0 flex-1 truncate hover:underline">
                      {r.text}
                    </Link>
                    <RunStatus status={r.status} />
                    <span className="font-mono text-[11px] text-muted-foreground">{r.id}</span>
                  </li>
                ))}
                {tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                    <Link href="/tasks" className="min-w-0 flex-1 truncate hover:underline">
                      {t.title}
                    </Link>
                    <Pill tone={t.status === "open" ? "warning" : "success"}>{t.status === "open" ? "Review task open" : "Task resolved"}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-3">
          <section className="rounded-[20px] bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Payment</h2>
            <ul className="space-y-4">
              {payments.map((p) => (
                <li key={p.id} className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{p.id}</span>
                    <PaymentStatus status={p.status} />
                  </div>
                  <dl className="space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Amount</dt>
                      <dd className="tabular">{formatINR(p.amount, true)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Method</dt>
                      <dd>{METHOD_LABEL[p.method]}</dd>
                    </div>
                    {p.failureCode && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">Reason</dt>
                        <dd>
                          <FailureReason code={p.failureCode} />
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Attempts used</dt>
                      <dd className="tabular">{p.retryCount} of 3</dd>
                    </div>
                  </dl>
                  {p.status === "failed" && (
                    <p className={cn("rounded-lg px-2.5 py-1.5 text-xs", p.eligibility.eligible ? "bg-info-soft text-info" : "bg-muted text-muted-foreground")}>
                      {p.eligibility.eligible ? "Can be retried: " : "Can't be retried: "}
                      {p.eligibility.reason}
                    </p>
                  )}
                  <div>
                    <h3 className="mb-1 text-[11px] font-medium text-muted-foreground">Payment attempts · sandbox gateway</h3>
                    {p.attempts.length ? (
                      <ol className="divide-y rounded-lg border text-xs">
                        {p.attempts.map((a) => (
                          <li key={a.id} className="space-y-0.5 px-2.5 py-1.5">
                            <div className="flex items-center gap-2">
                              <span className={cn("font-medium", a.outcome === "succeeded" ? "text-success" : "text-destructive")}>{a.outcome === "succeeded" ? "Charged" : "Declined"}</span>
                              {a.responseLost && <span className="rounded bg-warning-soft px-1 text-[10px] text-warning">response lost · reconciled</span>}
                              <span className="ml-auto text-[11px] text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                            </div>
                            <code className="block truncate font-mono text-[10px] text-muted-foreground" title={`Idempotency key ${a.idempotencyKey}`}>
                              key {a.idempotencyKey}
                            </code>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-xs text-muted-foreground">No retry has been sent through the gateway.</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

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
        </div>
      </div>
    </>
  );
}
