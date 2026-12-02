import Link from "next/link";
import { BadgeCheck, CircleAlert, Sparkles, X } from "lucide-react";
import type { NavReceipt as Receipt } from "@/server/services/nav-receipt";
import { cn } from "@/lib/utils";

/**
 * "Opened by AXIOM" banner above a destination table. The view itself lives in the URL, so refresh, back and
 * forward keep it; dismissing only drops the `nav` marker, Clear drops the filters too.
 */
export function NavReceipt({ r, base, params }: { r: Receipt; base: string; params: Record<string, string | undefined> }) {
  const without = new URLSearchParams(Object.entries(params).filter(([k, v]) => v && k !== "nav") as [string, string][]).toString();
  const ok = r.stepVerified && r.urlMatches;
  return (
    <section aria-label="Opened by AXIOM" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] border border-brand/40 bg-brand-soft px-3 py-2 text-xs">
      <Sparkles className="size-3.5 shrink-0 text-brand-ink" aria-hidden />
      <span className="font-medium">Opened by AXIOM</span>
      <span className="min-w-0 max-w-[28ch] truncate text-muted-foreground" title={r.objective}>
        “{r.objective}”
      </span>
      <span className="text-muted-foreground">·</span>
      <span>{r.label}</span>
      {r.filters.map((f) => (
        <span key={f.key} className="rounded-full bg-background px-2 py-0.5">
          {f.label}: <span className="font-medium">{f.value}</span>
        </span>
      ))}
      {r.total != null && (
        <span className="tabular">
          {r.total.toLocaleString("en-IN")} match{r.total === 1 ? "" : "es"}
        </span>
      )}
      <span className={cn("inline-flex items-center gap-1 font-medium", ok ? "text-success" : "text-warning")} title={ok ? "Route and filters read back from this page's URL; the run's postcondition passed" : undefined}>
        {ok ? <BadgeCheck className="size-3.5" aria-hidden /> : <CircleAlert className="size-3.5" aria-hidden />}
        {ok ? "verified" : r.urlMatches ? "not verified" : `filters changed since (${r.mismatched.join(", ")})`}
      </span>
      <span className="ml-auto flex items-center gap-1.5">
        <Link href={`/executions/${r.runId}`} className="rounded-md border bg-background px-2 py-0.5 hover:bg-muted">
          View objective
        </Link>
        <Link href={base} className="rounded-md border bg-background px-2 py-0.5 hover:bg-muted">
          Clear
        </Link>
        <Link href={without ? `${base}?${without}` : base} aria-label="Dismiss" className="grid size-6 place-items-center rounded-md hover:bg-background">
          <X className="size-3.5" aria-hidden />
        </Link>
      </span>
    </section>
  );
}
