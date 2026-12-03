"use client";

import { useSyncExternalStore } from "react";
import { Loader2, X } from "lucide-react";
import { TOUR_EVENT, readTour, useStartTour } from "./tour-state";

const KEY = "axiom.tourHint";
const subscribe = (cb: () => void) => {
  window.addEventListener(TOUR_EVENT, cb);
  return () => window.removeEventListener(TOUR_EVENT, cb);
};
const show = () => {
  try {
    return localStorage.getItem(KEY) !== "dismissed" && !readTour();
  } catch {
    return false;
  }
};

/** One line on Home for first-time visitors. The tour itself only starts when asked. */
export function TourHint() {
  const visible = useSyncExternalStore(subscribe, show, () => false);
  const { start, starting } = useStartTour();
  if (!visible) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(KEY, "dismissed");
    } catch {}
    window.dispatchEvent(new Event(TOUR_EVENT));
  };
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border bg-card px-4 py-2.5 text-[13px]">
      <span className="min-w-0 flex-1 text-muted-foreground">
        First time here? The guided demo walks one objective from intent to verified result, in its own sandbox. About 5 minutes.
      </span>
      <button type="button" onClick={() => void start()} disabled={starting} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[12.5px] font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-60">
        {starting && <Loader2 className="size-3.5 animate-spin" />} Start guided demo
      </button>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-muted">
        <X className="size-3.5" />
      </button>
    </div>
  );
}
