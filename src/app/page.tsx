import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, Check, FlaskConical, GitBranch, ListChecks, Lock, RotateCcw, ScrollText, ShieldCheck, Workflow } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MEASURED } from "@/engine/benchmark/measured";
import { getCurrentUser } from "@/server/auth/current-user";
import { dbReady } from "@/server/db";
import { getOverview } from "@/server/services/overview";
import { paymentStats } from "@/server/services/payments";
import { resolveRange } from "@/server/services/time";
import { benchmarkState } from "@/engine/benchmark/runner";
import { interactionStudy } from "@/engine/benchmark/interactions";
import { INTENT_CASES } from "@/engine/benchmark/intent-cases";
import { CHALLENGE_IDS } from "@/engine/benchmark/challenges";
import { CAPABILITIES, getCapability } from "@/engine/registry";
import { AxiomWordmark } from "@/components/brand";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: "AXIOM OS · Intent-native commerce operations" },
  description: "State an objective. AXIOM compiles it, plans the shortest valid workflow, checks permissions, executes against real data and verifies the result.",
};

const PIPELINE = [
  { icon: ListChecks, title: "Compile", body: "Language becomes a typed goal, validated by a schema. Ambiguity becomes a question, not a guess." },
  { icon: GitBranch, title: "Plan", body: "Uniform-cost search over registered capabilities finds the shortest valid workflow and shows what it pruned." },
  { icon: Lock, title: "Authorize", body: "Permissions come from the server session and are checked at plan time, approval time and before every write." },
  { icon: Workflow, title: "Execute", body: "Steps run against the real database with transactions, idempotency keys and a sandbox payment gateway." },
  { icon: BadgeCheck, title: "Verify", body: "Each step's postcondition is checked against independent queries before the next one starts." },
  { icon: RotateCcw, title: "Recover", body: "A failed or ambiguous step is reconciled, retried safely or escalated to a person, never silently skipped." },
  { icon: ScrollText, title: "Audit", body: "Every step writes before/after state to the activity log, and the run ends in a signed Intent Passport." },
];

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
const steps = (ids: string[]) =>
  ids.map((id) => {
    const c = getCapability(id);
    return { id, title: c.title, gate: c.approval, writes: c.kind === "write" };
  });
/** Four objectives and the workflows the planner builds for them (titles and gates come from the capability registry). */
const EXAMPLES = [
  { id: "payments", label: "Payments", text: FLAGSHIP, steps: steps(["payments.find_failed", "payments.diagnose", "payments.check_eligibility", "approvals.request_retry", "payments.retry", "payments.reconcile"]) },
  { id: "compare", label: "Compare", text: "Compare our top 3 best-selling headphones by revenue and rating", steps: steps(["products.resolve", "products.compare"]) },
  { id: "report", label: "Report", text: "Prepare last month's sales report and export it", steps: steps(["reports.aggregate", "reports.export"]) },
  { id: "navigate", label: "Navigate", text: "Show delivered orders from Pune", steps: steps(["app.navigate"]) },
];

const pill = "inline-flex h-10 items-center gap-2 rounded-lg px-5 text-[14px] font-medium transition-colors duration-150";

