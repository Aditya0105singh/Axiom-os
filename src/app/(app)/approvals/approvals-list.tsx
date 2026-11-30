"use client";

import { useRouter } from "next/navigation";
import { Check, Clock, X, TimerOff } from "lucide-react";
import type { ApprovalView } from "@/engine/pipeline";
import { ApprovalPanel } from "@/components/intent/approval-panel";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const DECISION: Record<string, { label: string; icon: React.ReactNode; cls: string }> = {
  approved: { label: "Approved", icon: <Check className="size-3.5" />, cls: "bg-success-soft text-success" },
  rejected: { label: "Rejected", icon: <X className="size-3.5" />, cls: "bg-danger-soft text-destructive" },
  expired: { label: "Expired · data changed", icon: <TimerOff className="size-3.5" />, cls: "bg-warning-soft" },
  pending: { label: "Pending", icon: <Clock className="size-3.5" />, cls: "bg-info-soft text-info" },
};

export function ApprovalsList({ approvals, outcomes }: { approvals: ApprovalView[]; outcomes: Record<string, { status: string; lines: string[] }> }) {
  const router = useRouter();
  const pending = approvals.filter((a) => a.decision === "pending");
  const decided = approvals.filter((a) => a.decision !== "pending");

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-medium">
          Waiting for a decision <span className="text-muted-foreground tabular">{pending.length}</span>
        </h2>
        {pending.length === 0 && <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Nothing is waiting for approval.</p>}
        {pending.map((a) =>
          a.preview ? (
            <ApprovalPanel
              key={a.id}
              approvalId={a.id}
              kind={a.kind}
              preview={a.preview}
              requestedBy={`${a.requestedBy.name} (${a.requestedBy.title}) · ${formatRelative(a.createdAt)}`}
              canDecide={a.canDecide}
              cannotReason={a.cannotReason}
              onDecided={() => router.refresh()}
            />
          ) : null,
        )}
      </section>

      {decided.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">History</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {decided.map((a) => {
              const d = DECISION[a.decision] ?? DECISION.pending;
              const run = outcomes[a.childRunId ?? a.runId];
              return (
                <li key={a.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", d.cls)}>
                      {d.icon}
                      {d.label}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{a.reason}</span>
                    <span className="text-xs text-muted-foreground">{a.preview ? formatINR(a.preview.amount) : ""}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Requested by {a.requestedBy.name}
                    {a.approver ? ` · decided by ${a.approver.name}` : ""}
                    {a.decidedAt ? ` · ${formatDateTime(a.decidedAt)}` : ""}
                    {a.decisionNote ? ` · “${a.decisionNote}”` : ""}
                  </p>
                  {a.decision === "approved" && run && run.lines.length > 0 && (
                    <p className="mt-1 text-xs">
                      <span className="text-muted-foreground">Result ({run.status}):</span> {run.lines.join(" · ")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
