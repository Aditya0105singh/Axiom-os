"use client";

import { useEffect, useState, useTransition } from "react";
import { ArrowRight, BadgeCheck, Check, ChevronDown, FlaskConical, Hand, Loader2, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { decideApprovalAction, getGatewayFaultAction, setGatewayFaultAction, simulateConcurrentEditAction } from "@/app/actions/approvals";
import type { DecisionResult } from "@/engine/pipeline";
import type { RetryPreview } from "@/engine/runtime/retry";
import { FAILURE_LABEL, formatCompactINR, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type FaultMode = "off" | "unavailable" | "response_lost";
const FAULTS: { mode: FaultMode; remaining: number; label: string; hint: string }[] = [
  { mode: "off", remaining: 0, label: "Healthy gateway", hint: "No injected faults" },
  { mode: "unavailable", remaining: 2, label: "Transient outage ×2", hint: "503 before charging; AXIOM backs off and retries" },
  { mode: "response_lost", remaining: 3, label: "Lost responses ×3", hint: "Charge commits but the reply is lost; AXIOM reads the ledger instead of resending" },
];

export function ApprovalPanel({
  approvalId,
  kind,
  preview,
  requestedBy,
  requires = "payments.retry",
  canDecide,
  cannotReason,
  onDecided,
  live = false,
}: {
  approvalId: string;
  kind: "retry_gate" | "retry_handoff";
  preview: RetryPreview;
  requestedBy?: string;
  /** Permission the approver needs; shown in the summary. */
  requires?: string;
  canDecide: boolean;
  cannotReason?: string | null;
  onDecided: (r: DecisionResult) => void;
  live?: boolean;
}) {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [acting, setActing] = useState<"approved" | "rejected" | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [fault, setFaultState] = useState<{ mode: FaultMode; remaining: number }>({ mode: "off", remaining: 0 });

  useEffect(() => {
    if (sandboxOpen) getGatewayFaultAction().then(setFaultState).catch(() => {});
  }, [sandboxOpen]);

  const decide = (decision: "approved" | "rejected") => {
    setActing(decision);
    start(async () => {
      const r = await decideApprovalAction({ approvalId, decision, note: note.trim() || undefined, live });
      setActing(null);
      if ("error" in r) return void toast.error(r.error);
      if (r.ok.stale?.length) toast.warning(`Approval expired: ${r.ok.stale.length} record changed after the preview. Nothing was charged.`);
      else toast.success(decision === "approved" ? "Approved. Executing on the sandbox gateway…" : "Rejected. Nothing was charged.");
      onDecided(r.ok);
    });
  };

  const rows = showAll ? preview.items : preview.items.slice(0, 6);
  const causes = Object.entries(
    preview.items.reduce<Record<string, number>>((m, i) => {
      const k = FAILURE_LABEL[i.failureCode ?? ""] ?? "Other";
      m[k] = (m[k] ?? 0) + 1;
      return m;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const versioned = preview.items.filter((i) => Number.isInteger(i.version)).length;

  return (
    <section data-tour="approval" data-req="④ Permission validation" aria-label="Approval summary" className="rounded-xl border border-info/40 bg-card">
      <header className="flex flex-wrap items-center gap-3 rounded-t-xl border-b bg-info-soft/50 px-4 py-3">
        <Hand className="size-4 text-info" aria-hidden />
        <h3 className="min-w-0 flex-1 text-sm font-medium">{kind === "retry_handoff" ? "Finance approval requested" : "Approval required before anything is charged"}</h3>
        <code className="hidden font-mono text-[11px] text-muted-foreground sm:block">{approvalId}</code>
      </header>

      <dl className="grid grid-cols-2 gap-px border-b bg-border sm:grid-cols-5">
        {[
          ["Payments", String(preview.items.length)],
          ["Amount", formatCompactINR(preview.amount), formatINR(preview.amount)],
          ["Environment", "Sandbox gateway"],
          ["Requested by", requestedBy ?? "—"],
          ["Requires", requires],
        ].map(([k, v, title]) => (
          <div key={k} className="min-w-0 bg-card px-4 py-2.5">
            <dt className="text-[11px] text-muted-foreground">{k}</dt>
            <dd className={cn("truncate", k === "Payments" || k === "Amount" ? "text-lg font-semibold tabular" : "text-xs font-medium", k === "Requires" && "font-mono")} title={title ?? v}>
              {v}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-3 px-4 py-3 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ul className="space-y-1" aria-label="Checks before approval">
          <li className="flex items-start gap-1.5">
            <BadgeCheck className="mt-px size-3.5 shrink-0 text-success" aria-hidden /> Record versions captured for {versioned} of {preview.items.length} payments
          </li>
          <li className="flex items-start gap-1.5">
            <BadgeCheck className="mt-px size-3.5 shrink-0 text-success" aria-hidden /> Preview computed with no writes
          </li>
          <li className="flex items-start gap-1.5">
            <BadgeCheck className="mt-px size-3.5 shrink-0 text-success" aria-hidden /> On approval, versions and eligibility are re-checked before each charge; any change expires the request
          </li>
        </ul>
        <div>
          <p className="text-muted-foreground">By cause</p>
          <p className="mt-0.5">{causes.map(([c, n]) => `${c} ${n}`).join(" · ")}</p>
          <p className="mt-2 text-muted-foreground">
            Approval authorises an attempt, not a guaranteed recovery. Declines are escalated to Finance review automatically.
          </p>
        </div>
      </div>

      <details className="group border-t">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-2.5 text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          Technical details · every payment, its version and the predicted change
          <ChevronDown className="ml-auto size-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Payment</th>
                <th className="py-2 font-medium">Cause</th>
                <th className="py-2 font-medium">Predicted change</th>
                <th className="py-2 text-right font-medium">Version</th>
                <th className="px-4 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.paymentId} className="border-b last:border-0">
                  <td className="px-4 py-2">
                    <span className="font-mono text-xs">{i.paymentId}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      #{i.orderNumber} · {i.customerName}
                    </span>
                  </td>
                  <td className="py-2 text-xs">{FAILURE_LABEL[i.failureCode ?? ""] ?? "—"}</td>
                  <td className="py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="rounded bg-danger-soft px-1.5 py-0.5 text-destructive">failed · {i.retryCount} of 3 attempts used</span>
                      <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
                      <span className="rounded bg-muted px-1.5 py-0.5">charged or declined · {i.retryCount + 1} of 3</span>
                    </span>
                  </td>
                  <td className="py-2 text-right font-mono text-[11px] text-muted-foreground">v{i.version}</td>
                  <td className="px-4 py-2 text-right tabular">{formatINR(i.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {preview.items.length > 6 && (
          <button type="button" onClick={() => setShowAll((s) => !s)} className="w-full border-t px-4 py-2 text-left text-xs text-muted-foreground hover:text-foreground">
            {showAll ? "Show fewer" : `Show all ${preview.items.length} payments`}
          </button>
        )}
        <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
          If charged, each order moves <span className="font-medium text-foreground">payment failed → paid</span>.
        </p>
      </details>

      <div className="border-t" data-tour="sandbox-controls">
        <button type="button" onClick={() => setSandboxOpen((o) => !o)} className="flex w-full items-center gap-1.5 px-4 py-2.5 text-xs text-muted-foreground hover:text-foreground">
          <FlaskConical className="size-3.5" /> Sandbox controls
          <ChevronDown className={cn("ml-auto size-3.5 transition-transform", sandboxOpen && "rotate-180")} />
        </button>
        {sandboxOpen && (
          <div className="space-y-3 px-4 pb-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {FAULTS.map((f) => {
                const active = fault.mode === f.mode;
                return (
                  <button
                    key={f.mode}
                    type="button"
                    onClick={async () => {
                      const r = await setGatewayFaultAction({ mode: f.mode, remaining: f.remaining });
                      if ("error" in r) toast.error(r.error);
                      else setFaultState(r.ok);
                    }}
                    className={cn("rounded-lg border p-2.5 text-left text-xs transition-colors hover:bg-muted", active && "border-primary/50 bg-accent")}
                  >
                    <span className="block font-medium">{f.label}</span>
                    <span className="text-muted-foreground">{f.hint}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={async () => {
                const r = await simulateConcurrentEditAction(approvalId);
                if ("error" in r) toast.error(r.error);
                else toast.message(`Another operator touched ${r.ok.paymentId} (order #${r.ok.orderNumber}). Approving now will be refused as stale.`);
              }}
              className="text-xs text-primary hover:underline"
            >
              Simulate a concurrent edit to the first payment
            </button>
          </div>
        )}
      </div>

      <footer className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-b-xl border-t bg-card/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        {canDecide ? (
          <>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={280}
              placeholder="Decision note (a reason is required to reject)"
              aria-label="Decision note"
              className="h-8 min-w-0 flex-1 rounded-lg border bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
            <button
              type="button"
              disabled={pending}
              onClick={() => decide("rejected")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-3 text-sm hover:bg-muted disabled:opacity-50"
            >
              {acting === "rejected" ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />} Reject
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => decide("approved")}
              data-tour="approve"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-50"
            >
              {acting === "approved" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Approve · retry {preview.items.length}
            </button>
          </>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" /> {cannotReason ?? "You can't decide this approval."} A Finance Manager can approve it from the Approvals page.
          </p>
        )}
      </footer>
    </section>
  );
}
