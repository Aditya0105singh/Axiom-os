"use client";

import { useTransition } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { ResetDemoDialog } from "@/components/app/reset-demo-dialog";
import { setPoliciesAction } from "@/app/actions/policy";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  const opts = [
    { value: "light", label: "Light", icon: <Sun className="size-3.5" /> },
    { value: "dark", label: "Dark", icon: <Moon className="size-3.5" /> },
    { value: "system", label: "System", icon: <Monitor className="size-3.5" /> },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-lg border p-0.5">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={theme === o.value}
          onClick={() => setTheme(o.value)}
          className={cn("inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs", theme === o.value ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ResetDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs hover:bg-muted">
        <RotateCcw className="size-3.5" /> Reset demo data…
      </button>
      <ResetDemoDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

/** "Require a reason to reject": enforced on the server in decideApproval; managers can change it. */
export function ApprovalPolicy({ initial, canEdit }: { initial: boolean; canEdit: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-start gap-3 rounded-[20px] bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Require a reason to reject</p>
        <p className="text-xs text-muted-foreground">Rejections without a note are refused by the server, so the requester and the activity log learn why.</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Require a reason to reject"
        disabled={!canEdit || pending}
        title={canEdit ? undefined : "Managers only"}
        onClick={() =>
          start(async () => {
            const r = await setPoliciesAction({ requireRejectReason: !on });
            if ("error" in r) return void toast.error(r.error);
            setOn(!on);
            toast.success(!on ? "Reasons are required on rejections" : "Reasons are optional on rejections");
          })
        }
        className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-brand" : "bg-foreground/15")}
      >
        <span className={cn("absolute top-[3px] size-3.5 rounded-full bg-white shadow-sm transition-all", on ? "left-[19px]" : "left-[3px]")} />
      </button>
    </div>
  );
}
