import Link from "next/link";
import { ChevronLeft, ChevronRight, Inbox, type LucideIcon } from "lucide-react";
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
          <span aria-disabled="true" className={cn(btn, "pointer-events-none border-dashed text-muted-foreground")}>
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
          <span aria-disabled="true" className={cn(btn, "pointer-events-none border-dashed text-muted-foreground")}>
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

/** Empty state with a small illustration: soft rings around an icon (default: an empty tray). */
export function EmptyState({ title, description, action, icon: Icon = Inbox }: { title: string; description?: string; action?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-[20px] bg-card px-6 py-14 text-center">
      <div className="relative mb-2 grid size-24 place-items-center" aria-hidden>
        <span className="absolute inset-0 rounded-full border border-dashed border-foreground/15" />
        <span className="absolute inset-3 rounded-full bg-background shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)]" />
        <span className="relative grid size-10 place-items-center rounded-xl bg-hero text-hero-foreground">
          <Icon className="size-[18px]" />
        </span>
        <span className="absolute right-1 top-3 size-2 rounded-full bg-brand" />
        <span className="absolute bottom-4 left-0.5 size-1.5 rounded-full bg-hero-accent" />
      </div>
      <p className="text-[15px] font-semibold">{title}</p>
      {description && <p className="max-w-sm text-[13px] text-muted-foreground">{description}</p>}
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

/**
 * A small GET form for filters that need a value (a city from a list, a minimum amount). Keeps the other
 * params as hidden fields and resets paging. Plain HTML: works without JavaScript.
 */
export function ValueFilters({
  base,
  params,
  fields,
}: {
  base: string;
  params: Params;
  fields: ({ name: string; label: string } & ({ kind: "select"; options: string[] } | { kind: "number"; placeholder?: string }))[];
}) {
  const own = new Set(fields.map((f) => f.name));
  return (
    <form action={base} className="flex flex-wrap items-center gap-1.5" aria-label="More filters">
      {Object.entries(params)
        .filter(([k, v]) => v && !own.has(k) && k !== "page")
        .map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      {fields.map((f) =>
        f.kind === "select" ? (
          <select key={f.name} name={f.name} defaultValue={params[f.name] ?? ""} aria-label={f.label} className="h-8 rounded-lg border border-input bg-background px-2 text-sm">
            <option value="">{f.label}: any</option>
            {f.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : (
          <input
            key={f.name}
            name={f.name}
            type="number"
            min={0}
            step={1000}
            inputMode="numeric"
            defaultValue={params[f.name] ?? ""}
            placeholder={f.placeholder}
            aria-label={f.label}
            className="h-8 w-36 rounded-lg border border-input bg-background px-2.5 text-sm placeholder:text-muted-foreground"
          />
        ),
      )}
      <button type="submit" className="h-8 rounded-lg border border-input px-3 text-sm hover:bg-muted">
        Apply
      </button>
    </form>
  );
}
