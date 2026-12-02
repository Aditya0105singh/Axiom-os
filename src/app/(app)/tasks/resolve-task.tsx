"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { resolveTaskAction } from "@/app/actions/tasks";

export function ResolveTask({ taskId, canResolve, reason }: { taskId: string; canResolve: boolean; reason: string | null }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!canResolve) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={reason ?? undefined}>
        <Lock className="size-3.5" /> {reason}
      </span>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
        <Check className="size-3.5" /> Resolve
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await resolveTaskAction({ taskId, note });
          if ("error" in r) toast.error(r.error);
          else {
            toast.success("Task resolved", { description: note.trim() ? `Note recorded in the activity log: “${note.trim().slice(0, 60)}”` : "Recorded in the activity log." });
            router.refresh();
          }
        });
      }}
      className="flex w-full items-center gap-2 sm:w-auto"
    >
      <input
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={280}
        placeholder="What was done (optional)"
        aria-label="Resolution note"
        className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs outline-none focus-visible:border-ring sm:w-56"
      />
      <button type="submit" disabled={pending} className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-xs text-primary-foreground disabled:opacity-50">
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Mark resolved
      </button>
    </form>
  );
}
