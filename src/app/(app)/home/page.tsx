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
import { TourHint } from "@/components/tour/tour-hint";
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

/** Greeting by the hour in India (the demo store's timezone), not the server's. */
function greeting(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const plan = (q: string) => `/workspace?${new URLSearchParams({ q, from: "/home", go: "1" })}`;

export default async function HomePage() {
  const user = await requireUser();
  const h = await getHome(user);
  const first = user.name.split(" ")[0];
  const resolve = h.study.find((s) => s.id === "resolve")!;
  // The headline is a task measured in the real UI; modelled counts are listed below it and labelled as such.
  const measured = MEASURED.tasks.find((t) => t.id === "orders");

  return (
    <div className="w-full space-y-3">
      <PageHeader title={`${greeting()}, ${first}`} description={`Commerce workspace · ${user.title}`} />
      <TourHint />

      <section
        data-req="① Intent interpretation"
        className="hero-glow min-w-0 animate-in rounded-[24px] bg-hero p-5 ring-1 ring-white/5 dark:neon-soft text-hero-foreground fade-in slide-in-from-bottom-2 fill-mode-both duration-500 sm:p-6"
      >
        <h2 className="mb-4 text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[30px]">What do you want to accomplish?</h2>
        <HomeLauncher examples={EXAMPLES} />
        {/* What happens next, as one compact strip: the descriptions are tooltips, so the card stays short. */}
        <ol className="mt-5 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-4 sm:grid-cols-3 xl:grid-cols-6" aria-label="What AXIOM does with your objective">
          {PIPELINE.map((s, i) => (
            <li key={s.t} title={s.d} className="flex min-w-0 items-center gap-2 rounded-xl bg-hero-panel px-2.5 py-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-white/10">
                <s.icon className="size-3.5" aria-hidden />
              </span>
              <span className="min-w-0 text-[11.5px] font-medium leading-tight">
                <span className="mr-1 font-mono text-[10px] text-hero-muted">{i + 1}</span>
                {s.t}
                <span className="sr-only">: {s.d}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[11.5px] text-hero-muted">You review the workflow before anything runs.</p>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="flex min-w-0 flex-col rounded-[20px] bg-card p-5" aria-labelledby="shortest">
          <h2 id="shortest" className="text-[15px] font-semibold">
            Navigation efficiency
          </h2>
          {measured?.manual ? (
            <>
              <p className="mt-0.5 text-[12px] text-muted-foreground" title="Measured with Playwright in the real UI">
                Measured · {measured.task}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-background p-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Traditional workflow</p>
                  <p className="mt-1 text-[30px] font-semibold leading-none tabular">
                    <CountUp value={measured.manual.actions} />
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">clicks and inputs</p>
                </div>
                <div className="rounded-xl bg-hero p-3 text-hero-foreground">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-hero-muted">AXIOM</p>
                  <p className="mt-1 text-[30px] font-semibold leading-none text-hero-accent tabular">{measured.axiom.actions}</p>
                  <p className="mt-1 text-[11px] text-hero-muted">actions</p>
                </div>
              </div>
            </>
          ) : null}
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Other tasks</p>
          <ul className="mt-1.5 space-y-1.5 text-[12px]">
            {MEASURED.tasks
              .filter((s) => s.id !== measured?.id)
              .map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-muted-foreground" title={s.task}>
                    {s.task}
                  </span>
                  <span className="shrink-0 tabular">
                    {s.manual ? <span className="text-muted-foreground">{s.manual.actions}</span> : <span className="text-muted-foreground">no manual path</span>} → <span className="font-semibold">{s.axiom.actions}</span>
                  </span>
                </li>
              ))}
            <li className="flex items-center gap-2" title={`${resolve.task}. The conventional UI has no bulk retry, so this path is counted from its steps, not clicked: 3 to filter, 3 per retry, 2 per escalation.`}>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                Resolve all failed payments <span className="text-[10.5px]">(modelled)</span>
              </span>
              <span className="shrink-0 tabular">
                <span className="text-muted-foreground">{resolve.manual}</span> → <span className="font-semibold">{resolve.intent}</span>
              </span>
            </li>
          </ul>
        </section>

        <section className="flex min-w-0 flex-col rounded-[20px] bg-card p-5" aria-labelledby="exceptions">
          <h2 id="exceptions" className="text-[15px] font-semibold">
            Needs attention
          </h2>
          <ul className="mt-3 space-y-2">
            <li className="rounded-xl bg-background p-3">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-danger-soft text-destructive">
                  <CreditCard className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">
                    {h.exceptions.failed} failed payments · last 24 h
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    {formatCompactINR(h.exceptions.failedAmount)} at risk · {h.exceptions.eligible} eligible for retry{h.exceptions.topCause ? ` · top cause ${(FAILURE_LABEL[h.exceptions.topCause.code] ?? h.exceptions.topCause.code).toLowerCase()}` : ""}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link href={plan(FLAGSHIP)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground transition-colors hover:bg-primary/85">
                  Plan resolution <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/payments?status=failed&range=24h" className={cn(pillOutline, "h-8 text-[12px]")}>
                  View payments
                </Link>
              </div>
            </li>
            <li className="rounded-xl bg-background p-3">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning">
                  <Boxes className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{h.exceptions.shortages} stock shortages</p>
                  <p className="text-[11.5px] text-muted-foreground">Paid orders waiting for stock · restocks need an Operations Manager</p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link href={plan("Find products that can't fulfil paid orders and prepare replenishment requests")} className={cn(pillOutline, "h-8 text-[12px]")}>
                  Plan restock <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/products?stock=short" className={cn(pillOutline, "h-8 text-[12px]")}>
                  View products
                </Link>
              </div>
            </li>
          </ul>
        </section>

        <section className="flex min-w-0 flex-col rounded-[20px] bg-card p-5" aria-labelledby="waiting">
          <h2 id="waiting" className="text-[15px] font-semibold">
            Pending approvals
          </h2>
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
                  <span className="block text-[11.5px] text-muted-foreground">Escalations and reviews</span>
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
              Recent objectives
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
            <p className="mt-3 rounded-xl bg-background px-4 py-6 text-center text-[13px] text-muted-foreground">No objectives yet. Describe one above to start.</p>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] bg-card p-5" aria-labelledby="proof">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="proof" className="text-[15px] font-semibold">
              Engine performance
            </h2>
            <Link href="/evaluation" className="text-[12px] font-medium text-brand-ink hover:underline">
              Methodology
            </Link>
          </div>
          {h.proof ? (
            <div className="mt-3 grid grid-cols-3 grid-rows-[auto_auto_auto] gap-x-2">
              {/* Subgrid rows: when one label wraps, the numbers in all three tiles stay on the same line. */}
              {[
                {
                  l: "Intent accuracy",
                  v: h.proof.holdout ? `${Math.round((h.proof.holdout.passed / h.proof.holdout.total) * 100)}%` : "—",
                  d: h.proof.holdout ? `${h.proof.holdout.passed} of ${h.proof.holdout.total} unseen` : "not run",
                  href: "/evaluation?tab=results",
                },
                { l: "Challenge tests", v: `${h.proof.challenges.passed}/${h.proof.challenges.total}`, d: "recovery & security", href: "/evaluation?tab=challenges" },
                { l: "Permission checks", v: `${h.proof.permissions.passed}/${h.proof.permissions.checks}`, d: "role × action × phase", href: "/evaluation?tab=results" },
              ].map((m) => (
                <Link key={m.l} href={m.href} className="row-span-3 grid grid-rows-subgrid gap-0 rounded-xl bg-background p-3 transition-colors hover:bg-surface-row">
                  <p className="text-[10.5px] text-muted-foreground">{m.l}</p>
                  <p className="mt-1 self-end text-[18px] font-semibold tabular">{m.v}</p>
                  <p className="text-[10.5px] text-muted-foreground">{m.d}</p>
                </Link>
              ))}
            </div>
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
