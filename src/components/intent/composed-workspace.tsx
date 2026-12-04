"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Boxes, Braces, Compass, CreditCard, FileText, Package } from "lucide-react";
import type { DecisionResult, RunView, SubmitResult } from "@/engine/pipeline";
import type { WorkspaceSpec } from "@/engine/ui-composer";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlanPanel } from "./plan-panel";
import { RESULT_VIEWS } from "./results";
import { WhatIfPanel } from "./what-if-panel";

const DOMAIN_ICON = { payments: CreditCard, products: Package, reports: FileText, inventory: Boxes, navigation: Compass } as const;

const PHASE: Record<WorkspaceSpec["phase"], [string, string]> = {
  planned: ["Planned", "bg-accent text-accent-foreground"],
  running: ["Running", "bg-info-soft text-info"],
  awaiting_approval: ["Awaiting approval", "bg-warning-soft text-warning"],
  completed: ["Run verified", "bg-success-soft text-success"],
  stopped: ["Stopped", "bg-warning-soft text-warning"],
};

/** The objective's status, shown next to the run's when an approval or a second run is involved. */
const OBJECTIVE: Record<string, [string, string]> = {
  achieved: ["Objective achieved", "bg-success-soft text-success"],
  partially_achieved: ["Objective partially achieved", "bg-warning-soft text-warning"],
  awaiting_approval: ["Objective awaiting Finance approval", "bg-warning-soft text-warning"],
  in_progress: ["Objective in progress", "bg-info-soft text-info"],
  blocked: ["Objective blocked", "bg-danger-soft text-destructive"],
  failed: ["Objective not achieved", "bg-danger-soft text-destructive"],
  stopped: ["Objective stopped", "bg-warning-soft text-warning"],
};

const TONE: Record<string, string> = {
  danger: "text-destructive",
  success: "text-success",
  warning: "text-warning",
  info: "text-info",
};

