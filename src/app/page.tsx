import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, Check, FlaskConical, GitBranch, ListChecks, Lock, ScrollText, Workflow } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { dbReady } from "@/server/db";
import { getOverview } from "@/server/services/overview";
import { paymentStats } from "@/server/services/payments";
import { resolveRange } from "@/server/services/time";
import { benchmarkState } from "@/engine/benchmark/runner";
import { interactionStudy } from "@/engine/benchmark/interactions";
import { INTENT_CASES } from "@/engine/benchmark/intent-cases";
import { CHALLENGE_IDS } from "@/engine/benchmark/challenges";
import { CAPABILITIES } from "@/engine/registry";
import { AxiomWordmark } from "@/components/brand";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: { absolute: "AXIOM OS · Intent-native commerce operations" },
  description: "State an objective. AXIOM compiles it, plans the shortest valid workflow, checks permissions, executes against real data and verifies the result.",
};

const PIPELINE = [
  { icon: <ListChecks className="size-4" />, title: "Compile", body: "Language becomes a typed goal, validated by a schema. Ambiguity becomes a clarification question, not a guess." },
  { icon: <GitBranch className="size-4" />, title: "Plan", body: "Uniform-cost search over registered capabilities finds the shortest valid workflow and shows what it pruned." },
  { icon: <Lock className="size-4" />, title: "Authorize", body: "Permissions come from the server session and are checked at plan time, approval time and before every write." },
  { icon: <Workflow className="size-4" />, title: "Execute", body: "Steps run against the real database with transactions, idempotency keys and a sandbox payment gateway." },
  { icon: <BadgeCheck className="size-4" />, title: "Verify", body: "Each step is checked against independent database queries and recorded in an audit trail and Intent Passport." },
];

