"use client";

import { useTransition, useState } from "react";
import { ArrowRight, Loader2, ShieldCheck, Wallet, Boxes } from "lucide-react";
import { signInAs } from "@/app/actions/session";
import { cn } from "@/lib/utils";

const ACCOUNTS = [
  {
    id: "usr_analyst",
    name: "Aarav Mehta",
    role: "Operations Analyst",
    icon: ShieldCheck,
    can: "Investigate, report, create review tasks",
    cannot: "No writes to payments, orders or stock",
  },
  {
    id: "usr_ops",
    name: "Priya Nair",
    role: "Operations Manager",
    icon: Boxes,
    can: "Cancel orders, draft restocks, approve ops actions",
    cannot: "Cannot retry or refund payments",
  },
  {
    id: "usr_finance",
    name: "Rohan Iyer",
    role: "Finance Manager",
    icon: Wallet,
    can: "Retry and refund payments, approve financial actions",
    cannot: "Cannot draft restocks",
  },
];

export function AccountPicker() {
  const [pending, start] = useTransition();
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      {ACCOUNTS.map((a) => {
        const loading = pending && active === a.id;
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
            className={cn(
              "group flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left transition-all",
              "hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              "disabled:opacity-60",
            )}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
              <a.icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className="font-medium">{a.role}</span>
                <span className="truncate text-xs text-muted-foreground">{a.name}</span>
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{a.can}</span>
              <span className="block text-xs text-muted-foreground/80">{a.cannot}</span>
            </span>
            {loading ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : (
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            )}
          </button>
        );
      })}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
