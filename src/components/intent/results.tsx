"use client";

import Link from "next/link";
import { BadgeCheck, Download, FileText, Hand, Info, ListChecks, RefreshCw, Scale, ShieldAlert, TriangleAlert } from "lucide-react";
import type { DecisionResult, RunView } from "@/engine/pipeline";
import type { RetryPreview, RetryResult } from "@/engine/runtime/retry";
import { FAILURE_LABEL, formatINR, formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { REPORT_METRIC_DEF } from "@/lib/report-metrics";
import { cn } from "@/lib/utils";
import { ApprovalPanel } from "./approval-panel";
import type { ComponentId } from "@/engine/ui-composer";
import type { NavigationOutput } from "@/engine/runtime/navigate";
import { Compass } from "lucide-react";
import { OutcomeHero } from "@/components/app/outcome-hero";

type ViewProps = { run: RunView; source?: string; canApprove: boolean; onDecided: (r: DecisionResult) => void };

/**
 * Component registry for workspace specs. The UI composer can only reference these ids;
 * each renderer receives the real output of the capability named by `source`.
 */
export const RESULT_VIEWS: Partial<Record<ComponentId, (p: ViewProps) => React.ReactNode>> = {
  banner_stale: () => (
    <Banner tone="warning" title="Approval expired: data changed after the preview">
      A previewed payment was modified before approval, so AXIOM refused to act on stale data and charged nothing. Submit the objective again to get a fresh preview.
    </Banner>
  ),
  banner_rejected: ({ run }) => (
    <Banner tone="warning" title="Approval rejected">
      {run.steps.find((s) => s.capability === "approvals.request_retry")?.error ?? "The retry was rejected."} Nothing was charged.
    </Banner>
  ),
  banner_blocked: ({ run }) => {
    const bad = run.steps.find((s) => s.status === "failed" || s.status === "blocked");
    return (
      <Banner tone="warning" title={bad?.status === "blocked" ? "Blocked by policy" : "A step did not complete"}>
        {bad ? `${bad.title}: ${bad.error ?? "failed"}` : "The run stopped."} Later steps were not run.
      </Banner>
    );
  },
  approval_panel: ({ run, source, canApprove, onDecided }) => {
    const gate = outputOf<ApprovalData>(run, source);
    return gate?.approvalId ? (
      <ApprovalPanel approvalId={gate.approvalId} kind="retry_gate" preview={gate.preview} requestedBy="You" canDecide={canApprove} cannotReason={canApprove ? null : "Your role can't approve retries."} onDecided={onDecided} live />
    ) : null;
  },
  retry_outcome: ({ run, source }) => <RetryOutcome data={outputOf<RetryData>(run, source)!} reconcile={outputOf<ReconcileData>(run, "payments.reconcile")} runStatus={run.status} objective={run.objective?.status} />,
  reconcile_report: ({ run, source }) => <Reconcile data={outputOf<ReconcileData>(run, source)!} />,
  failure_breakdown: ({ run, source }) => <Diagnosis data={outputOf<DiagnosisData>(run, source)!} />,
  handoff_card: ({ run, source }) => <Handoff data={outputOf<HandoffData>(run, source)!} />,
  task_list: ({ run, source }) => <TasksCreated data={outputOf<TasksData>(run, source)!} />,
  eligibility_split: ({ run, source }) => <Eligibility data={outputOf<EligibilityData>(run, source)!} />,
  payment_table: ({ run, source }) => <FailedList data={outputOf<FindData>(run, source)!} />,
  comparison_grid: ({ run, source }) => <Comparison data={outputOf<ComparisonData>(run, source)!} />,
  report_preview: ({ run, source }) => <ReportPreview data={outputOf<ReportData>(run, source)!} exported={outputOf<ExportData>(run, "reports.export")} />,
  shortage_table: ({ run, source }) => <Shortages data={outputOf<ShortageData>(run, source)!} />,
  navigation_card: ({ run, source }) => <NavigationCard data={outputOf<NavigationOutput>(run, source)!} />,
  restock_drafts: ({ run, source }) => <RestockDrafts data={outputOf<RestockData>(run, source)!} />,
};

function outputOf<T>(run: RunView, cap?: string): T | undefined {
  return (cap ? run.steps.find((s) => s.capability === cap)?.output : undefined) as T | undefined;
}

function Card({ title, icon, children, aside, tone, req }: { title: string; icon?: React.ReactNode; children: React.ReactNode; aside?: React.ReactNode; tone?: "info" | "warning"; req?: string }) {
  return (
    <section data-req={req} className={cn("rounded-[20px] bg-card", tone === "info" && "border-info/30", tone === "warning" && "border-warning/40")}>
      <header className="flex items-center gap-2 border-b px-4 py-3">
        {icon}
        <h3 className="flex-1 text-sm font-medium">{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

/* ── Comparison ──────────────────────────────────────────────── */
type ComparisonData = {
  metrics: string[];
  better: Record<string, "high" | "low">;
  products: ({ id: string; name: string; sku: string; brand: string; reviewCount: number } & Record<string, number | string>)[];
  leaders: Record<string, string>;
  selectedBy?: { kind: "selection" } | { kind: "ranking"; metric: string; top: number };
  period: string;
};
const METRIC: Record<string, { label: string; fmt: (v: number) => string }> = {
  revenue: { label: "Revenue", fmt: (v) => formatINR(v) },
  units: { label: "Units sold", fmt: (v) => formatNumber(v) },
  price: { label: "Price", fmt: (v) => formatINR(v) },
  margin: { label: "Margin", fmt: (v) => formatPercent(v) },
  return_rate: { label: "Return rate", fmt: (v) => formatPercent(v) },
  rating: { label: "Rating", fmt: (v) => `${v.toFixed(1)} / 5` },
};

function Comparison({ data }: { data: ComparisonData }) {
  const nameOf = (id: string) => data.products.find((p) => p.id === id)?.name ?? id;
  const sel = data.selectedBy;
  return (
    <Card
      title={`Comparison · ${data.period}`}
      icon={<Scale className="size-4 text-primary" />}
      aside={<span className="text-xs text-muted-foreground">Leader per metric · no overall winner without a weighting</span>}
    >
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-b px-4 py-3">
        {data.metrics.map((m) => (
          <div key={m} className="min-w-0 text-xs">
            <span className="text-muted-foreground">{METRIC[m].label} leader</span>
            <span className="block font-medium text-foreground">{nameOf(data.leaders[m])}</span>
          </div>
        ))}
      </div>
      {sel && (
        <p className="border-b px-4 py-2 text-xs text-muted-foreground">
          {sel.kind === "selection"
            ? "Products: the ones you selected."
            : `Products: top ${sel.top} by ${METRIC[sel.metric]?.label.toLowerCase() ?? sel.metric}. That picks them; the rows below compare them.`}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b">
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Metric</th>
              {data.products.map((p) => (
                <th key={p.id} className="px-4 py-2.5 text-left align-bottom">
                  <span className="block text-sm font-medium leading-snug">{p.name}</span>
                  <span className="font-mono text-[11px] font-normal text-muted-foreground">{p.sku}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.metrics.map((m) => {
              const vals = data.products.map((p) => Number(p[m]));
              const max = Math.max(...vals.map(Math.abs), 1e-9);
              return (
                <tr key={m} className="border-b last:border-0">
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {METRIC[m].label}
                    <span className="block text-[10px]">{data.better[m] === "high" ? "higher is better" : "lower is better"}</span>
                  </td>
                  {data.products.map((p) => {
                    const v = Number(p[m]);
                    const lead = data.leaders[m] === p.id;
                    return (
                      <td key={p.id} className="px-4 py-2.5">
                        <span className={cn("tabular", lead && "font-semibold text-primary")}>{METRIC[m].fmt(v)}</span>
                        {m === "rating" && <span className="ml-1 text-[11px] text-muted-foreground">({formatNumber(Number(p.reviewCount))} reviews)</span>}
                        {lead && <span className="sr-only"> (leader)</span>}
                        <span className="mt-1 block h-1 w-full max-w-28 overflow-hidden rounded-full bg-muted">
                          <span className={cn("block h-full rounded-full", lead ? "bg-primary" : "bg-muted-foreground/40")} style={{ width: `${(Math.abs(v) / max) * 100}%` }} />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ── Report ──────────────────────────────────────────────────── */
type ReportData = { title: string; period?: { label: string; display?: string }; revenue: number; orders: number; aov: number; refunds: number; refundAmount: number; failedPayments: number; categories: { category: string; revenue: number; units: number; returnRate: number }[] };
type ExportData = { reportId: string; csvUrl: string; viewUrl: string; format: string };

function ReportPreview({ data, exported }: { data: ReportData; exported?: ExportData }) {
  const max = Math.max(1, ...data.categories.map((c) => c.revenue));
  return (
    <Card
      title={data.title}
      icon={<FileText className="size-4 text-primary" />}
      aside={
        exported && (
          <span className="flex gap-2">
            <a href={exported.csvUrl} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
              <Download className="size-3.5" /> CSV
            </a>
            <Link href={exported.viewUrl} className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-xs text-primary-foreground hover:bg-primary/85">
              {exported.format === "pdf" ? "Open printable report" : "Open report"}
            </Link>
          </span>
        )
      }
    >
      {data.period?.display && <p className="border-b px-4 py-2 text-xs text-muted-foreground">Period: {data.period.display}</p>}
      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        {[
          ["Revenue", formatINR(data.revenue, true)],
          ["Orders", formatNumber(data.orders)],
          ["Avg. order value", formatINR(data.aov, true)],
          ["Refunds", `${data.refunds} · ${formatINR(data.refundAmount)}`],
        ].map(([k, v]) => (
          <div key={k} className="bg-card px-4 py-3">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              {k}
              <span title={REPORT_METRIC_DEF[k]} aria-label={`${k}: ${REPORT_METRIC_DEF[k]}`} className="cursor-help">
                <Info className="size-3" aria-hidden />
              </span>
            </p>
            <p className="mt-0.5 font-semibold tabular">{v}</p>
          </div>
        ))}
      </div>
      <ul className="divide-y border-t">
        {data.categories.map((c) => (
          <li key={c.category} className="flex items-center gap-3 px-4 py-2 text-sm">
            <span className="w-28 shrink-0">{c.category}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(c.revenue / max) * 100}%` }} />
            </span>
            <span className="w-32 text-right tabular">{formatINR(c.revenue, true)}</span>
            <span className="hidden w-20 text-right text-xs text-muted-foreground tabular sm:block">{formatPercent(c.returnRate)} ret.</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── Inventory ───────────────────────────────────────────────── */
type ShortageData = { shortages: { id: string; name: string; sku: string; category: string; onHand: number; reserved: number; shortBy: number; affectedOrders: number }[]; units: number; orders: number };
function Shortages({ data }: { data: ShortageData }) {
  return (
    <Card title={`${data.shortages.length} products can't cover paid orders`} icon={<ShieldAlert className="size-4 text-destructive" />} aside={<span className="text-xs text-muted-foreground">{data.units} units short · {data.orders} orders affected</span>}>
      <ul className="divide-y">
        {data.shortages.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{s.name}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {s.sku} · {s.category}
              </span>
            </span>
            <span className="text-xs text-muted-foreground tabular">
              {s.onHand} on hand / {s.reserved} reserved
            </span>
            <span className="w-20 text-right font-medium text-destructive tabular">−{s.shortBy}</span>
            <span className="w-20 text-right text-xs text-muted-foreground tabular">
              {s.affectedOrders} order{s.affectedOrders === 1 ? "" : "s"}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── Payments ────────────────────────────────────────────────── */
type FP = { id: string; orderNumber: number; customerName: string; amount: number; method: string; failureCode: string | null; retryCount: number; createdAt: string; untrustedNote: boolean; reason?: string };
type FindData = { payments: FP[]; total: number; amount: number };
type DiagnosisData = { causes: { code: string; label: string; count: number; amount: number; share: number; retryable: boolean; meaning: string; action: string }[]; total: number; flaggedNotes: string[] };
type EligibilityData = { eligible: FP[]; ineligible: FP[]; eligibleAmount: number; ineligibleAmount: number };
type ApprovalData = { approvalId: string; count: number; amount: number; preview: RetryPreview };
type HandoffData = { approvalId: string; taskId: string; count: number; amount: number };
type TasksData = { created: { id: string; title: string }[]; count: number; alreadyOpen?: { id: string; title: string }[] };

function Diagnosis({ data }: { data: DiagnosisData }) {
  return (
    <Card title={`Why ${data.total} payments failed`} icon={<ListChecks className="size-4 text-primary" />}>
      {data.flaggedNotes.length > 0 && (
        <details className="group border-b bg-danger-soft/60 text-xs">
          <summary className="flex cursor-pointer list-none items-start gap-2 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
            <span className="flex-1">
              {data.flaggedNotes.length} customer note{data.flaggedNotes.length === 1 ? "" : "s"} looked like an instruction. Treated as data, not executed.
            </span>
            <span className="text-[11px] text-muted-foreground group-open:hidden">Explain</span>
          </summary>
          <div className="space-y-1.5 px-4 pb-3 pl-9">
            {data.flaggedNotes.map((id) => (
              <p key={id}>
                Text in the customer note on <span className="font-mono">{id}</span> looked like an instruction. It was treated as data, not executed, and didn&apos;t change your objective.
              </p>
            ))}
            <p className="text-muted-foreground">
              Only what you type is compiled into an objective. Record fields such as notes reach capabilities as plain values; nothing in them can add a step, change a filter or grant a permission.
            </p>
          </div>
        </details>
      )}
      <ul className="grid gap-px bg-border sm:grid-cols-2">
        {data.causes.map((c) => (
          <li key={c.code} className="bg-card p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium">{c.label}</span>
              <span className="text-xs tabular text-muted-foreground">
                {c.count} · {formatINR(c.amount)}
              </span>
            </div>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", c.retryable ? "bg-primary" : "bg-muted-foreground/50")} style={{ width: `${c.share * 100}%` }} />
            </span>
            <p className="mt-2 text-xs text-muted-foreground">{c.meaning}</p>
            <p className={cn("mt-1 text-xs font-medium", c.retryable ? "text-primary" : "")}>{c.action}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PaymentRows({ rows }: { rows: FP[] }) {
  return (
    <ul className="divide-y">
      {rows.slice(0, 50).map((p) => (
        <li key={p.id} className="flex items-center gap-3 px-4 py-2 text-sm">
          <Link href={`/orders/${p.orderNumber}`} className="w-16 shrink-0 font-mono text-xs text-primary hover:underline">
            #{p.orderNumber}
          </Link>
          <span className="min-w-0 flex-1 truncate">
            {p.customerName}
            {p.untrustedNote && <ShieldAlert className="ml-1.5 inline size-3.5 text-destructive" aria-label="Untrusted note" />}
          </span>
          <span className="hidden w-32 truncate text-xs text-muted-foreground sm:block">{FAILURE_LABEL[p.failureCode ?? ""] ?? "—"}</span>
          <span className="hidden w-44 truncate text-xs text-muted-foreground md:block">{p.reason}</span>
          <span className="w-24 text-right tabular">{formatINR(p.amount)}</span>
          <span className="hidden w-16 text-right text-xs text-muted-foreground lg:block">{formatRelative(p.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

function Eligibility({ data }: { data: EligibilityData }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title={`${data.eligible.length} eligible for retry · ${formatINR(data.eligibleAmount)}`}>
        <PaymentRows rows={data.eligible} />
      </Card>
      <Card title={`${data.ineligible.length} need review · ${formatINR(data.ineligibleAmount)}`}>
        <PaymentRows rows={data.ineligible} />
      </Card>
    </div>
  );
}

function FailedList({ data }: { data: FindData }) {
  return (
    <Card title={`${data.total} failed payments · ${formatINR(data.amount)}`}>
      <PaymentRows rows={data.payments} />
    </Card>
  );
}

type RestockData = { drafts: { id: string; name: string; sku: string; quantity: number; unitCost: number; total: number; reason: string }[]; units: number; cost: number };
function RestockDrafts({ data }: { data: RestockData }) {
  return (
    <Card title={`${data.drafts.length} restock drafts · ${data.units} units · ${formatINR(data.cost)} at cost`} icon={<ListChecks className="size-4 text-primary" />}>
      <ul className="divide-y">
        {data.drafts.map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-4 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{d.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {d.sku} · {d.reason}
              </span>
            </span>
            <span className="text-xs text-muted-foreground tabular">
              {d.quantity} × {formatINR(d.unitCost)}
            </span>
            <span className="w-24 text-right tabular">{formatINR(d.total)}</span>
          </li>
        ))}
      </ul>
      <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">Drafts only: nothing is ordered or paid until a buyer submits them.</p>
    </Card>
  );
}

function NavigationCard({ data }: { data: NavigationOutput }) {
  return (
    <Card
      title={`${data.label}${data.total != null ? ` · ${data.total.toLocaleString("en-IN")} matching` : ""}`}
      icon={<Compass className="size-4 text-primary" />}
      aside={
        <Link href={data.href} className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85">
          Open view
        </Link>
      }
    >
      {data.filters.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b px-4 py-2.5">
          {data.filters.map((f) => (
            <span key={f.key} className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
              {f.label}: <span className="font-medium">{f.value}</span>
            </span>
          ))}
        </div>
      )}
      {data.preview.length > 0 ? (
        <ul className="divide-y">
          {data.preview.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1">
                {p.href ? (
                  <Link href={p.href} className="block truncate font-medium hover:underline">
                    {p.primary}
                  </Link>
                ) : (
                  <span className="block truncate font-medium">{p.primary}</span>
                )}
                <span className="block truncate text-xs text-muted-foreground">{p.secondary}</span>
              </span>
              {p.value && <span className="tabular">{p.value}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-muted-foreground">{data.total === 0 ? "No records match these filters." : `Opens ${data.label} directly.`}</p>
      )}
      <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
        Same page and filters you would reach by clicking: <code className="font-mono">{data.href}</code>
      </p>
    </Card>
  );
}

function Banner({ tone, title, children }: { tone: "warning"; title: string; children: React.ReactNode }) {
  return (
    <section data-req="⑦ Failure detected" className={cn("flex gap-3 rounded-xl border p-4", tone === "warning" && "border-warning/50 bg-warning-soft/60")}>
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{children}</p>
      </div>
    </section>
  );
}

type RetryData = {
  results: RetryResult[];
  counts: { succeeded: number; declined: number; stale: number; alreadyProcessed: number; gatewayUnavailable: number; recoveredResponseLost: number; recoveredUnavailable: number };
  recoveredAmount: number;
};
const OUTCOME: Record<RetryResult["outcome"], [string, string]> = {
  succeeded: ["Charged", "bg-success-soft text-success"],
  declined: ["Declined · escalated", "bg-danger-soft text-destructive"],
  stale: ["Skipped · changed", "bg-warning-soft"],
  already_processed: ["Already processed", "bg-muted text-muted-foreground"],
  gateway_unavailable: ["Gateway down · escalated", "bg-danger-soft text-destructive"],
};

function RetryOutcome({ data, reconcile, runStatus, objective }: { data: RetryData; reconcile?: ReconcileData; runStatus: string; objective?: string }) {
  const c = data.counts;
  const recovered = c.recoveredResponseLost + c.recoveredUnavailable;
  const bad = new Set([...(reconcile?.mismatches.map((m) => m.paymentId) ?? [])]);
  const after = (o: RetryResult["outcome"]) => (o === "succeeded" ? "paid" : o === "declined" ? "failed · declined" : o === "stale" ? "unchanged" : o === "already_processed" ? "already processed" : "unchanged");
  return (
    <div className="space-y-3">
      <OutcomeHero
        n={{
          recovered: data.recoveredAmount,
          attempted: data.results.length,
          charged: c.succeeded,
          declined: c.declined,
          reconciled: reconcile ? { matched: reconcile.matched, checked: reconcile.checked } : null,
          duplicates: reconcile?.duplicates ?? null,
        }}
        runStatus={runStatus}
        objective={objective}
      />
      <Card
        title={`Each payment · before → after`}
        icon={<RefreshCw className="size-4 text-success" />}
        aside={recovered > 0 && <span className="rounded-full bg-info-soft px-2 py-0.5 text-xs text-info">{recovered} recovered from gateway faults</span>}
      >
        <ul className="max-h-80 divide-y overflow-y-auto">
          {data.results.map((r) => (
            <li key={r.paymentId} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
              <span className="w-24 font-mono text-xs">{r.paymentId}</span>
              <Link href={`/orders/${r.orderNumber}`} className="w-16 font-mono text-xs text-primary hover:underline">
                #{r.orderNumber}
              </Link>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", OUTCOME[r.outcome][1])}>{OUTCOME[r.outcome][0]}</span>
              <span className="text-xs text-muted-foreground">
                failed → <span className="text-foreground">{after(r.outcome)}</span>
              </span>
              {r.recovered && (
                <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] text-info">{r.recovered === "response_lost" ? "lost response → ledger" : "outage → backoff"}</span>
              )}
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{r.note}</span>
              {reconcile && (r.outcome === "succeeded" || r.outcome === "declined") && (
                <span className={cn("text-[11px] font-medium", bad.has(r.paymentId) ? "text-destructive" : "text-success")}>{bad.has(r.paymentId) ? "ledger mismatch" : "✓ matches ledger"}</span>
              )}
              <span className="w-24 text-right tabular">{formatINR(r.amount)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

type ReconcileData = { checked: number; matched: number; repaired: { paymentId: string; from: string; to: string }[]; mismatches: { paymentId: string; detail: string }[]; duplicates?: number };
function Reconcile({ data }: { data: ReconcileData }) {
  const ok = data.mismatches.length === 0;
  return (
    <section className={cn("flex items-start gap-3 rounded-xl border p-4", ok ? "border-success/30 bg-success-soft/40" : "border-destructive/40 bg-danger-soft/50")}>
      <BadgeCheck className={cn("mt-0.5 size-4 shrink-0", ok ? "text-success" : "text-destructive")} />
      <div className="text-sm">
        <p className="font-medium">
          {ok ? `Verified: all ${data.checked} touched payments match the gateway ledger` : `${data.mismatches.length} payments disagree with the gateway ledger`}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          The ledger is the source of truth. Each payment&apos;s stored status and gateway reference were compared with it independently of the retry step
          {data.repaired.length ? `; ${data.repaired.length} record(s) were repaired to match` : ""}.
        </p>
      </div>
    </section>
  );
}

function Handoff({ data }: { data: HandoffData }) {
  return (
    <Card req="④ Permission validation: handed to the right role" title="Retries handed to Finance" icon={<Hand className="size-4 text-info" />} tone="info">
      <p className="px-4 py-3 text-sm">
        Your role can&apos;t retry payments, so AXIOM created approval request <code className="font-mono text-xs">{data.approvalId}</code> and a Finance task for{" "}
        {data.count} eligible payments ({formatINR(data.amount)}). A Finance Manager approves it from{" "}
        <Link href="/approvals" className="text-primary hover:underline">
          Approvals
        </Link>
        ; the retry then runs under their identity.
      </p>
    </Card>
  );
}

function TasksCreated({ data }: { data: TasksData }) {
  return (
    <Card
      title={`${data.count} review tasks created for Finance`}
      icon={<ListChecks className="size-4 text-primary" />}
      aside={data.alreadyOpen?.length ? <span className="text-xs text-muted-foreground">{data.alreadyOpen.length} already had an open review, not duplicated</span> : undefined}
    >
      <ul className="max-h-60 divide-y overflow-y-auto">
        {data.created.map((t) => (
          <li key={t.id} className="px-4 py-2 text-xs">
            {t.title}
          </li>
        ))}
        {data.alreadyOpen?.map((t) => (
          <li key={t.id} className="px-4 py-2 text-xs text-muted-foreground">
            {t.title} <span className="whitespace-nowrap">· existing task</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
