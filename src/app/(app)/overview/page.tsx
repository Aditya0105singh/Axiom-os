import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { ArrowRight, ArrowDownRight, ArrowUpRight, CircleAlert, Hand, ListTodo, PackageX, RotateCcw } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { getOverview } from "@/server/services/overview";
import { listRuns } from "@/server/services/runs";
import { openTaskCount } from "@/server/services/tasks";
import { OrderStatus } from "@/components/app/status-badge";
import { PassportStatusPill, RunStatus } from "@/components/app/run-status";
import { getLifecycle } from "@/server/services/lifecycle";
import { RevenueChart } from "@/components/charts/revenue-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { formatCompactINR, formatINR, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { IntentLauncher } from "./intent-launcher";
import { PageHeader } from "@/components/app/page-header";

export const metadata: Metadata = { title: "Overview" };

type Severity = "high" | "medium" | "low";
type QueueItem = { key: string; severity: Severity; icon: React.ReactNode; title: string; detail: string; cta: string; href: string; view?: string };

/**
 * The most recent payment incident AXIOM worked on, end to end: failed payments found by the investigation, and how
 * many are still failed after the (possibly separate, Finance-run) retry. Read from recorded step outputs only.
 */
async function lastIncident() {
  const [retry] = await db
    .select({ runId: schema.workflowSteps.runId, output: schema.workflowSteps.output })
    .from(schema.workflowSteps)
    .where(and(eq(schema.workflowSteps.capability, "payments.retry"), eq(schema.workflowSteps.status, "succeeded")))
    .orderBy(desc(schema.workflowSteps.finishedAt))
    .limit(1);
  if (!retry) return null;
  const life = await getLifecycle(retry.runId);
  const rootId = life?.rootRunId ?? retry.runId;
  const [found] = await db
    .select({ output: schema.workflowSteps.output })
    .from(schema.workflowSteps)
    .where(and(inArray(schema.workflowSteps.runId, [rootId, retry.runId]), eq(schema.workflowSteps.capability, "payments.find_failed")))
    .limit(1);
  const total = (found?.output as { data?: { total?: number } } | null)?.data?.total;
  const r = (retry.output as { data?: { counts?: { succeeded: number }; recoveredAmount?: number } } | null)?.data;
  if (total == null || !r?.counts) return null;
  return { rootId, before: total, after: total - r.counts.succeeded, recovered: r.recoveredAmount ?? 0, objective: life?.status ?? null };
}

