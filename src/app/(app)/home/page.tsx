import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, Boxes, CreditCard, FlaskConical, GitBranch, Hand, ListChecks, ListTodo, Lock, Play, ScrollText, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { EXAMPLES, getHome } from "@/server/services/home";
import { PageHeader } from "@/components/app/page-header";
import { PassportStatusPill, RunStatus } from "@/components/app/run-status";
import { CountUp } from "@/components/app/count-up";
import { pillOutline } from "@/components/app/pills";
import { FAILURE_LABEL, formatCompactINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HomeLauncher } from "./home-launcher";
import { PipelineDisclosure } from "./pipeline-disclosure";
import { MEASURED } from "@/engine/benchmark/measured";

export const metadata: Metadata = { title: "Home" };

/** The problem statement's capabilities, in its own words, in the order AXIOM performs them. */
const PIPELINE = [
  { icon: Sparkles, t: "Understand the intent", d: "Language → a typed goal, or a question if unsure" },
  { icon: GitBranch, t: "Build the shortest workflow", d: "From registered actions, alternatives shown" },
  { icon: Lock, t: "Validate permissions", d: "Your role, checked again before every write" },
  { icon: Play, t: "Execute permitted actions", d: "Real application state, sandbox payments" },
  { icon: BadgeCheck, t: "Verify the result", d: "Re-checked against the database" },
  { icon: ScrollText, t: "Record an audit trail", d: "Every step, decision and failure" },
];

const FLAGSHIP = EXAMPLES[0].text;
const plan = (q: string) => `/workspace?${new URLSearchParams({ q, from: "/home", go: "1" })}`;