/** Renders a workspace from a composer spec. Layout, order, metrics and navigation all come from the spec. */
export function ComposedWorkspace({
  spec,
  submitted,
  run,
  running,
  canApprove,
  onRun,
  onDecided,
  reading,
}: {
  spec: WorkspaceSpec;
  submitted: SubmitResult;
  run: RunView | null;
  running: boolean;
  canApprove: boolean;
  onRun: () => void;
  onDecided: (r: DecisionResult) => void;
  reading: React.ReactNode;
}) {
  const [inspect, setInspect] = useState(false);
  const reduce = useReducedMotion();
  const Icon = DOMAIN_ICON[spec.domain];
  const t = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 380, damping: 34, mass: 0.8 };
  const render = (c: WorkspaceSpec["components"][number], animate = false) => {
    const node =
      c.id === "plan" ? (
        <PlanPanel plan={submitted.plan!} run={run} running={running} onRun={onRun} compact={spec.layout === "results_first"} />
      ) : run ? (
        RESULT_VIEWS[c.id]?.({ run, source: c.source, canApprove, onDecided })
      ) : null;
    if (!node) return null;
    const key = c.id + (c.source ?? "");
    if (!animate) return <div key={key}>{node}</div>;
    return (
      <motion.div
        key={key}
        layout
        transition={t}
        initial={reduce ? false : { opacity: 0, y: 12, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
      >
        {node}
      </motion.div>
    );
  };

  return (
    <LayoutGroup>
      <motion.section data-tour="execution" data-req="⑤ Execution on real state" layout transition={t} className="mb-4 rounded-[20px] bg-card">
        <div className="flex flex-wrap items-start gap-3 px-4 pt-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Icon className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">{spec.title}</h1>
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={spec.phase}
                  initial={reduce ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className={cn("rounded-full px-2 py-0.5 text-xs font-medium", PHASE[spec.phase][1])}
                >
                  {spec.phase === "planned" && submitted.plan?.ok && submitted.plan.steps.length === 0 ? "Satisfied" : PHASE[spec.phase][0]}
                </motion.span>
              </AnimatePresence>
            </div>
            <p className="text-sm text-muted-foreground">{spec.subtitle}</p>
            {run?.objective && spec.phase === "completed" && (
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
                <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", OBJECTIVE[run.objective.status][1])}>{OBJECTIVE[run.objective.status][0]}</span>
                <span className="text-muted-foreground">{run.objective.summary}</span>
                <a href={`/executions/${run.id}`} className="text-xs font-medium text-brand-ink hover:underline">
                  Lifecycle
                </a>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setInspect((v) => !v)}
            aria-label={`${inspect ? "Hide" : "Inspect"} workspace spec`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <Braces className="size-3.5" aria-hidden />
            {/* Icon only on phones, so the title and status keep the width. */}
            <span className="hidden sm:inline">{inspect ? "Hide" : "Inspect"} workspace spec</span>
          </button>
        </div>

        <motion.dl layout="position" className="mx-4 mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {spec.metrics.map((m) => (
            <motion.div key={m.label} layout initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="min-w-0 rounded-xl bg-surface-row px-3.5 py-2.5">
              <dt className="truncate text-[11px] text-muted-foreground">{m.label}</dt>
              {/* Long values (product names) get a smaller size and two lines instead of being cut after a word. */}
              <dd className={cn("mt-0.5 line-clamp-2 font-medium leading-tight tracking-tight tabular", m.value.length > 14 ? "text-[14px]" : "text-[18px]", m.tone && TONE[m.tone])} title={m.value}>
                {m.value}
              </dd>
            </motion.div>
          ))}
        </motion.dl>

        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <span className="text-xs text-muted-foreground">Next</span>
          {spec.actions.map((a) =>
            a.external ? (
              <a key={a.href} href={a.href} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs hover:bg-muted">
                {a.label} <ArrowUpRight className="size-3" />
              </a>
            ) : (
              <Link key={a.href} href={a.href} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs hover:bg-muted">
                {a.label} <ArrowUpRight className="size-3" />
              </Link>
            ),
          )}
        </div>

        <AnimatePresence initial={false}>
          {inspect && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t">
              <div className="grid gap-4 p-4 text-xs lg:grid-cols-2">
                <div>
                  <p className="mb-1.5 font-medium">Why this layout</p>
                  <ul className="mb-3 list-disc space-y-1 pl-4 text-muted-foreground">
                    {spec.rationale.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <p className="mb-1.5 font-medium">Components, in rendered order</p>
                  <ol className="space-y-1">
                    {spec.components.map((c) => (
                      <li key={c.id + (c.source ?? "")} className="flex gap-2">
                        <code className="w-32 shrink-0 font-mono text-[11px] text-primary">{c.id}</code>
                        <span className="w-8 shrink-0 tabular text-muted-foreground">{c.priority}</span>
                        <span className="text-muted-foreground">{c.reason}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <pre className="max-h-72 overflow-auto rounded-lg bg-muted p-3 font-mono text-[11px] leading-relaxed">
                  {JSON.stringify({ ...spec, rationale: undefined }, null, 2)}
                </pre>
              </div>
              <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
                Composed deterministically from the intent, the plan and the run state. Components come from a fixed registry; nothing is generated as markup.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {spec.tabs?.length ? (
            <Tabs key={`${spec.phase}:${spec.tabs[0].id}`} defaultValue={spec.tabs[0].id} className="gap-3">
              <TabsList aria-label="Result views" className="flex-wrap">
                {spec.tabs.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id}>
                    {tab.label}
                    {tab.count != null && <span className="ml-1 tabular text-muted-foreground">({tab.count})</span>}
                  </TabsTrigger>
                ))}
              </TabsList>
              {spec.tabs.map((tab) => (
                <TabsContent key={tab.id} value={tab.id} className="space-y-4">
                  {spec.components.filter((c) => c.tab === tab.id).map((c) => render(c))}
                </TabsContent>
              ))}
            </Tabs>
          ) : (
            <AnimatePresence mode="popLayout" initial={false}>
              {spec.components.map((c) => render(c, true))}
            </AnimatePresence>
          )}
        </div>
        <motion.aside layout transition={t} className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {reading}
          {submitted.plan && <WhatIfPanel planId={submitted.plan.id} paymentGoal={spec.domain === "payments"} />}
        </motion.aside>
      </div>
    </LayoutGroup>
  );
}
