"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, Sparkles, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { selectionParam, useSelection, type SelectedItem, type SelectableType } from "./store";

const NONE: SelectedItem[] = [];

const SUGGEST: Record<SelectableType, (n: number) => string[]> = {
  payment: (n) => (n === 1 ? ["Why did this payment fail?", "Retry this payment", "Escalate this payment for review"] : ["Why did these payments fail?", "Retry these payments", "Escalate these payments for review"]),
  product: (n) => (n >= 2 ? [`Compare these ${n} products`, "Compare these products on return rate and rating"] : ["Select at least two products to compare"]),
  order: () => ["Why did this order's payment fail?", "Retry this order's payment"],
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

function Composer({ items, onAsk, autoFocus }: { items: SelectedItem[]; onAsk: (t: string) => void; autoFocus?: boolean }) {
  const [text, setText] = useState("");
  const type = items[0]?.type ?? "payment";
  const suggestions = SUGGEST[type](items.length).filter((s) => !s.startsWith("Select at least"));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => onAsk(s)} className="rounded-full border bg-background px-2.5 py-1 text-xs hover:border-primary/40 hover:bg-accent">
            {s}
          </button>
        ))}
      </div>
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
  const tooFewProducts = items[0]?.type === "product" && items.length < 2;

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
          <div className="mb-2 flex items-center gap-2 text-sm">
            <Sparkles className="size-4 text-primary" />
            <span className="font-medium">
              {items.length} {items[0].type}
              {items.length === 1 ? "" : "s"} selected
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{items.map((i) => i.label).join(", ")}</span>
            <button type="button" onClick={clear} aria-label="Clear selection" className="grid size-6 place-items-center rounded-md hover:bg-muted">
              <X className="size-3.5" />
            </button>
          </div>
          {tooFewProducts ? (
            <p className="text-xs text-muted-foreground">Select at least two products to compare them.</p>
          ) : (
            <Composer items={items} onAsk={(t) => ask(t, items)} />
          )}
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
        <Composer items={[item]} onAsk={(t) => ask(t, [item])} autoFocus />
      </PopoverContent>
    </Popover>
  );
}
