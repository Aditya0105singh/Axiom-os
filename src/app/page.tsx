import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, Check, FlaskConical, GitBranch, ListChecks, Lock, RotateCcw, ScrollText, Workflow } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MEASURED } from "@/engine/benchmark/measured";
import { getCurrentUser } from "@/server/auth/current-user";
import { dbReady } from "@/server/db";
import { paymentStats } from "@/server/services/payments";
import { resolveRange } from "@/server/services/time";
import { benchmarkState } from "@/engine/benchmark/runner";
import { INTENT_CASES } from "@/engine/benchmark/intent-cases";
import { CHALLENGE_IDS } from "@/engine/benchmark/challenges";
import { CAPABILITIES, getCapability } from "@/engine/registry";
import { compile } from "@/engine/compiler";
import { goalFor, initialFacts } from "@/engine/goals";
import { plan } from "@/engine/planner";
import { navigationChanges, navigationTarget } from "@/engine/nav-target";
import type { AppContext } from "@/engine/intent";
import { AxiomWordmark } from "@/components/brand";
import { EntryCards, TryExampleButton } from "@/components/tour/entry-cards";
import { EXAMPLES as OFFICIAL } from "@/lib/tour/examples";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: "AXIOM OS · Stop navigating. Start accomplishing." },
  description: "Tell the website what you want to do. AXIOM finds the steps, checks your permissions, performs the task and verifies the result.",
};