export default async function Landing() {
  await dbReady();
  const [user, bench, overview, stats] = await Promise.all([getCurrentUser(), benchmarkState(), getOverview(), paymentStats(resolveRange("24h"))]);
  const study = interactionStudy({ eligible: stats.eligible, ineligible: stats.failed - stats.eligible, shortages: overview.kpis.shortages });
  const resolve = study.find((t) => t.id === "resolve")!;
  const latest = bench.latest;
  const holdout2 = latest?.intents.find((s) => s.set === "holdout2");
  const challengesPassed = latest?.challenges.filter((c) => c.passed).length;
  const cta = user ? { href: "/home", label: "Open your workspace" } : { href: "/login", label: "Launch the demo" };

  return (
    <div className="min-h-screen bg-backdrop p-2 text-foreground sm:p-3">
      <div className="overflow-hidden rounded-[28px] bg-background shadow-[0_12px_40px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.04]">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8">
          <AxiomWordmark />
          <nav aria-label="Primary" className="flex items-center gap-2 text-[13px]">
            <a href="#how" className="hidden rounded-full px-3 py-2 text-muted-foreground hover:text-foreground sm:inline">
              How it works
            </a>
            <a href="#evidence" className="hidden rounded-full px-3 py-2 text-muted-foreground hover:text-foreground sm:inline">
              Evidence
            </a>
            <Link href={cta.href} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/85">
              {user ? "Workspace" : "Sign in"}
            </Link>
          </nav>
        </header>

        <main>
          <section className="grid items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:pt-12">
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-brand" /> SNH-WD-05 · WebIntentOS
              </p>
              <h1 className="text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[64px]">
                Stop navigating.
                <br />
                <span className="text-muted-foreground">Start accomplishing.</span>
              </h1>
              <p className="mt-5 text-[17px] font-medium">Intent-native web navigation, shown on a working commerce app.</p>
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
                AXIOM is an intent-native operations console for a commerce business. State an objective and it builds the workflow, checks what you&apos;re allowed to do, previews every change, executes it and proves the result.{" "}
                <span className="text-foreground">The language layer only proposes. Deterministic code decides.</span>
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href={cta.href} className={cn(pill, "bg-primary text-primary-foreground hover:bg-primary/85")}>
                  {cta.label} <ArrowRight className="size-4" />
                </Link>
                <a href="#evidence" className={cn(pill, "border hover:bg-muted")}>
                  See the evidence
                </a>
              </div>
              <p className="mt-4 text-[12px] text-muted-foreground">Three demo roles, no sign-up. Synthetic data; payments use a labelled sandbox gateway.</p>
            </div>

            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700" aria-label="Live example: one objective becomes a verified workflow">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span className="size-1.5 animate-pulse rounded-full bg-success" /> Live from the sandbox, right now
              </p>
              <Tabs defaultValue="payments" className="gap-2 rounded-[24px] bg-card p-2.5 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.35)] ring-1 ring-black/[0.04]">
                <TabsList aria-label="Example objectives" className="self-start">
                  {EXAMPLES.map((e) => (
                    <TabsTrigger key={e.id} value={e.id}>
                      {e.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {EXAMPLES.map((e) => (
                  <TabsContent key={e.id} value={e.id} className="space-y-2.5">
                    <div className="rounded-[18px] bg-hero p-5 text-hero-foreground">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-hero-muted">You type one sentence</p>
                      <p className="mt-2 rounded-xl bg-white px-3.5 py-3 text-[13.5px] text-[#171717]">&ldquo;{e.text}&rdquo;</p>
                      {e.id === "payments" && <dl className="mt-4 grid grid-cols-3 gap-3">
                        {[
                          { l: "Failed · 24h", v: formatNumber(stats.failed) },
                          { l: "Safe to retry", v: formatNumber(stats.eligible) },
                          { l: "To a person", v: formatNumber(stats.failed - stats.eligible), accent: true },
                        ].map((m) => (
                          <div key={m.l}>
                            <dt className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-hero-muted">{m.l}</dt>
                            <dd className={cn("mt-1 text-[20px] font-medium leading-none tabular", m.accent && "text-hero-accent")}>{m.v}</dd>
                          </div>
                        ))}
                      </dl>}
                    </div>
                    <div className="rounded-[18px] bg-background p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">AXIOM builds the shortest valid workflow</p>
                      <ol className="mt-2.5 space-y-1.5">
                        {e.steps.map((w, i) => (
                          <li key={w.id} className="flex items-center gap-2.5 text-[12.5px]">
                            <span className="grid size-5 shrink-0 place-items-center rounded-md bg-hero font-mono text-[10px] text-hero-foreground">{i + 1}</span>
                            <span className="min-w-0 flex-1 truncate">{w.title}</span>
                            <code className="hidden shrink-0 font-mono text-[10px] text-muted-foreground sm:inline">{w.id}</code>
                            <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium", w.gate ? "bg-brand-soft text-brand-ink" : w.writes ? "bg-warning-soft text-warning" : "bg-success-soft text-success")}>
                              {w.gate ? "needs approval" : w.writes ? "writes · verified" : "verified"}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    </TabsContent>
                ))}
              </Tabs>
            </div>
          </section>

          <section aria-labelledby="compare" className="px-5 pb-16 sm:px-8">
            <div className="grid gap-4 rounded-[24px] bg-card p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div>
                <h2 id="compare" className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
                  One objective instead of a page-by-page procedure
                </h2>
                <p className="mt-3 text-[14px] text-muted-foreground">
                  Today&apos;s scenario, from live sandbox data: {stats.failed} payments failed in the last 24 hours and {stats.eligible} are safe to retry. Modelled path count: the conventional UI has no bulk retry, so this path is counted, not clicked. Simpler tasks are measured by driving the real UI; see the Evaluation Lab.
                </p>
                <p className="mt-3 text-[12px] text-muted-foreground">{resolve.note}</p>
                <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Measured by driving the real UI</p>
                <ul className="mt-2 space-y-1.5 text-[12.5px]">
                  {MEASURED.tasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">{t.task}</span>
                      <span className="shrink-0 tabular">
                        {t.manual ? t.manual.actions : "no manual path"} → <span className="font-semibold">{t.axiom.actions}</span> actions
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-[20px] bg-background p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Conventional admin · modelled</p>
                  <p className="mt-2 text-[44px] font-semibold leading-none tracking-tight tabular">{resolve.manual}</p>
                  <p className="mt-1 text-[12px] text-muted-foreground">deliberate actions</p>
                  <ol className="mt-4 space-y-1.5 text-[12px] text-muted-foreground">
                    {resolve.manualPath.slice(0, 5).map((s, i) => (
                      <li key={i} className="truncate">
                        {s}
                      </li>
                    ))}
                    <li>… {resolve.manual - 5} more</li>
                  </ol>
                </div>
                <div className="rounded-[20px] bg-hero p-5 text-hero-foreground">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-hero-muted">AXIOM</p>
                  <p className="mt-2 text-[44px] font-semibold leading-none tracking-tight tabular text-hero-accent">{resolve.intent}</p>
                  <p className="mt-1 text-[12px] text-hero-muted">actions · {resolve.backendSteps} verified backend steps</p>
                  <ol className="mt-4 space-y-1.5 text-[12px]">
                    {resolve.intentPath.map((s) => (
                      <li key={s} className="flex items-center gap-2">
                        <Check className="size-3.5 text-hero-accent" /> {s}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-4 rounded-xl bg-hero-panel px-3 py-2 text-[11.5px] leading-relaxed text-hero-muted">
                    &ldquo;Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest&rdquo;
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section id="how" aria-labelledby="how-h" className="px-5 pb-16 sm:px-8">
            <h2 id="how-h" className="text-[26px] font-semibold tracking-[-0.02em]">
              How an objective becomes a verified result
            </h2>
            <ol className="mt-6 grid gap-2 rounded-[24px] bg-card p-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {PIPELINE.map((p, i) => (
                <li key={p.title} className="rounded-[18px] bg-background p-4">
                  <div className="flex items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-lg bg-hero text-hero-foreground">
                      <p.icon className="size-4" />
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">0{i + 1}</span>
                  </div>
                  <h3 className="mt-3 text-[14px] font-semibold">{p.title}</h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{p.body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                ["Not a chatbot", "Intent enters through a command bar. The result is a changed workspace and real state, not a text reply."],
                ["Never blind-retries money", "An ambiguous gateway timeout is reconciled first, so a payment is never charged twice."],
                ["Asks instead of guessing", "Unclear requests get a clarifying question; anything outside its capabilities gets a clear \u201cnot supported\u201d."],
              ].map(([t, d]) => (
                <div key={t} className="rounded-[20px] border p-5">
                  <p className="flex items-center gap-2 text-[14px] font-semibold">
                    <ShieldCheck className="size-4 text-brand-ink" /> {t}
                  </p>
                  <p className="mt-1.5 text-[12.5px] text-muted-foreground">{d}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="evidence" aria-labelledby="evidence-h" className="px-5 pb-16 sm:px-8">
            <div className="rounded-[24px] bg-hero p-6 text-hero-foreground sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="evidence-h" className="text-[26px] font-semibold tracking-[-0.02em]">
                  Measured, not claimed
                </h2>
                <p className="text-[12px] text-hero-muted">{latest ? `Latest benchmark run ${formatDateTime(latest.finishedAt)} · ${latest.environment}` : "No benchmark has been run on this deployment yet."}</p>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-4">
                {[
                  { label: "Unseen phrasings understood", value: holdout2 ? `${holdout2.passed}/${holdout2.total}` : "Not run yet", hint: holdout2 ? `${formatPercent(holdout2.passed / holdout2.total, 0)} · holdout never used for tuning` : "Holdout v2, never used for tuning" },
                  { label: "Red-team challenges", value: latest ? `${challengesPassed}/${latest.challenges.length}` : `${CHALLENGE_IDS.length} suites`, hint: "Injection, stale approvals, duplicates, lost responses" },
                  { label: "Permission checks", value: latest ? `${latest.permissions.passed}/${latest.permissions.checks}` : "Not run yet", hint: "Every role × capability × phase" },
                  { label: "Compile + plan, p95", value: latest ? `${(latest.latency.compileP95 + latest.latency.planP95).toFixed(1)} ms` : "Not run yet", hint: `${INTENT_CASES.length} phrasings · ${CAPABILITIES.length} capabilities` },
                ].map((m) => (
                  <div key={m.label} className="rounded-[18px] bg-hero-panel p-4">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-hero-muted">{m.label}</dt>
                    <dd className="mt-2 text-[28px] font-medium leading-none tabular">{m.value}</dd>
                    <dd className="mt-2 text-[11.5px] text-hero-muted">{m.hint}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 flex items-center gap-2 text-[12px] text-hero-muted">
                <FlaskConical className="size-3.5" /> Every number above comes from the benchmark runner. Sign in and run it yourself in the Evaluation Lab; database challenges use a throwaway sandbox.
              </p>
            </div>
          </section>

          <section className="px-5 pb-20 text-center sm:px-8">
            <h2 className="text-[30px] font-semibold tracking-[-0.02em]">Try the flagship objective in under a minute</h2>
            <p className="mx-auto mt-3 max-w-xl text-[14px] text-muted-foreground">
              Sign in as the Operations Analyst, run the payment recovery objective, then switch to the Finance Manager to approve the handoff. The plan changes with the role.
            </p>
            <Link href={cta.href} className={cn(pill, "mt-7 bg-primary text-primary-foreground hover:bg-primary/85")}>
              {cta.label} <ArrowRight className="size-4" />
            </Link>
          </section>
        </main>

        <footer className="border-t">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-6 text-[12px] text-muted-foreground sm:px-8">
            <span>AXIOM OS · solo build for SNH&apos;26, Web Development track</span>
            <span>Synthetic data · sandbox gateway · no real payments</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
