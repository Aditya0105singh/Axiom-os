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
  idle: "text-muted-foreground/70",
  active: "bg-hero text-hero-foreground shadow-sm",
  done: "bg-background text-foreground shadow-sm [&_svg]:text-success",
  partial: "bg-warning-soft text-warning",
  waiting: "bg-warning-soft text-warning",
  blocked: "bg-danger-soft text-destructive",
};

export function Pipeline({ stages }: { stages: StageState[] }) {
  return (
    <ol className="grid grid-cols-5 gap-1 rounded-2xl bg-card p-1" aria-label="Pipeline progress">
      {STAGES.map((s, i) => (
        <li key={s.label} className={cn("flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 transition-all duration-300", TONE[stages[i]])} aria-label={`${s.label}: ${stages[i]}`}>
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
