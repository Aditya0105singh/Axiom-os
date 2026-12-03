"use client";

import { useState, useTransition } from "react";
import { FlaskConical, Loader2, Minus, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { simulateScenarioAction } from "@/app/actions/intent";
import type { Scenario, ScenarioResult } from "@/engine/counterfactual";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROLE_OPTIONS = [
  { value: "", label: "My role" },
  { value: "analyst", label: "Operations Analyst" },
  { value: "ops_manager", label: "Operations Manager" },
  { value: "finance_manager", label: "Finance Manager" },
] as const;

/**
 * IntentLens counterfactuals: re-plan this objective under hypothetical conditions.
 * Read-only by construction — the server never writes, and the result has no "run" button.
 */
export function WhatIfPanel({ planId, paymentGoal }: { planId: string; paymentGoal: boolean }) {
  const [s, setS] = useState<Scenario>({});
  const [cap, setCap] = useState("");
  const [result, setResult] = useState<ScenarioResult | null>(null);
  const [pending, start] = useTransition();

  const run = (next: Scenario) => {
    setS(next);
    start(async () => {
      const r = await simulateScenarioAction(planId, next);
      if ("error" in r) toast.error(r.error);
      else setResult(r.ok);
    });
  };
  const toggle = (k: "gatewayDown" | "noApprover") => run({ ...s, [k]: !s[k] || undefined });

  return (
    <section data-tour="whatif" className="rounded-[20px] bg-card">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <FlaskConical className="size-4 text-primary" />
        <h2 className="flex-1 text-sm font-medium">What if…</h2>
        {pending && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
      </header>
      <div className="space-y-2 px-4 py-3 text-sm">
        {paymentGoal && (
          <>
            <Switch label="Payment gateway is down" on={!!s.gatewayDown} onClick={() => toggle("gatewayDown")} />
            <Switch label="No approver is available" on={!!s.noApprover} onClick={() => toggle("noApprover")} />
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(cap.replace(/[,₹\s]/g, ""));
                run({ ...s, maxAmount: n > 0 ? n : undefined });
              }}
            >
              <label htmlFor="cap" className="flex-1 text-xs text-muted-foreground">
                Only payments up to ₹
              </label>
              <input
                id="cap"
                value={cap}
                onChange={(e) => setCap(e.target.value)}
                inputMode="numeric"
                placeholder="e.g. 100000"
                className="h-7 w-28 rounded-md border bg-background px-2 text-xs outline-none focus-visible:border-ring"
              />
              <button type="submit" className="h-7 rounded-md border px-2 text-xs hover:bg-muted">
                Apply
              </button>
            </form>
          </>
        )}
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="flex-1">Plan it as</span>
          <select
            value={s.role ?? ""}
            onChange={(e) => run({ ...s, role: (e.target.value || undefined) as Scenario["role"] })}
            className="h-7 rounded-md border bg-background px-1.5 text-xs text-foreground outline-none"
          >
            {ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {result && (
        <div className="border-t px-4 py-3 text-xs">
          <p className="mb-2 font-medium">
            {result.conditions.length ? result.conditions.join(" · ") : "No hypothetical conditions: same as your plan"}
          </p>
          <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
            <span>
              Steps {result.baseline.steps.length} → <span className="font-medium text-foreground">{result.hypothetical.steps.length}</span>
            </span>
            <span>
              Cost {result.baseline.cost} → <span className="font-medium text-foreground">{result.hypothetical.cost}</span>
            </span>
            {result.hypothetical.estimate && result.baseline.estimate && (
              <span>
                Eligible {result.baseline.estimate.eligible} ({formatINR(result.baseline.estimate.eligibleAmount)}) →{" "}
                <span className="font-medium text-foreground">
                  {result.hypothetical.estimate.eligible} ({formatINR(result.hypothetical.estimate.eligibleAmount)})
                </span>
              </span>
            )}
          </div>
          {(result.diff.added.length > 0 || result.diff.removed.length > 0) && (
            <ul className="mb-2 space-y-0.5 font-mono text-[11px]">
              {result.diff.added.map((a) => (
                <li key={a} className="flex items-center gap-1 text-success">
                  <Plus className="size-3" /> {a}
                </li>
              ))}
              {result.diff.removed.map((a) => (
                <li key={a} className="flex items-center gap-1 text-destructive">
                  <Minus className="size-3" /> {a}
                </li>
              ))}
            </ul>
          )}
          {result.hypothetical.unmet.map((u) => (
            <p key={u.label} className="mb-1 flex gap-1.5">
              <TriangleAlert className="mt-0.5 size-3 shrink-0 text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)]" />
              <span>
                <span className="font-medium">{u.label}</span> becomes impossible: {u.reason}
              </span>
            </p>
          ))}
          <p className="mt-2 text-[11px] text-muted-foreground">
            Simulation only. Nothing was written, no permissions were granted, and this plan can&apos;t be executed.
          </p>
        </div>
      )}
    </section>
  );
}

function Switch({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex w-full items-center gap-2 text-left text-xs">
      <span className="flex-1">{label}</span>
      <span className={cn("relative h-4 w-7 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}>
        <span className={cn("absolute top-0.5 size-3 rounded-full bg-background transition-transform", on ? "translate-x-3.5" : "translate-x-0.5")} />
      </span>
    </button>
  );
}
