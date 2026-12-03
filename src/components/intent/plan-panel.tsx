"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  BadgeCheck,
  Calculator,
  Check,
  ChevronDown,
  CircleDashed,
  Database,
  FileOutput,
  Hand,
  Loader2,
  Lock,
  PencilLine,
  Play,
  ShieldCheck,
  X,
  Pause,
} from "lucide-react";
import type { RunView, SubmitResult } from "@/engine/pipeline";

const PlanGraph = dynamic(() => import("./plan-graph").then((m) => m.PlanGraph), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse bg-muted/40" />,
});
import { cn } from "@/lib/utils";
import { FACT_LABEL, type Fact } from "@/engine/types";

type Plan = NonNullable<SubmitResult["plan"]>;

const KIND_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  read: Database,
  compute: Calculator,
  validate: ShieldCheck,
  write: PencilLine,
  verify: BadgeCheck,
  approval: Hand,
  generate: FileOutput,
};

const STATUS_ICON: Record<string, React.ReactNode> = {
  pending: <CircleDashed className="size-4 text-muted-foreground" />,
  running: <Loader2 className="size-4 animate-spin text-primary" />,
  succeeded: <Check className="size-4 text-success" />,
  failed: <X className="size-4 text-destructive" />,
  blocked: <Lock className="size-4 text-destructive" />,
  skipped: <CircleDashed className="size-4 text-muted-foreground" />,
  awaiting: <Pause className="size-4 text-info" />,
};

const STEP_LABEL: Record<string, [string, string]> = {
  succeeded: ["Verified", "text-success"],
  failed: ["Failed", "text-destructive"],
  blocked: ["Blocked", "text-destructive"],
  skipped: ["Skipped", "text-muted-foreground"],
  pending: ["Pending", "text-muted-foreground"],
  awaiting: ["Waiting for approval", "text-info"],
};

/** Seconds since `key` last changed (null key = stopped). Client-side only; it is UI time, not engine time. */
function useElapsed(key: string | null) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!key) return;
    const at = Date.now();
    const t = setInterval(() => setSecs((Date.now() - at) / 1000), 100);
    return () => {
      clearInterval(t);
      setSecs(0);
    };
  }, [key]);
  return key ? secs : 0;
}

