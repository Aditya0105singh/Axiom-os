"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronDown, CircleX, Download, FlaskConical, Loader2, Play, Timer } from "lucide-react";
import { toast } from "sonner";
import { benchmarkStateAction, runBenchmarkAction, runChallengeAction } from "@/app/actions/evaluation";
import type { BenchmarkSummary } from "@/engine/benchmark/runner";
import type { ChallengeResult } from "@/engine/benchmark/challenges";
import { categoriesOf, type Category } from "@/engine/benchmark/categories";
import { MEASURED } from "@/engine/benchmark/measured";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type State = Awaited<ReturnType<typeof benchmarkStateAction>>;
type ChallengeMeta = { id: string; title: string; expected: string };

export function EvaluationLab({ tab = "results", initial, challenges, sets, capabilities }: { tab?: string; initial: State; challenges: ChallengeMeta[]; sets: { set: string; n: number }[]; capabilities: number }) {
  const [state, setState] = useState(initial);
  const [starting, start] = useTransition();
  const latest = state.latest;
  const running = state.status.state === "running";

  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => setState(await benchmarkStateAction()), 1500);
    return () => clearInterval(t);
  }, [running]);

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center gap-3 rounded-[20px] bg-card px-4 py-3">
        <FlaskConical className="size-4 text-brand-ink" aria-hidden />
        <div className="min-w-0 flex-1 text-sm">
          {latest ? (
            <>
              <span className="font-medium">Last full run {formatDateTime(latest.finishedAt)}</span>
              <span className="text-muted-foreground">
                {" "}
                · {(latest.durationMs / 1000).toFixed(1)} s · build <code className="font-mono text-xs">{latest.version || "unknown"}</code> · {latest.runId}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">No full benchmark has run on this deployment yet.</span>
          )}
          {state.status.state === "failed" && <p className="text-xs text-destructive">Last run failed: {state.status.error ?? "stopped reporting"}</p>}
        </div>
        {latest && (
          <div className="flex items-center gap-1.5">
            <a href="/api/evaluation/results?format=json" className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm hover:bg-muted">
              <Download className="size-3.5" aria-hidden /> JSON
            </a>
            <a href="/api/evaluation/results?format=csv" className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm hover:bg-muted">
              <Download className="size-3.5" aria-hidden /> CSV
            </a>
          </div>
        )}
        <button
          type="button"
          disabled={running || starting}
          onClick={() =>
            start(async () => {
              const r = await runBenchmarkAction();
              if ("error" in r) toast.error(r.error);
              else setState(await benchmarkStateAction());
            })
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-50"
        >
          {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
          {running ? `Running · ${state.status.step ?? "starting"}` : "Run full benchmark"}
        </button>
      </section>

      <Tabs defaultValue={tab}>
        <TabsList>
          <TabsTrigger value="results">Results</TabsTrigger>
          <TabsTrigger value="challenges">Challenges</TabsTrigger>
          <TabsTrigger value="method">Method</TabsTrigger>
        </TabsList>

        <TabsContent value="results" className="space-y-5 pt-2">
          {latest ? <Results latest={latest} sets={sets} capabilities={capabilities} /> : <p className="rounded-[20px] bg-card p-6 text-sm text-muted-foreground">Run the full benchmark to fill these results. Nothing is shown until real code has produced it.</p>}
        </TabsContent>

        <TabsContent value="challenges" className="pt-2">
          <p className="mb-3 text-xs text-muted-foreground">
            Each challenge states the expected behaviour first, then runs against a fresh throwaway database and records what actually happened, check by check.
          </p>
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {challenges.map((c) => (
              <ChallengeCard key={`${c.id}:${latest?.runId ?? "none"}`} meta={c} last={latest?.challenges.find((x) => x.id === c.id)} />
            ))}
            <div className="flex flex-col justify-between rounded-[20px] border border-dashed bg-card p-4 text-sm">
              <div>
                <p className="font-medium">Your own objective</p>
                <p className="mt-1 text-xs text-muted-foreground">Type anything in the Intent workspace. Unsupported or unsafe requests are answered honestly instead of guessed.</p>
              </div>
              <Link href="/workspace" className="mt-3 inline-flex h-8 w-fit items-center rounded-lg border px-3 text-sm hover:bg-muted">
                Open Intent workspace
              </Link>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="method" className="pt-2">
          <Method sets={sets} capabilities={capabilities} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Results({ latest, sets, capabilities }: { latest: BenchmarkSummary; sets: { set: string; n: number }[]; capabilities: number }) {
  const cats = categoriesOf(latest);
  return (
    <>
      <ul className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4" aria-label="Results by category">
        {cats.map((c) => (
          <Tile key={c.id} c={c} at={latest.finishedAt} version={latest.version} />
        ))}
        <li className="bg-card px-4 py-3">
          <p className="text-[11px] text-muted-foreground">Latency · compile</p>
          <p className="mt-0.5 text-xl font-semibold tabular">{latest.latency.compileP50} ms</p>
          <p className="text-[11px] text-muted-foreground">
            p50 · p95 {latest.latency.compileP95} ms · plan p95 {latest.latency.planP95} ms · n {latest.latency.samples}
          </p>
        </li>
      </ul>

      <section className="rounded-[20px] bg-card">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">Intent understanding</h2>
        <ul className="divide-y">
          {latest.intents.map((s) => (
            <IntentSetRow key={s.set} s={s} />
          ))}
        </ul>
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
          Sets: {sets.map((x) => `${x.set} ${x.n}`).join(" · ")}. A case passes only if status, goal, required outcomes and every expected slot match. Scored by
          <code className="mx-1 font-mono">src/engine/benchmark/score-intents.ts</code>; reproduce with <code className="font-mono">npx tsx scripts/bench-intents.ts all</code>.
        </p>
      </section>

      <section className="rounded-[20px] bg-card">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">Navigation · measured in the real UI</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Task</th>
                <th className="whitespace-nowrap py-2 pl-3 text-right font-medium">Conventional UI</th>
                <th className="whitespace-nowrap py-2 pl-3 text-right font-medium">AXIOM</th>
                <th className="px-4 py-2 font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {MEASURED.tasks.map((t) => (
                <tr key={t.id} className="border-b align-top last:border-0">
                  <td className="px-4 py-2.5">
                    <details>
                      <summary className="cursor-pointer list-none">{t.task}</summary>
                      {t.manual && <p className="mt-1 text-[11px] text-muted-foreground">Conventional: {t.manual.log.join(" → ")}</p>}
                      <p className="text-[11px] text-muted-foreground">AXIOM: {t.axiom.log.join(" → ")}</p>
                      <p className="text-[11px] text-muted-foreground">Outcome checked: {t.axiom.outcome}</p>
                    </details>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pl-3 text-right tabular">
                    {t.manual ? (
                      <>
                        {t.manual.actions} <span className="text-[11px] text-muted-foreground">· {(t.manual.ms / 1000).toFixed(1)} s</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">no path</span>
                    )}
                  </td>
                  <td className={cn("whitespace-nowrap py-2.5 pl-3 text-right font-semibold tabular", t.manual && t.axiom.actions < t.manual.actions && "text-success")}>
                    {t.axiom.actions} <span className="text-[11px] font-normal text-muted-foreground">· {(t.axiom.ms / 1000).toFixed(1)} s</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{t.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
          Measured {formatDateTime(MEASURED.measuredAt)} with {MEASURED.browser} by <code className="font-mono">e2e/interactions.spec.ts</code>. {MEASURED.method} Times are
          automation times, not human times. Reproduce with <code className="font-mono">RUN_MEASURE=1 npx playwright test interactions</code>.
        </p>
      </section>

      <section className="rounded-[20px] bg-card">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">Navigation · modelled path counts</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Task</th>
                <th className="whitespace-nowrap py-2 pl-3 text-right font-medium">Conventional UI</th>
                <th className="whitespace-nowrap py-2 pl-3 text-right font-medium">AXIOM</th>
                <th className="whitespace-nowrap py-2 pl-3 text-right font-medium">Backend steps</th>
                <th className="px-4 py-2 font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {latest.interactions.map((t) => (
                <tr key={t.id} className="border-b align-top last:border-0">
                  <td className="px-4 py-2.5">
                    <details>
                      <summary className="cursor-pointer list-none">{t.task}</summary>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Conventional: {t.manualPath.slice(0, 12).join(" → ")}
                        {t.manualPath.length > 12 ? ` → … (${t.manualPath.length - 12} more)` : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">AXIOM: {t.intentPath.join(" → ")}</p>
                    </details>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pl-3 text-right tabular">{t.manual}</td>
                  <td className={cn("whitespace-nowrap py-2.5 pl-3 text-right font-semibold tabular", t.intent < t.manual && "text-success")}>{t.intent}</td>
                  <td className="py-2.5 text-right text-muted-foreground tabular">{t.backendSteps}</td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{t.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
          Modelled: deliberate actions (clicks and submissions) counted along explicit paths, not a timed user study. Typing an objective counts as one action. Record counts come
          from the sandbox dataset. {capabilities} registered capabilities.
        </p>
      </section>
    </>
  );
}

function Tile({ c, at, version }: { c: Category; at: string; version?: string | null }) {
  const rate = c.n ? c.passed / c.n : 0;
  const all = c.passed === c.n;
  return (
    <li className="bg-card px-4 py-3" title={c.source}>
      <p className="text-[11px] text-muted-foreground">{c.label}</p>
      <p className={cn("mt-0.5 text-xl font-semibold tabular", all ? "text-success" : rate < 0.9 && "text-destructive")}>
        {c.n ? `${Math.round(rate * 1000) / 10}%` : "—"}
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
          {c.passed}/{c.n}
        </span>
      </p>
      <p className="line-clamp-2 text-[11px] text-muted-foreground">{c.source}</p>
      <p className="mt-1 font-mono text-[10px] text-muted-foreground">
        n {c.n} · {formatDateTime(at)}
        {version ? ` · ${version}` : ""}
      </p>
    </li>
  );
}

function IntentSetRow({ s }: { s: BenchmarkSummary["intents"][number] }) {
  const [open, setOpen] = useState(false);
  const p = s.total ? s.passed / s.total : 0;
  return (
    <li className="px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-40 font-medium">{s.label}</span>
        <span className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${p * 100}%` }} />
        </span>
        <span className="tabular">
          {s.passed}/{s.total} · {Math.round(p * 100)}%
        </span>
        {s.failures.length > 0 && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            {s.failures.length} miss{s.failures.length === 1 ? "" : "es"} <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>
      {open && (
        <ul className="mt-2 space-y-1 rounded-lg bg-muted/40 p-2 text-xs">
          {s.failures.map((f) => (
            <li key={f.id}>
              <span className="font-mono text-[11px] text-muted-foreground">{f.id}</span> “{f.text}” → {f.got}
              <span className="text-muted-foreground"> · {f.problems.join("; ")}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function ChallengeCard({ meta, last }: { meta: ChallengeMeta; last?: ChallengeResult }) {
  const [result, setResult] = useState<ChallengeResult | undefined>(last);
  const [fresh, setFresh] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <section aria-label={meta.title} className={cn("flex flex-col rounded-[20px] border bg-card", result ? (result.passed ? "border-success/30" : "border-destructive/40") : "border-transparent")}>
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium">{meta.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Expected:</span> {meta.expected}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await runChallengeAction(meta.id);
              if ("error" in r) toast.error(r.error);
              else {
                setResult(r.ok);
                setFresh(true);
                setOpen(true);
              }
            })
          }
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted disabled:opacity-50"
          aria-label={`Run challenge: ${meta.title}`}
        >
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Run
        </button>
      </div>
      {result && (
        <div className="mt-auto border-t px-4 py-3 text-xs">
          <p className="flex items-start gap-1.5">
            {result.passed ? <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden /> : <CircleX className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />}
            <span>
              <span className="font-medium">{result.passed ? "Passed" : "Failed"}:</span> {result.actual}
            </span>
          </p>
          <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Timer className="size-3" aria-hidden /> {(result.durationMs / 1000).toFixed(1)} s {fresh ? "· just now" : "· from last full run"}
            </span>
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="font-medium text-brand-ink hover:underline">
              {open ? "Hide" : "Show"} evidence
            </button>
          </div>
          {open && <Evidence r={result} />}
        </div>
      )}
    </section>
  );
}

function Evidence({ r }: { r: ChallengeResult }) {
  return (
    <div className="mt-3 space-y-3">
      {r.checks?.length ? (
        <table className="w-full text-left text-[11.5px]">
          <caption className="sr-only">Expected versus actual</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-1 pr-2 font-medium">Check</th>
              <th className="py-1 pr-2 font-medium">Expected</th>
              <th className="py-1 pr-2 font-medium">Actual</th>
              <th className="py-1 font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {r.checks.map((c) => (
              <tr key={c.label} className="border-b align-top last:border-0">
                <td className="py-1 pr-2">{c.label}</td>
                <td className="py-1 pr-2 font-mono text-[11px]">{c.expected}</td>
                <td className="py-1 pr-2 font-mono text-[11px]">{c.actual}</td>
                <td className={cn("py-1 font-medium", c.ok ? "text-success" : "text-destructive")}>{c.ok ? "pass" : "fail"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {r.story?.length ? (
        <div>
          <p className="mb-1 font-medium">What happened</p>
          <ol className="list-decimal space-y-0.5 pl-4 text-muted-foreground">
            {r.story.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      ) : null}
      {r.trace?.length ? (
        <details>
          <summary className="cursor-pointer font-medium text-brand-ink">Open trace · {r.trace.length} audit events</summary>
          <p className="mt-1 text-[11px] text-muted-foreground">Copied from the throwaway run&apos;s activity log before its database was discarded.</p>
          <ol className="mt-1.5 max-h-64 space-y-1 overflow-auto rounded-lg bg-muted/50 p-2">
            {r.trace.map((t, i) => (
              <li key={i}>
                <span className="font-mono text-[10px] text-muted-foreground">{new Date(t.at).toLocaleTimeString("en-IN")}</span> <code className="font-mono text-[11px]">{t.action}</code>{" "}
                <span className={t.authorization === "denied" ? "text-destructive" : "text-muted-foreground"}>{t.authorization}</span>
                {t.verification !== "n/a" && <span className={t.verification === "passed" ? "text-success" : "text-destructive"}> · {t.verification}</span>}
                {t.detail && <p className="text-muted-foreground">{t.detail}</p>}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <details>
        <summary className="cursor-pointer text-muted-foreground">Raw evidence (JSON)</summary>
        <pre className="mt-1.5 max-h-56 overflow-auto rounded-lg bg-muted p-2 font-mono text-[11px] leading-relaxed">{JSON.stringify(r.evidence, null, 2)}</pre>
      </details>
    </div>
  );
}

function S({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[20px] bg-card p-4">
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function Method({ sets, capabilities }: { sets: { set: string; n: number }[]; capabilities: number }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <S title="How each number is computed">
        <p>Every tile is read from one stored run of <code className="font-mono">runBenchmark()</code> (src/engine/benchmark/runner.ts). Nothing is typed in by hand; a category the run did not measure is not shown.</p>
        <p>Intent: each case is compiled and scored against its expected status, goal, outcomes and slots. Context, clarification and unsupported tiles regroup the same cases across all sets.</p>
        <p>Challenges: each runs in a fresh in-memory Postgres seeded by the same generator, and passes only if every expected-vs-actual check holds.</p>
      </S>
      <S title="Holdout policy">
        <p>Sets: {sets.map((x) => `${x.set} (${x.n})`).join(", ")}.</p>
        <p>Dev phrasings may be used while improving the compiler. Holdout v1 was scored once and then used for two safety fixes, so it is reported as spent. Holdout v2 has never been used for tuning: it is the honest generalization number.</p>
      </S>
      <S title="The modelled state space">
        <p>The planner searches abstract fact states over {capabilities} registered capabilities with declared costs. &quot;Optimal&quot; means equal to an exhaustive search over capability subsets within that model, not optimal in any wider sense.</p>
        <p>Authorization compares the policy engine with the declared role matrix for every role × capability and permission.</p>
      </S>
      <S title="What isn't measured, and known misses">
        <p>Navigation counts here are modelled paths, not a timed user study. The payment flagship can&apos;t be done in bulk in the conventional UI, so its count stays modelled.</p>
        <p>The sandbox gateway is simulated with fault injection; no real payment network is involved. Latency is measured on the server that ran the benchmark.</p>
        <p>Intent misses are listed under Results with the reason for each; they are not hidden or re-scored.</p>
      </S>
    </div>
  );
}
