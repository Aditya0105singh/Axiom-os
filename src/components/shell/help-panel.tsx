"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowUpRight, CircleHelp, Loader2, Play } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { tryExample } from "@/app/actions/examples";
import { EXAMPLES, EXAMPLE_CONTEXT, type ExampleId } from "@/lib/tour/examples";
import { TOUR_STEPS } from "@/lib/tour/scenario";
import { TOUR_DONE, TOUR_EVENT, readTour, useStartTour, writeTour } from "@/components/tour/tour-state";
import { useShortcutLabel } from "./search-trigger";

const subscribe = (cb: () => void) => {
  window.addEventListener(TOUR_EVENT, cb);
  return () => window.removeEventListener(TOUR_EVENT, cb);
};
const tourStep = () => readTour()?.step ?? -1;

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{children}</h3>;
}

/** Header "?" panel: the guided demo, examples, shortcuts and where to read more. */
export function HelpPanel() {
  const [open, setOpen] = useState(false);
  const step = useSyncExternalStore(subscribe, tourStep, () => -1);
  const { start, starting } = useStartTour();
  const [trying, setTrying] = useState<ExampleId | null>(null);
  const k = useShortcutLabel();
  const inTour = step >= 0 && step < TOUR_DONE;

  const links: [string, string, string][] = [
    ["How AXIOM works", "/", "The approach, the pipeline and what is measured"],
    ["Data & methodology", "/data", "The synthetic dataset, its rules and expected results"],
    ["Evaluation Lab", "/evaluation", "Benchmarks, challenges and SNH-WD-05 coverage"],
    ["Documentation", "https://github.com/Aditya0105singh/Axiom-os#readme", "README, compliance matrix and engineering notes"],
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Help" className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
        <CircleHelp className="size-4" />
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[400px]">
        <SheetHeader>
          <SheetTitle>Help</SheetTitle>
          <SheetDescription>Learn the product, try an objective, or check how it is measured.</SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-6">
          <section>
            <H>Guided demo</H>
            <p className="mb-3 text-[13px] text-muted-foreground">
              Eleven steps on one objective, from intent to verified result, in a fresh sandbox of its own. Your data is set aside and comes back when you exit.
            </p>
            <div className="flex flex-wrap gap-2">
              {inTour ? (
                <button
                  type="button"
                  onClick={() => {
                    writeTour({ step });
                    setOpen(false);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:bg-primary/85"
                >
                  <Play className="size-3.5" aria-hidden /> Resume at step {step + 1}: {TOUR_STEPS[step].title}
                </button>
              ) : null}
              <button
                type="button"
                disabled={starting}
                onClick={async () => {
                  await start();
                  setOpen(false);
                }}
                className={
                  inTour
                    ? "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium hover:bg-muted disabled:opacity-60"
                    : "inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-60"
                }
              >
                {starting ? <Loader2 className="size-3.5 animate-spin" /> : !inTour && <Play className="size-3.5" aria-hidden />}
                {inTour ? "Start over" : "Start guided demo"}
              </button>
            </div>
          </section>

          <section>
            <H>Try an objective</H>
            <ul className="space-y-1.5">
              {(Object.keys(EXAMPLES) as ExampleId[]).map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    disabled={!!trying}
                    onClick={async () => {
                      setTrying(id);
                      try {
                        await tryExample(id);
                      } finally {
                        setTrying(null);
                        setOpen(false);
                      }
                    }}
                    className="w-full rounded-xl border px-3 py-2 text-left hover:bg-muted disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium">
                      {trying === id && <Loader2 className="size-3.5 shrink-0 animate-spin" />}
                      &ldquo;{EXAMPLES[id]}&rdquo;
                    </span>
                    <span className="block text-[11.5px] text-muted-foreground">{EXAMPLE_CONTEXT[id]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <H>Keyboard</H>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
              {[
                [k, "Command bar: state an objective or open a page"],
                ["Enter", "Build the workflow for the objective"],
                ["Shift Enter", "New line in the objective"],
                ["[", "Collapse or expand the sidebar"],
              ].map(([key, what]) => (
                <div key={key} className="contents">
                  <dt>
                    <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]">{key}</kbd>
                  </dt>
                  <dd className="text-muted-foreground">{what}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <H>Learn more</H>
            <ul className="divide-y rounded-xl border">
              {links.map(([label, href, sub]) => (
                <li key={label}>
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    {...(href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}
                    className="flex items-center gap-2 px-3 py-2.5 hover:bg-muted"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium">{label}</span>
                      <span className="block text-[11.5px] text-muted-foreground">{sub}</span>
                    </span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
