"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, CircleCheck, CircleSlash, Database, Loader2, Minus, Plus, RotateCcw, ShieldCheck, TriangleAlert, Workflow } from "lucide-react";
import { toast } from "sonner";
import { simulateScenarioAction } from "@/app/actions/intent";
import type { OutcomeClass, Scenario, ScenarioResult, ScenarioSide } from "@/engine/counterfactual";
import type { StudioData } from "@/server/services/studio";
import { SearchTrigger } from "@/components/shell/search-trigger";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<string, string> = { analyst: "Operations Analyst", ops_manager: "Operations Manager", finance_manager: "Finance Manager" };
const CAP_MIN = 10_000;
const CAP_MAX = 200_000;
const CAP_STEP = 5_000;

type Recent = { planId: string; text: string; createdAt: string };

export function IntentLensView({ data, baseline, role, recent }: { data: StudioData; baseline: ScenarioResult; role: string; recent: Recent[] }) {
  const router = useRouter();
  const [scenario, setScenario] = useState<Scenario>({});
  const [cap, setCap] = useState(CAP_MAX);
  const [result, setResult] = useState<ScenarioResult>(baseline);
  const [pending, start] = useTransition();
  const payment = data.goal === "resolve_payment_failures" || data.goal === "investigate_payment_failures";
  const active = Object.values(scenario).some((v) => v !== undefined);

  const run = (next: Scenario) => {
    setScenario(next);
    if (!Object.values(next).some((v) => v !== undefined)) {
      setResult(baseline);
      return;
    }
    start(async () => {
      const r = await simulateScenarioAction(data.planId, next);
      if ("error" in r) toast.error(r.error);
      else setResult(r.ok);
    });
  };
  const reset = () => {
    setCap(CAP_MAX);
    run({});
  };

  const b = result.baseline;
  const h = result.hypothetical;
  const removed = new Set(result.diff.removed);
  const added = new Set(result.diff.added);
  const struck = h.pruned.filter((p) => p.reason === "Not permitted" || p.reason === "Unavailable in scenario");

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-[min(100%,24rem)]">
          <p className="text-xs font-medium text-muted-foreground">IntentLens · what would AXIOM do if…</p>
          <h1 className="mt-0.5 text-lg font-semibold leading-snug">{data.objective}</h1>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            <span className="font-mono">{data.planId}</span> · planned as {ROLE_LABEL[role]} · data snapshot {formatDateTime(result.snapshotAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {recent.length > 1 && (
            <label className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Objective</span>
              <select
                value={data.planId}
                onChange={(e) => router.push(`/intentlens?plan=${e.target.value}`)}
                className="h-8 max-w-[260px] rounded-lg border bg-background px-2 text-xs"
                aria-label="Choose one of your last 10 plans"
              >
                {recent.map((r) => (
                  <option key={r.planId} value={r.planId}>
                    {r.text.length > 60 ? `${r.text.slice(0, 58)}…` : r.text} · {formatRelative(r.createdAt)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Link href={`/studio?plan=${data.planId}`} className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs hover:bg-muted">
            <Workflow className="size-3.5" aria-hidden /> Open in Studio
          </Link>
          <Link href={`/workspace?q=${encodeURIComponent(data.objective)}`} className="inline-flex h-8 items-center rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85">
            Review & run the real plan
          </Link>
          <SearchTrigger className="hidden md:flex" />
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)_330px]">
        {/* Left: scenario controls */}
        <section aria-labelledby="lens-controls" className="h-fit rounded-[20px] bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 id="lens-controls" className="text-sm font-medium">
              Conditions
            </h2>
            {pending ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Re-planning" />
            ) : (
              active && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground hover:text-foreground">
                  <RotateCcw className="size-3" aria-hidden /> Back to the plan
                </button>
              )
            )}
          </div>
          <div className="space-y-4 px-4 py-3 text-[13px]">
            {payment ? (
              <>
                <Switch label="Payment gateway available" on={!scenario.gatewayDown} onClick={() => run({ ...scenario, gatewayDown: scenario.gatewayDown ? undefined : true })} />
                <Switch label="Approver available" on={!scenario.noApprover} onClick={() => run({ ...scenario, noApprover: scenario.noApprover ? undefined : true })} />
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="lens-cap">Max retry per payment</label>
                    <span className="tabular text-xs font-medium">{scenario.maxAmount ? formatINR(scenario.maxAmount) : "no cap"}</span>
                  </div>
                  <input
                    id="lens-cap"
                    type="range"
                    min={CAP_MIN}
                    max={CAP_MAX}
                    step={CAP_STEP}
                    value={cap}
                    onChange={(e) => setCap(Number(e.target.value))}
                    onPointerUp={() => run({ ...scenario, maxAmount: cap >= CAP_MAX ? undefined : cap })}
                    onKeyUp={() => run({ ...scenario, maxAmount: cap >= CAP_MAX ? undefined : cap })}
                    aria-valuetext={cap >= CAP_MAX ? "No cap" : formatINR(cap)}
                    className="mt-2 w-full accent-[var(--brand-ink)]"
                  />
                  <div className="flex justify-between text-[10.5px] text-muted-foreground">
                    <span>₹10k</span>
                    <span>₹2L = no cap</span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Gateway, approver and amount conditions apply to payment objectives. Re-planning as another role works for every objective.</p>
            )}
            <label className="block">
              <span className="block">Run as role</span>
              <select
                value={scenario.role ?? ""}
                onChange={(e) => run({ ...scenario, role: (e.target.value || undefined) as Scenario["role"] })}
                className="mt-1.5 h-8 w-full rounded-lg border bg-background px-2 text-xs"
              >
                <option value="">My role ({ROLE_LABEL[role]})</option>
                <option value="analyst">Operations Analyst</option>
                <option value="ops_manager">Operations Manager</option>
                <option value="finance_manager">Finance Manager</option>
              </select>
              <span className="mt-1 block text-[11px] text-muted-foreground">Hypothetical: your real role is unchanged and nothing here can be run.</span>
            </label>
          </div>
        </section>

        {/* Centre: plan vs scenario */}
        <section aria-label="Plan compared with the scenario" className="grid min-w-0 gap-4 sm:grid-cols-2">
          <PlanColumn title="Your plan" side={b} mark={(c) => (active && removed.has(c) ? "removed" : null)} />
          <PlanColumn
            title={active ? "Under these conditions" : "Scenario (set a condition)"}
            side={h}
            mark={(c) => (active && added.has(c) ? "added" : null)}
            struck={active ? struck : []}
            conditions={result.conditions}
          />
        </section>

        {/* Right: why it changed */}
        <aside aria-label="Why it changed" className="h-fit space-y-4">
          <OutcomeCard outcome={result.outcome} active={active} />
          <div className="rounded-[20px] bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Why it changed</h2>
            {!active || result.reasons.length === 0 ? (
              <p className="px-4 py-3 text-xs text-muted-foreground">{active ? "Nothing changed: the plan already works under these conditions." : "Change a condition to see what AXIOM would do differently, and why."}</p>
            ) : (
              <ul className="divide-y text-xs">
                {result.reasons.map((r, i) => (
                  <li key={i} className="flex gap-2 px-4 py-2.5">
                    {r.change === "added" ? (
                      <Plus className="mt-0.5 size-3.5 shrink-0 text-success" aria-label="added" />
                    ) : r.change === "removed" ? (
                      <Minus className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-label="removed" />
                    ) : (
                      <CircleSlash className="mt-0.5 size-3.5 shrink-0 text-warning" aria-label="can't be met" />
                    )}
                    <span className="min-w-0">
                      {r.capability ? <code className="font-mono text-[11px]">{r.capability}</code> : <span className="font-medium">{r.title}</span>}{" "}
                      {r.change === "added" ? "added" : r.change === "removed" ? "removed" : "can't be met"}: {r.reason}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[20px] bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Numbers</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="px-4 pb-1 pt-2 font-medium" />
                  <th className="pb-1 pt-2 text-right font-medium">Plan</th>
                  <th className="px-4 pb-1 pt-2 text-right font-medium">Scenario</th>
                </tr>
              </thead>
              <tbody className="[&>tr>td]:py-1">
                <Row label="Steps" a={b.steps.length} b={h.steps.length} />
                <Row label="Plan cost" a={b.cost} b={h.cost} />
                <Row label="States explored" a={b.expanded} b={h.expanded} />
                <Row label="Requirements met" a={`${b.requirements.filter((r) => r.met).length}/${b.requirements.length}`} b={`${h.requirements.filter((r) => r.met).length}/${h.requirements.length}`} />
                {b.estimate && h.estimate && (
                  <>
                    <Row label="Failed in scope" a={b.estimate.failed} b={h.estimate.failed} />
                    <Row label="Eligible to retry" a={b.estimate.eligible} b={h.estimate.eligible} />
                    <Row label="Eligible amount" a={formatINR(b.estimate.eligibleAmount)} b={formatINR(h.estimate.eligibleAmount)} />
                    <Row label="Excluded by cap" a={0} b={h.estimate.excludedByCap} />
                  </>
                )}
              </tbody>
            </table>
            <p className="px-4 pb-3 pt-2 text-[11px] text-muted-foreground">Cheapest means cheapest within the registered capabilities and their declared costs. A cheaper plan that meets fewer requirements is never called better.</p>
          </div>

          <div className="rounded-[20px] bg-card px-4 py-3" data-req="Read-only proof">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Database className="size-3.5 text-success" aria-hidden />
              {result.writes.changed} rows changed across {result.writes.tables.length} tables
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Counted before and after this simulation:</p>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
              {result.writes.tables.map((t) => (
                <div key={t.table} className="flex justify-between gap-2">
                  <dt className="font-mono text-muted-foreground">{t.table}</dt>
                  <dd className="tabular">
                    {t.before} → {t.after}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PlanColumn({
  title,
  side,
  mark,
  struck = [],
  conditions,
}: {
  title: string;
  side: ScenarioSide;
  mark: (capability: string) => "added" | "removed" | null;
  struck?: ScenarioSide["pruned"];
  conditions?: string[];
}) {
  return (
    <div className="min-w-0 rounded-[20px] bg-card">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-0.5 text-[11.5px] text-muted-foreground tabular">
          {side.steps.length} steps · cost {side.cost} · {side.expanded} states explored
        </p>
        {conditions && conditions.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1">
            {conditions.map((c) => (
              <li key={c} className="rounded-md bg-warning-soft px-1.5 py-0.5 text-[10.5px] text-warning">
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ol className="space-y-1.5 p-3">
        {side.steps.map((s, i) => {
          const m = mark(s.capability);
          return (
            <li
              key={s.capability}
              className={cn(
                "flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs",
                m === "added" && "border-success/40 bg-success-soft",
                m === "removed" && "border-destructive/30 bg-danger-soft",
              )}
            >
              <span className="mt-px w-4 shrink-0 text-center">
                {m === "added" ? <Plus className="size-3.5 text-success" aria-label="added" /> : m === "removed" ? <Minus className="size-3.5 text-destructive" aria-label="removed" /> : <span className="tabular text-muted-foreground">{i + 1}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{s.title}</span>
                <span className="block font-mono text-[10.5px] text-muted-foreground">
                  {s.capability}
                  {s.permission ? ` · ${s.permission}` : ""}
                  {s.approval ? " · approval" : ""}
                </span>
              </span>
            </li>
          );
        })}
        {struck.map((p) => (
          <li key={p.capability} className="flex items-start gap-2 rounded-lg border border-dashed px-2.5 py-2 text-xs text-muted-foreground">
            <Ban className="mt-px size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block line-through">{p.title}</span>
              <span className="block text-[10.5px]">rejected: {p.detail ?? p.reason}</span>
            </span>
          </li>
        ))}
        {side.unmet.map((u) => (
          <li key={u.label} className="rounded-lg bg-warning-soft px-2.5 py-2 text-[11.5px]">
            <span className="font-medium">{u.label}</span> can&apos;t be met: {u.reason}
          </li>
        ))}
      </ol>
    </div>
  );
}

function OutcomeCard({ outcome, active }: { outcome: OutcomeClass; active: boolean }) {
  const tone =
    outcome.kind === "not_possible" ? "bg-danger-soft text-destructive" : outcome.kind === "partial" ? "bg-warning-soft text-warning" : "bg-success-soft text-success";
  const Icon = outcome.kind === "not_possible" ? Ban : outcome.kind === "partial" ? TriangleAlert : outcome.kind === "same_goal" ? ShieldCheck : CircleCheck;
  return (
    <div className="rounded-[20px] bg-card px-4 py-3" aria-live="polite">
      <p className="text-xs text-muted-foreground">Outcome</p>
      <p className={cn("mt-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium", active ? tone : "bg-surface-row text-muted-foreground")}>
        <Icon className="size-4" aria-hidden /> {active ? outcome.label : "No condition set"}
      </p>
      {active && outcome.kind === "partial" && <p className="mt-2 text-xs">Can&apos;t be met: {outcome.lost.join("; ")}</p>}
      {active && outcome.kind === "not_possible" && <p className="mt-2 text-xs">{outcome.reason}</p>}
      {active && outcome.kind === "same_goal" && <p className="mt-2 text-xs">Every requirement is still met, by a different sequence of actions.</p>}
      <p className="mt-2 text-[11px] text-muted-foreground">
        Simulation only: nothing was written, no permission granted, and a scenario plan can&apos;t be executed.
      </p>
    </div>
  );
}

function Switch({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex w-full items-center gap-2 text-left">
      <span className="flex-1">{label}</span>
      <span className="text-[11px] text-muted-foreground">{on ? "on" : "off"}</span>
      <span className={cn("relative h-5 w-9 rounded-full transition-colors", on ? "bg-brand" : "bg-muted-foreground/30")}>
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-background shadow-sm transition-transform", on ? "translate-x-4" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

function Row({ label, a, b }: { label: string; a: string | number; b: string | number }) {
  const changed = String(a) !== String(b);
  return (
    <tr>
      <td className="px-4 text-muted-foreground">{label}</td>
      <td className="text-right tabular">{a}</td>
      <td className={cn("px-4 text-right tabular", changed && "font-semibold text-foreground")}>
        {b}
        {changed && <span className="sr-only"> (changed)</span>}
      </td>
    </tr>
  );
}
