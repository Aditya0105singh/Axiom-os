"use client";

import { useTransition, useState } from "react";
import { ArrowRight, Check, Loader2, Lock } from "lucide-react";
import { signInAs } from "@/app/actions/session";
import { Avatar } from "@/components/app/avatar";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, roleSummary, type Role } from "@/server/auth/permissions";

const ACCOUNTS: { id: string; name: string; role: Role; hint?: string }[] = [
  { id: "usr_analyst", name: "Aarav Mehta", role: "analyst", hint: "Recommended first" },
  { id: "usr_ops", name: "Priya Nair", role: "ops_manager" },
  { id: "usr_finance", name: "Rohan Iyer", role: "finance_manager" },
];

export function AccountPicker() {
  const [pending, start] = useTransition();
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2.5">
      {ACCOUNTS.map((a, i) => {
        const loading = pending && active === a.id;
        // Generated from the same permission matrix the executor enforces.
        const s = roleSummary(a.role);
        return (
          <button
            key={a.id}
            type="button"
            disabled={pending}
            onClick={() => {
              setActive(a.id);
              setError(null);
              start(async () => {
                const r = await signInAs(a.id);
                if (r?.error) setError(r.error);
              });
            }}
            style={{ animationDelay: `${120 + i * 70}ms` }}
            className={cn(
              "group flex w-full animate-in items-center gap-4 rounded-[20px] bg-card p-4 text-left fade-in slide-in-from-bottom-2 fill-mode-both duration-500",
              "transition-all hover:-translate-y-0.5 hover:bg-background hover:shadow-[0_10px_30px_-14px_rgba(0,0,0,0.3)] hover:ring-1 hover:ring-border",
              "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0 disabled:opacity-60",
            )}
          >
            <span className="size-12 shrink-0 overflow-hidden rounded-full ring-2 ring-background">
              <Avatar seed={a.id} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-semibold">{a.name}</span>
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{ROLE_LABEL[a.role]}</span>
                {a.hint && <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-medium text-brand-ink">{a.hint}</span>}
              </span>
              <span className="mt-1.5 flex items-start gap-1.5 text-[12px]">
                <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                <span>
                  <span className="sr-only">Can: </span>
                  {s.can.join(" · ")}
                </span>
              </span>
              <span className="mt-0.5 flex items-start gap-1.5 text-[12px] text-muted-foreground">
                <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  <span className="sr-only">Cannot: </span>
                  {s.cannot.length ? `Can't ${s.cannot.map((c) => c.charAt(0).toLowerCase() + c.slice(1)).join(" · ")}` : "No restrictions among the demo actions"}
                </span>
              </span>
            </span>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:translate-x-0.5">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
            </span>
          </button>
        );
      })}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
