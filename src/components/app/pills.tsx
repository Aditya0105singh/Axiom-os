import { cn } from "@/lib/utils";

const TONE = {
  waiting: "bg-warning-soft text-warning",
  auto: "bg-brand-soft text-brand-ink",
  failed: "bg-danger-soft text-destructive",
  blocked: "bg-danger-soft text-destructive",
  pending: "bg-warning-soft text-warning",
  ok: "bg-success-soft text-success",
  neutral: "bg-muted text-muted-foreground",
} as const;

export function TonePill({ tone, children, className }: { tone: keyof typeof TONE; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] font-medium", TONE[tone], className)}>{children}</span>;
}

export function StatusDot({ kind, count }: { kind: "needs" | "active" | "idle"; count?: number }) {
  if (kind === "needs")
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-warning">
        <span className="size-1.5 rounded-full bg-warning" aria-hidden /> Needs you · {count}
      </span>
    );
  if (kind === "active")
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-success">
        <span className="size-1.5 rounded-full bg-success" aria-hidden /> Active
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
      <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden /> Idle
    </span>
  );
}

/**
 * Action styles for links and buttons that can't use <Button> (e.g. plain <Link>s). Same look as the Button
 * variants: 8px radius, 36px tall, colour transitions only. Pills stay for filters, chips and status.
 */
const action = "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";
export const pillOutline = `${action} border border-input/60 bg-background hover:bg-muted`;
export const pillSolid = `${action} bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary),var(--background)_16%)]`;
export const actionBrand = `${action} bg-brand font-semibold text-brand-foreground hover:bg-[color-mix(in_oklch,var(--brand),black_8%)]`;
export const actionDestructive = `${action} bg-danger-soft text-destructive hover:bg-[color-mix(in_oklch,var(--danger-soft),var(--destructive)_14%)]`;
