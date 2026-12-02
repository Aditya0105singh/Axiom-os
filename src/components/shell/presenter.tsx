"use client";

import { useEffect, useState } from "react";

export const CAPTION_EVENT = "axiom:caption";

/** The problem statement's requirements, numbered as the labels in the UI (data-req="④ …"). */
const STEPS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];
const REQ_NAME: Record<string, string> = {
  "①": "Intent interpretation",
  "②": "Executable actions",
  "③": "Workflow generation",
  "④": "Permission validation",
  "⑤": "Execution",
  "⑥": "State verification",
  "⑦": "Failure detection",
  "⑧": "Recovery & clarification",
  "⑨": "Audit trail & action history",
};
const KEY = "axiom.present";

/**
 * Presenter mode, made for the demo video. A single proof strip names the problem-statement requirement being
 * shown, and only the UI element that proves it (it carries a matching `data-req`) is outlined. The recording
 * script sets the step only when the real application state on screen demonstrates it. Toggle with Ctrl+Shift+P or ?present=1 / ?present=0. Off by default.
 * The recording script sets captions with: window.dispatchEvent(new CustomEvent("axiom:caption", { detail: { step, text } })).
 */
export function Presenter() {
  const [on, setOn] = useState(false);
  const [caption, setCaption] = useState<{ step?: string; text: string } | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href).searchParams.get("present");
    let initial = false;
    try {
      if (url === "1" || url === "0") localStorage.setItem(KEY, url);
      initial = localStorage.getItem(KEY) === "1";
    } catch {
      initial = url === "1";
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a per-viewer preference after hydration
    setOn(initial);
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setOn((v) => {
          try {
            localStorage.setItem(KEY, v ? "0" : "1");
          } catch {}
          return !v;
        });
      }
    };
    const onCaption = (e: Event) => setCaption((e as CustomEvent<{ step?: string; text: string } | null>).detail);
    window.addEventListener("keydown", onKey);
    window.addEventListener(CAPTION_EVENT, onCaption);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(CAPTION_EVENT, onCaption);
    };
  }, []);

  useEffect(() => {
    if (on) document.documentElement.setAttribute("data-present", "");
    else document.documentElement.removeAttribute("data-present");
  }, [on]);

  // Highlight only the element that proves the current requirement (labels start with its number).
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-req]"));
    for (const el of els) el.classList.toggle("req-active", Boolean(on && caption?.step && el.dataset.req?.startsWith(caption.step)));
  });

  if (!on || !caption?.text) return null;
  const n = caption.step ? STEPS.indexOf(caption.step) + 1 : 0;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4">
      <div key={caption.text} className="flex w-full max-w-3xl animate-in items-center gap-4 rounded-2xl bg-hero px-5 py-3 text-hero-foreground shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)] fade-in slide-in-from-bottom-3 duration-300">
        {n > 0 && (
          <div className="shrink-0 border-r border-white/15 pr-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-hero-muted">WebIntentOS · {n} of 9</p>
            <p className="mt-0.5 text-[13px] font-semibold text-hero-accent">{REQ_NAME[caption.step!]}</p>
          </div>
        )}
        <span className="text-[14.5px] font-medium leading-snug">{caption.text}</span>
      </div>
    </div>
  );
}