export function PlanPanel({ plan, run, running, onRun, compact = false }: { plan: Plan; run: RunView | null; running: boolean; onRun: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [view, setViewState] = useState<"list" | "graph">("list");
  // Remember List / Graph per browser (a convenience only; it renders fine without storage).
  useEffect(() => {
    try {
      // Read after mount so server and first client render match.
      // Phones always open on the list: a whole graph at phone width is too small to read.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem("axiom.planView") === "graph" && window.matchMedia("(min-width: 768px)").matches) setViewState("graph");
    } catch {}
  }, []);
  const setView = (v: "list" | "graph") => {
    setViewState(v);
    try {
      localStorage.setItem("axiom.planView", v);
    } catch {}
  };
  const byIdx = new Map(run?.steps.map((s) => [s.idx, s]));
  const awaitingIdx = run?.status === "awaiting_approval" ? run.steps.find((s) => s.status === "pending" && s.output)?.idx : undefined;
  const writes = plan.steps.filter((s) => s.kind === "write" || s.kind === "approval").length;
  const runningIdx = run?.steps.find((s) => s.status === "running")?.idx;
  const elapsed = useElapsed(runningIdx != null && run ? `${run.id}:${runningIdx}` : null);
  const engineMs = run?.steps.reduce((n, s) => n + (s.durationMs ?? 0), 0) ?? 0;
  const doneCount = run?.steps.filter((s) => s.status === "succeeded").length ?? 0;

  // The goal already holds in the user's current view: the shortest valid workflow is no workflow.
  if (plan.ok && plan.steps.length === 0)
    return (
      <section data-tour="zero-action" data-req="②③ Actions → shortest workflow" className="rounded-[20px] bg-card">
        <header className="border-b px-4 py-3">
          <h2 className="text-sm font-medium">Objective already satisfied</h2>
          <p className="text-xs text-muted-foreground">No actions needed · cost 0 · {plan.expanded} state{plan.expanded === 1 ? "" : "s"} explored</p>
        </header>
        <ul className="divide-y text-sm">
          {plan.goalLabels.map((l) => (
            <li key={l} className="flex items-center gap-2 px-4 py-2.5">
              <span className="inline-flex size-5 items-center justify-center rounded-full bg-success-soft text-[11px] text-success" aria-hidden>
                ✓
              </span>
              {l}
              <span className="ml-auto text-xs text-muted-foreground">Already true in your current view</span>
            </li>
          ))}
        </ul>
        {plan.pruned.length > 0 && (
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            Not run: {plan.pruned.map((x) => `${x.title} (${x.reason.toLowerCase()})`).join(" · ")}
          </p>
        )}
      </section>
    );

  return (
    <section data-tour="workflow" data-req="②③ Actions → shortest workflow" className="rounded-[20px] bg-card">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1 basis-[min(100%,16rem)]">
          <h2 className="text-sm font-medium">{compact ? "Execution log" : plan.ok ? "Planned workflow" : "Partial plan"}</h2>
          <p className="text-xs text-muted-foreground" title={`${COST_TIP} ${STATES_TIP}`}>
            {plan.steps.length} step{plan.steps.length === 1 ? "" : "s"} · {writes ? `${writes} ${writes === 1 ? "changes" : "change"} data` : "read-only"}
          </p>
        </div>
        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs" role="tablist" aria-label="Plan view">
          {(["list", "graph"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn("rounded-md px-2 py-1 capitalize text-muted-foreground", view === v && "bg-background text-foreground shadow-sm")}
            >
              {v}
            </button>
          ))}
        </div>
        {!run && (
          <button
            type="button"
            onClick={onRun}
            data-tour="run"
            disabled={running || plan.steps.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
          >
            {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            {running ? "Running…" : writes ? "Run (stops at approvals)" : "Run plan"}
          </button>
        )}
        {run && <RunBadge status={run.status} />}
      </header>

      {run?.status === "running" && (
        <p className="flex items-center gap-1.5 border-b bg-accent/40 px-4 py-2 text-xs text-accent-foreground">
          <Loader2 className="size-3.5 animate-spin" /> Executing. Live status from the database; steps are paced 280 ms apart for visibility and the durations shown exclude that pacing.
        </p>
      )}
      {!plan.ok && plan.unmet.length > 0 && (
        <div className="border-b bg-warning-soft/60 px-4 py-3 text-sm">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="size-4" /> Part of this objective can&apos;t be done with your permissions
          </p>
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {plan.unmet.map((u) => (
              <li key={u.label}>
                <span className="font-medium text-foreground">{u.label}:</span> {u.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {plan.initialFacts.length > 0 && (
        <p className="border-b px-4 py-2 text-xs text-muted-foreground">
          Already known from your context:{" "}
          <span className="text-foreground" title={plan.initialFacts.join(", ")}>
            {plan.initialFacts.map((f) => FACT_LABEL[f as Fact] ?? f).join(" · ")}
          </span>
        </p>
      )}

      {view === "graph" && (
        <div className="border-b">
          <PlanGraph plan={plan} run={run} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2 text-[11px] text-muted-foreground">
            <span>Arrows are real dependencies (a step needs facts an earlier step produces).</span>
            <span>Dashed, crossed-out nodes below the path were considered and rejected; they are never executed.</span>
            <span>A node turns green only after its postcondition check passes.</span>
          </p>
        </div>
      )}
      <ol className={cn("divide-y", view === "graph" && "hidden")}>
        {plan.steps.map((s, i) => {
          const r = byIdx.get(i);
          const Icon = KIND_ICON[s.kind] ?? Database;
          const status = i === awaitingIdx ? "awaiting" : (r?.status ?? null);
          return (
            <li key={i} className={cn("flex gap-3 px-4 py-3 transition-colors", status === "running" && "bg-accent/40")}>
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border bg-background text-[11px] font-medium tabular text-muted-foreground">
                {status ? STATUS_ICON[status] : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Icon className="size-3.5 text-muted-foreground" />
                  <span className="text-sm font-medium" title={s.capability}>
                    {s.title}
                  </span>
                  {s.approval && <span className="rounded bg-info-soft px-1.5 py-0.5 text-[10px] font-medium text-info">approval gate</span>}
                  {s.kind === "write" && <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium">writes data</span>}
                  {run && status && (
                    <span className={cn("ml-auto text-[11px] font-medium tabular", status === "running" ? "text-primary" : STEP_LABEL[status]?.[1])} aria-live={status === "running" ? "polite" : undefined}>
                      {status === "running" ? `Running · ${elapsed.toFixed(1)} s` : (STEP_LABEL[status]?.[0] ?? status)}
                    </span>
                  )}
                </div>
                {r?.summary && <p className="mt-1 text-xs">{r.summary}</p>}
                {r?.error && <p className="mt-1 text-xs text-destructive">{r.error}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="size-3 text-success" /> {s.permission ?? "any signed-in user"}
                  </span>
                  {r?.verification && (
                    <span className={cn("inline-flex items-center gap-1", r.verification.passed ? "text-success" : "text-destructive")} title={r.verification.detail}>
                      <BadgeCheck className="size-3" /> {r.verification.passed ? "verified" : "verification failed"}: {r.verification.detail}
                    </span>
                  )}
                  {r?.durationMs != null && <span className="tabular">{r.durationMs} ms</span>}
                  {!r && <span>cost {s.cost}</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {run && (
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
          {doneCount} of {plan.steps.length} steps verified · engine time <span className="tabular text-foreground">{engineMs} ms</span>
          {run.status === "running" && " · the screen paces steps 280 ms apart so you can follow them; that pacing is not engine time"}
        </p>
      )}

      <WhyThisPlan plan={plan} open={open} setOpen={setOpen} />
    </section>
  );
}

const COST_TIP = "Cost function: each read, compute, validate, verify or generate step costs 1; each write or approval gate costs 2; handing a step to another role costs 8. The planner picks the cheapest valid sequence.";
const STATES_TIP = "Possible app states the planner searched (uniform-cost search over facts like “failures diagnosed” or “approval granted”) before it proved this path is the cheapest.";

/** "Why this plan": the planner's own numbers and reasons, each with what it means. */
function WhyThisPlan({ plan, open, setOpen }: { plan: Plan; open: boolean; setOpen: (f: (o: boolean) => boolean) => void }) {
  const handedOff = plan.steps.some((s) => s.capability === "approvals.delegate_retry");
  const denied = plan.pruned.filter((p) => p.reason === "Not permitted");
  const other = plan.pruned.filter((p) => p.reason !== "Not permitted");
  const stat = (label: string, value: React.ReactNode, tip: string) => (
    <div className="min-w-0 bg-card px-3 py-2" title={tip}>
      <dt className="text-[11px] text-muted-foreground">
        <span className="cursor-help underline decoration-dotted underline-offset-2">{label}</span>
      </dt>
      <dd className="text-sm font-semibold tabular">{value}</dd>
      <span className="sr-only">{tip}</span>
    </div>
  );
  return (
    <section aria-label="Why this plan" className="border-t">
      <h3 className="px-4 pt-3 text-xs font-semibold">Why this plan</h3>
      <dl className="mx-4 mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
        {stat("Steps", plan.steps.length, "Capabilities in the chosen sequence, in execution order.")}
        {stat("Cost", plan.cost, COST_TIP)}
        {stat("States searched", plan.expanded, STATES_TIP)}
        {stat("Ruled out", plan.pruned.length, "Registered capabilities the planner did not use, each with the planner's reason below.")}
      </dl>
      {(denied.length > 0 || other.length > 0) && (
        <ul className="space-y-1.5 px-4 pt-2.5 text-xs">
          {denied.map((p) => (
            <li key={p.capability} className="flex gap-2">
              <Lock className="mt-0.5 size-3 shrink-0 text-destructive" aria-hidden />
              <span>
                Your role can&apos;t run{" "}
                <span className="font-medium" title={p.capability}>
                  {p.title}
                </span>
                {handedOff && p.capability === "payments.retry" ? <> → handed to Finance as an approval request.</> : <span className="text-muted-foreground"> · {p.detail ?? p.reason}</span>}
              </span>
            </li>
          ))}
          {(open ? other : other.slice(0, 2)).map((p) => (
            <li key={p.capability} className="flex gap-2">
              <CircleDashed className="mt-0.5 size-3 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="font-medium" title={p.capability}>
                  {p.title}
                </span>
                <span className="text-muted-foreground"> · {p.detail ?? p.reason}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-1.5 px-4 py-2.5 text-xs text-muted-foreground hover:text-foreground">
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
        {open ? "Show less" : `${plan.alternatives.length} alternative${plan.alternatives.length === 1 ? "" : "s"} considered${other.length > 2 ? ` · ${other.length - 2} more ruled out` : ""}`}
      </button>
      {open && (
        <div className="px-4 pb-4 text-xs">
          <p className="mb-1.5 font-medium">Alternatives considered</p>
          {plan.alternatives.length ? (
            <ul className="space-y-2">
              {plan.alternatives.map((a, k) => (
                <li key={k} className="rounded-lg border p-2">
                  <p className="text-muted-foreground" title={COST_TIP}>
                    Cost {a.cost} (vs {plan.cost}) · {a.reason}
                  </p>
                  <p className="mt-1 font-mono text-[10px] leading-relaxed">{a.steps.join(" → ")}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No other valid path exists within the registered capabilities.</p>
          )}
        </div>
      )}
    </section>
  );
}

function RunBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    succeeded: ["Completed and verified", "bg-success-soft text-success"],
    awaiting_approval: ["Waiting for approval", "bg-info-soft text-info"],
    failed: ["Stopped", "bg-danger-soft text-destructive"],
    running: ["Running", "bg-accent text-accent-foreground"],
  };
  const [label, cls] = map[status] ?? [status, "bg-muted"];
  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", cls)}>{label}</span>;
}
