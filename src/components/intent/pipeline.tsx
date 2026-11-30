import { Check, CircleDashed, Loader2, Pause, X, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export type StageState = "idle" | "active" | "done" | "partial" | "waiting" | "blocked";

const STAGES = [
  { label: "Compile", hint: "Language → typed goal" },
  { label: "Plan", hint: "Shortest valid workflow" },
  { label: "Authorize", hint: "Role and policy checks" },
  { label: "Execute", hint: "Real application state" },
  { label: "Verify", hint: "Outcome vs database" },
];

const ICON: Record<StageState, React.ReactNode> = {
  idle: <CircleDashed className="size-3.5" />,
  active: <Loader2 className="size-3.5 animate-spin" />,
  done: <Check className="size-3.5" />,
  partial: <Minus className="size-3.5" />,
  waiting: <Pause className="size-3.5" />,
  blocked: <X className="size-3.5" />,
};

const TONE: Record<StageState, string> = {
  idle: "text-muted-foreground border-border",
  active: "text-primary border-primary/40 bg-accent",
  done: "text-success border-success/30 bg-success-soft",
  partial: "text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)] border-warning/40 bg-warning-soft",
  waiting: "text-info border-info/30 bg-info-soft",
  blocked: "text-destructive border-destructive/30 bg-danger-soft",
};

export function Pipeline({ stages }: { stages: StageState[] }) {
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label="Pipeline progress">
      {STAGES.map((s, i) => (
        <li key={s.label} className={cn("flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors duration-300", TONE[stages[i]])}>
          <span className="shrink-0">{ICON[stages[i]]}</span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold">{s.label}</span>
            <span className="hidden truncate text-[11px] opacity-75 sm:block">{s.hint}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
