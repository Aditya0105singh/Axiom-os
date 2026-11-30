import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Kpi({
  label,
  value,
  delta,
  hint,
  href,
  tone,
  invertDelta = false,
}: {
  label: string;
  value: string;
  delta?: number | null;
  hint?: string;
  href?: string;
  tone?: "danger" | "warning";
  invertDelta?: boolean;
}) {
  const up = (delta ?? 0) >= 0;
  const good = invertDelta ? !up : up;
  const body = (
    <>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1.5 text-2xl font-semibold tracking-tight tabular",
          tone === "danger" && "text-destructive",
          tone === "warning" && "text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)]",
        )}
      >
        {value}
      </p>
      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
        {delta != null && (
          <span className={cn("inline-flex items-center gap-0.5 font-medium tabular", good ? "text-success" : "text-destructive")}>
            {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(delta * 100).toFixed(1)}%
          </span>
        )}
        {hint && <span className="truncate">{hint}</span>}
      </div>
    </>
  );
  const cls = "block rounded-xl border bg-card p-4 transition-colors";
  return href ? (
    <Link href={href} className={cn(cls, "hover:border-ring/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
