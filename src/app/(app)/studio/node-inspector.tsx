"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { getCapability, isRegistered } from "@/engine/registry";
import type { StudioData } from "@/server/services/studio";
import { cn } from "@/lib/utils";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b px-4 py-3 last:border-0">
      <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      <div className="text-xs">{children}</div>
    </section>
  );
}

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
      <pre className="max-h-64 overflow-auto rounded-md border bg-background p-2 pr-9 font-mono text-[11px] leading-relaxed">{text.length > 8000 ? text.slice(0, 8000) + "\n…" : text}</pre>
    </div>
  );
}

const Chips = ({ items, empty }: { items: string[]; empty: string }) =>
  items.length ? (
    <div className="flex flex-wrap gap-1">
      {items.map((f) => (
        <code key={f} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
          {f}
        </code>
      ))}
    </div>
  ) : (
    <p className="text-muted-foreground">{empty}</p>
  );

/** Everything AXIOM knows about one node: contract, permission, real inputs/outputs, logs and recovery. */
export function NodeInspector({ capability, data }: { capability: string; data: StudioData }) {
  if (!isRegistered(capability)) return <p className="p-4 text-xs text-muted-foreground">Unknown capability.</p>;
  const cap = getCapability(capability);
  const step = data.steps.find((s) => s.capability === capability);
  const pruned = data.plan.pruned.find((p) => p.capability === capability);
  const alt = data.plan.alternatives.find((a) => a.steps.includes(capability));
  const inPlan = data.plan.steps.some((s) => s.capability === capability);
  const retry = capability === "payments.retry" ? (step?.output as { counts?: Record<string, number> } | null)?.counts : undefined;

  return (
    <div>
      <Section title="Overview">
        <p className="text-sm font-medium">{cap.title}</p>
        <p className="font-mono text-[11px] text-muted-foreground">{cap.id}</p>
        <p className="mt-1.5 text-muted-foreground">{cap.description}</p>
        <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
          <span className="rounded bg-muted px-1.5 py-0.5">{cap.kind}</span>
          <span className="rounded bg-muted px-1.5 py-0.5">risk {cap.risk}</span>
          <span className="rounded bg-muted px-1.5 py-0.5">cost {cap.cost}</span>
          {cap.approval && <span className="rounded bg-warning-soft px-1.5 py-0.5">approval gate</span>}
          {cap.mutates && <span className="rounded bg-muted px-1.5 py-0.5">writes data</span>}
          {cap.idempotent && <span className="rounded bg-muted px-1.5 py-0.5">idempotent</span>}
          {cap.sandbox && <span className="rounded bg-muted px-1.5 py-0.5">sandbox only</span>}
        </div>
      </Section>

      <Section title="State">
        {step ? (
          <dl className="grid grid-cols-[90px_1fr] gap-y-1">
            <dt className="text-muted-foreground">Status</dt>
            <dd className="font-medium">{step.status === "pending" && step.output ? "awaiting approval" : step.status}</dd>
            <dt className="text-muted-foreground">Attempts</dt>
            <dd>{step.attempts}</dd>
            <dt className="text-muted-foreground">Duration</dt>
            <dd className="font-mono">{step.durationMs != null ? `${step.durationMs} ms (measured)` : "—"}</dd>
            {step.summary && (
              <>
                <dt className="text-muted-foreground">Result</dt>
                <dd>{step.summary}</dd>
              </>
            )}
            {step.error && (
              <>
                <dt className="text-muted-foreground">Error</dt>
                <dd className="text-destructive">{step.error}</dd>
              </>
            )}
          </dl>
        ) : pruned ? (
          <p>
            <span className="font-medium">Ruled out:</span> {pruned.detail ?? pruned.reason}
          </p>
        ) : alt ? (
          <p>Part of an alternative the planner rejected: {alt.reason}.</p>
        ) : inPlan ? (
          <p className="text-muted-foreground">Planned, not executed yet.</p>
        ) : (
          <p className="text-muted-foreground">Not part of this plan.</p>
        )}
      </Section>

      <Section title="Permission">
        <p>
          Requires <code className="font-mono">{cap.permission ?? "any signed-in user"}</code>
        </p>
        {step?.authorization && <p className="mt-1 text-muted-foreground">Checked at execution: {step.authorization}</p>}
      </Section>

      <Section title="Preconditions">
        <Chips items={cap.requires} empty="None: can run first." />
      </Section>
      <Section title="Effects">
        <Chips items={cap.produces} empty="None." />
      </Section>
      <Section title="Postcondition check">
        {step?.verification ? (
          <p className={cn(step.verification.passed ? "text-success" : "text-destructive")}>
            {step.verification.passed ? "Passed" : "Failed"}: {step.verification.detail}
          </p>
        ) : (
          <p className="text-muted-foreground">{step ? "No independent check for this kind of step." : "Runs after execution against the database."}</p>
        )}
      </Section>

      {retry && (
        <Section title="Failure handling">
          <dl className="grid grid-cols-[1fr_auto] gap-y-0.5">
            {Object.entries(retry).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</dt>
                <dd className="text-right font-mono">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {step && (
        <>
          <Section title="Inputs">
            <Json value={step.input ?? data.scope} />
          </Section>
          <Section title="Outputs">
            <Json value={step.output} />
          </Section>
          <Section title="Execution log">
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
          </Section>
        </>
      )}
    </div>
  );
}
