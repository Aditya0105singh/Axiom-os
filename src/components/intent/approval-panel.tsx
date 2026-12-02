"use client";

import { useEffect, useState, useTransition } from "react";
import { ArrowRight, Check, ChevronDown, FlaskConical, Hand, Loader2, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { decideApprovalAction, getGatewayFaultAction, setGatewayFaultAction, simulateConcurrentEditAction } from "@/app/actions/approvals";
import type { DecisionResult } from "@/engine/pipeline";
import type { RetryPreview } from "@/engine/runtime/retry";
import { FAILURE_LABEL, formatINR } from "@/lib/format";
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
  canDecide,
  cannotReason,
  onDecided,
  live = false,
}: {
  approvalId: string;
  kind: "retry_gate" | "retry_handoff";
  preview: RetryPreview;
  requestedBy?: string;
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

  return (
    <section data-req="④ Permission validation" className="overflow-hidden rounded-xl border border-info/40 bg-card">
      <header className="flex flex-wrap items-center gap-3 border-b bg-info-soft/50 px-4 py-3">
        <Hand className="size-4 text-info" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium">{kind === "retry_handoff" ? "Finance approval requested" : "Approval required before anything is charged"}</h3>
          <p className="text-xs text-muted-foreground">
            Retry {preview.items.length} payments · <span className="font-medium text-foreground tabular">{formatINR(preview.amount)}</span> on the sandbox gateway
            {requestedBy ? ` · requested by ${requestedBy}` : ""}
          </p>
        </div>
        <code className="hidden font-mono text-[11px] text-muted-foreground sm:block">{approvalId}</code>
      </header>

      <div className="px-4 pt-3 text-xs text-muted-foreground">
        Simulated without side effects. Each row was snapshotted at version shown; if any record changes before you approve, the approval expires.
      </div>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Payment</th>
              <th className="py-2 font-medium">Cause</th>
              <th className="py-2 font-medium">Predicted change</th>
              <th className="py-2 text-right font-medium">v</th>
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
                    <span className="rounded bg-danger-soft px-1.5 py-0.5 text-destructive">failed · {i.retryCount}/3</span>
                    <ArrowRight className="size-3 text-muted-foreground" />
                    <span className="rounded bg-muted px-1.5 py-0.5">charged or declined · {i.retryCount + 1}/3</span>
                  </span>
                </td>
                <td className="py-2 text-right font-mono text-[11px] text-muted-foreground">{i.version}</td>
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
        If charged, each order moves <span className="font-medium text-foreground">payment failed → paid</span>. Declines are escalated to Finance review automatically.
      </p>

      <div className="border-t">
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

      <footer className="flex flex-wrap items-center gap-2 border-t bg-muted/30 px-4 py-3">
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
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-50"
            >
              {acting === "approved" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Approve and run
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
