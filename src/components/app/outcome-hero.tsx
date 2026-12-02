import Link from "next/link";
import { BadgeCheck, CircleAlert, Hand, Play, Target } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

const OBJECTIVE: Record<string, [string, "success" | "warning" | "danger" | "info"]> = {
  achieved: ["Objective achieved", "success"],
  partially_achieved: ["Objective partially achieved", "warning"],
  awaiting_approval: ["Objective awaiting approval", "info"],
  in_progress: ["Objective in progress", "info"],
  blocked: ["Objective blocked", "danger"],
  failed: ["Objective failed", "danger"],
  stopped: ["Objective stopped", "warning"],
};
const TONE = { success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-destructive", info: "bg-info-soft text-info" } as const;

export type OutcomeNumbers = {
  recovered: number;
  attempted: number;
  charged: number;
  declined: number;
  reconciled: { matched: number; checked: number } | null;
  duplicates: number | null;
};

/**
 * What happened after an approval, outcome first: money recovered, then the counts that explain it. Every number is
 * read from the run's recorded outputs (retry results, reconcile check against the gateway ledger).
 */
export function OutcomeHero({ n, runStatus, objective, reviewHref = "/tasks" }: { n: OutcomeNumbers; runStatus: string; objective?: string | null; reviewHref?: string }) {
  const obj = objective ? OBJECTIVE[objective] : null;
  const done = runStatus === "succeeded";
  const stat = (label: string, value: React.ReactNode, ok?: boolean) => (
    <div className="min-w-0 bg-card px-4 py-2.5">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className={cn("text-base font-semibold tabular", ok === false && "text-destructive")}>{value}</dd>
    </div>
  );
  return (
    <section aria-label="Outcome" className="overflow-hidden rounded-xl border border-success/30 bg-card">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2 px-4 pb-3 pt-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Recovered</p>
          <p className="text-[28px] font-semibold leading-none tracking-tight text-success tabular">{formatINR(n.recovered)}</p>
        </div>
        <ul className="ml-auto flex flex-wrap gap-1.5 text-[11px] font-medium" aria-label="Status">
          <li className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", TONE.success)}>
            <Hand className="size-3" aria-hidden /> Approval granted
          </li>
          <li className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", done ? TONE.success : TONE.danger)}>
            <Play className="size-3" aria-hidden /> Execution {done ? "completed" : runStatus.replace("_", " ")}
          </li>
          {obj && (
            <li className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", TONE[obj[1]])}>
              <Target className="size-3" aria-hidden /> {obj[0]}
            </li>
          )}
        </ul>
      </div>
      <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-4">
        {stat("Charged", `${n.charged} of ${n.attempted}`)}
        {stat(
          "Declined",
          n.declined ? (
            <Link href={reviewHref} className="text-brand-ink hover:underline">
              {n.declined} of {n.attempted} → review tasks
            </Link>
          ) : (
            `0 of ${n.attempted}`
          ),
        )}
        {stat("Reconciled with the ledger", n.reconciled ? `${n.reconciled.matched} of ${n.reconciled.checked}` : "—", n.reconciled ? n.reconciled.matched === n.reconciled.checked : undefined)}
        {stat("Duplicate charges", n.duplicates ?? "—", n.duplicates == null ? undefined : n.duplicates === 0)}
      </dl>
      <p className="flex items-center gap-1.5 border-t px-4 py-2 text-[11px] text-muted-foreground">
        {n.reconciled && n.reconciled.matched === n.reconciled.checked ? <BadgeCheck className="size-3.5 text-success" aria-hidden /> : <CircleAlert className="size-3.5 text-warning" aria-hidden />}
        Counts come from the retry results; reconciliation and duplicates are checked against the sandbox gateway ledger.
      </p>
    </section>
  );
}