export default async function Landing() {
  await dbReady();
  const [user, bench, overview, stats] = await Promise.all([getCurrentUser(), benchmarkState(), getOverview(), paymentStats(resolveRange("24h"))]);
  const study = interactionStudy({ eligible: stats.eligible, ineligible: stats.failed - stats.eligible, shortages: overview.kpis.shortages });
  const resolve = study.find((t) => t.id === "resolve")!;
  const latest = bench.latest;
  const holdout2 = latest?.intents.find((s) => s.set === "holdout2");
  const challengesPassed = latest?.challenges.filter((c) => c.passed).length;
  const cta = user ? { href: "/automation", label: "Open your workspace" } : { href: "/login", label: "Launch the demo" };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <AxiomWordmark />
        <nav aria-label="Primary" className="flex items-center gap-4 text-sm">
          <a href="#how" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            How it works
          </a>
          <a href="#evidence" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            Evidence
          </a>
          <Link href={cta.href} className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-primary-foreground">
            {user ? "Workspace" : "Sign in"}
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" /> SNH-WD-05 · WebIntentOS
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
            Stop navigating.
            <br />
            <span className="text-primary">Start accomplishing.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            AXIOM is an intent-native operations app for a commerce business. You state an objective; it builds the
            workflow, checks what you&apos;re allowed to do, previews every change, executes it and proves the result.
            The language layer only proposes. Deterministic code decides.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href={cta.href} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
              {cta.label} <ArrowRight className="size-4" />
            </Link>
            <a href="#evidence" className="inline-flex h-10 items-center rounded-lg border px-4 text-sm hover:bg-muted">
              See the evidence
            </a>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Three demo roles, no sign-up. All data is synthetic and payments use a labelled sandbox gateway.</p>
        </section>

        <section aria-labelledby="compare" className="border-y bg-card/40">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <h2 id="compare" className="text-2xl font-semibold tracking-tight">
                One objective instead of a page-by-page procedure
              </h2>
              <p className="mt-3 text-sm text-muted-foreground">
                Today&apos;s scenario, from live sandbox data: {stats.failed} payments failed in the last 24 hours, {stats.eligible} of them are safe to retry.
                Counted from explicit click paths, not timed with users.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">{resolve.note}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border bg-background p-4">
                <p className="text-xs font-medium text-muted-foreground">Conventional admin</p>
                <p className="mt-1 text-3xl font-semibold tabular">{resolve.manual}</p>
                <p className="text-xs text-muted-foreground">deliberate actions</p>
                <ol className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {resolve.manualPath.slice(0, 6).map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                  <li>… {resolve.manual - 6} more</li>
                </ol>
              </div>
              <div className="rounded-xl border border-primary/40 bg-background p-4">
                <p className="text-xs font-medium text-primary">AXIOM</p>
                <p className="mt-1 text-3xl font-semibold tabular">{resolve.intent}</p>
                <p className="text-xs text-muted-foreground">actions, {resolve.backendSteps} verified backend steps</p>
                <ol className="mt-3 space-y-1 text-xs">
                  {resolve.intentPath.map((s) => (
                    <li key={s} className="flex items-center gap-1.5">
                      <Check className="size-3 text-success" /> {s}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 rounded-md bg-muted px-2 py-1.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                  &ldquo;Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest&rdquo;
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-h" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="how-h" className="text-2xl font-semibold tracking-tight">
            How an objective becomes a verified result
          </h2>
          <ol className="mt-8 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-5">
            {PIPELINE.map((p, i) => (
              <li key={p.title} className="bg-card p-4">
                <div className="flex items-center gap-2 text-primary">
                  {p.icon}
                  <span className="font-mono text-[11px] text-muted-foreground">0{i + 1}</span>
                </div>
                <h3 className="mt-3 text-sm font-semibold">{p.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{p.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
            {[
              ["Not a chatbot", "Intent enters through a command bar. The result is a changed workspace and real state, not a text reply."],
              ["Never blind-retries money", "An ambiguous gateway timeout is reconciled first, so a payment is never charged twice."],
              ["Stale previews expire", "If a previewed record changes before approval, nothing is charged and a fresh plan is required."],
            ].map(([t, d]) => (
              <div key={t} className="rounded-xl border p-4">
                <p className="font-medium">{t}</p>
                <p className="mt-1 text-xs text-muted-foreground">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="evidence" aria-labelledby="evidence-h" className="border-t bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="evidence-h" className="text-2xl font-semibold tracking-tight">
                Measured, not claimed
              </h2>
              <p className="text-xs text-muted-foreground">
                {latest ? `Latest benchmark run ${formatDateTime(latest.finishedAt)} · ${latest.environment}` : "No benchmark has been run on this deployment yet."}
              </p>
            </div>
            <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-xl border bg-background lg:grid-cols-4">
              {[
                {
                  label: "Unseen phrasings understood",
                  value: holdout2 ? `${holdout2.passed}/${holdout2.total}` : "—",
                  hint: "Holdout v2, never used for tuning; every miss is listed in the lab",
                },
                { label: "Red-team challenges", value: latest ? `${challengesPassed}/${latest.challenges.length}` : `${CHALLENGE_IDS.length} suites`, hint: "Injection, stale approvals, duplicates, lost responses" },
                { label: "Permission checks", value: latest ? `${latest.permissions.passed}/${latest.permissions.checks}` : "—", hint: "Every role × capability × phase" },
                { label: "Compile + plan, p95", value: latest ? `${(latest.latency.compileP95 + latest.latency.planP95).toFixed(1)} ms` : "—", hint: `${INTENT_CASES.length} benchmark phrasings · ${CAPABILITIES.length} capabilities` },
              ].map((m, i) => (
                <div key={m.label} className={`p-4 ${i % 2 === 1 ? "border-l" : ""} ${i >= 2 ? "border-t lg:border-t-0" : ""} ${i >= 1 ? "lg:border-l" : ""}`}>
                  <dt className="text-xs text-muted-foreground">{m.label}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular">{m.value}</dd>
                  <dd className="mt-1 text-[11px] text-muted-foreground">{m.hint}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <FlaskConical className="size-3.5" /> Every number above comes from the benchmark runner. Sign in and run it yourself in the Evaluation Lab; database
              challenges use a throwaway sandbox.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
          <ScrollText className="mx-auto size-6 text-primary" />
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">Try the flagship objective in under a minute</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            Sign in as the Operations Analyst, run the payment recovery objective, then switch to the Finance Manager to approve the handoff. The plan changes with the role.
          </p>
          <Link href={cta.href} className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            {cta.label} <ArrowRight className="size-4" />
          </Link>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <span>AXIOM OS · solo build for SNH&apos;26, Web Development track</span>
          <span>Synthetic data · sandbox gateway · no real payments</span>
        </div>
      </footer>
    </div>
  );
}
