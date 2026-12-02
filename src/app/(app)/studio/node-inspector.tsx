"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { getCapability, isRegistered } from "@/engine/registry";
import type { StudioData } from "@/server/services/studio";
import { cn } from "@/lib/utils";

const TABS = ["Overview", "Inputs", "Outputs", "Permission", "Contract", "Evidence", "Recovery"] as const;
type Tab = (typeof TABS)[number];
const ROLE_LABEL: Record<string, string> = { analyst: "Operations Analyst", ops_manager: "Operations Manager", finance_manager: "Finance Manager" };

function Json({ value }: { value: unknown }) {
  const [copied, setCopied] = useState(false);
  const text = JSON.stringify(value ?? null, null, 2) ?? "null";
  return (
    <div className="relative">
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(text).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        aria-label="Copy JSON"
        className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded border bg-card hover:bg-muted"
      >
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      </button>
      <pre className="max-h-[420px] overflow-auto rounded-md border bg-background p-2 pr-9 font-mono text-[11px] leading-relaxed">{text.length > 12000 ? text.slice(0, 12000) + "\n…" : text}</pre>
    </div>
  );
}

const Chips = ({ items, empty }: { items: string[]; empty: string }) =>
  items.length ? (
    <div className="flex flex-wrap gap-1">
      {items.map((f) => (
        <code key={f} className="rounded bg-surface-row px-1.5 py-0.5 font-mono text-[10.5px]">
          {f}
        </code>
      ))}
    </div>
  ) : (
    <p className="text-muted-foreground">{empty}</p>
  );

const Dl = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1.5">
    {rows.map(([k, v]) => (
      <div key={k} className="contents">
        <dt className="text-muted-foreground">{k}</dt>
        <dd className="min-w-0 break-words">{v}</dd>
      </div>
    ))}
  </dl>
);

type RetryOut = { results?: { paymentId: string; outcome: string; attempts: number; recovered?: string; note?: string }[]; counts?: Record<string, number> };

