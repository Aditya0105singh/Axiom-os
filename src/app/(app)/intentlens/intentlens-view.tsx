"use client";

import "@xyflow/react/dist/base.css";
import { SearchTrigger } from "@/components/shell/search-trigger";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Background, Controls, ReactFlow } from "@xyflow/react";
import { ArrowUpRight, Ban, BadgeCheck, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { simulateScenarioAction } from "@/app/actions/intent";
import type { Scenario, ScenarioResult } from "@/engine/counterfactual";
import type { StudioData } from "@/server/services/studio";
import { getCapability, isRegistered } from "@/engine/registry";
import { buildGraph } from "@/components/intent/graph-model";
import { nodeTypes } from "@/components/intent/cap-node";
import { formatDateTime, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type Candidate = { key: string; label: string; steps: string[]; cost: number; valid: boolean; approvals: number; note: string };

const ROLE_LABEL: Record<string, string> = { analyst: "Operations Analyst", ops_manager: "Operations Manager", finance_manager: "Finance Manager" };
const approvalsIn = (steps: string[]) => steps.filter((s) => isRegistered(s) && getCapability(s).approval).length;

export function IntentLensView({ data, baseline, role }: { data: StudioData; baseline: ScenarioResult; role: string }) {
  const [scenario, setScenario] = useState<Scenario>({});
  const [cap, setCap] = useState("");
  const [result, setResult] = useState<ScenarioResult>(baseline);
  const [pending, start] = useTransition();
  const [candidate, setCandidate] = useState("chosen");
  const payment = data.goal === "resolve_payment_failures" || data.goal === "investigate_payment_failures";
  const active = Object.values(scenario).some((v) => v !== undefined);

  const candidates: Candidate[] = useMemo(() => {
    const chosen = data.plan.steps.map((s) => s.capability);
    const list: Candidate[] = [
      { key: "chosen", label: "Selected plan", steps: chosen, cost: data.plan.cost, valid: data.plan.unmet.length === 0, approvals: approvalsIn(chosen), note: data.plan.unmet.length ? "Partial: some requirements can't be met" : "Cheapest valid path" },
      ...data.plan.alternatives.map((a, i) => ({ key: `alt${i}`, label: `Alternative ${i + 1}`, steps: a.steps, cost: a.cost, valid: true, approvals: approvalsIn(a.steps), note: a.reason })),
    ];
    return list;
  }, [data]);
  const rejected = data.plan.pruned.filter((p) => p.reason === "Not permitted");

  const run = (next: Scenario) => {
    setScenario(next);
    start(async () => {
      const r = await simulateScenarioAction(data.planId, next);
      if ("error" in r) toast.error(r.error);
      else setResult(r.ok);
    });
  };

  const graph = useMemo(() => {
    if (active) {
      const hypo = result.hypothetical.steps.map((s) => s.capability);
      const base = result.baseline.steps.map((s) => s.capability);
      return buildGraph(
        { steps: hypo.filter((s) => base.includes(s)).map((capability) => ({ capability })), pruned: result.hypothetical.pruned },
        null,
        { extra: [...hypo.filter((s) => !base.includes(s)).map((capability) => ({ capability, role: "added" as const })), ...base.filter((s) => !hypo.includes(s)).map((capability) => ({ capability, role: "removed" as const }))] },
      );
    }
    const c = candidates.find((x) => x.key === candidate) ?? candidates[0];
    return buildGraph({ steps: c.steps.map((capability) => ({ capability })), alternatives: data.plan.alternatives.filter((a) => a.steps.join() !== c.steps.join()), pruned: data.plan.pruned }, null);
  }, [active, result, candidate, candidates, data.plan]);

  const b = result.baseline;
  const h = result.hypothetical;

  return (
    <div className="-mx-4 -mb-8 -mt-2 flex h-[calc(100vh-56px)] flex-col md:-mx-7 md:mt-0 md:h-[calc(100vh-24px-46px)]">
      <header className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 pb-2.5 md:pl-7 md:pr-[110px] md:pt-0">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-semibold">{data.objective}</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            <span className="font-mono">{data.planId}</span> · state snapshot {formatDateTime(result.snapshotAt)} · planned as {ROLE_LABEL[role]} · {data.plan.steps.length} actions, cost {data.plan.cost}
          </p>
        </div>
        <Link href={`/studio?plan=${data.planId}`} className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs hover:bg-muted">
          Intent Studio <ArrowUpRight className="size-3" />
        </Link>
        <Link href={`/workspace?q=${encodeURIComponent(data.objective)}`} className="inline-flex h-8 items-center rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85">
          Review & run
        </Link>
        <SearchTrigger className="ml-auto hidden md:flex" />
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">
          <section className="border-b">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Candidate workflow</th>
                    <th className="py-2 font-medium">Validity</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                    <th className="py-2 text-right font-medium">Cost</th>
                    <th className="py-2 text-right font-medium">Approvals</th>
                    <th className="px-4 py-2 font-medium">Why</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.map((c) => (
                    <tr
                      key={c.key}
                      onClick={() => {
                        setCandidate(c.key);
                        if (active) run({});
                      }}
                      className={cn("cursor-pointer border-t hover:bg-muted/40", !active && candidate === c.key && "bg-accent")}
                      aria-selected={!active && candidate === c.key}
                    >
                      <td className="px-4 py-2 font-medium">{c.label}</td>
                      <td className="py-2">
                        <span className={cn("inline-flex items-center gap-1", c.valid ? "text-success" : "text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)]")}>
                          <BadgeCheck className="size-3.5" /> {c.valid ? "valid" : "partial"}
                        </span>
                      </td>
                      <td className="py-2 text-right tabular">{c.steps.length}</td>
                      <td className="py-2 text-right tabular">{c.cost}</td>
                      <td className="py-2 text-right tabular">{c.approvals}</td>
                      <td className="px-4 py-2 text-muted-foreground">{c.note}</td>
                    </tr>
                  ))}
                  {rejected.map((r) => (
                    <tr key={r.capability} className="border-t opacity-80">
                      <td className="px-4 py-2">Any path using {r.title}</td>
                      <td className="py-2">
                        <span className="inline-flex items-center gap-1 text-destructive">
                          <Ban className="size-3.5" /> rejected
                        </span>
                      </td>
                      <td className="py-2 text-right text-muted-foreground">—</td>
                      <td className="py-2 text-right text-muted-foreground">—</td>
                      <td className="py-2 text-right text-muted-foreground">—</td>
                      <td className="px-4 py-2 text-muted-foreground">{r.detail ?? r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <div className="relative min-h-[320px] flex-1">
            <ReactFlow nodes={graph.nodes} edges={graph.edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.2 }} nodesConnectable={false} nodesDraggable={false} elementsSelectable={false} minZoom={0.3} maxZoom={1.5}>
              <Background gap={20} size={1.2} color="var(--canvas-dot)" />
              <Controls showInteractive={false} className="!rounded-lg !border !border-border !bg-card !shadow-none [&>button]:!border-border [&>button]:!bg-card [&>button]:!fill-foreground" />
            </ReactFlow>
            <p className="pointer-events-none absolute left-3 top-3 rounded-md border bg-card/90 px-2.5 py-1.5 text-[11px] text-muted-foreground">
              {active ? (
                <>
                  Scenario diff · <span className="text-success">+ added</span> · <span className="text-destructive">− removed</span> · unchanged steps keep the selected-path style
                </>
              ) : (
                <>Showing {candidates.find((c) => c.key === candidate)?.label.toLowerCase()} · select a row to compare</>
              )}
            </p>
          </div>
        </div>

        <aside className="w-full shrink-0 overflow-y-auto border-t bg-card lg:w-[340px] lg:border-l lg:border-t-0" aria-label="Counterfactual inspector">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <h2 className="text-xs font-medium">Counterfactual inspector</h2>
            {pending ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : active && (
              <button type="button" onClick={() => run({})} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                <RotateCcw className="size-3" /> Reset
              </button>
            )}
          </div>
          <div className="space-y-3 px-4 py-3 text-xs">
            {payment ? (
              <>
                <Toggle label="Payment gateway unavailable" on={!!scenario.gatewayDown} onClick={() => run({ ...scenario, gatewayDown: !scenario.gatewayDown || undefined })} />
                <Toggle label="No approver available" on={!!scenario.noApprover} onClick={() => run({ ...scenario, noApprover: !scenario.noApprover || undefined })} />
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(cap.replace(/[,₹\s]/g, ""));
                    run({ ...scenario, maxAmount: n > 0 ? n : undefined });
                  }}
                >
                  <label htmlFor="lens-cap" className="flex-1 text-muted-foreground">
                    Max transaction ₹
                  </label>
                  <input id="lens-cap" value={cap} onChange={(e) => setCap(e.target.value)} inputMode="numeric" placeholder="none" className="h-7 w-24 rounded-md border bg-background px-2 outline-none focus-visible:border-ring" />
                  <button type="submit" className="h-7 rounded-md border px-2 hover:bg-muted">
                    Apply
                  </button>
                </form>
              </>
            ) : (
              <p className="text-muted-foreground">Gateway, approver and amount conditions apply to payment objectives. Role-based re-planning works for every objective.</p>
            )}
            <label className="flex items-center gap-2">
              <span className="flex-1 text-muted-foreground">Plan as role</span>
              <select value={scenario.role ?? ""} onChange={(e) => run({ ...scenario, role: (e.target.value || undefined) as Scenario["role"] })} className="h-7 rounded-md border bg-background px-1.5">
                <option value="">My role</option>
                <option value="analyst">Operations Analyst</option>
                <option value="ops_manager">Operations Manager</option>
                <option value="finance_manager">Finance Manager</option>
              </select>
            </label>
          </div>

          <div className="border-t px-4 py-3">
            <h3 className="mb-2 text-xs font-medium">Outcome comparison</h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="pb-1 font-medium" />
                  <th className="pb-1 text-right font-medium">Plan</th>
                  <th className="pb-1 text-right font-medium">Scenario</th>
                </tr>
              </thead>
              <tbody className="[&>tr>td]:py-1">
                <Row label="Actions" a={b.steps.length} b={h.steps.length} />
                <Row label="Cost" a={b.cost} b={h.cost} />
                <Row label="Approvals" a={b.steps.filter((s) => s.approval).length} b={h.steps.filter((s) => s.approval).length} />
                <Row label="Unmet requirements" a={b.unmet.length} b={h.unmet.length} />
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
            {h.unmet.map((u) => (
              <p key={u.label} className="mt-2 rounded-md bg-warning-soft px-2 py-1.5 text-[11px]">
                <span className="font-medium">{u.label}</span> becomes impossible: {u.reason}
              </p>
            ))}
            <p className="mt-3 text-[11px] text-muted-foreground">
              Predicted from the current data snapshot. Nothing was written, no permission was granted, and a scenario plan can&apos;t be executed. &ldquo;Optimal&rdquo; means cheapest within the
              registered capabilities and declared costs.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Toggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex w-full items-center gap-2 text-left">
      <span className="flex-1">{label}</span>
      <span className={cn("relative h-4 w-7 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}>
        <span className={cn("absolute top-0.5 size-3 rounded-full bg-background transition-transform", on ? "translate-x-3.5" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

function Row({ label, a, b }: { label: string; a: string | number; b: string | number }) {
  const changed = String(a) !== String(b);
  return (
    <tr>
      <td className="text-muted-foreground">{label}</td>
      <td className="text-right tabular">{a}</td>
      <td className={cn("text-right tabular", changed && "font-semibold text-foreground")}>
        {b}
        {changed && <span className="sr-only"> (changed)</span>}
      </td>
    </tr>
  );
}
