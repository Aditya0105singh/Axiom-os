"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleCheck, Lock, PauseCircle, Play, ShieldCheck, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { pauseEngineAction, resumeEngineAction } from "@/app/actions/control";
import { cn } from "@/lib/utils";
import { pillSolid } from "./pills";

type Impact = { domains: number; queued: number; writers: string[] };

export function PauseControl({ paused, impact, variant = "button" }: { paused: boolean; impact: Impact; variant?: "button" | "switch" }) {
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState<"1h" | "until_18" | "manual">("1h");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const resume = () =>
    start(async () => {
      const r = await resumeEngineAction();
      if ("error" in r && r.error) toast.error(r.error);
      else {
        toast.success("Writes resumed", { description: "Mutating steps can run again." });
        router.refresh();
      }
    });

  if (variant === "switch")
    return (
      <>
        <button
          type="button"
          role="switch"
          aria-checked={!paused}
          aria-label={paused ? "Writes paused. Resume writes" : "Writes running. Pause all writes"}
          disabled={pending}
          onClick={() => (paused ? resume() : setOpen(true))}
          className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", paused ? "bg-white/20" : "bg-brand")}
        >
          <span className={cn("absolute top-1 size-4 rounded-full bg-white shadow transition-all", paused ? "left-1" : "left-6")} />
        </button>
        {dialog()}
      </>
    );

  if (paused)
    return (
      <button type="button" disabled={pending} className={pillSolid} onClick={resume}>
        <Play className="size-3.5" /> Resume writes
      </button>
    );

  return (
    <>
      <button type="button" className={pillSolid} onClick={() => setOpen(true)}>
        <Lock className="size-3.5" /> Pause all writes
      </button>
      {dialog()}
    </>
  );

  function dialog() {
    return (
      <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <div>
            <DialogTitle className="text-[22px] font-semibold tracking-tight">Pause all writes?</DialogTitle>
            <DialogDescription className="mt-1 text-[13px]">Every write step stops right away. Anything already done stays done, and you can resume at any time.</DialogDescription>
          </div>
          <ul className="divide-y rounded-2xl bg-card text-[13px]">
            <li className="flex gap-3 px-4 py-3">
              <PauseCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">{impact.domains} domains stop writing</p>
                <p className="text-xs text-muted-foreground">{impact.writers.join(", ")}</p>
              </div>
            </li>
            <li className="flex gap-3 px-4 py-3">
              <CircleCheck className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">Reads, plans and previews keep working</p>
                <p className="text-xs text-muted-foreground">Objectives still compile and plan; write steps are blocked and audited.</p>
              </div>
            </li>
            <li className="flex gap-3 px-4 py-3">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
              <div>
                <p className="font-medium">
                  {impact.queued} approval{impact.queued === 1 ? "" : "s"} wait for a person
                </p>
                <p className="text-xs text-muted-foreground">Approving them while paused records the decision but charges nothing.</p>
              </div>
            </li>
          </ul>
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Pause for</p>
            <div role="radiogroup" aria-label="Pause duration" className="inline-flex gap-1 rounded-full bg-muted p-1">
              {(
                [
                  ["1h", "1 hour"],
                  ["until_18", "Until 6:00 PM"],
                  ["manual", "Until I resume"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={duration === v}
                  onClick={() => setDuration(v)}
                  className={cn("h-7 rounded-full px-3 text-xs", duration === v ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="pause-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Reason · shared with the team
            </label>
            <textarea
              id="pause-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={280}
              rows={3}
              placeholder="e.g. Gateway is returning timeouts; checking with the bank before more retries."
              className="w-full resize-none rounded-xl border bg-background px-3 py-2 text-[13px] outline-none focus:border-ring focus:ring-3 focus:ring-ring/20"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">Every role in your sandbox sees a “Writes paused” banner with this reason until writes resume. Other visitors are not affected.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t pt-4 sm:flex-nowrap">
            <span className="mr-auto inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5 shrink-0" /> Logged to the audit trail with your name
            </span>
            <button type="button" onClick={() => setOpen(false)} className="h-9 shrink-0 rounded-lg border border-input/60 px-4 text-[13px] font-medium transition-colors hover:bg-muted">
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || reason.trim().length < 3}
              onClick={() =>
                start(async () => {
                  const r = await pauseEngineAction({ duration, reason });
                  if ("error" in r && r.error) {
                    toast.error(r.error);
                    return;
                  }
                  setOpen(false);
                  setReason("");
                  toast.success("All writes paused", { description: `${impact.queued} queued approval${impact.queued === 1 ? "" : "s"} wait for a person.` });
                  router.refresh();
                })
              }
              className="h-9 shrink-0 rounded-lg border border-destructive/30 px-4 text-[13px] font-medium text-destructive hover:bg-danger-soft disabled:opacity-50"
            >
              {pending ? "Pausing…" : "Pause all writes"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      </>
    );
  }
}