export default async function HomePage() {
  const user = await requireUser();
  const h = await getHome(user);
  const first = user.name.split(" ")[0];
  const resolve = h.study.find((s) => s.id === "resolve")!;

  return (
    <div className="w-full space-y-3">
      <PageHeader title={`Hi ${first}`} description={`Say the goal, not the clicks. Plans follow what ${/^[AEIOU]/i.test(user.title) ? "an" : "a"} ${user.title} may do.`} />

      <section
        data-req="① Intent interpretation"
        className="grid min-w-0 animate-in gap-5 rounded-[24px] bg-hero p-5 text-hero-foreground fade-in slide-in-from-bottom-2 fill-mode-both duration-500 sm:p-6 lg:grid-cols-[minmax(0,1fr)_300px]"
      >
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-hero-muted">Intent-native · not a chatbot · it changes the app for you</p>
          <h2 className="mb-4 mt-2 text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[30px]">What do you want to accomplish?</h2>
          <HomeLauncher examples={EXAMPLES} />
          <p className="mt-3 text-[11.5px] text-hero-muted">Nothing runs until you press Run. Unsupported requests are refused, never guessed.</p>
        </div>
        <PipelineDisclosure>
          <ol className="space-y-1.5 px-4 pb-4" aria-label="What AXIOM does with your objective">
          {PIPELINE.map((s, i) => (
            <li key={s.t} className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-white/10">
                <s.icon className="size-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] font-medium">
                  <span className="mr-1 font-mono text-[10px] text-hero-muted">{i + 1}</span>
                  {s.t}
                </span>
                <span className="block text-[11px] text-hero-muted">{s.d}</span>
              </span>
            </li>
          ))}
          </ol>
        </PipelineDisclosure>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="flex min-w-0 flex-col rounded-[20px] bg-card p-5" aria-labelledby="shortest">
          <h2 id="shortest" className="text-[15px] font-semibold">
            The shortest path
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">Modelled path count, payment resolution: {resolve.task.toLowerCase()}. The conventional UI has no bulk retry, so this one is counted, not clicked.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-background p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Usual website</p>
              <p className="mt-1 text-[30px] font-semibold leading-none tabular">
                <CountUp value={resolve.manual} />
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">clicks across pages</p>
            </div>
            <div className="rounded-xl bg-hero p-3 text-hero-foreground">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-hero-muted">AXIOM</p>
              <p className="mt-1 text-[30px] font-semibold leading-none text-hero-accent tabular">{resolve.intent}</p>
              <p className="mt-1 text-[11px] text-hero-muted">actions · 1 sentence</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Measured in the real UI</p>
          <ul className="mt-1.5 space-y-1.5 text-[12px]">
            {MEASURED.tasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.task}</span>
                <span className="shrink-0 tabular">
                  {s.manual ? <span className="text-muted-foreground">{s.manual.actions}</span> : <span className="text-muted-foreground">no manual path</span>} → <span className="font-semibold">{s.axiom.actions}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex min-w-0 flex-col rounded-[20px] bg-card p-5" aria-labelledby="exceptions">
          <h2 id="exceptions" className="text-[15px] font-semibold">
            Today&apos;s exceptions
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">Found in live data. One sentence resolves each.</p>
          <ul className="mt-3 space-y-2">
            <li className="rounded-xl bg-background p-3">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-danger-soft text-destructive">
                  <CreditCard className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">
                    {h.exceptions.failed} payments failed in 24 h · {formatCompactINR(h.exceptions.failedAmount)}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    {h.exceptions.eligible} safe to retry{h.exceptions.topCause ? ` · top cause ${(FAILURE_LABEL[h.exceptions.topCause.code] ?? h.exceptions.topCause.code).toLowerCase()}` : ""}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link href={plan(FLAGSHIP)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground transition-colors hover:bg-primary/85">
                  Resolve with one sentence <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/payments?status=failed&range=24h" className={cn(pillOutline, "h-8 text-[12px]")}>
                  See the {h.exceptions.failed}
                </Link>
              </div>
            </li>
            <li className="rounded-xl bg-background p-3">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning">
                  <Boxes className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{h.exceptions.shortages} products can&apos;t cover paid orders</p>
                  <p className="text-[11.5px] text-muted-foreground">Restocks are drafted by the Operations Manager role</p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link href={plan("Find products that can't fulfil paid orders and prepare replenishment requests")} className={cn(pillOutline, "h-8 text-[12px]")}>
                  Plan restock <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/products?stock=short" className={cn(pillOutline, "h-8 text-[12px]")}>
                  See the {h.exceptions.shortages}
                </Link>
              </div>
            </li>
          </ul>
        </section>

        <section className="flex min-w-0 flex-col rounded-[20px] bg-card p-5" aria-labelledby="waiting">
          <h2 id="waiting" className="text-[15px] font-semibold">
            Waiting for a person
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">Sensitive steps stop here until someone with the right role decides.</p>
          <ul className="mt-3 space-y-2">
            <li>
              <Link href="/approvals" className="flex items-center gap-3 rounded-xl bg-background p-3 transition-colors hover:bg-surface-row">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink">
                  <Hand className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">
                    {h.waiting.approvals} approval{h.waiting.approvals === 1 ? "" : "s"} pending
                  </span>
                  <span className="block text-[11.5px] text-muted-foreground">{h.waiting.canDecide ? "Your role can decide these" : "A Finance or Operations Manager decides"}</span>
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
            <li>
              <Link href="/tasks" className="flex items-center gap-3 rounded-xl bg-background p-3 transition-colors hover:bg-surface-row">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                  <ListTodo className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">
                    {h.waiting.tasks} open task{h.waiting.tasks === 1 ? "" : "s"} for your role
                  </span>
                  <span className="block text-[11.5px] text-muted-foreground">Created when AXIOM escalates what it shouldn&apos;t do alone</span>
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          </ul>
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-[20px] bg-card p-5" aria-labelledby="recent" data-req="⑨ Action history">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="recent" className="text-[15px] font-semibold">
              Your recent objectives
            </h2>
            <Link href="/executions" className="text-[12px] font-medium text-brand-ink hover:underline">
              All executions
            </Link>
          </div>
          {h.recent.length ? (
            <ul className="mt-3 space-y-1.5">
              {h.recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/executions/${r.id}`} className="flex items-center gap-3 rounded-xl bg-background px-3 py-2.5 transition-colors hover:bg-surface-row">
                    <ListChecks className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-[13px]">{r.text}</span>
                    {r.verified != null && r.steps != null && (
                      <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
                        {r.verified}/{r.steps} verified
                      </span>
                    )}
                    <RunStatus status={r.status} />
                    {r.objective && !(r.objective === "achieved" && r.status === "succeeded") && <PassportStatusPill status={r.objective} />}
                    <span className="hidden w-16 shrink-0 text-right text-[11px] text-muted-foreground sm:inline">{formatRelative(r.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl bg-background px-4 py-6 text-center text-[13px] text-muted-foreground">Nothing yet. Pick one of the examples above to see AXIOM build and run a workflow.</p>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] bg-card p-5" aria-labelledby="proof">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="proof" className="text-[15px] font-semibold">
              Measured, not claimed
            </h2>
            <Link href="/evaluation" className="text-[12px] font-medium text-brand-ink hover:underline">
              Evaluation Lab
            </Link>
          </div>
          {h.proof ? (
            <dl className="mt-3 grid grid-cols-3 gap-2">
              {[
                { l: "Unseen phrasings", v: h.proof.holdout ? `${h.proof.holdout.passed}/${h.proof.holdout.total}` : "—" },
                { l: "Red-team challenges", v: `${h.proof.challenges.passed}/${h.proof.challenges.total}` },
                { l: "Permission checks", v: `${h.proof.permissions.passed}/${h.proof.permissions.checks}` },
              ].map((m) => (
                <div key={m.l} className="rounded-xl bg-background p-3">
                  <dt className="text-[10.5px] text-muted-foreground">{m.l}</dt>
                  <dd className="mt-1 text-[18px] font-semibold tabular">{m.v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="mt-3 rounded-xl bg-background p-4 text-[12.5px] text-muted-foreground">
              <p>No benchmark has run on this deployment yet. Run it to measure intent understanding, permission checks and recovery on a throwaway sandbox.</p>
              <Link href="/evaluation" className={cn(pillOutline, "mt-3 h-8 text-[12px]")}>
                <FlaskConical className="size-3.5" /> Run the benchmark
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
