"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronDown, CircleX, FlaskConical, Loader2, Play, Timer } from "lucide-react";
import { toast } from "sonner";
import { benchmarkStateAction, runBenchmarkAction, runChallengeAction } from "@/app/actions/evaluation";
import type { BenchmarkSummary } from "@/engine/benchmark/runner";
import type { ChallengeResult } from "@/engine/benchmark/challenges";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type State = Awaited<ReturnType<typeof benchmarkStateAction>>;
type ChallengeMeta = { id: string; title: string; expected: string };

export function EvaluationLab({ initial, challenges, sets, capabilities }: { initial: State; challenges: ChallengeMeta[]; sets: { set: string; n: number }[]; capabilities: number }) {
  const [state, setState] = useState(initial);
  const [starting, start] = useTransition();
  const latest = state.latest;
  const running = state.status.state === "running";

  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => setState(await benchmarkStateAction()), 1500);
    return () => clearInterval(t);
  }, [running]);

  const h2 = latest?.intents.find((i) => i.set === "holdout2");
  const passedChallenges = latest?.challenges.filter((c) => c.passed).length ?? 0;
  const planner = latest?.challenges.find((c) => c.id === "planner");

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
        <FlaskConical className="size-4 text-primary" />
        <div className="min-w-0 flex-1 text-sm">
          {latest ? (
            <>
              <span className="font-medium">Last full run {formatDateTime(latest.finishedAt)}</span>
              <span className="text-muted-foreground"> · {(latest.durationMs / 1000).toFixed(1)} s · {latest.environment}</span>
            </>
          ) : (
            <span className="text-muted-foreground">No full benchmark has run on this deployment yet.</span>
          )}
          {state.status.state === "failed" && <p className="text-xs text-destructive">Last run failed: {state.status.error ?? "stopped reporting"}</p>}
        </div>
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

      {latest && (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3 lg:grid-cols-5">
          <Metric label="Intent accuracy · holdout v2" value={h2 ? `${Math.round((h2.passed / h2.total) * 100)}%` : "—"} sub={h2 ? `${h2.passed}/${h2.total} never-tuned phrasings` : ""} />
          <Metric label="Challenges passed" value={`${passedChallenges}/${latest.challenges.length}`} sub="expected vs actual, sandboxed" tone={passedChallenges === latest.challenges.length ? "success" : "danger"} />
          <Metric
            label="Planner valid + optimal"
            value={planner ? `${(planner.evidence.checked as number) - (planner.evidence.failures as unknown[]).length}/${planner.evidence.checked as number}` : "—"}
            sub="vs brute-force optimum"
          />
          <Metric label="Policy checks" value={`${latest.permissions.passed}/${latest.permissions.checks}`} sub={`${capabilities} capabilities × 3 roles + permission matrix`} />
          <Metric label="Compile latency" value={`${latest.latency.compileP50} ms`} sub={`p95 ${latest.latency.compileP95} ms · plan p95 ${latest.latency.planP95} ms`} />
        </dl>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold">Challenge Lab</h2>
        <p className="mb-3 text-xs text-muted-foreground">Each challenge states the expected behaviour first, then runs against a fresh sandbox and records what actually happened.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {challenges.map((c) => (
            <ChallengeCard key={`${c.id}:${latest?.runId ?? "none"}`} meta={c} last={latest?.challenges.find((x) => x.id === c.id)} />
          ))}
          <div className="flex flex-col justify-between rounded-xl border border-dashed bg-card p-4 text-sm">
            <div>
              <p className="font-medium">Your own objective</p>
              <p className="mt-1 text-xs text-muted-foreground">Type anything in the Intent workspace. Unsupported or unsafe requests are answered honestly instead of guessed.</p>
            </div>
            <Link href="/workspace" className="mt-3 inline-flex h-8 w-fit items-center rounded-lg border px-3 text-sm hover:bg-muted">
              Open Intent workspace
            </Link>
          </div>
        </div>
      </section>

      {latest && (
        <section className="rounded-xl border bg-card">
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
      )}

      {latest && (
        <section className="rounded-xl border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Interaction study</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Task</th>
                  <th className="py-2 text-right font-medium">Conventional UI</th>
                  <th className="py-2 text-right font-medium">AXIOM</th>
                  <th className="py-2 text-right font-medium">Backend steps</th>
                  <th className="px-4 py-2 font-medium">Note</th>
                </tr>
              </thead>
              <tbody>
                {latest.interactions.map((t) => (
                  <tr key={t.id} className="border-b align-top last:border-0">
                    <td className="px-4 py-2.5">
                      <details>
                        <summary className="cursor-pointer list-none">{t.task}</summary>
                        <p className="mt-1 text-[11px] text-muted-foreground">Conventional: {t.manualPath.slice(0, 12).join(" → ")}{t.manualPath.length > 12 ? ` → … (${t.manualPath.length - 12} more)` : ""}</p>
                        <p className="text-[11px] text-muted-foreground">AXIOM: {t.intentPath.join(" → ")}</p>
                      </details>
                    </td>
                    <td className="py-2.5 text-right tabular">{t.manual}</td>
                    <td className={cn("py-2.5 text-right font-semibold tabular", t.intent < t.manual && "text-success")}>{t.intent}</td>
                    <td className="py-2.5 text-right text-muted-foreground tabular">{t.backendSteps}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
            Counted deliberate actions (clicks and submissions) along explicit paths, not a timed user study. Typing an objective counts as one action. Record counts come from the
            sandbox dataset. User actions and backend steps are reported separately.
          </p>
        </section>
      )}
    </div>
  );
}

function Metric({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "success" | "danger" }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 text-xl font-semibold tabular", tone === "success" && "text-success", tone === "danger" && "text-destructive")}>{value}</dd>
      <dd className="truncate text-[11px] text-muted-foreground">{sub}</dd>
    </div>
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
          <button type="button" onClick={() => setOpen((o) => !o)} className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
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
  const [showEvidence, setShowEvidence] = useState(false);
  const [pending, start] = useTransition();
  return (
    <section className={cn("flex flex-col rounded-xl border bg-card", result && (result.passed ? "border-success/30" : "border-destructive/40"))}>
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{meta.title}</p>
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
            {result.passed ? <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-success" /> : <CircleX className="mt-0.5 size-3.5 shrink-0 text-destructive" />}
            <span>
              <span className="font-medium">{result.passed ? "Passed" : "Failed"}:</span> {result.actual}
            </span>
          </p>
          <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Timer className="size-3" /> {(result.durationMs / 1000).toFixed(1)} s {fresh ? "· just now" : "· from last full run"}
            </span>
            <button type="button" onClick={() => setShowEvidence((v) => !v)} className="hover:text-foreground">
              {showEvidence ? "Hide" : "Show"} evidence
            </button>
          </div>
          {showEvidence && <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-muted p-2 font-mono text-[11px] leading-relaxed">{JSON.stringify(result.evidence, null, 2)}</pre>}
        </div>
      )}
    </section>
  );
}
