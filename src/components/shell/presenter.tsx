"use client";

import { useEffect, useState } from "react";

export const CAPTION_EVENT = "axiom:caption";
const KEY = "axiom.present";

/**
 * Presenter mode, made for the demo video. When on, every UI element that satisfies a requirement of the
 * problem statement shows a numbered label (elements carry `data-req`, styled in globals.css), and a caption bar
 * at the bottom shows what is happening. Toggle with Ctrl+Shift+P or ?present=1 / ?present=0. Off by default.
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

  if (!on || !caption?.text) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
      <div key={caption.text} className="flex max-w-3xl animate-in items-center gap-3 rounded-2xl bg-hero px-5 py-3 text-hero-foreground shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)] fade-in slide-in-from-bottom-3 duration-300">
        {caption.step && <span className="shrink-0 rounded-lg bg-brand px-2 py-1 text-[12px] font-semibold text-brand-foreground">{caption.step}</span>}
        <span className="text-[15px] font-medium leading-snug">{caption.text}</span>
      </div>
    </div>
  );
}
