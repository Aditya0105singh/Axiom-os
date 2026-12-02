"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

const KEY = "axiom.home.pipeline";

/** "What AXIOM does with it": open on a first visit, then remembers if the visitor closed it (storage is optional). */
export function PipelineDisclosure({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      // Read after mount so server and first client render match.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(KEY) === "closed") setOpen(false);
    } catch {}
  }, []);
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(KEY, o ? "closed" : "open");
      } catch {}
      return !o;
    });
  return (
    <div className="self-start rounded-2xl bg-hero-panel">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-2 px-4 py-3 text-left text-[12px] font-medium">
        What AXIOM does with it
        <ChevronDown className={`ml-auto size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && children}
    </div>
  );
}
