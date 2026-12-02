import type { Metadata } from "next";
import { SearchX as SearchXIcon } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { getNavReceipt } from "@/server/services/nav-receipt";
import { NavReceipt } from "@/components/app/nav-receipt";
import { listCategories, listProducts, type ProductSort } from "@/server/services/products";
import { PageHeader } from "@/components/app/page-header";
import { Pill } from "@/components/app/status-badge";
import { ActiveFilters, EmptyState, FilterTabs, Pagination, SearchBox, hrefWith } from "@/components/app/url-controls";
import Link from "next/link";
import { ProductInspector } from "./product-inspector";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SelectAllCell, SelectCell, SelectionScopeGuard } from "@/components/selection/select-cells";
import { SelectionBar } from "@/components/selection/ask-axiom";
import { formatINR, formatNumber, formatPercent } from "@/lib/format";
import { numParam, oneOf, pageParam, readParams, type RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Products" };

const SORTS: ProductSort[] = ["revenue", "units", "rating", "price", "name"];

export default async function ProductsPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requirePermission("products.read");
  const params = await readParams(searchParams);
  const receipt = await getNavReceipt(user.id, params.nav, "products", params);
  const categories = await listCategories();
  const category = oneOf(params.category, categories.map((c) => c.category));
  const sort = oneOf(params.sort, SORTS) ?? "revenue";
  const shortOnly = params.stock === "short";
  const q = params.q?.slice(0, 80) || undefined;
  const max = numParam(params.max);
  const { rows, total, page, pageSize } = await listProducts({ category, q, shortOnly, maxPrice: max }, { page: pageParam(params.page), sort });
  const clean = { category, sort: sort === "revenue" ? undefined : sort, stock: shortOnly ? "short" : undefined, q, max: max ? String(max) : undefined };
  const here = { ...clean, page: page > 1 ? String(page) : undefined };
  const inspect = params.inspect && /^[a-z0-9_]{3,40}$/i.test(params.inspect) ? params.inspect : null;
  const chips = [...(max ? [{ key: "max", label: `Price ≤ ${formatINR(max)}` }] : []), ...(q ? [{ key: "q", label: `Search: ${q}` }] : [])];

  return (
    <>
      <PageHeader
        title="Products"
        description="Catalog with all-time sales, return rate and live stock position."
        actions={<SearchBox base="/products" params={clean} placeholder="Search name, SKU, brand…" />}
      />
      {receipt ? <NavReceipt r={receipt} base="/products" params={params} /> : <ActiveFilters base="/products" params={clean} chips={chips} />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs label="Category" base="/products" params={clean} name="category" options={[{ label: "All" }, ...categories.map((c) => ({ value: c.category, label: c.category, count: c.count }))]} />
        <FilterTabs label="Stock" base="/products" params={clean} name="stock" options={[{ label: "Any" }, { value: "short", label: "Short vs paid orders" }]} />
        <FilterTabs
          label="Sort"
          base="/products"
          params={clean}
          name="sort"
          options={SORTS.map((s) => ({ value: s === "revenue" ? undefined : s, label: `By ${s}` }))}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={SearchXIcon}
          title={`No ${category ? `${category} ` : ""}products${shortOnly ? " short of stock for paid orders" : ""}${max ? ` under ${formatINR(max)}` : ""}${q ? ` matching “${q}”` : ""}`}
          description="Try another category, price or search term."
        />
      ) : (
        <div className="overflow-hidden rounded-[20px] border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 pl-4">
                  <SelectAllCell scope="products" items={rows.map((p) => ({ type: "product" as const, id: p.id, label: p.name }))} />
                </TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Rating</TableHead>
                <TableHead className="text-right">Units sold</TableHead>
                <TableHead className="text-right">
                  <span className="cursor-help underline decoration-dotted underline-offset-2" title="Units × unit price across all sold orders (paid, shipped, delivered; refunds included as sold), all time.">Revenue</span>
                </TableHead>
                <TableHead className="text-right">
                  <span className="cursor-help underline decoration-dotted underline-offset-2" title="Units returned ÷ units sold for this product, across the same orders as revenue.">Return rate</span>
                </TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="cursor-help underline decoration-dotted underline-offset-2" title="Available = on hand. Needed = units reserved by paid orders that haven't shipped. Short = needed − available.">Stock</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} data-state={inspect === p.id ? "selected" : undefined}>
                  <TableCell className="pl-4">
                    <SelectCell scope="products" item={{ type: "product", id: p.id, label: p.name }} />
                  </TableCell>
                  <TableCell>
                    <Link href={hrefWith("/products", here, { inspect: p.id })} scroll={false} className="block max-w-72 truncate font-medium hover:underline">
                      {p.name}
                    </Link>
                    <p className="font-mono text-[11px] text-muted-foreground">{p.sku}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.category}</TableCell>
                  <TableCell className="text-right tabular">{formatINR(p.price)}</TableCell>
                  <TableCell className="text-right tabular">
                    {p.rating.toFixed(1)} <span className="text-xs text-muted-foreground">({formatNumber(p.reviewCount)})</span>
                  </TableCell>
                  <TableCell className="text-right tabular">{formatNumber(p.units)}</TableCell>
                  <TableCell className="text-right tabular">{formatINR(p.revenue)}</TableCell>
                  <TableCell className="text-right tabular">{formatPercent(p.returnRate)}</TableCell>
                  <TableCell className="pr-4 text-right">
                    {p.shortage > 0 ? (
                      <span className="inline-flex flex-col items-end gap-0.5">
                        <Pill tone="danger">Short {p.shortage}</Pill>
                        <span className="text-[11px] text-muted-foreground tabular">
                          {p.onHand} available · {p.reserved} needed for paid orders
                        </span>
                      </span>
                    ) : (
                      <span className="tabular text-sm">
                        {p.onHand} <span className="text-xs text-muted-foreground">available · {p.reserved} needed</span>
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <SelectionScopeGuard scope="products" />
          <SelectionBar scope="products" />
          <div className="border-t px-3 pb-3">
            <Pagination base="/products" params={clean} page={page} pageSize={pageSize} total={total} />
          </div>
        </div>
      )}
      {inspect && <ProductInspector id={inspect} closeHref={hrefWith("/products", here, {})} />}
    </>
  );
}
