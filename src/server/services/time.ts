export type DateRange = { from: Date; to: Date; label: string };

const DAY = 86_400_000;
const IST_OFFSET = 5.5 * 3_600_000;

/** Start of the calendar day in Asia/Kolkata, as a UTC Date. */
export function startOfDayIST(d: Date) {
  const ist = new Date(d.getTime() + IST_OFFSET);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET);
}

export function startOfMonthIST(d: Date) {
  const ist = new Date(d.getTime() + IST_OFFSET);
  ist.setUTCDate(1);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET);
}

export const RANGE_KEYS = ["today", "24h", "7d", "30d", "last_month", "90d"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export function resolveRange(key: RangeKey, now = new Date()): DateRange {
  switch (key) {
    case "today":
      return { from: startOfDayIST(now), to: now, label: "Today" };
    case "24h":
      return { from: new Date(now.getTime() - DAY), to: now, label: "Last 24 hours" };
    case "7d":
      return { from: new Date(now.getTime() - 7 * DAY), to: now, label: "Last 7 days" };
    case "30d":
      return { from: new Date(now.getTime() - 30 * DAY), to: now, label: "Last 30 days" };
    case "90d":
      return { from: new Date(now.getTime() - 90 * DAY), to: now, label: "Last 90 days" };
    case "last_month": {
      const thisMonth = startOfMonthIST(now);
      const prev = startOfMonthIST(new Date(thisMonth.getTime() - DAY));
      return {
        from: prev,
        to: thisMonth,
        label: new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(prev),
      };
    }
  }
}

export function isRangeKey(v: unknown): v is RangeKey {
  return typeof v === "string" && (RANGE_KEYS as readonly string[]).includes(v);
}

const dayFmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts });

/**
 * Human period label in IST, e.g. "1–30 Nov 2026 · IST" for a whole-day range (end exclusive),
 * or "1 Dec, 10:00 – 2 Dec, 10:00 · IST" for a rolling window.
 */
export function periodDisplay(from: Date, to: Date) {
  const wholeDays = startOfDayIST(from).getTime() === from.getTime() && startOfDayIST(to).getTime() === to.getTime();
  if (wholeDays) {
    const last = new Date(to.getTime() - 1);
    const [d1, m1, y1] = [dayFmt({ day: "numeric" }).format(from), dayFmt({ month: "short" }).format(from), dayFmt({ year: "numeric" }).format(from)];
    const [d2, m2, y2] = [dayFmt({ day: "numeric" }).format(last), dayFmt({ month: "short" }).format(last), dayFmt({ year: "numeric" }).format(last)];
    const body = y1 !== y2 ? `${d1} ${m1} ${y1} – ${d2} ${m2} ${y2}` : m1 !== m2 ? `${d1} ${m1} – ${d2} ${m2} ${y2}` : d1 === d2 ? `${d1} ${m1} ${y1}` : `${d1}–${d2} ${m1} ${y1}`;
    return `${body} · IST`;
  }
  const f = dayFmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${f.format(from)} – ${f.format(to)} · IST`;
}
