"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { resetDemoData } from "@/app/actions/session";

const REMOVED = [
  "Every run, plan and step result in your sandbox",
  "Approvals, tasks, reports and activity-log entries you created",
  "Payment retries and stock changes; orders and payments go back to the seeded state",
];

/** One confirmation for "Reset demo data", wherever it is offered. Says what goes, what stays and that it can't be undone. */
export function ResetDemoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const reset = () =>
    start(async () => {
      const res = await resetDemoData();
      if (res?.error) return void toast.error(`Reset didn't run: ${res.error}`);
      onOpenChange(false);
      toast.success(`Sandbox reset to the seeded data in ${res.ms} ms`);
      router.refresh();
    });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <div>
          <DialogTitle className="text-lg font-semibold tracking-tight">Reset your sandbox?</DialogTitle>
          <DialogDescription className="mt-1 text-[13px]">Puts the demo store back to its seeded state. Only your sandbox is affected; other visitors keep theirs.</DialogDescription>
        </div>
        <div className="rounded-2xl bg-card px-4 py-3 text-[13px]">
          <p className="text-xs font-medium text-muted-foreground">Removed</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {REMOVED.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs font-medium text-muted-foreground">Kept</p>
          <p className="mt-1">Your sign-in, role and theme. No real payment or account is touched: this is sandbox data.</p>
        </div>
        <p className="text-xs text-muted-foreground">This can&apos;t be undone. Any open run or approval link from before the reset will show as not found.</p>
        <div className="flex flex-wrap items-center gap-2 border-t pt-4 sm:flex-nowrap">
          <span className="mr-auto inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0" /> Any role can reset its own sandbox
          </span>
          <button type="button" onClick={() => onOpenChange(false)} className="h-9 shrink-0 rounded-lg border border-input/60 px-4 text-[13px] font-medium hover:bg-muted">
            Keep my data
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={reset}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-destructive/30 px-4 text-[13px] font-medium text-destructive hover:bg-danger-soft disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" /> {pending ? "Resetting…" : "Reset sandbox"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
