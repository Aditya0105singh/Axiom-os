"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Lock, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { exitGuidedDemo, tourFacts } from "@/app/actions/demo";
import { switchRole } from "@/app/actions/session";
import { TOUR_STEPS, gateMet, type TourFacts, type TourStep } from "@/lib/tour/scenario";
import { cn } from "@/lib/utils";
import { TOUR_DONE, TOUR_EVENT, readTour, useStartTour, writeTour } from "./tour-state";

const subscribe = (cb: () => void) => {
  window.addEventListener(TOUR_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(TOUR_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
const snapshot = () => readTour()?.step ?? -1;

/** True when the browser is already showing the step's place (same path and the step's own query values). */
function isAt(href: string, pathname: string, search: URLSearchParams) {
  const u = new URL(href, "http://x");
  if (u.pathname !== pathname) return false;
  for (const [k, v] of u.searchParams) if (search.get(k) !== v) return false;
  return true;
}

/**
 * The guided demo. A small card walks through eleven steps on the real application: it opens the right page and
 * outlines the element each step is about. It never performs a mutation for the visitor: running the plan,
 * switching role, injecting a fault and approving are done by the visitor through the app's own controls,
 * and Next stays disabled until the database shows they happened.
 */
export function GuidedTour() {
  const step = useSyncExternalStore(subscribe, snapshot, () => -1);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [facts, setFacts] = useState<TourFacts | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  // The card keeps out of the way of the element it is pointing at: it moves to the other side when they overlap.
  const [flip, setFlip] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const { start: restart, starting } = useStartTour();
  const entered = useRef<number>(-1);
  const scrolled = useRef<string>("");
  const active = step >= 0 && step < TOUR_DONE;
  const s: TourStep | undefined = active ? TOUR_STEPS[step] : undefined;

  const refresh = useCallback(async () => {
    try {
      setFacts(await tourFacts());
    } catch {}
  }, []);

  // Facts: on every step change, then every 1.5 s while the step waits on something the visitor does.
  const waiting = !!s?.gate && !gateMet(s.gate, facts);
  useEffect(() => {
    if (!active) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading server state for the current step
    void refresh();
  }, [active, step, refresh]);
  useEffect(() => {
    if (!active || !waiting) return;
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [active, waiting, refresh]);

  // The demo sandbox is gone (cookie expired or exited in another tab): end the tour rather than drive the wrong data.
  useEffect(() => {
    if (active && facts && !facts.demo) writeTour(null);
  }, [active, facts]);

  // Entering a step: go to its place once. Returning to a step whose place is already open does nothing,
  // so Back never reloads a page or repeats anything.
  useEffect(() => {
    if (!s || !facts || entered.current === step) return;
    entered.current = step;
    scrolled.current = "";
    const href = s.route(facts);
    if (!isAt(href, pathname, new URLSearchParams(search.toString()))) router.push(href);
  }, [s, step, facts, pathname, search, router]);

  // Outline the step's element when it is on screen (it may appear later, e.g. after compiling or approving).
  useEffect(() => {
    if (!s) {
      document.querySelectorAll(".tour-target").forEach((el) => el.classList.remove("tour-target"));
      return;
    }
    const tick = () => {
      document.querySelectorAll(".tour-target").forEach((el) => {
        if ((el as HTMLElement).dataset.tour !== s.target) el.classList.remove("tour-target");
      });
      const el = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
      if (!el) return;
      el.classList.add("tour-target");
      if (scrolled.current !== s.id) {
        scrolled.current = s.id;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      const card = cardRef.current?.getBoundingClientRect();
      if (card) {
        // Only the visible part of the target matters (tall panels extend past the viewport).
        const t = el.getBoundingClientRect();
        const top = Math.max(t.top, 0);
        const bottom = Math.min(t.bottom, window.innerHeight);
        const hits = (x0: number, x1: number, y0: number, y1: number) => x0 < t.right && x1 > t.left && y0 < bottom && y1 > top;
        if (hits(card.left, card.right, card.top, card.bottom)) {
          // Where the card would sit on the other side (desktop: mirrored horizontally; phones: top instead of bottom).
          const w = window.innerWidth;
          const desktop = w >= 768;
          const alt = desktop
            ? { l: w - card.right, r: w - card.left, t: card.top, b: card.bottom }
            : { l: card.left, r: card.right, t: card.top < 100 ? window.innerHeight - 84 - card.height : 64, b: card.top < 100 ? window.innerHeight - 84 : 64 + card.height };
          if (!hits(alt.l, alt.r, alt.t, alt.b)) setFlip((f) => !f);
        }
      }
    };
    tick();
    const t = setInterval(tick, 400);
    return () => clearInterval(t);
  }, [s]);

  if (!s) return null;

  const go = (i: number) => {
    setListOpen(false);
    writeTour({ step: i });
  };
  const reachable = (i: number) => {
    const needs = TOUR_STEPS[i].needs;
    return !needs || gateMet(needs, facts);
  };
  const ready = !s.gate || gateMet(s.gate, facts);
  const last = step === TOUR_STEPS.length - 1;

  const exit = async () => {
    setBusy("exit");
    try {
      await exitGuidedDemo();
      writeTour(null);
      router.push("/home");
      router.refresh();
    } catch {
      toast.error("Couldn't leave the demo. Try again.");
    } finally {
      setBusy(null);
    }
  };
  const toFinance = async () => {
    setBusy("role");
    const r = await switchRole("usr_finance");
    setBusy(null);
    if ("error" in r) return void toast.error(r.error);
    router.refresh();
    await refresh();
  };

  const r = facts?.run;
  const status =
    s.id === "permissions" && ready
      ? "Investigation recorded; retries handed to Finance."
      : s.id === "finance" && ready
        ? "Signed in as Finance Manager."
        : s.id === "recovery" && ready && r
          ? `${r.charged} charged · ${r.declined} declined${r.recoveredFromLostResponses ? ` · ${r.recoveredFromLostResponses} recovered from lost responses` : " · no fault was injected"}`
          : null;

  return (
    <aside
      ref={cardRef}
      aria-label="Guided demo"
      className={cn(
        "fixed inset-x-3 z-[70] rounded-2xl bg-hero text-hero-foreground shadow-[0_24px_60px_-18px_rgba(0,0,0,0.6)] ring-1 ring-white/10 md:inset-x-auto md:bottom-6 md:top-auto md:w-[340px]",
        flip ? "top-16 md:left-6 md:right-auto" : "bottom-[84px] md:left-auto md:right-6",
      )}
    >
      <div className="flex items-center gap-2 px-4 pt-3.5">
        <button
          type="button"
          onClick={() => setListOpen((o) => !o)}
          aria-expanded={listOpen}
          className="inline-flex items-center gap-1 rounded-md text-[11px] font-medium text-hero-muted hover:text-hero-foreground"
        >
          Guided demo · {step + 1} of {TOUR_STEPS.length}
          <ChevronDown className={cn("size-3 transition-transform", listOpen && "rotate-180")} aria-hidden />
        </button>
        <button
          type="button"
          onClick={exit}
          disabled={busy === "exit"}
          aria-label="Exit guided demo"
          className="ml-auto grid size-7 place-items-center rounded-full text-hero-muted hover:bg-white/10 hover:text-hero-foreground"
        >
          {busy === "exit" ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
        </button>
      </div>

      {listOpen ? (
        <ol className="max-h-[50vh] overflow-y-auto px-2 pb-2 pt-1.5">
          {TOUR_STEPS.map((t, i) => {
            const ok = reachable(i);
            return (
              <li key={t.id}>
                <button
                  type="button"
                  disabled={!ok}
                  onClick={() => go(i)}
                  title={ok ? undefined : "Complete the earlier steps first"}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px]",
                    i === step ? "bg-white/10 text-hero-foreground" : ok ? "text-hero-foreground/85 hover:bg-white/5" : "cursor-not-allowed text-hero-muted/70",
                  )}
                >
                  <span className="w-4 shrink-0 text-right tabular text-[11px] text-hero-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  {!ok && <Lock className="size-3 shrink-0" aria-hidden />}
                </button>
              </li>
            );
          })}
          <li className="mt-1 border-t border-white/10 pt-1">
            <button
              type="button"
              onClick={() => {
                setListOpen(false);
                void restart();
              }}
              disabled={starting}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] text-hero-foreground/85 hover:bg-white/5"
            >
              {starting ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" aria-hidden />} Restart with fresh demo data
            </button>
          </li>
        </ol>
      ) : (
        <div className="px-4 pb-1 pt-2">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-hero-accent">{s.req}</p>
          <h2 className="mt-1 text-[15px] font-semibold leading-snug">{s.title}</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-hero-foreground/80">{s.body}</p>

          {s.id === "finance" && !ready && gateMet("run_handed_off", facts) && (
            <button
              type="button"
              onClick={toFinance}
              disabled={busy === "role"}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-hero-foreground px-3 text-[13px] font-medium text-hero hover:bg-hero-foreground/90 disabled:opacity-60"
            >
              {busy === "role" && <Loader2 className="size-3.5 animate-spin" />} Switch to Finance Manager
            </button>
          )}
          {s.gate && !ready && s.id !== "finance" && s.action && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-white/5 px-2.5 py-2 text-[12px] text-hero-foreground/90">
              <span className="mt-1 size-1.5 shrink-0 animate-pulse rounded-full bg-hero-accent" aria-hidden />
              {s.action}
            </p>
          )}
          {status && (
            <p className="mt-3 flex items-start gap-2 text-[12px] text-hero-accent" role="status">
              <Check className="mt-px size-3.5 shrink-0" aria-hidden /> {status}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 px-4 pb-3.5 pt-3">
        <button
          type="button"
          onClick={() => go(step - 1)}
          disabled={step === 0}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] text-hero-foreground/85 hover:bg-white/10 disabled:opacity-40"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> Back
        </button>
        <span className="flex flex-1 justify-center gap-1" aria-hidden>
          {TOUR_STEPS.map((t, i) => (
            <span key={t.id} className={cn("h-1 rounded-full", i === step ? "w-4 bg-hero-accent" : i < step ? "w-1.5 bg-hero-foreground/50" : "w-1.5 bg-white/15")} />
          ))}
        </span>
        <button
          type="button"
          onClick={() => {
            if (last) {
              writeTour({ step: TOUR_DONE });
              router.push("/demo/summary");
            } else go(step + 1);
          }}
          disabled={!ready}
          title={ready ? undefined : s.action}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-hero-accent px-3 text-[13px] font-semibold text-hero hover:bg-hero-accent/90 disabled:opacity-40"
        >
          {last ? "Finish" : "Next"} <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </aside>
  );
}
