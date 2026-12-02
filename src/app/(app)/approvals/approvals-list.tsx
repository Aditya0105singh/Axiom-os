"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Clock, ExternalLink, X, TimerOff } from "lucide-react";
import type { ApprovalView } from "@/engine/pipeline";
import { ApprovalPanel } from "@/components/intent/approval-panel";
import { OutcomeHero, type OutcomeNumbers } from "@/components/app/outcome-hero";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { APPROVAL_FILTERS, type ApprovalFilter } from "./filters";

const DECISION: Record<string, { label: string; icon: React.ReactNode; cls: string }> = {
  approved: { label: "Approved", icon: <Check className="size-3.5" />, cls: "bg-success-soft text-success" },
  rejected: { label: "Rejected", icon: <X className="size-3.5" />, cls: "bg-danger-soft text-destructive" },
  expired: { label: "Expired", icon: <TimerOff className="size-3.5" />, cls: "bg-warning-soft text-warning" },
  pending: { label: "Pending", icon: <Clock className="size-3.5" />, cls: "bg-info-soft text-info" },
};


function DecisionPill({ decision }: { decision: string }) {
  const d = DECISION[decision] ?? DECISION.pending;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", d.cls)}>
      {d.icon}
      {d.label}
    </span>
  );
}

export function ApprovalsInbox({
  approvals,
  outcomes,
  filter,
  selectedId,
}: {
  approvals: ApprovalView[];
  outcomes: Record<string, Outcome>;
  filter: ApprovalFilter;
  selectedId: string | null;
}) {
  const router = useRouter();
  const counts = Object.fromEntries(APPROVAL_FILTERS.map((f) => [f, f === "all" ? approvals.length : approvals.filter((a) => a.decision === f).length]));
  const shown = filter === "all" ? approvals : approvals.filter((a) => a.decision === filter);
  const selected = approvals.find((a) => a.id === selectedId) ?? (selectedId ? null : shown[0] ?? null);
  const href = (p: { f?: string; id?: string }) => `/approvals?${new URLSearchParams({ f: p.f ?? filter, ...(p.id ? { id: p.id } : {}) })}`;

  return (
    <div className="grid min-h-[560px] overflow-hidden rounded-[20px] border bg-background md:grid-cols-[360px_minmax(0,1fr)]">
      <aside className={cn("flex min-w-0 flex-col border-b bg-card md:border-b-0 md:border-r", selectedId && "hidden md:flex")}>
        <nav aria-label="Filter approvals" className="m-2 flex gap-0.5 overflow-x-auto rounded-full bg-muted p-0.5">
          {APPROVAL_FILTERS.map((f) => (
            <Link
              key={f}
              href={href({ f })}
              aria-current={f === filter ? "page" : undefined}
              className={cn("shrink-0 rounded-full px-2 py-1 text-[11.5px] capitalize", f === filter ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {f} <span className="tabular text-muted-foreground">{counts[f]}</span>
            </Link>
          ))}
        </nav>
        {shown.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">No {filter === "all" ? "" : filter} approvals.</p>
        ) : (
          <ul className="max-h-[640px] divide-y overflow-y-auto">
            {shown.map((a) => (
              <li key={a.id}>
                <Link
                  href={href({ id: a.id })}
                  aria-current={selected?.id === a.id ? "true" : undefined}
                  className={cn("block px-4 py-3 text-sm transition-colors hover:bg-background", selected?.id === a.id && "bg-muted/60 shadow-[inset_2px_0_0_var(--primary)]")}
                >
                  <div className="flex items-center gap-2">
                    <DecisionPill decision={a.decision} />
                    <span className="ml-auto text-[11px] text-muted-foreground">{formatRelative(a.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[13px]">{a.reason}</p>
                  <p className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate">{a.requestedBy.name}</span>
                    {a.preview && (
                      <span className="ml-auto shrink-0 tabular">
                        {a.preview.items.length} · {formatINR(a.preview.amount)}
                      </span>
                    )}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className={cn("min-w-0 p-4", !selectedId && "hidden md:block")} aria-label="Approval detail">
        {selectedId && (
          <Link href={href({})} className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground md:hidden">
            <ArrowLeft className="size-3.5" /> All approvals
          </Link>
        )}
        {!selected ? (
          <p className="py-16 text-center text-sm text-muted-foreground">{selectedId ? "This approval no longer exists (demo data may have been reset)." : "Select an approval to see its preview."}</p>
        ) : (
          <Detail
            a={selected}
            outcome={outcomes[selected.childRunId ?? selected.runId]}
            onDecided={() => {
              // Keep the decided approval on screen (with its result and the approver's run), not the next pending one.
              router.replace(href({ f: "all", id: selected.id }), { scroll: false });
              router.refresh();
            }}
          />
        )}
      </section>
    </div>
  );
}

type Outcome = { status: string; lines: string[]; hero: { n: OutcomeNumbers; objective: string | null } | null };

function Detail({ a, outcome, onDecided }: { a: ApprovalView; outcome?: Outcome; onDecided: () => void }) {
  return (
    <div className="space-y-4">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <DecisionPill decision={a.decision} />
          <code className="font-mono text-[11px] text-muted-foreground">{a.id}</code>
        </div>
        <h2 className="mt-2 text-base font-semibold">{a.reason}</h2>
        {/* While pending, the approval summary below states who asked and what it needs; avoid saying it twice. */}
        <dl className={cn("mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2", a.decision === "pending" && a.preview && "hidden")}>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Requested by</dt>
            <dd>
              {a.requestedBy.name} {a.requestedBy.title && <span className="text-muted-foreground">({a.requestedBy.title})</span>}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Requested</dt>
            <dd>{formatDateTime(a.createdAt)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Requires</dt>
            <dd>
              <code className="font-mono">{a.requiredPermission}</code>
            </dd>
          </div>
          {a.approver && (
            <div className="flex gap-2">
              <dt className="text-muted-foreground">Decided by</dt>
              <dd>
                {a.approver.name}
                {a.decidedAt ? ` · ${formatDateTime(a.decidedAt)}` : ""}
              </dd>
            </div>
          )}
        </dl>
        {a.decisionNote && <p className="mt-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">“{a.decisionNote}”</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Link href={`/executions/${a.runId}`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
            Requesting run <ExternalLink className="size-3" />
          </Link>
          {a.childRunId && (
            <Link href={`/executions/${a.childRunId}`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
              Approver&apos;s run <ExternalLink className="size-3" />
            </Link>
          )}
          <Link href={`/audit?run=${a.childRunId ?? a.runId}`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
            Audit trail <ExternalLink className="size-3" />
          </Link>
        </div>
      </header>

      {a.decision === "pending" && a.preview ? (
        <ApprovalPanel
          approvalId={a.id}
          kind={a.kind as "retry_gate" | "retry_handoff"}
          preview={a.preview}
          requestedBy={`${a.requestedBy.name} (${a.requestedBy.title})`}
          requires={a.requiredPermission}
          canDecide={a.canDecide}
          cannotReason={a.cannotReason}
          onDecided={onDecided}
        />
      ) : (
        <>
          {a.decision === "expired" && (
            <p className="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-xs">
              A previewed payment changed after this request was made, so nothing was charged. Plan the objective again to get a fresh preview and approval.
            </p>
          )}
          {a.decision === "approved" && outcome?.hero && <OutcomeHero n={outcome.hero.n} runStatus={outcome.status} objective={outcome.hero.objective} />}
          {a.decision === "approved" && outcome && !outcome.hero && outcome.lines.length > 0 && (
            <div className="rounded-lg border px-3 py-2 text-xs">
              <p className="mb-1 font-medium">Result · {outcome.status}</p>
              <ul className="space-y-0.5 text-muted-foreground">
                {outcome.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          {a.preview && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <caption className="border-b px-3 py-2 text-left font-medium">
                  Previewed retries · {a.preview.items.length} payments · {formatINR(a.preview.amount)}
                </caption>
                <thead className="text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-3 py-1.5 text-left font-normal">Order</th>
                    <th className="px-3 py-1.5 text-left font-normal">Customer</th>
                    <th className="px-3 py-1.5 text-left font-normal">Failure</th>
                    <th className="px-3 py-1.5 text-right font-normal">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {a.preview.items.map((i) => (
                    <tr key={i.paymentId}>
                      <td className="px-3 py-1.5 font-mono">
                        <Link href={`/orders/${i.orderNumber}`} className="hover:underline">
                          #{i.orderNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-1.5">{i.customerName}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{String(i.failureCode ?? "").replace(/_/g, " ")}</td>
                      <td className="px-3 py-1.5 text-right tabular">{formatINR(i.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
