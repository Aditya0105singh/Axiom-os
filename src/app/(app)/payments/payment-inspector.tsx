import Link from "next/link";
import { inspectPayment } from "@/server/services/payments";
import { InspectorShell, Field } from "@/components/inspector/inspector-shell";
import { FailureReason, PaymentStatus } from "@/components/app/status-badge";
import { METHOD_LABEL, formatDateTime, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function PaymentInspector({ id, closeHref }: { id: string; closeHref: string }) {
  const data = await inspectPayment(id);
  if (!data) {
    return (
      <InspectorShell title={id} closeHref={closeHref}>
        <p className="text-muted-foreground">This payment doesn&apos;t exist (demo data may have been reset).</p>
      </InspectorShell>
    );
  }
  const { payment: p, attempts, events } = data;
  const objective = `Retry payment for order #${p.orderNumber}`;
  return (
    <InspectorShell
      title={p.id}
      closeHref={closeHref}
      subtitle={
        <span className="inline-flex items-center gap-2">
          <PaymentStatus status={p.status} /> {formatINR(p.amount)} · {METHOD_LABEL[p.method]}
        </span>
      }
    >
      <dl className="divide-y rounded-lg border px-3">
        <Field label="Order">
          <Link href={`/orders/${p.orderNumber}`} className="font-mono text-primary hover:underline">
            #{p.orderNumber}
          </Link>{" "}
          <span className="text-muted-foreground">· {p.orderStatus}</span>
        </Field>
        <Field label="Customer">{p.customerName}</Field>
        <Field label="Failure">
          <FailureReason code={p.failureCode} />
        </Field>
        <Field label="Retries">{p.retryCount} of 3 attempts used</Field>
        <Field label="Gateway ref">
          <span className="font-mono text-xs">{p.gatewayRef ?? "—"}</span>
        </Field>
        <Field label="Row version">v{p.version}</Field>
        <Field label="Created">{formatDateTime(p.createdAt)}</Field>
        <Field label="Updated">{formatDateTime(p.updatedAt)}</Field>
      </dl>

      {p.status === "failed" && (
        <section className={cn("rounded-lg border px-3 py-2.5", p.eligibility.eligible ? "border-info/40 bg-info-soft" : "bg-muted/30")}>
          <p className="text-xs font-medium">{p.eligibility.eligible ? "Eligible for retry" : "Not eligible for retry"}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{p.eligibility.reason}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Same rule the engine uses at plan time and again before charging.</p>
          {p.eligibility.eligible && (
            <Link href={`/workspace?${new URLSearchParams({ q: objective, from: "/payments" })}`} className="mt-2 inline-flex h-7 items-center rounded-md bg-primary px-2.5 text-xs text-primary-foreground">
              Plan a retry with AXIOM
            </Link>
          )}
        </section>
      )}

      <section>
        <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Sandbox gateway attempts</h3>
        {attempts.length ? (
          <ol className="divide-y rounded-lg border text-xs">
            {attempts.map((a) => (
              <li key={a.id} className="flex items-center gap-2 px-3 py-2">
                <span className={cn("font-medium", a.outcome === "succeeded" ? "text-success" : "text-destructive")}>{a.outcome}</span>
                {a.responseLost && <span className="rounded bg-warning-soft px-1 text-[10px] text-warning">response lost · reconciled</span>}
                <code className="ml-auto truncate font-mono text-[10px] text-muted-foreground" title={a.idempotencyKey}>
                  {a.idempotencyKey}
                </code>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-muted-foreground">No retries sent through the gateway yet.</p>
        )}
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Audit events for this payment</h3>
        {events.length ? (
          <ol className="divide-y rounded-lg border text-xs">
            {events.map((e) => (
              <li key={e.id} className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[11px]">{e.action}</code>
                  <span className={cn("ml-auto", e.authorization === "denied" || e.verification === "failed" ? "text-destructive" : e.verification === "passed" ? "text-success" : "text-muted-foreground")}>
                    {e.authorization === "denied" ? "denied" : e.verification === "n/a" ? "" : e.verification}
                  </span>
                </div>
                {e.detail && <p className="mt-0.5 line-clamp-2 text-muted-foreground">{e.detail}</p>}
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {formatDateTime(e.createdAt)}
                  {e.runId && (
                    <>
                      {" · "}
                      <Link href={`/executions/${e.runId}`} className="text-primary hover:underline">
                        {e.runId}
                      </Link>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-muted-foreground">No workflow has touched this payment.</p>
        )}
      </section>
    </InspectorShell>
  );
}
