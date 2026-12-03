"use client";

import { useEffect, useState, useTransition } from "react";
import { Ban, Braces, HelpCircle, Info, Search } from "lucide-react";
import type { SubmitResult } from "@/engine/pipeline";
import { findPaymentsForPickerAction } from "@/app/actions/intent";
import { formatINR } from "@/lib/format";

type PickerRow = Awaited<ReturnType<typeof findPaymentsForPickerAction>>[number];

/** A singular reference ("retry this payment") with nothing selected: pick one explicitly instead of AXIOM guessing. */
function PaymentPicker({ onPick }: { onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<PickerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const load = (query: string) =>
    start(async () => {
      try {
        setRows(await findPaymentsForPickerAction(query));
        setError(null);
      } catch {
        setError("Could not load payments.");
      }
    });
  useEffect(() => load(""), []);
  return (
    <div className="mt-3 rounded-lg border bg-background">
      <form
        className="flex items-center gap-2 border-b px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          load(q);
        }}
      >
        <Search className="size-3.5 text-muted-foreground" aria-hidden />
        <label htmlFor="pay-picker" className="sr-only">Payment ID or order number</label>
        <input
          id="pay-picker"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Payment ID (pay_…) or order number"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <button type="submit" className="rounded-md px-2 py-0.5 text-xs font-medium text-brand-ink hover:underline">Find</button>
      </form>
      <p className="px-3 pt-2 text-[11px] text-muted-foreground">{q.trim() ? "Matches" : "Most recent failed payments"}</p>
      <ul className="p-1.5" aria-busy={pending}>
        {error && <li className="px-2 py-1.5 text-xs text-destructive">{error}</li>}
        {rows?.length === 0 && <li className="px-2 py-1.5 text-xs text-muted-foreground">No payment matches that ID or order number.</li>}
        {rows?.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onPick(p.id)}
              className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent"
            >
              <span className="font-mono">{p.id}</span>
              <span className="text-muted-foreground">#{p.orderNumber}</span>
              <span className="tabular">{formatINR(p.amount)}</span>
              <span className="text-muted-foreground">{p.failureCode ?? p.status}</span>
              <span className={`ml-auto rounded px-1.5 py-0.5 text-[10.5px] font-medium ${p.eligible ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`} title={p.eligibilityReason}>
                {p.eligible ? "retry-eligible" : "needs review"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const GOAL_LABEL: Record<string, string> = {
  investigate_payment_failures: "Investigate payment failures",
  resolve_payment_failures: "Resolve payment failures",
  compare_products: "Compare products",
  sales_report: "Sales report",
  inventory_shortages: "Stock shortages",
};

const SLOT_LABEL: Record<string, string> = {
  range: "Period",
  failureCode: "Failure cause",
  outcome: "Outcome",
  minAmount: "Minimum amount",
  order: "Order",
  payments: "Payments",
  category: "Category",
  brand: "Brand",
  topN: "How many",
  rankBy: "Ranked by",
  metric: "Metric",
  export: "Export",
  products: "Products",
};

export function ReadingPanel({ result, onClarify, onSuggest }: { result: SubmitResult; onClarify: (append: string) => void; onSuggest: (s: string) => void }) {
  const [showJson, setShowJson] = useState(false);
  const c = result.compile;

  if (c.status === "clarification") {
    return (
      <section data-req="⑧ Recovery: asks to clarify" className="h-fit rounded-xl border border-info/30 bg-card p-4">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-info">
          <HelpCircle className="size-3.5" /> AXIOM needs one detail
        </p>
        <h2 className="text-sm font-medium">{c.clarification.question}</h2>
        {c.clarification.picker === "payment" && <PaymentPicker onPick={(id) => onClarify(` (payment ${id})`)} />}
        {c.clarification.options.some((o) => !o.scopeChange) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {c.clarification.options.filter((o) => !o.scopeChange).map((o) => (
              <button key={o.label} type="button" onClick={() => onClarify(o.append)} className="rounded-lg border px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:bg-accent">
                {o.label}
              </button>
            ))}
          </div>
        )}
        {c.clarification.options.some((o) => o.scopeChange) && (
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] font-medium text-warning">{c.clarification.picker ? "Or change the scope (this widens what AXIOM acts on)" : "Choose a scope"}</p>
            <div className="flex flex-wrap gap-2">
              {c.clarification.options.filter((o) => o.scopeChange).map((o) => (
                <button key={o.label} type="button" onClick={() => onClarify(o.append)} className="rounded-lg border border-dashed px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:bg-accent">
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Nothing is planned or executed until the objective is unambiguous.</p>
      </section>
    );
  }

  if (c.status === "unsupported" || c.status === "rejected") {
    return (
      <section data-req="⑧ Refuses what it can't do" className={`h-fit rounded-[20px] bg-card p-4 ${c.status === "rejected" ? "border-destructive/30" : ""}`}>
        <p className={`mb-1 flex items-center gap-1.5 text-xs font-medium ${c.status === "rejected" ? "text-destructive" : "text-muted-foreground"}`}>
          {c.status === "rejected" ? <Ban className="size-3.5" /> : <Info className="size-3.5" />}
          {c.status === "rejected" ? "Rejected" : "This objective isn't supported here"}
        </p>
        <p className="text-sm">{c.reason}</p>
        <p className="mt-1 text-xs text-muted-foreground">No workflow was created and nothing changed.</p>
        {c.status === "unsupported" && c.suggestions.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-xs text-muted-foreground">What you can do with your role:</p>
            {c.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => onSuggest(s)} className="block w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors hover:bg-muted">
                {s}
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  const i = c.intent;
  return (
    <section data-tour="interpretation" data-req="① Intent interpretation" className="h-fit rounded-[20px] bg-card">
      <div className="border-b p-4">
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">How AXIOM read this</p>
        <p className="text-sm leading-relaxed">{i.summary}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">{GOAL_LABEL[i.goal]}</span>
          <span
            className="ml-auto cursor-help text-xs text-muted-foreground underline decoration-dotted underline-offset-2"
            title="How much of your sentence matched known patterns: the action, the subject, the time range and the scope. A rule-based score, not a probability. Below 60%, AXIOM asks a question instead of planning."
          >
            match strength
          </span>
          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${c.confidence * 100}%` }} />
          </span>
          <span className="w-8 text-right text-xs tabular">{Math.round(c.confidence * 100)}%</span>
        </div>
      </div>
      <ul className="divide-y text-xs">
        {i.trace.map((t, k) => (
          <li key={k} className="flex items-baseline gap-3 px-4 py-2">
            <span className="w-24 shrink-0 text-muted-foreground">{SLOT_LABEL[t.slot] ?? t.slot}</span>
            <span className="min-w-0 flex-1 font-medium">{t.value.replace(/_/g, " ")}</span>
            <span className="max-w-28 truncate font-mono text-[11px] text-muted-foreground" title={t.matched}>
              {t.matched.startsWith("(") ? t.matched : `“${t.matched}”`}
            </span>
          </li>
        ))}
      </ul>
      <div className="border-t px-4 py-2.5">
        <button type="button" onClick={() => setShowJson((s) => !s)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <Braces className="size-3.5" /> {showJson ? "Hide" : "Show"} compiled intent
        </button>
        {showJson && (
          <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-muted p-3 font-mono text-[11px] leading-relaxed">
            {JSON.stringify({ goal: i.goal, outcomes: i.outcomes, scope: i.scope }, null, 2)}
          </pre>
        )}
        <p className="mt-2 text-[11px] text-muted-foreground">
          {result.provider.startsWith("gemini") ? "Interpreted by a language model (no record data shared)" : "Compiled by the deterministic rules engine"} in {result.latencyMs} ms · validated against the intent schema
          {result.fallbackReason ? ` · ${result.fallbackReason}` : ""}
        </p>
      </div>
    </section>
  );
}
