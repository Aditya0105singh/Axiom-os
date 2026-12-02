"use client";

import { useState } from "react";
import { Ban, Braces, HelpCircle, Info } from "lucide-react";
import type { SubmitResult } from "@/engine/pipeline";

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
        <div className="mt-3 flex flex-wrap gap-2">
          {c.clarification.options.map((o) => (
            <button key={o.label} type="button" onClick={() => onClarify(o.append)} className="rounded-lg border px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:bg-accent">
              {o.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Nothing is planned or executed until the objective is unambiguous.</p>
      </section>
    );
  }

  if (c.status === "unsupported" || c.status === "rejected") {
    return (
      <section data-req="⑧ Refuses what it can't do" className={`h-fit rounded-[20px] bg-card p-4 ${c.status === "rejected" ? "border-destructive/30" : ""}`}>
        <p className={`mb-1 flex items-center gap-1.5 text-xs font-medium ${c.status === "rejected" ? "text-destructive" : "text-muted-foreground"}`}>
          {c.status === "rejected" ? <Ban className="size-3.5" /> : <Info className="size-3.5" />}
          {c.status === "rejected" ? "Rejected" : "Not supported"}
        </p>
        <p className="text-sm">{c.reason}</p>
        {c.status === "unsupported" && c.suggestions.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-xs text-muted-foreground">Try one of these:</p>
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
    <section data-req="① Intent interpretation" className="h-fit rounded-[20px] bg-card">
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
