import Link from "next/link";
import { SearchX as SearchXIcon } from "lucide-react";
import type { Metadata } from "next";
import { requirePermission } from "@/server/auth/current-user";
import { getNavReceipt } from "@/server/services/nav-receipt";
import { NavReceipt } from "@/components/app/nav-receipt";
import { listOrderCities, listOrders } from "@/server/services/orders";
import { resolveRange, RANGE_KEYS } from "@/server/services/time";
import { schema } from "@/server/db";
import { PageHeader } from "@/components/app/page-header";
import { OrderStatus } from "@/components/app/status-badge";
import { ActiveFilters, EmptyState, FilterTabs, Pagination, SearchBox, ValueFilters } from "@/components/app/url-controls";
import { SelectAllCell, SelectCell, SelectionScopeGuard } from "@/components/selection/select-cells";
import { SelectionBar } from "@/components/selection/ask-axiom";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ORDER_STATUS_LABEL, formatDateTime, formatINR } from "@/lib/format";
import { customRange, numParam, oneOf, pageParam, readParams, textParam, type RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requirePermission("orders.read");
  const params = await readParams(searchParams);
  const receipt = await getNavReceipt(user.id, params.nav, "orders", params);
  const status = oneOf(params.status, schema.ORDER_STATUSES);
  const rangeKey = oneOf(params.range, RANGE_KEYS);
  const q = params.q?.slice(0, 80) || undefined;
  const city = textParam(params.city);
  const min = numParam(params.min);
  const custom = rangeKey ? undefined : customRange(params.from, params.to);
  const range = rangeKey ? resolveRange(rangeKey) : custom;
  const cities = await listOrderCities();
  const { rows, total, page, pageSize } = await listOrders({ status, q, range, city, minTotal: min }, { page: pageParam(params.page) });
  const clean = { status, range: rangeKey, q, city, min: min ? String(min) : undefined, from: custom ? params.from : undefined, to: custom ? params.to : undefined };
  const chips = [
    ...(range ? [{ key: rangeKey ? "range" : "from", label: range.label }] : []),
    ...(city ? [{ key: "city", label: `City: ${city}` }] : []),
    ...(min ? [{ key: "min", label: `Total ≥ ${formatINR(min)}` }] : []),
  ];

  return (
    <>
      <PageHeader title="Orders" description="Search by order number, customer name or email." actions={<SearchBox base="/orders" params={clean} placeholder="Search orders…" />} />
      {receipt ? <NavReceipt r={receipt} base="/orders" params={params} /> : <ActiveFilters base="/orders" params={clean} chips={chips} />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          label="Status"
          base="/orders"
          params={clean}
          name="status"
          options={[{ label: "All" }, ...schema.ORDER_STATUSES.filter((s) => s !== "pending").map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] }))]}
        />
        <ValueFilters
          base="/orders"
          params={clean}
          fields={[
            { name: "city", label: "City", kind: "select", options: cities },
            { name: "min", label: "Minimum total (₹)", kind: "number", placeholder: "Min total ₹" },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={SearchXIcon}
          title={`No ${status ? `${(ORDER_STATUS_LABEL[status] ?? status).toLowerCase()} ` : ""}orders${city ? ` from ${city}` : ""}${range ? ` in ${range.label.toLowerCase()}` : ""}${min ? ` above ${formatINR(min)}` : ""}`}
          description={q ? `Nothing matches “${q}”. Clear the search or a filter to see more.` : "Clear a filter or widen the period to see more."}
        />
      ) : (
        <div className="overflow-hidden rounded-[20px] border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 pl-4">
                  <SelectAllCell scope="orders" items={rows.map((o) => ({ type: "order" as const, id: String(o.number), label: `#${o.number}` }))} />
                </TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>City</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Items</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="pr-4 text-right">Placed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((o) => (
                <TableRow key={o.id} className="group">
                  <TableCell className="pl-4">
                    <SelectCell scope="orders" item={{ type: "order", id: String(o.number), label: `#${o.number}` }} />
                  </TableCell>
                  <TableCell>
                    <Link href={`/orders/${o.number}`} className="font-mono text-xs text-primary hover:underline">
                      #{o.number}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-52 truncate">{o.customerName}</TableCell>
                  <TableCell className="text-muted-foreground">{o.city}</TableCell>
                  <TableCell>
                    <OrderStatus status={o.status} />
                  </TableCell>
                  <TableCell className="text-right tabular">{o.items}</TableCell>
                  <TableCell className="text-right tabular">{formatINR(o.total)}</TableCell>
                  <TableCell className="whitespace-nowrap pr-4 text-right text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="border-t px-3 pb-3">
            <Pagination base="/orders" params={clean} page={page} pageSize={pageSize} total={total} />
          </div>
          <SelectionScopeGuard scope="orders" />
          <SelectionBar scope="orders" />
        </div>
      )}
    </>
  );
}
