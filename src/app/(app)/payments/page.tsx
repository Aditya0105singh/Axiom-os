import Link from "next/link";
import { SearchX as SearchXIcon } from "lucide-react";
import type { Metadata } from "next";
import { requirePermission } from "@/server/auth/current-user";
import { getNavReceipt } from "@/server/services/nav-receipt";
import { NavReceipt } from "@/components/app/nav-receipt";
import { listPayments, failureBreakdown, paymentStats } from "@/server/services/payments";
import { resolveRange, RANGE_KEYS, type RangeKey } from "@/server/services/time";
import { schema } from "@/server/db";
import { PageHeader } from "@/components/app/page-header";
import { FailureReason, PaymentStatus, Pill } from "@/components/app/status-badge";
import { ActiveFilters, EmptyState, FilterTabs, Pagination, hrefWith } from "@/components/app/url-controls";
import { PaymentInspector } from "./payment-inspector";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SelectAllCell, SelectCell, SelectionScopeGuard } from "@/components/selection/select-cells";
import { SelectionBar } from "@/components/selection/ask-axiom";
import { FAILURE_LABEL, METHOD_LABEL, PAYMENT_STATUS_LABEL, formatCompactINR, formatDateTime, formatINR, formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { MAX_RETRIES, RETRYABLE_CODES } from "@/server/rules/payments";
import { customRange, numParam, oneOf, pageParam, readParams, textParam, type RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Payments" };

const RANGE_LABEL: Record<RangeKey, string> = { today: "Today", "24h": "24h", "7d": "7 days", "30d": "30 days", last_month: "Last month", "90d": "90 days" };

export default async function PaymentsPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requirePermission("payments.read");
  const params = await readParams(searchParams);
  const receipt = await getNavReceipt(user.id, params.nav, "payments", params);
  const status = oneOf(params.status, schema.PAYMENT_STATUSES);
  const code = oneOf(params.code, schema.FAILURE_CODES);
  const custom = params.range ? undefined : customRange(params.from, params.to);
  const rangeKey = oneOf(params.range, RANGE_KEYS) ?? "7d";
  const range = custom ?? resolveRange(rangeKey);
  const method = oneOf(params.method, ["upi", "card", "netbanking", "wallet"] as const);
  const city = textParam(params.city);
  const min = numParam(params.min);
  const [{ rows, total, page, pageSize }, breakdown, stats] = await Promise.all([
    listPayments({ status, failureCode: code, range, method, city, minAmount: min }, { page: pageParam(params.page) }),
    failureBreakdown(range),
    paymentStats(range),
  ]);
  const inspect = params.inspect && /^pay_[a-z0-9]{4,20}$/i.test(params.inspect) ? params.inspect : null;
  const clean = {
    status,
    code,
    range: custom || rangeKey === "7d" ? undefined : rangeKey,
    method,
    city,
    min: min ? String(min) : undefined,
    from: custom ? params.from : undefined,
    to: custom ? params.to : undefined,
  };
  const here = { ...clean, page: page > 1 ? String(page) : undefined };
  const chips = [
    ...(custom ? [{ key: "from", label: custom.label }] : []),
    ...(method ? [{ key: "method", label: `Method: ${METHOD_LABEL[method]}` }] : []),
    ...(city ? [{ key: "city", label: `City: ${city}` }] : []),
    ...(min ? [{ key: "min", label: `Amount ≥ ${formatINR(min)}` }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Payments"
        description={
          <>
            <span title={`${formatDateTime(range.from)} – ${formatDateTime(range.to)} (IST)`} className="cursor-help underline decoration-dotted underline-offset-2">
              {range.label}
            </span>{" "}
            · every transaction, with retry eligibility computed by the same rule the engine uses.
          </>
        }
      />

      <dl className="mb-3 grid grid-cols-2 overflow-hidden rounded-[20px] bg-card lg:grid-cols-4">
        {[
          { label: "Processed", value: formatNumber(stats.processed), hint: formatCompactINR(stats.processedAmount) },
          { label: "Successful", value: formatNumber(stats.succeeded), hint: `${formatPercent(stats.successRate)} success rate` },
          {
            label: "Failed",
            value: formatNumber(stats.failed),
            hint: `${formatCompactINR(stats.failedAmount)} at risk`,
            tip: `Sum of failed payment amounts in ${range.label.toLowerCase()} (${formatDateTime(range.from)} – ${formatDateTime(range.to)}). Not all of it is retryable.`,
            tone: "text-destructive",
          },
          { label: "Eligible for retry", value: formatNumber(stats.eligible), hint: `of ${formatNumber(stats.failed)} failed`, tone: stats.eligible ? "text-info" : "" },
        ].map((m, i) => (
          <div key={m.label} className={`px-4 py-3 ${i % 2 === 1 ? "border-l" : ""} ${i >= 2 ? "border-t lg:border-t-0" : ""} ${i >= 1 ? "lg:border-l" : ""}`}>
            <dt className="text-xs text-muted-foreground">{m.label}</dt>
            <dd className={`mt-1 text-[22px] font-semibold leading-none tracking-tight tabular ${m.tone ?? ""}`}>{m.value}</dd>
            <dd className={`mt-1 text-[11px] text-muted-foreground ${"tip" in m ? "cursor-help underline decoration-dotted underline-offset-2" : ""}`} title={"tip" in m ? m.tip : undefined}>
              {m.hint}
            </dd>
          </div>
        ))}
      </dl>

      <details className="group mb-3 rounded-[16px] bg-card text-xs">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 font-medium [&::-webkit-details-marker]:hidden">
          AXIOM sandbox retry policy
          <span className="font-normal text-muted-foreground">· the rule behind every “Eligible” below, applied in this order</span>
          <span className="ml-auto text-muted-foreground group-open:hidden">Show</span>
        </summary>
        <table className="w-full border-t">
          <caption className="sr-only">Retry eligibility rules</caption>
          <tbody className="divide-y">
            {[
              ["Payment status", "Must be failed"],
              ["Order", "Must not be cancelled"],
              ["Failure reason", `Must be transient: ${[...RETRYABLE_CODES].map((c) => FAILURE_LABEL[c] ?? c).join(", ")}`],
              ["Attempts", `Fewer than ${MAX_RETRIES} retries already used`],
              ["Before each charge", "Version re-checked; an ambiguous gateway response is reconciled with the ledger, never blindly retried"],
            ].map(([k, v]) => (
              <tr key={k}>
                <th scope="row" className="w-40 px-4 py-1.5 text-left font-normal text-muted-foreground">
                  {k}
                </th>
                <td className="px-4 py-1.5">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      {receipt ? <NavReceipt r={receipt} base="/payments" params={params} /> : <ActiveFilters base="/payments" params={clean} chips={chips} />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          label="Status"
          base="/payments"
          params={clean}
          name="status"
          options={[{ label: "All" }, ...schema.PAYMENT_STATUSES.map((s) => ({ value: s, label: s === "retry_pending" ? "Retry pending" : s[0].toUpperCase() + s.slice(1) }))]}
        />
        <FilterTabs label="Period" base="/payments" params={clean} name="range" options={RANGE_KEYS.map((r) => ({ value: r === "7d" ? undefined : r, label: RANGE_LABEL[r] }))} />
        {breakdown.length > 0 && (
          <FilterTabs
            label="Reason"
            base="/payments"
            params={clean}
            name="code"
            options={[{ label: "Any" }, ...breakdown.map((b) => ({ value: b.code, label: FAILURE_LABEL[b.code] ?? b.code, count: b.count }))]}
          />
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={SearchXIcon}
          title={`No ${status ? `${(PAYMENT_STATUS_LABEL[status] ?? status).toLowerCase()} ` : ""}payments${code ? ` from ${(FAILURE_LABEL[code] ?? code).toLowerCase()}` : ""} in ${range.label.toLowerCase()}`}
          description="Try a wider period or a different status."
        />
      ) : (
        <div className="overflow-hidden rounded-[20px] border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 pl-4">
                  <SelectAllCell scope="payments" items={rows.map((p) => ({ type: "payment" as const, id: p.id, label: p.id }))} />
                </TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Retry</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="pr-4 text-right">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} data-state={inspect === p.id ? "selected" : undefined}>
                  <TableCell className="pl-4">
                    <SelectCell scope="payments" item={{ type: "payment", id: p.id, label: p.id }} />
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    <Link href={hrefWith("/payments", here, { inspect: p.id })} scroll={false} aria-label={`Inspect ${p.id}`} className={inspect === p.id ? "font-medium text-primary" : "text-muted-foreground hover:text-foreground hover:underline"}>
                      {p.id}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/orders/${p.orderNumber}`} className="font-mono text-xs text-primary hover:underline">
                      #{p.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-44 truncate">{p.customerName}</TableCell>
                  <TableCell className="text-muted-foreground">{METHOD_LABEL[p.method]}</TableCell>
                  <TableCell>
                    <PaymentStatus status={p.status} />
                  </TableCell>
                  <TableCell>
                    <FailureReason code={p.failureCode} />
                  </TableCell>
                  <TableCell>
                    {p.status === "failed" ? (
                      <Pill tone={p.eligibility.eligible ? "info" : "neutral"} dot={false} className="font-normal">
                        <span title={p.eligibility.reason}>{p.eligibility.eligible ? `Eligible · ${p.retryCount} of ${MAX_RETRIES} attempts used` : p.eligibility.reason}</span>
                      </Pill>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular">{formatINR(p.amount)}</TableCell>
                  <TableCell className="pr-4 text-right text-xs text-muted-foreground">{formatRelative(p.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <SelectionScopeGuard scope="payments" />
          <SelectionBar scope="payments" />
          <div className="border-t px-3 pb-3">
            <Pagination base="/payments" params={clean} page={page} pageSize={pageSize} total={total} />
          </div>
        </div>
      )}
      {inspect && <PaymentInspector id={inspect} closeHref={hrefWith("/payments", here, {})} />}
    </>
  );
}
