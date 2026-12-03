"use client";

import { useMemo, useRef, useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { getRunAction, runPlanAction, submitObjectiveAction } from "@/app/actions/intent";
import type { DecisionResult, RunView, SubmitResult } from "@/engine/pipeline";
import { composeWorkspace } from "@/engine/ui-composer";
import type { AppContext } from "@/engine/intent";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { RunStatus } from "@/components/app/run-status";
import { formatRelative } from "@/lib/format";
import { ReadingPanel } from "./reading-panel";
import { ComposedWorkspace } from "./composed-workspace";
import { PageHeader } from "@/components/app/page-header";
import { Pipeline, type StageState } from "./pipeline";

const SUGGESTIONS = [
  "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest",
  "Compare our top 3 best-selling headphones by revenue, price, return rate and rating",
  "Prepare last month's sales report with category performance and refunds, and export it",
  "Which products can't fulfil paid orders right now?",
];

/** Marks a list page AXIOM opened, so it can show its navigation receipt. */
const withReceipt = (href: string, runId: string) => (/^\/(orders|payments|products)(\?|$)/.test(href) ? `${href}${href.includes("?") ? "&" : "?"}nav=${runId}` : href);

export function IntentWorkspace({
  initialText,
  context,
  role,
  canApprove,
  autoGo = false,
  recent = [],
}: {
  initialText: string;
  context: AppContext;
  role: string;
  canApprove: boolean;
  autoGo?: boolean;
  recent?: { id: string; text: string; status: string; createdAt: string }[];
}) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [submitted, setSubmitted] = useState<SubmitResult | null>(null);
  const [run, setRun] = useState<RunView | null>(null);
  const [compiling, startCompile] = useTransition();
  const [running, startRun] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const autoRan = useRef(false);
  const lastObjective = useRef<string | null>(null);

  const submit = (value = text) => {
    const v = value.trim();
    if (!v) return;
    setText(v);
    setRun(null);
    startCompile(async () => {
      // Follow-ups ("fix the ones that are eligible") are read against the objective planned just before this one.
      const prev = lastObjective.current && lastObjective.current !== v ? { previous: { text: lastObjective.current } } : {};
      const r = await submitObjectiveAction(v, { ...context, ...prev });
      if (!("error" in r) && r.ok.compile.status === "compiled") lastObjective.current = v;
      if ("error" in r) return void toast.error(r.error);
      setSubmitted(r.ok);
      // Navigation objectives are a single read-only step: run immediately, then open the view.
      const p = r.ok.plan;
      if (p?.ok && p.steps.length === 1 && (p.steps[0].capability === "app.navigate" || p.steps[0].capability === "app.refine_filters")) {
        const run = await runPlanAction(p.id);
        if ("error" in run) return void toast.error(run.error);
        setRun(run.ok);
        const href = (run.ok.steps[0]?.output as { href?: string } | null)?.href;
        if (autoGo && href && run.ok.status === "succeeded") setTimeout(() => router.push(withReceipt(href, run.ok.id)), 650);
      }
    });
  };

  useEffect(() => {
    if (initialText && !autoRan.current) {
      autoRan.current = true;
      submit(initialText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const execute = () => {
    if (!submitted?.plan) return;
    const planId = submitted.plan.id;
    startRun(async () => {
      const r = await runPlanAction(planId, { live: true });
      if ("error" in r) toast.error(r.error);
      else setRun(r.ok);
    });
  };

  // Live status: poll while the run executes in the background. Every update is real persisted state.
  const runId = run?.id;
  const runStatus = run?.status;
  useEffect(() => {
    if (!runId || runStatus !== "running") return;
    let stop = false;
    const tick = async () => {
      const r = await getRunAction(runId);
      if (stop) return;
      const next = "ok" in r ? r.ok : undefined;
      if (next) setRun(next);
      if (!next || next.status === "running") timer = setTimeout(tick, 350);
    };
    let timer = setTimeout(tick, 350);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [runId, runStatus]);

  const stages = stageStates(submitted, run, compiling, running || runStatus === "running");
  const spec = useMemo(
    () => (submitted?.plan && submitted.compile.status === "compiled" ? composeWorkspace(submitted.compile.intent, submitted.plan, run) : null),
    [submitted, run],
  );
  const onDecided = (r: DecisionResult) => {
    if (r.run) setRun(r.run);
  };
  const selection = context.selection[0];

  return (
    <div className="w-full">
      <PageHeader title="Intent workspace" description={`Describe an objective; review the workflow before it runs · ${role}`} />
      <div className="mb-5">
        <form
          data-tour="objective"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="group relative rounded-[20px] border bg-background shadow-[0_8px_30px_-18px_rgba(0,0,0,0.25)] transition-colors focus-within:border-ring/60 focus-within:ring-3 focus-within:ring-ring/20"
        >
          <label htmlFor="objective" className="sr-only">
            Objective
          </label>
          <textarea
            id="objective"
            ref={inputRef}
            value={text}
            maxLength={400}
            rows={2}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Describe what you want to accomplish…"
            className="block w-full resize-none bg-transparent px-4 pt-3.5 pb-16 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
              {selection ? (
                <>
                  <MapPin className="size-3.5 shrink-0" /> Context:{" "}
                  {context.selection.length > 1
                    ? `${context.selection.length} ${selection.type}s selected`
                    : `${selection.type} ${selection.type === "order" ? `#${selection.id}` : selection.id}`}
                </>
              ) : (
                <>
                  <span className="truncate font-medium text-foreground/80">{role} · Sandbox</span>
                  <span className="hidden sm:inline">· Enter to build · Shift+Enter for a new line</span>
                </>
              )}
            </span>
            <button
              type="submit"
              disabled={compiling || !text.trim()}
              aria-busy={compiling || undefined}
              aria-label={compiling ? "Building workflow…" : "Build workflow"}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground transition-colors duration-150 hover:bg-[color-mix(in_oklch,var(--brand),black_8%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              {compiling ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowUp className="size-4" aria-hidden />}
              {/* Short label on phones so the role and context beside it stay readable. */}
              <span className="sm:hidden">{compiling ? "Building…" : "Build"}</span>
              <span className="hidden sm:inline">{compiling ? "Building workflow…" : "Build workflow"}</span>
            </button>
          </div>
        </form>
        {!submitted && (
          <div className="mt-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => submit(s)}
                className="rounded-full border bg-background px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-ring/40 hover:text-foreground"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {!submitted && !compiling && recent.length > 0 && (
        <section className="mt-6 rounded-[20px] bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-medium">Recent objectives</h2>
          <ul className="divide-y">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <button type="button" onClick={() => submit(r.text)} className="min-w-0 flex-1 truncate text-left hover:underline" title="Plan this objective again">
                  {r.text}
                </button>
                <RunStatus status={r.status} />
                <span className="w-16 text-right text-xs text-muted-foreground">{formatRelative(r.createdAt)}</span>
                <Link href={`/executions/${r.id}`} className="text-xs text-primary hover:underline">
                  Details
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(submitted || compiling) && <Pipeline stages={stages} />}

      {submitted && (
        <div className={cn("mt-4", compiling && "opacity-60 transition-opacity")}>
          {submitted.plan && spec ? (
            <ComposedWorkspace
              spec={spec}
              submitted={submitted}
              run={run}
              running={running}
              canApprove={canApprove}
              onRun={execute}
              onDecided={onDecided}
              reading={<ReadingPanel result={submitted} onClarify={(append) => submit(`${submitted.text}${append}`)} onSuggest={(s) => submit(s)} />}
            />
          ) : (
            <div className="max-w-xl">
              <ReadingPanel result={submitted} onClarify={(append) => submit(`${submitted.text}${append}`)} onSuggest={(s) => submit(s)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function stageStates(s: SubmitResult | null, run: RunView | null, compiling: boolean, running: boolean): StageState[] {
  if (compiling) return ["active", "idle", "idle", "idle", "idle"];
  if (!s) return ["idle", "idle", "idle", "idle", "idle"];
  const c = s.compile.status;
  if (c !== "compiled") return [c === "clarification" ? "waiting" : "blocked", "idle", "idle", "idle", "idle"];
  const p = s.plan!;
  const planState: StageState = p.ok ? "done" : p.steps.length ? "partial" : "blocked";
  const auth: StageState = p.pruned.some((x) => x.reason === "Not permitted") ? "partial" : "done";
  if (running) return ["done", planState, auth, "active", "idle"];
  if (!run) return ["done", planState, auth, "idle", "idle"];
  const anyFail = run.steps.some((x) => x.status === "failed" || x.status === "blocked");
  const exec: StageState =
    run.status === "succeeded" ? "done" : run.status === "awaiting_approval" ? "waiting" : run.status === "stale" || run.status === "rejected" ? "partial" : "blocked";
  const verified = run.steps.filter((x) => x.verification);
  const ver: StageState = anyFail ? "blocked" : verified.length && verified.every((x) => x.verification!.passed) ? (run.status === "succeeded" ? "done" : "partial") : "idle";
  return ["done", planState, auth, exec, ver];
}