const PIPELINE = [
  { icon: ListChecks, title: "Understand", body: "Your sentence becomes a typed goal. If it's unclear, AXIOM asks." },
  { icon: GitBranch, title: "Plan", body: "The cheapest valid sequence of registered actions, from where you are now." },
  { icon: Lock, title: "Authorize", body: "Your role is checked when planning, at approval and before every write." },
  { icon: Workflow, title: "Execute", body: "Real application state. Payments go to a labelled sandbox gateway." },
  { icon: BadgeCheck, title: "Verify", body: "Each step is checked against the database before the next one starts." },
  { icon: RotateCcw, title: "Recover", body: "Ambiguous failures are reconciled first, then retried or escalated." },
  { icon: ScrollText, title: "Record", body: "Every step is logged and the run ends in a signed Intent Passport." },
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

/** The problem statement's three examples, verbatim, with the context AXIOM resolves them from. */
const OFFICIAL_EXAMPLES = [
  { id: "compare" as const, from: "Products, three headphones ticked", does: "Resolves \u201cthese three\u201d from the selection and compares them on live sales, price, returns and rating." },
  { id: "payment" as const, from: "Payments, one failed payment ticked", does: "Resolves \u201cthis payment\u201d and shows its recorded failure reason and whether a retry is allowed." },
  { id: "report" as const, from: "Reports", does: "Builds the sales report for the previous calendar month (IST) and checks that categories add up to the total." },
];

const BEYOND = [
  { t: "Every number has evidence", d: "Headline figures open the exact records behind them, as recorded at execution and as they are now." },
  { t: "Signed Intent Passport", d: "Each objective ends in a receipt signed with Ed25519 that verifies offline." },
  { t: "Failures injected on purpose", d: "Lost responses and outages are reconciled with the gateway ledger, never charged twice." },
  { t: "Planner checked independently", d: "Plan costs match a brute-force reference solver for every modelled goal, role and starting view." },
  { t: "Preview before execution", d: "IntentLens simulates a plan against current records with no writes." },
  { t: "A private sandbox per visitor", d: "Resets and demos never touch anyone else\u2019s data." },
];

const DIFFERENCE: [string, string, string, string][] = [
  ["You start by", "Navigating menus", "Asking a question", "Stating an objective"],
  ["Steps decided by", "You", "Suggested in text", "A planner over registered actions"],
  ["Actions performed by", "You", "Usually you", "AXIOM, within your role"],
  ["Interface", "Fixed pages", "A conversation", "A workspace built for the task"],
  ["Result checked by", "You", "Often not checked", "Queries against the database"],
  ["Record", "Page history", "Chat history", "Audit log and signed receipt"],
];

const VISION = [
  { t: "Commerce", d: "Payments, orders, products, reports.", now: true },
  { t: "HR", d: "Leave approvals, workforce reports." },
  { t: "Manufacturing", d: "Shortages, procurement plans." },
  { t: "ERP", d: "Cross-department workflows." },
];

const pill = "inline-flex h-10 items-center gap-2 rounded-lg px-5 text-[14px] font-medium transition-colors duration-150";

/** The same objective, planned from three starting views by the real compiler and planner. */
function startingPoints() {
  const text = "Show delivered orders from Pune";
  const views: { label: string; route: string; filters: Record<string, string> }[] = [
    { label: "From Home", route: "/home", filters: {} },
    { label: "On Orders, status filtered", route: "/orders", filters: { status: "delivered" } },
    { label: "On Orders, both filters set", route: "/orders", filters: { status: "delivered", city: "Pune" } },
  ];
  return views.map((v) => {
    const ctx: AppContext = { route: v.route, selection: [], filters: v.filters };
    const r = compile(text, ctx, new Date());
    if (r.status !== "compiled") return { ...v, steps: [] as string[], cost: 0, change: "not understood" };
    const p = plan(goalFor(r.intent), { id: "landing", role: "analyst", name: "Visitor" }, initialFacts(r.intent, ctx));
    const c = navigationChanges(navigationTarget(r.intent.scope), ctx);
    const change = c.openedPage ? `Open Orders · set ${c.set.join(", ").toLowerCase()}` : c.set.length || c.cleared.length ? `Set ${c.set.join(", ").toLowerCase()} only` : "Nothing to change";
    return { ...v, steps: p.steps.map((s) => s.title), cost: p.cost, change };
  });
}

export default async function Landing() {
  await dbReady();
  const [user, bench, stats] = await Promise.all([getCurrentUser(), benchmarkState(), paymentStats(resolveRange("24h"))]);
  const latest = bench.latest;
  const holdout2 = latest?.intents.find((s) => s.set === "holdout2");
  const challengesPassed = latest?.challenges.filter((c) => c.passed).length;
  const cta = user ? { href: "/home", label: "Open your workspace" } : { href: "/login", label: "Experience AXIOM" };
  const pune = MEASURED.tasks.find((t) => t.id === "orders");
  const starts = startingPoints();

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
                <span className="size-1.5 rounded-full bg-brand" /> AXIOM OS · the intent-native web
              </p>
              <h1 className="text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[64px]">
                Stop navigating.
                <br />
                <span className="text-brand-ink dark:neon-text">Start accomplishing.</span>
              </h1>
              <p className="mt-5 max-w-xl text-[17px] leading-relaxed">
                Tell the website what you want to do. AXIOM finds the steps, checks your permissions, performs the task and verifies the result.
              </p>
              <EntryCards />
              <p className="mt-4 text-[12px] text-muted-foreground">Three demo roles, no sign-up. Synthetic commerce data; payments use a labelled sandbox gateway.</p>
            </div>

            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700" aria-label="Live example: one objective becomes a verified workflow">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span className="size-1.5 animate-pulse rounded-full bg-success" /> Live from the sandbox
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
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-hero-muted">You type</p>
                      <p className="mt-2 rounded-xl bg-white px-3.5 py-3 text-[13.5px] text-[#171717] dark:bg-[#171a15] dark:text-foreground dark:ring-1 dark:ring-brand/25">&ldquo;{e.text}&rdquo;</p>
                      {e.id === "payments" && (
                        <dl className="mt-4 grid grid-cols-3 gap-3">
                          {[
                            { l: "Failed · 24 h", v: formatNumber(stats.failed) },
                            { l: "Eligible for retry", v: formatNumber(stats.eligible) },
                            { l: "To a person", v: formatNumber(stats.failed - stats.eligible), accent: true },
                          ].map((m) => (
                            <div key={m.l}>
                              <dt className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-hero-muted">{m.l}</dt>
                              <dd className={cn("mt-1 text-[20px] font-medium leading-none tabular", m.accent && "text-hero-accent")}>{m.v}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                    <div className="rounded-[18px] bg-background p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">AXIOM builds the workflow</p>
                      <ol className="mt-2.5 space-y-1.5">
                        {e.steps.map((w, i) => (
                          <li key={w.id} className="flex items-center gap-2.5 text-[12.5px]">
                            <span className="grid size-5 shrink-0 place-items-center rounded-md bg-hero font-mono text-[10px] text-hero-foreground">{i + 1}</span>
                            <span className="min-w-0 flex-1 truncate" title={w.id}>
                              {w.title}
                            </span>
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

          {pune?.manual && (
            <section aria-labelledby="same-goal" className="px-5 pb-16 sm:px-8">
              <div className="rounded-[24px] bg-card p-5 sm:p-8">
                <h2 id="same-goal" className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
                  Same goal. A different way to get there.
                </h2>
                <p className="mt-2 text-[14px] text-muted-foreground">
                  &ldquo;{pune.task}.&rdquo; Both paths were driven in the real interface and reached the same page with the same rows.
                </p>
                <div className="mt-6 grid gap-3 md:grid-cols-2">
                  <div className="rounded-[20px] bg-background p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Traditional website</p>
                    <p className="mt-2 text-[44px] font-semibold leading-none tracking-tight tabular">{pune.manual.actions}</p>
                    <p className="mt-1 text-[12px] text-muted-foreground">interactions</p>
                    <ol className="mt-4 space-y-1.5 text-[12.5px] text-muted-foreground">
                      {pune.manual.log.map((s, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="w-4 shrink-0 font-mono text-[11px]">{i + 1}</span>
                          {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="rounded-[20px] bg-hero p-5 text-hero-foreground">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-hero-muted">With AXIOM</p>
                    <p className="mt-2 text-[44px] font-semibold leading-none tracking-tight tabular text-hero-accent">{pune.axiom.actions}</p>
                    <p className="mt-1 text-[12px] text-hero-muted">
                      interactions · {formatPercent(1 - pune.axiom.actions / pune.manual.actions, 0)} fewer
                    </p>
                    <ol className="mt-4 space-y-1.5 text-[12.5px]">
                      {pune.axiom.log.map((s, i) => (
                        <li key={i} className="flex gap-2">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-hero-accent" /> {s}
                        </li>
                      ))}
                    </ol>
                    <p className="mt-4 rounded-xl bg-hero-panel px-3 py-2 text-[12px] text-hero-muted">Result: {pune.axiom.outcome}</p>
                  </div>
                </div>
                <p className="mt-3 text-[11.5px] text-muted-foreground">
                  Measured with Playwright on {formatDateTime(MEASURED.measuredAt)}. Each click, selection, key press or typed line counts as one interaction.
                </p>

                <h3 className="mt-10 text-[17px] font-semibold">Same objective, different starting points</h3>
                <p className="mt-1 text-[13px] text-muted-foreground">AXIOM plans from where you are. These three plans are computed live by the planner for &ldquo;Show delivered orders from Pune&rdquo;.</p>
                <ol className="mt-4 grid gap-3 md:grid-cols-3">
                  {starts.map((s) => (
                    <li key={s.label} className="rounded-[18px] bg-background p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{s.label}</p>
                      <p className="mt-2 text-[28px] font-semibold leading-none tabular">
                        {s.steps.length} <span className="text-[13px] font-normal text-muted-foreground">step{s.steps.length === 1 ? "" : "s"} · cost {s.cost}</span>
                      </p>
                      <p className="mt-2 text-[12.5px]">{s.steps[0] ?? "Already satisfied"}</p>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">{s.change}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}

          <section aria-labelledby="challenge" className="px-5 pb-16 sm:px-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">SNH-WD-05 · WebIntentOS: Intent-Based Web Navigation</p>
            <h2 id="challenge" className="mt-2 text-[26px] font-semibold tracking-[-0.02em]">
              The challenge, and how AXIOM answers it
            </h2>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              <div className="rounded-[20px] bg-card p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">The challenge</p>
                <p className="mt-2 text-[14px] leading-relaxed">
                  Websites make people translate a goal into menus, filters and forms. The challenge asks for a system that understands the intent behind a request, turns it into
                  permitted actions, builds the workflow, carries it out, handles failures and proves the result.
                </p>
              </div>
              <div className="rounded-[20px] bg-hero p-5 text-hero-foreground">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-hero-muted">AXIOM&apos;s answer</p>
                <p className="mt-2 text-[14px] leading-relaxed">
                  A compiler turns the sentence into a typed goal. A planner finds the shortest valid workflow from where the user is. Deterministic code then authorizes, executes,
                  verifies and records every step.
                </p>
              </div>
            </div>

            <h3 className="mt-10 text-[17px] font-semibold">The three official examples</h3>
            <p className="mt-1 text-[13px] text-muted-foreground">Each one depends on context. &ldquo;Try this objective&rdquo; sets that context up from your own sandbox, then opens the workspace.</p>
            <ul className="mt-4 grid gap-3 md:grid-cols-3">
              {OFFICIAL_EXAMPLES.map((e) => (
                <li key={e.id} className="flex flex-col rounded-[20px] bg-card p-5">
                  <p className="text-[16px] font-semibold leading-snug">&ldquo;{OFFICIAL[e.id]}&rdquo;</p>
                  <p className="mt-2 text-[11.5px] text-muted-foreground">Starting from: {e.from}</p>
                  <p className="mt-3 flex-1 text-[12.5px] text-muted-foreground">{e.does}</p>
                  <TryExampleButton id={e.id} />
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="different" className="px-5 pb-16 sm:px-8">
            <h2 id="different" className="text-[26px] font-semibold tracking-[-0.02em]">
              Why AXIOM is different
            </h2>
            <p className="mt-2 text-[13px] text-muted-foreground">Compared with a conventional page-driven website and a text-only assistant.</p>
            <div className="mt-6 overflow-x-auto rounded-[20px] bg-card">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead>
                  <tr className="border-b text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      <span className="sr-only">Aspect</span>
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Traditional website
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Text-only assistant
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold text-foreground">
                      AXIOM OS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {DIFFERENCE.map(([k, a, b, c]) => (
                    <tr key={k}>
                      <th scope="row" className="px-4 py-2.5 font-normal text-muted-foreground">
                        {k}
                      </th>
                      <td className="px-4 py-2.5">{a}</td>
                      <td className="px-4 py-2.5">{b}</td>
                      <td className="px-4 py-2.5 font-medium">{c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="how" aria-labelledby="how-h" className="px-5 pb-16 sm:px-8">
            <h2 id="how-h" className="text-[26px] font-semibold tracking-[-0.02em]">
              How it works
            </h2>
            <p className="mt-2 text-[13px] text-muted-foreground">The language layer only proposes. Deterministic code plans, authorizes, executes and verifies.</p>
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
          </section>

          <section id="evidence" aria-labelledby="evidence-h" className="px-5 pb-16 sm:px-8">
            <div className="rounded-[24px] bg-hero p-6 text-hero-foreground sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="evidence-h" className="text-[26px] font-semibold tracking-[-0.02em]">
                  Evidence
                </h2>
                <p className="text-[12px] text-hero-muted">{latest ? `Latest benchmark run ${formatDateTime(latest.finishedAt)} · ${latest.environment}` : "No benchmark has been run on this deployment yet."}</p>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-4">
                {[
                  { label: "Intent accuracy", value: holdout2 ? formatPercent(holdout2.passed / holdout2.total, 0) : "Not run yet", hint: holdout2 ? `${holdout2.passed} of ${holdout2.total} unseen phrasings · holdout never used for tuning` : "Holdout v2, never used for tuning", tab: "results" },
                  { label: "Challenge tests", value: latest ? `${challengesPassed}/${latest.challenges.length}` : `${CHALLENGE_IDS.length} suites`, hint: "Injection, stale approvals, duplicates, lost responses", tab: "challenges" },
                  { label: "Permission checks", value: latest ? `${latest.permissions.passed}/${latest.permissions.checks}` : "Not run yet", hint: "Every role × action × phase", tab: "results" },
                  { label: "Understand + plan, p95", value: latest ? `${(latest.latency.compileP95 + latest.latency.planP95).toFixed(1)} ms` : "Not run yet", hint: `${INTENT_CASES.length} phrasings · ${CAPABILITIES.length} actions`, tab: "method" },
                ].map((m) => (
                  <Link key={m.label} href={user ? `/evaluation?tab=${m.tab}` : "/login"} className="rounded-[18px] bg-hero-panel p-4 transition-colors hover:bg-white/10">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-hero-muted">{m.label}</p>
                    <p className="mt-2 text-[28px] font-medium leading-none tabular">{m.value}</p>
                    <p className="mt-2 text-[11.5px] text-hero-muted">{m.hint}</p>
                  </Link>
                ))}
              </div>
              <p className="mt-5 flex items-center gap-2 text-[12px] text-hero-muted">
                <FlaskConical className="size-3.5" /> Produced by the benchmark runner. Sign in and run it yourself in the Evaluation Lab.
              </p>
            </div>
          </section>

          <section aria-labelledby="vision" className="px-5 pb-16 sm:px-8">
            <h2 id="vision" className="text-[26px] font-semibold tracking-[-0.02em]">
              Beyond the challenge
            </h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BEYOND.map((b) => (
                <li key={b.t} className="rounded-[20px] bg-card p-5">
                  <p className="text-[14px] font-semibold">{b.t}</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{b.d}</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-10 text-[17px] font-semibold">Commerce is the demonstration, not the limit</h3>
            <p className="mt-1 max-w-2xl text-[13px] text-muted-foreground">The planner works over registered actions. A new domain means registering its actions, permissions and checks; the search itself doesn&apos;t change.</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {VISION.map((v) => (
                <li key={v.t} className={cn("rounded-[20px] p-5", v.now ? "bg-hero text-hero-foreground" : "border border-dashed")}>
                  <p className="text-[15px] font-semibold">{v.t}</p>
                  <p className={cn("mt-1 text-[12.5px]", v.now ? "text-hero-muted" : "text-muted-foreground")}>{v.d}</p>
                  <p className={cn("mt-3 text-[11px] font-semibold uppercase tracking-[0.08em]", v.now ? "text-hero-accent" : "text-muted-foreground")}>{v.now ? "Built · live demo" : "Possible extension"}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="px-5 pb-20 text-center sm:px-8">
            <h2 className="mx-auto max-w-3xl text-[30px] font-semibold leading-tight tracking-[-0.02em]">
              Users shouldn&apos;t have to learn how a website works.
              <br />
              <span className="text-muted-foreground">Websites should understand what users want.</span>
            </h2>
            <Link href={cta.href} className={cn(pill, "mt-8 bg-primary text-primary-foreground hover:bg-primary/85")}>
              {cta.label} <ArrowRight className="size-4" />
            </Link>
          </section>
        </main>

        <footer className="border-t">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-6 text-[12px] text-muted-foreground sm:px-8">
            <span>AXIOM OS · SNH&apos;26 · SNH-WD-05 WebIntentOS · solo build</span>
            <span>Synthetic data · sandbox gateway · no real payments</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