/** Everything AXIOM knows about one node, every tab from real data: registry contract, plan, run rows, audit events. */
export function NodeInspector({ capability, data }: { capability: string; data: StudioData }) {
  const [tab, setTab] = useState<Tab>("Overview");
  if (!isRegistered(capability)) return <p className="p-4 text-xs text-muted-foreground">Unknown capability.</p>;
  const cap = getCapability(capability);
  const step = data.steps.find((s) => s.capability === capability);
  const planned = data.plan.steps.find((s) => s.capability === capability);
  const pruned = data.plan.pruned.find((p) => p.capability === capability && p.reason !== "Not needed on the cheapest path");
  const alt = data.plan.alternatives.find((a) => a.steps.includes(capability));
  const state = step
    ? step.status === "pending" && step.output
      ? "awaiting approval"
      : step.status === "succeeded"
        ? step.verification?.passed
          ? "verified"
          : "done, not verified"
        : step.status
    : planned
      ? data.mode === "run"
        ? "not part of this run"
        : "planned, not executed"
      : pruned
        ? "rejected by the planner"
        : alt
          ? "costlier alternative"
          : "not in this plan";
  const retry = capability === "payments.retry" ? (step?.output as RetryOut | null) : null;

  return (
    <div>
      <div className="px-4 pt-3">
        <p className="text-sm font-medium leading-snug">{cap.title}</p>
        <p className="font-mono text-[11px] text-muted-foreground">{cap.id}</p>
      </div>
      <div role="tablist" aria-label="Node details" className="mt-2 flex flex-wrap gap-1 border-b px-3 pb-2">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("rounded-md px-2 py-1 text-[11.5px]", tab === t ? "bg-brand-soft font-medium text-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab} className="px-4 py-3 text-xs">
        {tab === "Overview" && (
          <div className="space-y-3">
            <p className="text-muted-foreground">{cap.description}</p>
            <Dl
              rows={[
                ["Status", <span key="s" className="font-medium">{state}</span>],
                ["Kind", cap.kind],
                ["Cost", String(cap.cost)],
                ["Risk", cap.risk],
                ["Writes data", cap.mutates ? "yes" : "no"],
                ["Approval gate", cap.approval ? "yes" : "no"],
                ["Idempotent", cap.idempotent ? "yes" : "no"],
                ...(step?.durationMs != null ? ([["Duration", `${step.durationMs} ms (measured)`]] as [string, React.ReactNode][]) : []),
                ...(step?.summary ? ([["Result", step.summary]] as [string, React.ReactNode][]) : []),
                ...(pruned ? ([["Why rejected", pruned.detail ?? pruned.reason]] as [string, React.ReactNode][]) : []),
                ...(!planned && alt ? ([["Why not chosen", alt.reason]] as [string, React.ReactNode][]) : []),
              ]}
            />
          </div>
        )}

        {tab === "Inputs" &&
          (step ? (
            <>
              <p className="mb-2 text-muted-foreground">The structured input recorded for this step.</p>
              <Json value={step.input ?? data.scope} />
            </>
          ) : (
            <>
              <p className="mb-2 text-muted-foreground">Not executed yet. It will receive the compiled scope of the objective:</p>
              <Json value={data.scope} />
            </>
          ))}

        {tab === "Outputs" &&
          (step?.output != null ? (
            <Json value={step.output} />
          ) : (
            <p className="text-muted-foreground">{step ? "This step produced no output." : "No output: this step has not run."}</p>
          ))}

        {tab === "Permission" && (
          <Dl
            rows={[
              ["Requires", <code key="p" className="font-mono">{cap.permission ?? "any signed-in user"}</code>],
              ["Actor", `${data.owner.name} (${ROLE_LABEL[data.owner.role] ?? data.owner.title})`],
              [
                "Decision",
                step?.authorization ? (
                  <span key="d" className={cn("font-medium", step.authorization === "denied" ? "text-destructive" : "text-success")}>
                    {step.authorization} at execution
                  </span>
                ) : pruned?.reason === "Not permitted" ? (
                  <span key="d" className="font-medium text-destructive">
                    denied at plan time: {pruned.detail}
                  </span>
                ) : planned ? (
                  <span key="d">allowed at plan time; re-checked immediately before execution</span>
                ) : (
                  <span key="d" className="text-muted-foreground">not evaluated (not on the plan)</span>
                ),
              ],
              ["Checked", "at plan time, at approval time, and again before every write"],
            ]}
          />
        )}

        {tab === "Contract" && (
          <div className="space-y-3">
            <div>
              <p className="mb-1 font-medium">Preconditions (facts required)</p>
              <Chips items={cap.requires} empty="None: can run first." />
            </div>
            <div>
              <p className="mb-1 font-medium">Effects (facts produced)</p>
              <Chips items={cap.produces} empty="None." />
            </div>
            <div>
              <p className="mb-1 font-medium">Postcondition</p>
              <p className="text-muted-foreground">Checked against the database after the step runs, by code independent of the step itself. The step only counts as verified if this check passes.</p>
            </div>
          </div>
        )}

        {tab === "Evidence" && (
          <div className="space-y-3">
            {step?.verification ? (
              <p className={cn("rounded-md px-2 py-1.5", step.verification.passed ? "bg-success-soft text-success" : "bg-danger-soft text-destructive")}>
                <span className="font-medium">{step.verification.passed ? "Verified" : "Verification failed"}:</span> {step.verification.detail}
              </p>
            ) : (
              <p className="text-muted-foreground">{step ? "No verification recorded for this step yet." : "No evidence yet: the step has not run."}</p>
            )}
            {step && (
              <div>
                <p className="mb-1 font-medium">Audit events</p>
                {step.logs.length ? (
                  <ol className="space-y-1.5">
                    {step.logs.map((l) => (
                      <li key={l.id}>
                        <span className="font-mono text-[10px] text-muted-foreground">{new Date(l.at).toLocaleTimeString("en-IN")}</span> <code className="font-mono text-[11px]">{l.action}</code>{" "}
                        <span className={l.authorization === "denied" ? "text-destructive" : "text-muted-foreground"}>{l.authorization}</span>
                        {l.verification !== "n/a" && <span className={l.verification === "passed" ? "text-success" : "text-destructive"}> · {l.verification}</span>}
                        {l.detail && <p className="text-muted-foreground">{l.detail}</p>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-muted-foreground">No events recorded for this step yet.</p>
                )}
              </div>
            )}
            {data.runId && (
              <Link href={`/audit?run=${data.runId}`} className="inline-block font-medium text-brand-ink hover:underline">
                Open this run in the activity log
              </Link>
            )}
          </div>
        )}

        {tab === "Recovery" && (
          <div className="space-y-3">
            {step ? (
              <Dl
                rows={[
                  ["Attempts", String(step.attempts)],
                  ["Error", step.error ? <span key="e" className="text-destructive">{step.error}</span> : "none"],
                  ["On failure", cap.mutates ? "nothing is retried blindly: ambiguous outcomes are reconciled with the ledger first" : "read-only: safe to run again"],
                ]}
              />
            ) : (
              <p className="text-muted-foreground">{cap.mutates ? "If this write fails, AXIOM reconciles with the ledger before any retry, and never charges twice." : "Read-only step: on failure it can be run again safely."}</p>
            )}
            {retry?.counts && (
              <div>
                <p className="mb-1 font-medium">Outcomes</p>
                <Dl rows={Object.entries(retry.counts).map(([k, v]) => [k.replace(/([A-Z])/g, " $1").toLowerCase(), <span key={k} className="font-mono">{v}</span>])} />
              </div>
            )}
            {retry?.results?.some((r) => r.recovered) && (
              <div>
                <p className="mb-1 font-medium">Recovered</p>
                <ul className="space-y-1">
                  {retry.results
                    .filter((r) => r.recovered)
                    .map((r) => (
                      <li key={r.paymentId}>
                        <code className="font-mono">{r.paymentId}</code>: {r.recovered === "response_lost" ? "response lost; outcome read from the ledger, not resent" : "gateway unavailable; retried with backoff"} · {r.attempts} attempt(s) · {r.outcome}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