export default async function OverviewPage() {
  const user = await requireUser();
  const [o, runs, tasks, [{ pending }], incident] = await Promise.all([
    getOverview(),
    listRuns({}, { pageSize: 6 }),
    openTaskCount(user.role),
    db.select({ pending: count() }).from(schema.approvals).where(and(eq(schema.approvals.decision, "pending"))),
    lastIncident(),
  ]);
  const k = o.kpis;
  // Split with the same eligibility rule as Payments and the engine (reason, retry limit, order state).
  const sp = o.split;
  const codes = (c: string[]) => c.map((x) => x.replace(/_/g, " ")).join(", ");

  const queue: QueueItem[] = [];
  if (sp.eligible)
    queue.push({
      key: "retry",
      severity: "high",
      icon: <RotateCcw className="size-4" />,
      title: `${sp.eligible} failed payments eligible for retry`,
      detail: `${formatCompactINR(sp.eligibleAmount)} at risk · ${codes(sp.eligibleCodes)} · last 24 h`,
      cta: "Resolve",
      href: `/workspace?q=${encodeURIComponent("Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest")}`,
      view: "/payments?status=failed&range=24h",
    });
  if (sp.review)
    queue.push({
      key: "review",
      severity: "medium",
      icon: <CircleAlert className="size-4" />,
      title: `${sp.review} failed payments need manual review`,
      detail: `${formatCompactINR(sp.reviewAmount)} · ${codes(sp.reviewCodes)} · last 24 h`,
      cta: "Investigate",
      href: `/workspace?q=${encodeURIComponent("investigate payment failures in the last 24 hours")}`,
      view: "/payments?status=failed&range=24h",
    });
  if (k.shortages)
    queue.push({
      key: "stock",
      severity: "medium",
      icon: <PackageX className="size-4" />,
      title: `${k.shortages} products can't cover paid orders`,
      detail: "Paid orders are waiting on stock",
      cta: "Plan restock",
      href: `/workspace?q=${encodeURIComponent("Find products that can't fulfil paid orders and prepare replenishment requests")}`,
      view: "/products?stock=short",
    });
  if (Number(pending))
    queue.push({ key: "approvals", severity: "low", icon: <Hand className="size-4" />, title: `${pending} approval${Number(pending) === 1 ? "" : "s"} pending`, detail: "Sensitive actions waiting for a decision", cta: "Review", href: "/approvals" });
  if (tasks) queue.push({ key: "tasks", severity: "low", icon: <ListTodo className="size-4" />, title: `${tasks} open task${tasks === 1 ? "" : "s"} for your role`, detail: "Follow-ups created by workflows", cta: "Open", href: "/tasks" });

  const series = o.series;
  const metrics = [
    { label: "Revenue · 24h", value: formatINR(k.revenueToday), delta: null, hint: "paid, shipped and delivered orders", spark: series.map((s) => s.revenue), href: "/orders?range=24h" },
    { label: "Orders · 24h", value: formatNumber(k.ordersToday), delta: null, hint: `${formatCompactINR(k.revenue7d)} revenue in 7 days`, spark: series.map((s) => s.orders), href: "/orders?range=24h" },
    { label: "Failed payments · 24h", value: formatNumber(k.failedToday), delta: null, hint: `${formatCompactINR(k.failedTodayAmount)} at risk`, spark: series.map((s) => s.failed), href: "/payments?status=failed&range=24h", tone: "danger" as const },
    { label: "Stock exceptions", value: formatNumber(k.shortages), delta: null, hint: "short against paid orders", spark: [], href: "/products?stock=short", tone: k.shortages ? ("warning" as const) : undefined },
  ];

  return (
    <div className="w-full space-y-4 [&>div:first-child]:mb-1">
      <PageHeader title="Operations overview" description={`Last 30 days · ${user.title}`} />

      <IntentLauncher
        suggestions={["Investigate failed payments in the last 24 hours", "Compare our top 3 best-selling headphones by revenue and rating", "Prepare last month's sales report and export it", "Which products can't fulfil paid orders?"]}
      />

      <div className="grid grid-cols-2 overflow-hidden rounded-[20px] bg-card lg:grid-cols-4">
        {metrics.map((m, i) => (
          <Link key={m.label} href={m.href} className={cn("group block px-4 py-3 transition-colors hover:bg-background", i % 2 === 1 && "border-l", i >= 2 && "border-t lg:border-t-0", i >= 1 && "lg:border-l")}>
            <dl>
            <dt className="text-xs text-muted-foreground">{m.label}</dt>
            <dd className="mt-1 flex items-end justify-between gap-2">
              <span className={cn("text-[26px] font-semibold leading-none tracking-tight tabular", m.tone === "danger" && "text-destructive", m.tone === "warning" && "text-warning")}>{m.value}</span>
              <Sparkline values={m.spark.slice(-14)} className={cn("text-muted-foreground/70", m.tone === "danger" && "text-destructive/70")} />
            </dd>
            <dd className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              {m.delta != null && (
                <span className={cn("inline-flex items-center font-medium tabular", m.delta >= 0 ? "text-success" : "text-destructive")}>
                  {m.delta >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
                  {Math.abs(m.delta * 100).toFixed(1)}%
                </span>
              )}
              <span className="leading-snug">{m.hint}</span>
            </dd>
            </dl>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0 rounded-[20px] bg-card p-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-[15px] font-semibold">Revenue, last 30 days</h2>
            <span className="text-[11px] text-muted-foreground">paid, shipped and delivered orders</span>
          </div>
          <RevenueChart data={series} />
        </section>

        <section className="flex min-w-0 flex-col rounded-[20px] bg-card">
          <div className="flex items-baseline justify-between border-b px-4 py-3">
            <h2 className="text-[15px] font-semibold">Action queue</h2>
            <span className="text-[11px] text-muted-foreground">from live data</span>
          </div>
          {queue.length ? (
            <ul className="divide-y">
              {queue.map((q) => (
                <li key={q.key} className="flex items-start gap-3 px-4 py-3">
                  <span
                    className={cn(
                      "mt-0.5 grid size-7 shrink-0 place-items-center rounded-md",
                      q.severity === "high" ? "bg-danger-soft text-destructive" : q.severity === "medium" ? "bg-warning-soft text-warning" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {q.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{q.title}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{q.detail}</p>
                    <span className="sr-only">Severity {q.severity}</span>
                  </div>
                  {q.view && (
                    <Link href={q.view} className="inline-flex h-7 shrink-0 items-center rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                      View
                    </Link>
                  )}
                  <Link href={q.href} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
                    {q.cta} <ArrowRight className="size-3" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing needs attention right now.</p>
          )}
          {incident && (
            <Link href={`/executions/${incident.rootId}`} className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-3 text-xs hover:bg-muted/40">
              <span className="font-medium">Last incident</span>
              <span className="tabular">
                {incident.before} failed → <span className="font-semibold">{incident.after}</span> still failed
              </span>
              <span className="text-success tabular">{formatCompactINR(incident.recovered)} recovered</span>
              {incident.objective && <PassportStatusPill status={incident.objective} />}
              <ArrowRight className="ml-auto size-3 text-muted-foreground" aria-hidden />
            </Link>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="min-w-0 rounded-[20px] bg-card">
          <div className="flex items-baseline justify-between border-b px-4 py-3">
            <h2 className="text-[15px] font-semibold">Latest orders</h2>
            <Link href="/orders" className="text-xs text-primary hover:underline">
              All orders
            </Link>
          </div>
          <ul className="divide-y">
            {o.recent.slice(0, 6).map((r) => (
              <li key={r.id}>
                <Link href={`/orders/${r.number}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/40">
                  <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground">#{r.number}</span>
                  {/* On a phone the status sits under the name, so the name is not squeezed to a few letters. */}
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-full min-w-0 truncate sm:flex-1">{r.customerName}</span>
                    <OrderStatus status={r.status} />
                  </span>
                  <span className="w-24 shrink-0 text-right tabular">{formatINR(r.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="min-w-0 rounded-[20px] bg-card">
          <div className="flex items-baseline justify-between border-b px-4 py-3">
            <h2 className="text-[15px] font-semibold">Recent executions</h2>
            <Link href="/executions" className="text-xs text-primary hover:underline">
              All executions
            </Link>
          </div>
          {runs.rows.length ? (
            <ul className="divide-y">
              {runs.rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/executions/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/40">
                    <span className="min-w-0 flex-1 truncate">{r.text}</span>
                    <RunStatus status={r.status} />
                    <span className="w-16 text-right text-xs text-muted-foreground">{formatRelative(r.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">No executions yet. Use the launcher above.</p>
          )}
        </section>
      </div>
    </div>
  );
}
