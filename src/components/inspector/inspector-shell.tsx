"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

/**
 * Right-hand inspector driven by a `?inspect=` URL param. The content is server-rendered;
 * this shell only adds Escape-to-close and moves focus to the heading so keyboard users land in it.
 */
export function InspectorShell({ title, subtitle, closeHref, children }: { title: string; subtitle?: React.ReactNode; closeHref: string; children: React.ReactNode }) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) router.replace(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref, router]);
  return (
    <aside aria-label={`${title} inspector`} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md animate-in flex-col border-l bg-card shadow-2xl fade-in slide-in-from-right-10 duration-300 ease-out motion-reduce:animate-none">
      <header className="flex items-start gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="truncate text-base font-semibold outline-none">
            {title}
          </h2>
          {subtitle && <div className="mt-0.5 text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        <Link href={closeHref} scroll={false} aria-label="Close inspector" className="grid size-7 place-items-center rounded-md hover:bg-muted">
          <X className="size-4" />
        </Link>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">{children}</div>
    </aside>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right text-[13px]">{children}</dd>
    </div>
  );
}
