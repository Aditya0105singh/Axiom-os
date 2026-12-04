import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Check, CircleDashed, Hand, Lock, ScrollText, X } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { buildPassport, getRunDetail } from "@/server/services/runs";
import { PassportStatusPill, RunStatus } from "@/components/app/run-status";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/app/page-header";
import { LifecyclePanel } from "@/components/app/lifecycle-panel";
import { PassportActions, RunGraph } from "./client";
import { CopyButton } from "@/components/app/copy-button";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Execution ${(await params).id}` };
}

const STEP_ICON: Record<string, React.ReactNode> = {
  succeeded: <Check className="size-3.5 text-success" />,
  failed: <X className="size-3.5 text-destructive" />,
  blocked: <Lock className="size-3.5 text-destructive" />,
  skipped: <CircleDashed className="size-3.5 text-muted-foreground" />,
  pending: <Hand className="size-3.5 text-info" />,
  running: <CircleDashed className="size-3.5 animate-spin text-primary" />,
};

export default async function ExecutionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("audit.read");
  const { id } = await params;
  if (!/^run_[a-f0-9]{16}$/.test(id)) notFound();
  const d = await getRunDetail(id);
  if (!d) notFound();
  const passport = buildPassport(d);
  const maxMs = Math.max(1, ...passport.workflow.map((w) => w.durationMs ?? 0));
  const plan = {
    steps: d.plan.steps as never,
    alternatives: ((d.plan.alternatives as { alternatives?: unknown[] })?.alternatives ?? []) as never,
    pruned: ((d.plan.alternatives as { pruned?: unknown[] })?.pruned ?? []) as never,
  };
  const graphRun = { steps: d.steps.map((s) => ({ capability: s.capability, status: s.status, output: (s.output as { data?: unknown } | null)?.data ?? null, verification: (s.output as { verification?: { passed: boolean } } | null)?.verification ?? null })) };

  return (
    <div className="w-full">
      <PageHeader
        title={d.intent.text}
        leading={
          <Link href="/executions" aria-label="Back to Executions" className="grid size-9 shrink-0 place-items-center rounded-full border hover:bg-muted">
              <ArrowLeft className="size-4" />
            </Link>
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <RunStatus status={d.run.status} />
            <PassportStatusPill status={passport.status} />
            <span className="font-mono text-[11.5px]">
              {d.run.id} <CopyButton value={d.run.id} label="run id" className="align-middle" /> · {d.user.name} ({d.user.title}) · started {formatDateTime(d.run.createdAt)} · {((d.run.updatedAt.getTime() - d.run.createdAt.getTime()) / 1000).toFixed(1)} s
            </span>
          </span>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {d.lifecycle && (d.lifecycle.runs.length > 1 || d.lifecycle.approval || d.lifecycle.numbers) && <LifecyclePanel life={d.lifecycle} currentRunId={d.run.id} />}
          <section id="passport" data-tour="passport" data-req="⑥ State verification · Intent Passport" className="scroll-mt-20 rounded-[20px] bg-card">
            <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <ScrollText className="size-4 text-primary" />
              <h2 className="flex-1 text-sm font-medium">Intent Passport</h2>
              <PassportStatusPill status={passport.status} />
            </header>
            <div className="grid gap-4 px-4 py-3 text-sm md:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Requirements</p>
                <ul className="space-y-1.5">
                  {passport.requirements.map((r) => (
                    <li key={r.label} className="flex gap-2">
                      {r.satisfied ? (
                        <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-success" />
                      ) : r.handedOff ? (
                        <Hand className="mt-0.5 size-3.5 shrink-0 text-warning" />
                      ) : (
                        <X className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                      )}
                      <span>
                        {r.label}
                        {r.by.length > 0 && <span className="block font-mono text-[11px] text-muted-foreground">{r.by.join(", ")}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Unresolved</p>
                {passport.unresolved.length ? (
                  <ul className="space-y-1 text-xs">
                    {passport.unresolved.map((u) => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">Nothing unresolved.</p>
                )}
                {passport.approvals.length > 0 && (
                  <>
                    <p className="mb-1 mt-3 text-xs font-medium text-muted-foreground">Approvals</p>
                    <ul className="space-y-1 text-xs">
                      {passport.approvals.map((a) => (
                        <li key={a.id}>
                          <span className="font-medium capitalize">{a.decision}</span>
                          {a.by ? ` by ${a.by}` : ""}
                          {a.note ? ` · “${a.note}”` : ""} <span className="font-mono text-[11px] text-muted-foreground">{a.id}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
            <div className="border-t px-4 py-3 text-sm">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">Intent Contract · checked against the database {formatDateTime(passport.checkedAt)}</p>
                {passport.contract.requiredApprovals.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    Requires approval: <code className="font-mono">{passport.contract.requiredApprovals.map((a) => a.permission).join(", ")}</code>
                  </p>
                )}
              </div>
              <ul className="grid gap-1.5 md:grid-cols-2">
                {passport.checks.map((c) => (
                  <li key={c.id} className="flex gap-2 rounded-xl bg-surface-row px-3 py-2">
                    {c.result === "passed" ? <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-success" /> : c.result === "failed" ? <X className="mt-0.5 size-3.5 shrink-0 text-destructive" /> : <CircleDashed className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-medium">{c.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{c.result === "not applicable" ? `Not applicable · ${c.detail}` : c.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <details className="mt-2 text-[11.5px] text-muted-foreground">
                <summary className="cursor-pointer">Contract terms</summary>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {passport.contract.successConditions.map((c) => (
                    <li key={c}>Success: {c}</li>
                  ))}
                  {passport.contract.constraints.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </details>
            </div>
            <footer className="flex flex-wrap items-center gap-3 border-t px-4 py-2.5 text-xs">
              <span className="min-w-[16rem] flex-1 font-mono text-[11px] text-muted-foreground" title={`sha256 ${passport.integrity.digest} · signed ${passport.integrity.signature.algorithm} (${passport.integrity.signature.keyId})`}>
                sha256 {passport.integrity.digest.slice(0, 16)}… · Signed with AXIOM&apos;s Ed25519 key; anyone can verify it with the{" "}
                <a href="/.well-known/axiom-passport.pub" className="text-brand-ink hover:underline">
                  public key
                </a>{" "}
                ({passport.integrity.signature.keyId})
              </span>
              <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground">
                digest <CopyButton value={passport.integrity.digest} label="passport digest" />
                signature <CopyButton value={passport.integrity.signature.value} label="passport signature" />
              </span>
              <PassportActions runId={d.run.id} />
            </footer>
          </section>

          <section data-req="⑨ Audit trail" className="rounded-[20px] bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Timeline</h2>
            <ol className="divide-y">
              {passport.workflow.map((w, i) => (
                <li key={i}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                      <span className="grid size-5 place-items-center">{STEP_ICON[w.status] ?? STEP_ICON.pending}</span>
                      {/* On a phone the bar is dropped so the title, time and result stay on one line. */}
                      <span className="min-w-0 flex-1 truncate font-medium sm:w-48 sm:flex-none">{w.title}</span>
                      <span className="hidden h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted sm:block">
                        <span className={cn("block h-full rounded-full", w.status === "succeeded" ? "bg-success" : w.status === "failed" || w.status === "blocked" ? "bg-destructive" : "bg-muted-foreground/40")} style={{ width: `${Math.max(2, ((w.durationMs ?? 0) / maxMs) * 100)}%` }} />
                      </span>
                      <span className="w-16 text-right font-mono text-xs text-muted-foreground">{w.durationMs != null ? `${w.durationMs} ms` : w.status}</span>
                      <span className={cn("w-14 text-right text-xs sm:w-24", w.verification === "passed" ? "text-success" : w.verification === "failed" ? "text-destructive" : "text-muted-foreground")}>
                        {w.verification === "not applicable" ? "—" : w.verification}
                      </span>
                    </summary>
                    <div className="space-y-2 border-t bg-muted/20 px-4 py-3 text-xs">
                      <p>
                        <code className="font-mono">{w.capability}</code> · {w.detail}
                      </p>
                      <pre className="max-h-64 overflow-auto rounded-lg border bg-background p-2 font-mono text-[11px] leading-relaxed">
                        {JSON.stringify((d.steps[i].output as { data?: unknown } | null)?.data ?? null, null, 2)?.slice(0, 6000)}
                      </pre>
                    </div>
                  </details>
                </li>
              ))}
            </ol>
            <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">Bars are measured step durations (UI pacing excluded). Expand a step for its full output.</p>
          </section>

          <section className="overflow-hidden rounded-[20px] bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Workflow graph</h2>
            <RunGraph plan={plan} run={graphRun} />
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-[20px] bg-card p-4 text-sm">
            <h2 className="mb-2 text-sm font-medium">Interpretation</h2>
            <p className="text-xs text-muted-foreground">{passport.interpretation.summary}</p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">
              {passport.interpretation.goal} · {passport.interpretation.provider}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Link href={`/studio?run=${d.run.id}`} className="inline-flex h-7 items-center rounded-md border px-2 text-xs hover:bg-muted">
                Open in Intent Studio
              </Link>
              <Link href={`/workspace?q=${encodeURIComponent(d.intent.text)}`} className="inline-flex h-7 items-center rounded-md border px-2 text-xs hover:bg-muted">
                Plan again
              </Link>
            </div>
          </section>
          <section className="rounded-[20px] bg-card">
            <div className="flex items-center border-b px-4 py-3">
              <h2 className="flex-1 text-sm font-medium">Audit events</h2>
              <Link href={`/audit?run=${d.run.id}`} className="text-xs text-primary hover:underline">
                Open in audit
              </Link>
            </div>
            <ol className="max-h-[420px] divide-y overflow-y-auto">
              {d.events.map((e) => (
                <li key={e.id} className="px-4 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <code className="truncate font-mono text-[11px]">{e.action}</code>
                    <span className={cn("ml-auto", e.authorization === "denied" ? "text-destructive" : e.verification === "passed" ? "text-success" : e.verification === "failed" ? "text-destructive" : "text-muted-foreground")}>
                      {e.authorization === "denied" ? "denied" : e.verification === "n/a" ? "" : e.verification}
                    </span>
                  </div>
                  {e.detail && <p className="mt-0.5 line-clamp-2 text-muted-foreground">{e.detail}</p>}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
