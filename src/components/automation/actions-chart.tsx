"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

type Day = { day: string; automatic: number; approval: number };

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...opts });

/** Stacked daily bars: black = ran unattended, purple cap = part of a run that needed approval. */
export function ActionsChart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.automatic + d.approval));
  const total = days.reduce((a, d) => a + d.automatic + d.approval, 0);
  return (
    <div>
      <div className="relative flex h-[120px] items-end gap-[5px]" role="group" aria-label={`Actions per day, ${total} in the last 30 days`} onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => {
          const n = d.automatic + d.approval;
          return (
            <button
              key={d.day}
              type="button"
              aria-label={`${fmt(d.day, { day: "numeric", month: "short" })}: ${d.automatic} automatic, ${d.approval} needed approval`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              className="flex h-full min-w-0 flex-1 flex-col justify-end"
            >
              {n === 0 ? (
                <span className="block h-[3px] rounded-full bg-foreground/10" />
              ) : (
                <span className="flex flex-col gap-[2px]" style={{ height: `${Math.max(8, (n / max) * 100)}%` }}>
                  {d.approval > 0 && <span className="block rounded-[3px] bg-brand" style={{ flexGrow: d.approval }} />}
                  {d.automatic > 0 && <span className={cn("block rounded-[3px] bg-foreground", hover === i && "bg-foreground/80")} style={{ flexGrow: d.automatic }} />}
                </span>
              )}
            </button>
          );
        })}
        {hover != null && (
          <div
            className="pointer-events-none absolute bottom-full mb-2 w-40 -translate-x-1/2 rounded-xl bg-hero p-2.5 text-[11px] text-hero-foreground shadow-lg"
            style={{ left: `${((hover + 0.5) / days.length) * 100}%` }}
          >
            <p className="mb-1 text-hero-muted">
              {fmt(days[hover].day, { weekday: "short", day: "numeric", month: "short" })}
              {hover === days.length - 1 ? " · so far" : ""}
            </p>
            <p className="flex justify-between">
              <span className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-hero-foreground" /> Automatic
              </span>
              <span className="tabular">{days[hover].automatic}</span>
            </p>
            <p className="flex justify-between">
              <span className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-brand" /> Needed approval
              </span>
              <span className="tabular">{days[hover].approval}</span>
            </p>
          </div>
        )}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        {[0, 7, 14, 21].map((i) => (
          <span key={i}>{fmt(days[i].day, { day: "numeric", month: "short" })}</span>
        ))}
        <span>Today</span>
      </div>
    </div>
  );
}
