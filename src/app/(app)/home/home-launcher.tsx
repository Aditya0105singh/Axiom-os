"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft } from "lucide-react";

/**
 * The front door: one objective in plain language. Submitting opens the workspace, which compiles and plans it;
 * nothing runs until the user presses Run there.
 */
export function HomeLauncher({ examples }: { examples: readonly { label: string; text: string; shows: string }[] }) {
  const [text, setText] = useState("");
  const router = useRouter();
  const go = (t: string) => {
    const v = t.trim();
    if (v) router.push(`/workspace?${new URLSearchParams({ q: v.slice(0, 400), from: "/home", go: "1" })}`);
  };
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(text);
        }}
        className="flex items-center gap-2 rounded-2xl bg-white p-2 pl-4 text-hero shadow-[0_10px_30px_-12px_rgba(0,0,0,0.5)] transition-shadow focus-within:ring-2 focus-within:ring-brand dark:bg-[#171a15] dark:ring-1 dark:ring-white/10 dark:focus-within:neon-glow"
      >
        <label htmlFor="home-objective" className="sr-only">
          What do you want to accomplish?
        </label>
        <input
          id="home-objective"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          autoComplete="off"
          placeholder="e.g. Find why this payment failed…"
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-[#171717] outline-none placeholder:text-[#646760] dark:text-foreground dark:placeholder:text-muted-foreground"
        />
        <span className="hidden items-center gap-1 rounded-md bg-[#eeeee8] px-1.5 py-0.5 font-mono text-[10px] text-[#646760] dark:bg-white/10 dark:text-muted-foreground lg:inline-flex" aria-hidden>
          <CornerDownLeft className="size-3" /> Enter
        </span>
        <button
          type="submit"
          disabled={!text.trim()}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-brand px-3 text-sm font-semibold text-brand-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--brand),black_8%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink enabled:neon-glow disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
        >
          <span className="hidden sm:inline">Build workflow</span>
          <span className="sm:hidden">Build</span>
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </form>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Example objectives">
        {examples.map((e) => (
          <li key={e.text}>
            <button
              type="button"
              onClick={() => go(e.text)}
              title={`“${e.text}” · ${e.shows}`}
              aria-label={`${e.label}: ${e.text}`}
              className="rounded-full bg-hero-panel px-3 py-1.5 text-[12.5px] font-medium text-hero-foreground transition-colors hover:bg-white/15"
            >
              {e.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
