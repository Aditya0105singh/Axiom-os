"use client";

import { useState } from "react";
import { ArrowRight, Compass, FlaskConical, Loader2, PlayCircle } from "lucide-react";
import { openApp, tryExample } from "@/app/actions/examples";
import type { ExampleId } from "@/lib/tour/examples";
import { useStartTour } from "./tour-state";

const card = "group flex flex-col rounded-[20px] border bg-card p-4 text-left transition-colors hover:border-foreground/25 hover:bg-background disabled:opacity-60";

/** The three ways in: a guided walk-through, free exploration, or straight to the engineering evidence. */
export function EntryCards() {
  const { start, starting } = useStartTour();
  const [going, setGoing] = useState<string | null>(null);
  const open = async (dest: "/home" | "/evaluation") => {
    setGoing(dest);
    try {
      await openApp(dest);
    } finally {
      setGoing(null);
    }
  };
  const items = [
    { key: "tour", icon: PlayCircle, title: "Guided demo", body: "Eleven short steps on one objective, in a sandbox of its own. About 5 minutes.", onClick: () => void start(), busy: starting, primary: true },
    { key: "/home", icon: Compass, title: "Explore freely", body: "Open the workspace as an Operations Analyst and try your own objectives.", onClick: () => void open("/home"), busy: going === "/home" },
    { key: "/evaluation", icon: FlaskConical, title: "Engineering evaluation", body: "Benchmarks, challenge tests and SNH-WD-05 coverage from the last recorded run.", onClick: () => void open("/evaluation"), busy: going === "/evaluation" },
  ];
  return (
    <div className="mt-8 grid gap-2.5 sm:grid-cols-3">
      {items.map((i) => (
        <button key={i.key} type="button" onClick={i.onClick} disabled={i.busy} className={i.primary ? `${card} border-transparent bg-primary text-primary-foreground hover:bg-primary/90` : card}>
          <span className="flex items-center gap-2 text-[14px] font-semibold">
            {i.busy ? <Loader2 className="size-4 animate-spin" /> : <i.icon className="size-4" aria-hidden />}
            {i.title}
            <ArrowRight className="ml-auto size-3.5 opacity-60 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </span>
          <span className={i.primary ? "mt-1.5 text-[12px] leading-snug text-primary-foreground/75" : "mt-1.5 text-[12px] leading-snug text-muted-foreground"}>{i.body}</span>
        </button>
      ))}
    </div>
  );
}

/** "Try this objective": sets up the context the wording needs, then opens the workspace with it. */
export function TryExampleButton({ id }: { id: ExampleId }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await tryExample(id);
        } finally {
          setBusy(false);
        }
      }}
      className="mt-4 inline-flex items-center gap-1 self-start text-[13px] font-medium text-brand-ink hover:underline disabled:opacity-60"
    >
      {busy && <Loader2 className="size-3.5 animate-spin" />} Try this objective <ArrowRight className="size-3.5" aria-hidden />
    </button>
  );
}
