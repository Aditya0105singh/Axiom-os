import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import { FilterMenu } from "./filter-menu";

type Params = Record<string, string | undefined>;

export function hrefWith(base: string, params: Params, patch: Params) {
  const next = { ...params, ...patch };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

/** Segmented filter rendered as links, so filters live in the URL and work without JS. */
export function FilterTabs({
  base,
  params,
  name,
  options,
  label,
}: {
  base: string;
  params: Params;
  name: string;
  options: { value?: string; label: string; count?: number }[];
  /** With a label, renders as the compact pill dropdown ("Status  All ▾"). */
  label?: string;
}) {
  if (label) return <FilterMenu base={base} params={params} name={name} label={label} options={options} />;
  const current = params[name];
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border bg-muted/40 p-0.5" role="tablist">
      {options.map((o) => {
        const active = (o.value ?? undefined) === (current ?? undefined);
        return (
          <Link
            key={o.label}
            role="tab"
            aria-selected={active}
            href={hrefWith(base, params, { [name]: o.value, page: undefined })}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
              active && "bg-background text-foreground shadow-sm",
            )}
          >
            {o.label}
            {o.count != null && <span className="tabular text-muted-foreground">{formatNumber(o.count)}</span>}
          </Link>
        );
      })}
    </div>
  );
}

export function Pagination({ base, params, page, pageSize, total }: { base: string; params: Params; page: number; pageSize: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors hover:bg-muted";
  return (
    <div className="flex items-center justify-between gap-4 px-1 pt-3 text-xs text-muted-foreground">
      <span className="tabular">
        {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </span>
      <div className="flex items-center gap-1.5">
        {page > 1 ? (
          <Link className={btn} href={hrefWith(base, params, { page: String(page - 1) })}>
            <ChevronLeft className="size-3.5" /> Previous
          </Link>
        ) : (
          <span className={cn(btn, "pointer-events-none opacity-40")}>
            <ChevronLeft className="size-3.5" /> Previous
          </span>
        )}
        <span className="tabular">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link className={btn} href={hrefWith(base, params, { page: String(page + 1) })}>
            Next <ChevronRight className="size-3.5" />
          </Link>
        ) : (
          <span className={cn(btn, "pointer-events-none opacity-40")}>
            Next <ChevronRight className="size-3.5" />
          </span>
        )}
      </div>
    </div>
  );
}

export function SearchBox({ base, params, placeholder }: { base: string; params: Params; placeholder: string }) {
  return (
    <form action={base} className="flex items-center">
      {Object.entries(params)
        .filter(([k, v]) => v && k !== "q" && k !== "page")
        .map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      <input
        name="q"
        defaultValue={params.q}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-8 w-56 rounded-lg border bg-background px-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    </form>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-14 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}

/** Chips for filters that aren't otherwise visible (often set by AXIOM navigation). Each chip clears itself. */
export function ActiveFilters({ base, params, chips }: { base: string; params: Params; chips: { key: string; label: string }[] }) {
  if (!chips.length) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">Applied filters</span>
      {chips.map((c) => (
        <Link
          key={c.key}
          href={hrefWith(base, params, { [c.key]: undefined, ...(c.key === "from" || c.key === "to" ? { from: undefined, to: undefined } : {}), page: undefined })}
          className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-accent px-2.5 py-1 text-accent-foreground hover:bg-accent/70"
          aria-label={`Remove filter ${c.label}`}
        >
          {c.label} <span aria-hidden>✕</span>
        </Link>
      ))}
    </div>
  );
}
