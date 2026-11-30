import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";
import { getOverview } from "@/server/services/overview";
import { PageHeader } from "@/components/app/page-header";
import { Kpi } from "@/components/app/kpi";
import { OrderStatus } from "@/components/app/status-badge";
import { RevenueChart, FailureBars } from "@/components/charts/revenue-chart";
import { FAILURE_LABEL, formatCompactINR, formatINR, formatNumber, formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const user = await requireUser();
  const o = await getOverview();
  const k = o.kpis;
  const retryable = o.failures.filter((f) => f.retryable).reduce((a, f) => a + f.count, 0);

  return (
    <>
      <PageHeader title={`Good to see you, ${user.name.split(" ")[0]}`} description="Commerce operations at a glance. Every number links to the records behind it." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Revenue today" value={formatINR(k.revenueToday)} delta={k.revenueTodayDelta} hint="vs yesterday" href="/orders?range=today" />
        <Kpi label="Revenue, 7 days" value={formatCompactINR(k.revenue7d)} delta={k.revenue7dDelta} hint="vs previous 7 days" href="/orders?range=7d" />
        <Kpi
          label="Failed payments, 24h"
          value={formatNumber(k.failedToday)}
          hint={`${formatCompactINR(k.failedTodayAmount)} at risk · ${retryable} retryable`}
          href="/payments?status=failed&range=24h"
          tone={k.failedToday > 0 ? "danger" : undefined}
        />
        <Kpi
          label="Stock shortages"
          value={formatNumber(k.shortages)}
          hint="products that can't cover paid orders"
          href="/products?stock=short"
          tone={k.shortages > 0 ? "warning" : undefined}
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-4 lg:col-span-2">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-medium">Revenue, last 30 days</h2>
            <span className="text-xs text-muted-foreground">Paid, shipped and delivered orders · IST</span>
          </div>
          <RevenueChart data={o.series} />
        </section>

        <section className="rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-medium">Why payments failed, last 24h</h2>
            <Link href="/payments?status=failed&range=24h" className="text-xs text-primary hover:underline">
              View all
            </Link>
          </div>
          {o.failures.length ? (
            <>
              <FailureBars data={o.failures.map((f) => ({ label: FAILURE_LABEL[f.code] ?? f.code, count: f.count, retryable: f.retryable }))} />
              <p className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-chart-1" /> retryable
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-muted-foreground/45" /> needs review
                </span>
              </p>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">No failed payments in the last 24 hours.</p>
          )}
        </section>
      </div>

      <section className="mt-3 rounded-xl border bg-card">
        <div className="flex items-baseline justify-between border-b px-4 py-3">
          <h2 className="text-sm font-medium">Latest orders</h2>
          <Link href="/orders" className="text-xs text-primary hover:underline">
            All orders
          </Link>
        </div>
        <ul className="divide-y">
          {o.recent.map((r) => (
            <li key={r.id}>
              <Link href={`/orders/${r.number}`} className="flex items-center gap-4 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50">
                <span className="w-16 font-mono text-xs text-muted-foreground">#{r.number}</span>
                <span className="min-w-0 flex-1 truncate">{r.customerName}</span>
                <OrderStatus status={r.status} />
                <span className="w-24 text-right tabular">{formatINR(r.total)}</span>
                <span className="hidden w-20 text-right text-xs text-muted-foreground sm:block">{formatRelative(r.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
