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
