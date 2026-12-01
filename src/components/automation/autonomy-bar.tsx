import { cn } from "@/lib/utils";

/** Five-step autonomy meter: Observe → Recommend → Draft → Approve first → Autonomous. */
export function AutonomyBar({ level, className }: { level: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-5 gap-1", className)} role="img" aria-label={`Autonomy level ${level} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cn("h-[3px] rounded-full", i <= level ? "bg-brand" : "bg-foreground/10")} />
      ))}
    </div>
  );
}

const TONE = {
  waiting: "bg-warning-soft text-warning",
  auto: "bg-brand-soft text-brand",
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

/** Outline pill link/button used in page headers (video: "Activity log", "Permissions"). */
export const pillOutline = "inline-flex h-9 items-center gap-1.5 rounded-full border bg-background px-3.5 text-[13px] font-medium transition-[background-color,transform] hover:bg-muted active:scale-[0.97] disabled:opacity-50";
export const pillSolid = "inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-[background-color,transform] hover:bg-primary/85 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100";
