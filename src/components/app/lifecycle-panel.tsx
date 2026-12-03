import Link from "next/link";
import { ArrowRight, Check, CircleDashed, Hand, Loader2, Minus, X } from "lucide-react";
import type { Lifecycle, StageStatus } from "@/server/services/lifecycle";
import { formatCompactINR, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PassportStatusPill } from "./run-status";

const ICON: Record<StageStatus, React.ReactNode> = {
  done: <Check className="size-3.5 text-success" aria-hidden />,
  waiting: <Hand className="size-3.5 text-warning" aria-hidden />,
  running: <Loader2 className="size-3.5 animate-spin text-info" aria-hidden />,
  pending: <CircleDashed className="size-3.5 text-muted-foreground" aria-hidden />,
  failed: <X className="size-3.5 text-destructive" aria-hidden />,
  skipped: <Minus className="size-3.5 text-muted-foreground" aria-hidden />,
};
const STAGE_WORD: Record<StageStatus, string> = { done: "done", waiting: "waiting", running: "running", pending: "not yet", failed: "failed", skipped: "skipped" };
const ROLE: Record<string, string> = { analyst: "Operations Analyst", ops_manager: "Operations Manager", finance_manager: "Finance Manager" };

/**
 * The objective across linked runs: Analyst investigation → Finance approval → retries → reconciliation.
 * Every number and stage comes from persisted rows (see server/services/lifecycle.ts).
 */
export function LifecyclePanel({ life, currentRunId, compact = false }: { life: Lifecycle; currentRunId?: string; compact?: boolean }) {
  const n = life.numbers;
  return (
    <section data-tour="lifecycle" data-req="⑥ State verification · objective lifecycle" className="rounded-[20px] bg-card" aria-label="Objective lifecycle">
      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <h2 className="flex-1 text-sm font-medium">Objective lifecycle</h2>
        <PassportStatusPill status={life.status} />
      </header>
      <p className="px-4 pt-3 text-[13px] leading-relaxed">{life.summary}</p>

      {n && (
        <div className="mx-4 mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border sm:grid-cols-4">
          {[
            ["Investigated", String(n.investigated), `${formatCompactINR(n.atRisk)} at risk`, "investigated"],
            ["Eligible for retry", String(n.eligible), formatCompactINR(n.eligibleAmount), "eligible"],
            ["Recovered", n.attempted ? `${n.charged} of ${n.attempted}` : "—", n.attempted ? `${formatCompactINR(n.recovered)} charged` : "not retried yet", "recovered"],
            ["Still unresolved", String(n.stillUnresolved), `${n.review} review · ${n.declined} declined${n.attempted ? "" : ` · ${n.eligible} awaiting retry`}`, "unresolved"],
          ].map(([k, v, sub, m]) => (
            <Link
              key={k}
              href={`/executions/${life.rootRunId}/evidence?m=${m}`}
              aria-label={`${k}: ${v}. Show the records`}
              className="group bg-surface-row px-3 py-2.5 transition-colors hover:bg-muted"
            >
              <p className="text-[11px] text-muted-foreground">{k}</p>
              <p className="tabular text-lg font-semibold leading-tight">{v}</p>
              <p className="text-[11px] text-muted-foreground">
                {sub}
                <span className="ml-1 text-brand-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Records →</span>
              </p>
            </Link>
          ))}
        </div>
      )}
      {n && (
        <p className="mx-4 mt-1.5 text-[11px] text-muted-foreground">
          Each figure opens the records behind it, as recorded at execution and as they are now.{" "}
          <Link href={`/executions/${life.rootRunId}/evidence`} className="text-brand-ink hover:underline" data-tour="evidence-link">
            Open evidence
          </Link>
        </p>
      )}

      <ol className={cn("space-y-0 px-4 py-3", compact && "pb-2")}>
        {life.stages.map((s, i) => (
          <li key={s.key} className="relative flex gap-3 pb-2.5 last:pb-0">
            {i < life.stages.length - 1 && <span className="absolute left-[11px] top-6 h-[calc(100%-18px)] w-px bg-border" aria-hidden />}
            <span className="z-[1] grid size-6 shrink-0 place-items-center rounded-full border bg-background">{ICON[s.status]}</span>
            <span className="min-w-0 flex-1 pt-0.5">
              <span className="block text-[13px] font-medium">
                {s.label} <span className="sr-only">({STAGE_WORD[s.status]})</span>
              </span>
              <span className="block text-[12px] text-muted-foreground">{s.detail}</span>
            </span>
            {s.runId && s.runId !== currentRunId && (
              <Link href={`/executions/${s.runId}`} className="shrink-0 self-center text-[11.5px] font-medium text-brand-ink hover:underline">
                Open run
              </Link>
            )}
            {s.approvalId && (
              <Link href={`/approvals?id=${s.approvalId}&f=all`} className="shrink-0 self-center text-[11.5px] font-medium text-brand-ink hover:underline">
                Approval
              </Link>
            )}
          </li>
        ))}
      </ol>

      {!compact && life.runs.length > 0 && (
        <div className="border-t px-4 py-3">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">Linked runs</p>
          <ul className="flex flex-wrap items-center gap-2 text-[12px]">
            {life.runs.map((r, i) => (
              <li key={r.id} className="flex items-center gap-2">
                {i > 0 && <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />}
                {r.id === currentRunId ? (
                  <span className="rounded-lg bg-surface-row px-2 py-1">
                    {r.part === "finance" ? "Finance run" : r.part === "investigation" ? "Investigation" : "Run"} · {r.actor} ({ROLE[r.role] ?? r.role}) · this run
                  </span>
                ) : (
                  <Link href={`/executions/${r.id}`} className="rounded-lg bg-surface-row px-2 py-1 hover:underline">
                    {r.part === "finance" ? "Finance run" : r.part === "investigation" ? "Investigation" : "Run"} · {r.actor} ({ROLE[r.role] ?? r.role})
                  </Link>
                )}
              </li>
            ))}
            {life.approval?.at && (
              <li className="text-muted-foreground">
                · approval {life.approval.decision} {life.approval.by ? `by ${life.approval.by}` : ""} {formatDateTime(life.approval.at)}
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
