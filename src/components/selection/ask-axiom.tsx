"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, Sparkles, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { selectionParam, useSelection, type SelectedItem, type SelectableType } from "./store";

const NONE: SelectedItem[] = [];

/**
 * The actions that apply to a selection, as [verb, objective]. Only capabilities AXIOM can run on that record type
 * and count are offered; the objective is planned (never run) when picked, with the exact ids as context.
 */
const ACTIONS: Record<SelectableType, (n: number) => [string, string][]> = {
  payment: (n) =>
    n === 1
      ? [["Investigate", "Why did this payment fail?"], ["Retry", "Retry this payment"], ["Escalate", "Escalate this payment for review"]]
      : [["Investigate", "Why did these payments fail?"], ["Retry", "Retry these payments"], ["Escalate", "Escalate these payments for review"]],
  product: (n) => (n >= 2 ? [["Compare", `Compare these ${n} products`], ["Compare quality", "Compare these products on return rate and rating"]] : []),
  order: (n) => (n === 1 ? [["Investigate", "Why did this order's payment fail?"], ["Retry payment", "Retry this order's payment"]] : []),
};
const NEEDS: Record<SelectableType, (n: number) => string | null> = {
  payment: () => null,
  product: (n) => (n < 2 ? "Select at least two products to compare them." : null),
  order: (n) => (n > 1 ? "Order actions work on one order at a time. Select a single order." : null),
};

function useAsk() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (text: string, items: SelectedItem[]) => {
    const from = `${pathname}${sp.size ? `?${sp}` : ""}`;
    const qs = new URLSearchParams({ q: text.slice(0, 400), sel: selectionParam(items), from });
    router.push(`/workspace?${qs}`);
  };
}

function Actions({ items, onAsk }: { items: SelectedItem[]; onAsk: (t: string) => void }) {
  const type = items[0]?.type ?? "payment";
  return (
    <>
      {ACTIONS[type](items.length).map(([verb, text]) => (
        <button key={verb} type="button" title={text} onClick={() => onAsk(text)} className="h-7 rounded-md border bg-background px-2.5 text-xs font-medium hover:border-primary/40 hover:bg-accent">
          {verb}
        </button>
      ))}
    </>
  );
}

function Composer({ items, onAsk, autoFocus, withActions }: { items: SelectedItem[]; onAsk: (t: string) => void; autoFocus?: boolean; withActions?: boolean }) {
  const [text, setText] = useState("");
  return (
    <div className="space-y-2">
      {withActions && (
        <div className="flex flex-wrap gap-1.5">
          <Actions items={items} onAsk={onAsk} />
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onAsk(text.trim());
        }}
        className="flex items-center gap-1.5 rounded-lg border bg-background pl-2.5 pr-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30"
      >
        <input
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder={`Ask about ${items.length === 1 ? "this" : "these"}…`}
          aria-label="Objective about the selection"
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <button type="submit" disabled={!text.trim()} aria-label="Plan objective" className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-40">
          <ArrowUp className="size-3.5" />
        </button>
      </form>
    </div>
  );
}

/** Floating bar shown while rows are selected on a table. */
export function SelectionBar({ scope }: { scope: string }) {
  // Stable fallback: a fresh [] per render would make the store selector loop forever.
  const items = useSelection((s) => (s.scope === scope ? s.items : NONE));
  const clear = useSelection((s) => s.clear);
  const ask = useAsk();
  const reduce = useReducedMotion();
  const need = items[0] ? NEEDS[items[0].type](items.length) : null;

  return (
    <AnimatePresence>
      {items.length > 0 && (
        <motion.div
          initial={reduce ? false : { y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduce ? undefined : { y: 24, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
          role="region"
          aria-label="Selection actions"
          className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-2xl rounded-2xl border bg-popover p-3 shadow-lg md:bottom-4"
        >
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-sm">
            <Sparkles className="size-4 text-primary" aria-hidden />
            <span className="mr-1 font-medium" aria-live="polite">
              {items.length} {items[0].type}
              {items.length === 1 ? "" : "s"} selected
            </span>
            {!need && <Actions items={items} onAsk={(t) => ask(t, items)} />}
            <button type="button" onClick={clear} className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3.5" aria-hidden /> Clear
            </button>
          </div>
          <p className="mb-2 truncate text-[11px] text-muted-foreground" title={items.map((i) => i.label).join(", ")}>
            {items.map((i) => i.label).join(", ")} · kept while you page through results
          </p>
          {need ? <p className="text-xs text-muted-foreground">{need}</p> : <Composer items={items} onAsk={(t) => ask(t, items)} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** "Ask AXIOM about this …" for a single record, e.g. on an order page. */
export function AskAxiomButton({ item, label = "Ask AXIOM about this" }: { item: SelectedItem; label?: string }) {
  const ask = useAsk();
  return (
    <Popover>
      <PopoverTrigger className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm hover:border-primary/40 hover:bg-accent">
        <Sparkles className="size-4 text-primary" /> {label}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96">
        <p className="mb-2 text-xs text-muted-foreground">AXIOM will use this {item.type} as context. Nothing runs until you review the plan.</p>
        <Composer items={[item]} onAsk={(t) => ask(t, [item])} autoFocus withActions />
      </PopoverContent>
    </Popover>
  );
}

/** A prominent "Ask AXIOM about this …" box for a record page: the record is the context, suggestions are its actions. */
export function AskAxiomInline({ item, extra = [], title }: { item: SelectedItem; extra?: [string, string][]; title: string }) {
  const ask = useAsk();
  const onAsk = (t: string) => ask(t, [item]);
  return (
    <section aria-label={title} className="rounded-[20px] border border-primary/25 bg-card p-4">
      <h2 className="mb-1 flex items-center gap-1.5 text-sm font-medium">
        <Sparkles className="size-4 text-primary" aria-hidden /> {title}
      </h2>
      <p className="mb-2.5 text-xs text-muted-foreground">This {item.type} is the context. AXIOM plans first; nothing runs until you review it.</p>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {[...ACTIONS[item.type](1), ...extra].map(([verb, text]) => (
          <button key={verb} type="button" onClick={() => onAsk(text)} className="rounded-full border bg-background px-2.5 py-1 text-xs hover:border-primary/40 hover:bg-accent">
            {text}
          </button>
        ))}
      </div>
      <Composer items={[item]} onAsk={onAsk} />
    </section>
  );
}
