"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { startGuidedDemo } from "@/app/actions/demo";
import { TOUR_STEPS } from "@/lib/tour/scenario";

const KEY = "axiom.tour";
export const TOUR_EVENT = "axiom:tour";
/** Step index meaning "walked through to the end"; the card is hidden and the summary page takes over. */
export const TOUR_DONE = TOUR_STEPS.length;

export type TourState = { step: number };

export function readTour(): TourState | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as TourState | null;
    return v && Number.isInteger(v.step) && v.step >= 0 && v.step <= TOUR_DONE ? v : null;
  } catch {
    return null;
  }
}

export function writeTour(s: TourState | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(TOUR_EVENT));
}

/** Starts the guided demo: a fresh demo sandbox, signed in as the Operations Analyst, at step 1. */
export function useStartTour() {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const start = async () => {
    setStarting(true);
    try {
      const r = await startGuidedDemo();
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      writeTour({ step: 0 });
      router.push(TOUR_STEPS[0].route(null as never));
      router.refresh();
    } catch {
      toast.error("Couldn't start the guided demo. Try again.");
    } finally {
      setStarting(false);
    }
  };
  return { start, starting };
}
