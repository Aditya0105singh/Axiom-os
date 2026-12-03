"use client";

import { useTransition, useState } from "react";
import { ArrowRight, Check, Loader2, Lock } from "lucide-react";
import { signInAs } from "@/app/actions/session";
import { Avatar } from "@/components/app/avatar";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, roleSummary, type Role } from "@/server/auth/permissions";

/** Short chip labels for the permission names, so every card fits the same layout. */
const SHORT: Record<string, string> = {
  "Investigate, report and open review tasks": "Investigate & report",
  "Change orders": "Change orders",
  "Retry failed payments": "Retry payments",
  "Refund payments": "Refunds",
  "Draft restocks": "Draft restocks",
  "Approve or reject requests": "Approve requests",
};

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
    <div className="space-y-3">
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
              "group relative flex w-full animate-in items-center gap-4 rounded-[20px] bg-card p-4 text-left ring-1 ring-transparent fade-in slide-in-from-bottom-2 fill-mode-both duration-500",
              "transition-all hover:-translate-y-0.5 hover:bg-background hover:ring-brand/50 hover:shadow-[0_14px_36px_-18px_rgba(150,190,60,0.55)]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand active:translate-y-0 disabled:opacity-60",
              a.hint && "ring-brand/40 dark:neon-soft",
            )}
          >
            <span className="size-12 shrink-0 overflow-hidden rounded-full ring-2 ring-background">
              <Avatar seed={a.id} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className="truncate text-[15px] font-semibold">{a.name}</span>
                <span className="truncate text-[12.5px] text-muted-foreground">{ROLE_LABEL[a.role]}</span>
              </span>
              {/* Generated from the same permission matrix the executor enforces. */}
              <span className="mt-2 flex flex-wrap gap-1">
                <span className="sr-only">Can: </span>
                {s.can.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1 rounded-md bg-success-soft px-1.5 py-0.5 text-[11px] font-medium text-success">
                    <Check className="size-3" aria-hidden /> {SHORT[c] ?? c}
                  </span>
                ))}
                <span className="sr-only">Cannot: </span>
                {s.cannot.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    <Lock className="size-3" aria-hidden /> {SHORT[c] ?? c}
                  </span>
                ))}
              </span>
            </span>
            {a.hint && <span className="absolute -top-2 right-4 rounded-full bg-brand px-2 py-0.5 text-[10.5px] font-semibold text-brand-foreground neon-glow">{a.hint}</span>}
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-all group-hover:translate-x-0.5 group-hover:bg-brand group-hover:text-brand-foreground group-hover:neon-glow">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
            </span>
          </button>
        );
      })}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
