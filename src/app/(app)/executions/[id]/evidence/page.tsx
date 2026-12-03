import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, TriangleAlert } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { EVIDENCE_METRICS, METRIC_LABEL, getEvidence, type EvidenceMetric } from "@/server/services/evidence";
import { PageHeader } from "@/components/app/page-header";
import { PassportStatusPill } from "@/components/app/run-status";
import { FAILURE_LABEL, formatDateTime, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Evidence" };

const NOW_STATUS: Record<string, string> = { succeeded: "paid", failed: "failed", pending: "pending", refunded: "refunded" };

export default async function EvidencePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  await requirePermission("audit.read");
  const { id } = await params;
  if (!/^run_[a-f0-9]{16}$/.test(id)) notFound();
  const sp = await searchParams;
  const metric: EvidenceMetric = (EVIDENCE_METRICS as readonly string[]).includes(sp.m ?? "") ? (sp.m as EvidenceMetric) : "investigated";
  const e = await getEvidence(id, metric);
  if (!e) notFound();
  const tabs = EVIDENCE_METRICS.filter((m) => e.counts[m] > 0 || m === metric);

  return (
    <div className="w-full space-y-3">
      <PageHeader
        title="Evidence"
        leading={
          <Link href={`/executions/${id}`} aria-label="Back to the run" className="grid size-9 shrink-0 place-items-center rounded-full border hover:bg-muted">
            <ArrowLeft className="size-4" />
          </Link>
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="text-foreground">{e.objective}</span>
            <PassportStatusPill status={e.status} />
          </span>
        }
      />

      <nav aria-label="Figure" className="flex flex-wrap gap-1.5">
        {tabs.map((m) => (
          <Link
            key={m}
            href={`/executions/${id}/evidence?m=${m}`}
            scroll={false}
            aria-current={m === metric ? "page" : undefined}
            className={cn("rounded-full border px-3 py-1.5 text-[12.5px]", m === metric ? "border-foreground bg-foreground text-background" : "hover:bg-muted")}
          >
            {METRIC_LABEL[m]} <span className="tabular opacity-70">{e.counts[m]}</span>
          </Link>
        ))}
      </nav>

      <section className="rounded-[20px] bg-card" data-tour="evidence">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-medium">{METRIC_LABEL[metric]}</h2>
            <p className="text-[12px] text-muted-foreground">
              {e.rows.length} record{e.rows.length === 1 ? "" : "s"} · {formatINR(e.total, true)} · records stored by the run, re-read {formatDateTime(e.checkedAt)}
            </p>
          </div>
          {e.reconciles ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-success">
              <BadgeCheck className="size-3.5" aria-hidden /> Adds up to the headline ({e.headline.count}
              {e.headline.amount != null ? ` · ${formatINR(e.headline.amount, true)}` : ""})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-destructive">
              <TriangleAlert className="size-3.5" aria-hidden /> Doesn&apos;t match the headline ({e.headline.count})
            </span>
          )}
        </header>

        {e.rows.length === 0 ? (
          <p className="px-4 py-6 text-[13px] text-muted-foreground">No records for this figure.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  <th className="px-4 py-2 font-semibold">Payment</th>
                  <th className="py-2 pr-3 font-semibold">Order</th>
                  <th className="py-2 pr-3 font-semibold">Cause</th>
                  <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                  <th className="py-2 pr-3 font-semibold">At execution</th>
                  <th className="py-2 pr-4 font-semibold">Now</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {e.rows.map((r) => (
                  <tr key={r.paymentId} className="align-top">
                    <td className="px-4 py-2">
                      <Link href={`/payments?inspect=${r.paymentId}`} className="font-mono text-[11.5px] text-brand-ink hover:underline">
                        {r.paymentId}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {r.orderNumber != null ? `#${r.orderNumber}` : "—"}
                      {r.customerName && <span className="block text-[11px] text-muted-foreground">{r.customerName}</span>}
                    </td>
                    <td className="py-2 pr-3">{r.failureCode ? (FAILURE_LABEL[r.failureCode] ?? r.failureCode) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular whitespace-nowrap">{formatINR(r.amount, true)}</td>
                    <td className="py-2 pr-3">
                      <span className="text-foreground">{r.then.status}</span>
                      {r.then.note && <span className="block max-w-[260px] text-[11px] text-muted-foreground">{r.then.note}</span>}
                    </td>
                    <td className="py-2 pr-4">
                      {r.now ? (
                        <>
                          <span className="text-foreground">{NOW_STATUS[r.now.status] ?? r.now.status}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {r.now.retryCount} retr{r.now.retryCount === 1 ? "y" : "ies"} · order {r.now.orderStatus.replace("_", " ")}
                            {r.now.openTask ? " · review open" : ""}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">record no longer exists</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-[12px] text-muted-foreground">
        &ldquo;At execution&rdquo; is what the run recorded in its step outputs. &ldquo;Now&rdquo; is read from the database on this page load, so later runs or a
        reset change it. <Link href="/data#expected" className="text-brand-ink underline underline-offset-2">How the demo data is defined</Link>
      </p>
    </div>
  );
}
