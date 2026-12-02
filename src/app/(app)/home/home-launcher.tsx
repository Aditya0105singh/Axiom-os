"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft } from "lucide-react";

/**
 * The front door: one objective in plain language. Submitting opens the workspace, which compiles and plans it;
 * nothing runs until the user presses Run there.
 */
export function HomeLauncher({ examples }: { examples: readonly { text: string; shows: string }[] }) {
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
        className="flex items-center gap-2 rounded-2xl bg-white p-2 pl-4 text-hero shadow-[0_10px_30px_-12px_rgba(0,0,0,0.5)] focus-within:ring-3 focus-within:ring-brand-ink/40"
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
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-[#171717] outline-none placeholder:text-[#646760]"
        />
        <span className="hidden items-center gap-1 rounded-md bg-[#eeeee8] px-1.5 py-0.5 font-mono text-[10px] text-[#646760] lg:inline-flex" aria-hidden>
          <CornerDownLeft className="size-3" /> Enter
        </span>
        <button
          type="submit"
          disabled={!text.trim()}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-brand px-3 text-sm font-semibold text-brand-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--brand),black_8%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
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
              className="group flex max-w-full flex-col items-start rounded-xl bg-hero-panel px-3 py-2 text-left transition-colors hover:bg-white/15"
            >
              <span className="line-clamp-1 text-[12.5px] font-medium text-hero-foreground">{e.text}</span>
              <span className="text-[10.5px] text-hero-muted group-hover:text-hero-foreground/80">{e.shows}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
