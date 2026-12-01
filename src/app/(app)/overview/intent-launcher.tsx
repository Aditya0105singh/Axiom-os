"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";

/** Restrained objective input: important because of its placement, not decoration. */
export function IntentLauncher({ suggestions }: { suggestions: string[] }) {
  const [text, setText] = useState("");
  const router = useRouter();
  const go = (t: string) => {
    const v = t.trim();
    if (v) router.push(`/workspace?${new URLSearchParams({ q: v.slice(0, 400), from: "/overview", go: "1" })}`);
  };
  return (
    <section className="rounded-xl border bg-card p-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(text);
        }}
        className="flex items-center gap-2 rounded-lg border bg-background px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20"
      >
        <label htmlFor="launcher" className="sr-only">
          What would you like to accomplish?
        </label>
        <input
          id="launcher"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder="What would you like to accomplish?"
          className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground sm:inline">Enter</kbd>
        <button type="submit" disabled={!text.trim()} aria-label="Plan objective" className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-40">
          <ArrowUp className="size-4" />
        </button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => go(s)} className="rounded-md border px-2 py-1 text-xs text-muted-foreground hover:border-ring/40 hover:text-foreground">
            {s}
          </button>
        ))}
      </div>
    </section>
  );
}
