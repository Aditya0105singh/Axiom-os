"use client";

import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

type Params = Record<string, string | undefined>;
type Option = { value?: string; label: string; count?: number };

function hrefWith(base: string, params: Params, patch: Params) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...patch })) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

/**
 * Pill dropdown filter ("Status  All ▾"), the reference design's filter style. Each choice is a real link,
 * so the filter lives in the URL like the segmented FilterTabs it replaces.
 */
export function FilterMenu({ base, params, name, label, options }: { base: string; params: Params; name: string; label: string; options: Option[] }) {
  const current = options.find((o) => (o.value ?? undefined) === (params[name] ?? undefined)) ?? options[0];
  const active = params[name] != null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border bg-background pl-3 pr-2 text-[12px] transition-colors hover:bg-muted data-[state=open]:bg-muted",
          active && "border-foreground/25",
        )}
        aria-label={`${label}: ${current.label}`}
      >
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">
          {current.label}
          {current.count != null && !current.value ? ` ${formatNumber(current.count)}` : ""}
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44 rounded-xl">
        {options.map((o) => {
          const selected = o === current;
          return (
            <DropdownMenuItem key={o.label} asChild>
              <Link href={hrefWith(base, params, { [name]: o.value, page: undefined })} className="flex items-center gap-2">
                <Check className={cn("size-3.5", selected ? "opacity-100" : "opacity-0")} />
                <span className="flex-1">{o.label}</span>
                {o.count != null && <span className="text-xs tabular text-muted-foreground">{formatNumber(o.count)}</span>}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Right-aligned totals line next to the filters ("1,912 actions · 1,798 automatic …"). */
export function Totals({ items }: { items: { value: number; label: string; tone?: "success" | "brand" | "warning" | "danger" }[] }) {
  const tone = { success: "text-success", brand: "text-brand", warning: "text-warning", danger: "text-destructive" } as const;
  return (
    <p className="ml-auto flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label}>
          <span className={cn("font-semibold tabular text-foreground", i.tone && tone[i.tone])}>{formatNumber(i.value)}</span> {i.label}
        </span>
      ))}
    </p>
  );
}
