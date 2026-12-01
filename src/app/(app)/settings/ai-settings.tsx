"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Lock, ScrollText, ShieldCheck, Telescope, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/app/page-header";
import { PauseControl } from "@/components/automation/pause-control";
import { pillOutline, pillSolid } from "@/components/automation/autonomy-bar";
import { publishPolicyAction, replayPolicyAction, setPoliciesAction } from "@/app/actions/policy";
import type { ReplayResult } from "@/server/services/policy-replay";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type Level = "observe" | "recommend" | "draft" | "approve_first" | "autonomous";
const LEVELS: { id: Level; label: string; body: string }[] = [
  { id: "observe", label: "Observe", body: "Watches and reports only." },
  { id: "recommend", label: "Recommend", body: "Suggests actions with reasons." },
  { id: "draft", label: "Draft", body: "Prepares tasks, drafts and exports for review." },
  { id: "approve_first", label: "Approve first", body: "Acts after a named person approves." },
  { id: "autonomous", label: "Autonomous", body: "Acts within guardrails and reports back." },
];

export type EditableCap = { id: string; title: string; domain: string; levels: Level[]; max: Level; live: Level };
export type Approver = { action: string; who: { name: string; title: string }[]; permission: string };

export function AiSettings({
  nav,
  caps,
  canEdit,
  paused,
  impact,
  approvers,
  policies,
}: {
  nav: React.ReactNode;
  caps: EditableCap[];
  canEdit: boolean;
  paused: boolean;
  impact: { domains: number; queued: number; writers: string[] };
  approvers: Approver[];
  policies: { requireRejectReason: boolean };
}) {
  const live = useMemo(() => Object.fromEntries(caps.map((c) => [c.id, c.live])) as Record<string, Level>, [caps]);
  const [draft, setDraft] = useState<Record<string, Level>>(live);
  const [replay, setReplay] = useState<ReplayResult | null>(null);
  const [busy, start] = useTransition();
  const [rejectReason, setRejectReason] = useState(policies.requireRejectReason);
  const router = useRouter();
  const changed = caps.filter((c) => draft[c.id] !== live[c.id]);
  const policyOf = (d: Record<string, Level>) => Object.fromEntries(caps.filter((c) => d[c.id] !== c.max).map((c) => [c.id, d[c.id]]));

  const test = () =>
    start(async () => {
      const r = await replayPolicyAction(policyOf(draft));
      if ("error" in r) return void toast.error(r.error);
      setReplay(r.ok);
    });
  const publish = () =>
    start(async () => {
      const r = await publishPolicyAction(policyOf(draft));
      if ("error" in r) return void toast.error(r.error);
      setReplay(null);
      toast.success(r.ok.changed ? "Automation policy is live" : "No changes to publish", { description: r.ok.changed ? `${r.ok.changed} limit${r.ok.changed === 1 ? "" : "s"} changed · logged to the activity log` : undefined });
      router.refresh();
    });

  return (
    <>
      <PageHeader
        title="Settings"
        actions={
          <>
            <Link href="/audit" className={pillOutline}>
              <ScrollText className="size-3.5" /> View activity log
            </Link>
            <button type="button" onClick={test} disabled={busy} className={pillOutline}>
              {busy && !replay ? <Loader2 className="size-3.5 animate-spin" /> : <Telescope className="size-3.5" />} Test in sandbox
            </button>
            <button type="button" onClick={publish} disabled={busy || !canEdit || changed.length === 0} className={pillSolid} title={canEdit ? undefined : "Managers only"}>
              <Check className="size-3.5" /> Save changes{changed.length ? ` (${changed.length})` : ""}
            </button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[200px_minmax(0,1fr)]">
        {nav}
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <section>
              <h2 className="text-[17px] font-semibold">AI &amp; automation</h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">Decide how far AXIOM can go on its own. You can only lower a capability below what it is built to do, never raise it. Every change is logged with your name.</p>
              <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {LEVELS.map((l, i) => (
                  <li key={l.id} className={cn("rounded-2xl border bg-card p-3", l.id === "approve_first" && "border-brand/50 bg-brand-soft/40 ring-1 ring-brand/30")}>
                    <span className="flex gap-0.5" aria-hidden>
                      {LEVELS.map((_, j) => (
                        <span key={j} className={cn("h-[3px] w-3 rounded-full", j <= i ? "bg-brand" : "bg-foreground/10")} />
                      ))}
                    </span>
                    <p className="mt-2 text-[13px] font-semibold">{l.label}</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{l.body}</p>
                    {l.id === "approve_first" && <span className="mt-2 inline-block rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-medium text-brand-foreground">Default for money</span>}
                  </li>
                ))}
              </ol>
            </section>

            <section id="capabilities" className="rounded-[20px] bg-card p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold">Permissions by capability</h3>
                  <p className="text-[12px] text-muted-foreground">Applies to every role. Read and analysis steps always run; these are the steps that write or gate a write.</p>
                </div>
                <button type="button" disabled={!canEdit} onClick={() => setDraft(Object.fromEntries(caps.map((c) => [c.id, c.max])) as Record<string, Level>)} className="text-[12px] font-medium hover:underline disabled:opacity-50">
                  Reset to recommended
                </button>
              </div>
              <ul className="space-y-2">
                {caps.map((c) => {
                  const dirty = draft[c.id] !== live[c.id];
                  return (
                    <li key={c.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl bg-surface-row px-3.5 py-2.5", dirty && "ring-1 ring-brand/40")}>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium">
                          {c.title}
                          {dirty && <span className="ml-2 rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">draft</span>}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{c.domain}</p>
                      </div>
                      <div role="radiogroup" aria-label={`Autonomy for ${c.title}`} className="flex max-w-full overflow-x-auto rounded-lg bg-muted p-0.5 text-[11px]">
                        {LEVELS.map((l) => {
                          const allowed = c.levels.includes(l.id);
                          const on = draft[c.id] === l.id;
                          return (
                            <button
                              key={l.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              disabled={!canEdit || !allowed}
                              onClick={() => setDraft((d) => ({ ...d, [c.id]: l.id }))}
                              title={allowed ? undefined : `Above what “${c.title}” is built to do`}
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1",
                                on ? "bg-background font-medium text-foreground shadow-sm" : allowed ? "text-muted-foreground hover:text-foreground" : "cursor-not-allowed text-muted-foreground/35",
                              )}
                            >
                              {l.id === "approve_first" && <Lock className="size-2.5" />}
                              {l.label}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {!canEdit && <p className="mt-3 text-[12px] text-muted-foreground">You can test a draft in the sandbox. Publishing needs a manager role (Operations or Finance Manager).</p>}
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-[20px] bg-hero p-4 text-hero-foreground">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold">{paused ? "Writes paused" : "All writes running"}</p>
                  <p className="mt-0.5 text-[11.5px] text-hero-muted">{impact.domains} domains can write · pausing stops every write step instantly; plans and previews stay visible.</p>
                </div>
                <PauseControl variant="switch" paused={paused} impact={impact} />
              </div>
            </section>

            <section className="rounded-[20px] bg-card p-4">
              <h3 className="text-[15px] font-semibold">Who approves</h3>
              <p className="text-[12px] text-muted-foreground">Routed by action type, from the permission each approval requires.</p>
              <ul className="mt-3 space-y-3">
                {approvers.map((a) => (
                  <li key={a.action} className="text-[12.5px]">
                    <p className="text-[11px] text-muted-foreground">
                      {a.action} · <code className="font-mono">{a.permission}</code>
                    </p>
                    {a.who.map((w) => (
                      <p key={w.name} className="mt-1 flex items-center gap-2 font-medium">
                        <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-[#f4c7a1] to-[#c96f4a] text-[9px] font-semibold text-white">
                          {w.name
                            .split(" ")
                            .map((p) => p[0])
                            .join("")}
                        </span>
                        {w.name} <span className="font-normal text-muted-foreground">{w.title}</span>
                      </p>
                    ))}
                    {a.who.length < 2 && <p className="mt-0.5 pl-8 text-[11px] text-muted-foreground">Backup · none</p>}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-[20px] bg-card p-4">
              <h3 className="text-[15px] font-semibold">Policies</h3>
              <ul className="mt-3 space-y-3">
                <li className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">Require a reason to reject</p>
                    <p className="text-[11px] text-muted-foreground">Rejections without a note are refused on the server.</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rejectReason}
                    aria-label="Require a reason to reject"
                    disabled={!canEdit || busy}
                    onClick={() =>
                      start(async () => {
                        const next = !rejectReason;
                        const r = await setPoliciesAction({ requireRejectReason: next });
                        if ("error" in r) return void toast.error(r.error);
                        setRejectReason(next);
                        toast.success(next ? "Reasons are required on rejections" : "Reasons are optional on rejections");
                      })
                    }
                    className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50", rejectReason ? "bg-brand" : "bg-foreground/15")}
                  >
                    <span className={cn("absolute top-[3px] size-3.5 rounded-full bg-white shadow-sm transition-all", rejectReason ? "left-[19px]" : "left-[3px]")} />
                  </button>
                </li>
                <li className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">Explain every step</p>
                    <p className="text-[11px] text-muted-foreground">Each step records what happened, why, and its verification. Built in, can&apos;t be turned off.</p>
                  </div>
                  <span role="switch" aria-checked aria-readonly aria-label="Explain every step (always on)" className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-brand opacity-60">
                    <span className="absolute left-[19px] top-[3px] size-3.5 rounded-full bg-white shadow-sm" />
                  </span>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </div>

      <Dialog open={replay != null} onOpenChange={(o) => !o && setReplay(null)}>
        <DialogContent className="sm:max-w-[560px]">
          {replay && <SandboxResults r={replay} canEdit={canEdit} busy={busy} onPublish={publish} onKeep={() => setReplay(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SandboxResults({ r, canEdit, busy, onPublish, onKeep }: { r: ReplayResult; canEdit: boolean; busy: boolean; onPublish: () => void; onKeep: () => void }) {
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return (
    <div className="space-y-4">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand">
          <Telescope className="size-3" /> Automation policy
        </span>
        <DialogTitle className="mt-2 text-[22px] font-semibold tracking-tight">Sandbox results</DialogTitle>
        <DialogDescription className="mt-1 text-[13px]">Your draft policy replayed on the last 7 days of real runs. Nothing was executed and no data changed.</DialogDescription>
      </div>
      <div className="grid grid-cols-2 gap-2 text-[12px]">
        <div className="rounded-xl border px-3 py-2">
          <p className="text-[11px] text-muted-foreground">Replayed on</p>
          <p className="font-medium">
            {day(r.window.from)} to {day(r.window.to)} · {r.window.runs} run{r.window.runs === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-xl border px-3 py-2">
          <p className="text-[11px] text-muted-foreground">Compared with</p>
          <p className="font-medium">Live policy</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { l: "Runs changed", v: String(r.metrics.runsChanged), h: `of ${r.window.runs}` },
          { l: "Steps avoided", v: String(r.metrics.stepsAvoided), h: "would not run" },
          { l: "Money held back", v: r.metrics.amountHeld ? formatINR(r.metrics.amountHeld) : "₹0", h: "not retried" },
          { l: "Rule breaks", v: String(r.metrics.ruleBreaks), h: "limits only lower" },
        ].map((m) => (
          <div key={m.l} className="rounded-xl bg-card p-3">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{m.l}</dt>
            <dd className="mt-1 text-[18px] font-medium tabular">{m.v}</dd>
            <dd className="text-[11px] text-muted-foreground">{m.h}</dd>
          </div>
        ))}
      </dl>
      {r.diff.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 text-[11px]">
          {r.diff.map((d) => (
            <li key={d.capability} className="rounded-md bg-muted px-2 py-1">
              {d.title}: <span className="text-muted-foreground line-through">{d.from}</span> → <span className="font-medium">{d.to}</span>
            </li>
          ))}
        </ul>
      )}
      <div>
        <p className="mb-2 text-[13px] font-semibold">
          {r.changes.length} run{r.changes.length === 1 ? "" : "s"} would change
        </p>
        {r.changes.length ? (
          <ul className="max-h-56 divide-y overflow-y-auto rounded-xl border text-[12px]">
            {r.changes.map((c) => (
              <li key={c.runId} className="flex items-center gap-3 px-3 py-2">
                <Link href={`/executions/${c.runId}`} className="shrink-0 font-mono text-[10.5px] text-muted-foreground hover:underline">
                  {c.runId.slice(4, 12)}
                </Link>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.objective}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{c.detail}</span>
                </span>
                <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium", c.direction === "stops" ? "bg-warning-soft text-warning" : "bg-success-soft text-success")}>
                  {c.direction === "stops" ? (c.amount ? `Holds ${formatINR(c.amount)}` : "Stops earlier") : "Runs further"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border px-3 py-4 text-center text-[12px] text-muted-foreground">No recorded run in this window would behave differently.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-4 sm:flex-nowrap">
        <span className="mr-auto inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" /> Sandbox replays never touch live data
        </span>
        <button type="button" onClick={onKeep} className="h-9 shrink-0 rounded-full border px-4 text-[13px] font-medium hover:bg-muted">
          <X className="mr-1 inline size-3.5" />
          Keep editing
        </button>
        <button type="button" onClick={onPublish} disabled={!canEdit || busy || r.diff.length === 0} className="h-9 shrink-0 rounded-full bg-brand px-4 text-[13px] font-medium text-brand-foreground hover:bg-brand/90 disabled:opacity-50" title={canEdit ? undefined : "Managers only"}>
          Publish draft
        </button>
      </div>
    </div>
  );
}
