import Link from "next/link";
import type { Metadata } from "next";
import { requirePermission } from "@/server/auth/current-user";
import { listPayments, failureBreakdown } from "@/server/services/payments";
import { resolveRange, RANGE_KEYS, type RangeKey } from "@/server/services/time";
import { schema } from "@/server/db";
import { PageHeader } from "@/components/app/page-header";
import { FailureReason, PaymentStatus, Pill } from "@/components/app/status-badge";
import { ActiveFilters, EmptyState, FilterTabs, Pagination } from "@/components/app/url-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SelectAllCell, SelectCell, SelectionScopeGuard } from "@/components/selection/select-cells";
import { SelectionBar } from "@/components/selection/ask-axiom";
import { FAILURE_LABEL, METHOD_LABEL, formatINR, formatRelative } from "@/lib/format";
import { customRange, numParam, oneOf, pageParam, readParams, textParam, type RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Payments" };

const RANGE_LABEL: Record<RangeKey, string> = { today: "Today", "24h": "24h", "7d": "7 days", "30d": "30 days", last_month: "Last month", "90d": "90 days" };

export default async function PaymentsPage({ searchParams }: { searchParams: RawSearchParams }) {
  await requirePermission("payments.read");
  const params = await readParams(searchParams);
  const status = oneOf(params.status, schema.PAYMENT_STATUSES);
  const code = oneOf(params.code, schema.FAILURE_CODES);
  const custom = params.range ? undefined : customRange(params.from, params.to);
  const rangeKey = oneOf(params.range, RANGE_KEYS) ?? "7d";
  const range = custom ?? resolveRange(rangeKey);
  const method = oneOf(params.method, ["upi", "card", "netbanking", "wallet"] as const);
  const city = textParam(params.city);
  const min = numParam(params.min);
  const [{ rows, total, page, pageSize }, breakdown] = await Promise.all([
    listPayments({ status, failureCode: code, range, method, city, minAmount: min }, { page: pageParam(params.page) }),
    failureBreakdown(range),
  ]);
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
  const chips = [
    ...(custom ? [{ key: "from", label: custom.label }] : []),
    ...(method ? [{ key: "method", label: `Method: ${METHOD_LABEL[method]}` }] : []),
    ...(city ? [{ key: "city", label: `City: ${city}` }] : []),
    ...(min ? [{ key: "min", label: `Amount ≥ ${formatINR(min)}` }] : []),
  ];

  return (
    <>
      <PageHeader title="Payments" description={`${range.label} · every transaction, with retry eligibility computed by the same rule the engine uses.`} />

      <ActiveFilters base="/payments" params={clean} chips={chips} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          base="/payments"
          params={clean}
          name="status"
          options={[{ label: "All" }, ...schema.PAYMENT_STATUSES.map((s) => ({ value: s, label: s === "retry_pending" ? "Retry pending" : s[0].toUpperCase() + s.slice(1) }))]}
        />
        <FilterTabs base="/payments" params={clean} name="range" options={RANGE_KEYS.map((r) => ({ value: r === "7d" ? undefined : r, label: RANGE_LABEL[r] }))} />
      </div>

      {breakdown.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 text-muted-foreground">Failure reason</span>
          <Link
            href={`/payments?${new URLSearchParams({ ...(clean.range && { range: clean.range }), status: "failed" })}`}
            className={`rounded-full border px-2.5 py-1 ${!code ? "border-primary/40 bg-accent text-accent-foreground" : "hover:bg-muted"}`}
          >
            Any
          </Link>
          {breakdown.map((b) => (
            <Link
              key={b.code}
              href={`/payments?${new URLSearchParams({ ...(clean.range && { range: clean.range }), status: "failed", code: b.code })}`}
              className={`rounded-full border px-2.5 py-1 ${code === b.code ? "border-primary/40 bg-accent text-accent-foreground" : "hover:bg-muted"}`}
            >
              {FAILURE_LABEL[b.code] ?? b.code} <span className="tabular text-muted-foreground">{b.count}</span>
            </Link>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title="No payments match these filters" description="Try a wider date range or a different status." />
      ) : (
        <div className="rounded-xl border bg-card">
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
                <TableRow key={p.id}>
                  <TableCell className="pl-4">
                    <SelectCell scope="payments" item={{ type: "payment", id: p.id, label: p.id }} />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{p.id}</TableCell>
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
                        <span title={p.eligibility.reason}>{p.eligibility.eligible ? `Eligible · ${p.retryCount}/3` : p.eligibility.reason}</span>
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
    </>
  );
}
