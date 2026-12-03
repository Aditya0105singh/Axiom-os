import type { AppContext, CompiledIntent } from "./intent";

export type NavFilter = { key: string; label: string; value: string };
export type NavTarget = { page: string; path: string; params: Record<string, string>; filters: NavFilter[] };
export type NavChanges = { openedPage: boolean; set: string[]; cleared: string[] };

/** URL parameters a navigation can set or that describe the current view. Pagination and sorting don't count. */
export const VIEW_PARAMS = ["status", "range", "code", "category", "stock", "city", "min", "max", "method", "q", "from", "to"] as const;

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Where a navigation objective leads: the page and the exact filter parameters. Pure, so the planner (to decide what
 * already holds) and the runtime (to open the view) compute the destination identically.
 */
export function navigationTarget(s: CompiledIntent["scope"]): NavTarget {
  const page = s.page ?? "overview";
  const params: Record<string, string> = {};
  const filters: NavFilter[] = [];
  const add = (key: string, value: string | number | undefined, label: string, shown?: string) => {
    if (value === undefined || value === "") return;
    params[key] = String(value);
    filters.push({ key, label, value: shown ?? String(value) });
  };
  if (page === "order") return { page, path: `/orders/${s.orderNumber}`, params, filters };
  if (s.range?.key) add("range", s.range.key, "Period", s.range.label);
  else if (s.range?.from && s.range?.to) {
    add("from", s.range.from, "From", new Date(s.range.from).toLocaleDateString("en-IN"));
    add("to", s.range.to, "To", new Date(s.range.to).toLocaleDateString("en-IN"));
  }
  switch (page) {
    case "orders":
      add("status", s.orderStatus, "Status", s.orderStatus?.replace("_", " "));
      add("city", s.city, "City");
      add("min", s.minAmount, "Minimum total", s.minAmount ? inr(s.minAmount) : undefined);
      break;
    case "payments":
      add("method", s.method, "Method", s.method === "upi" ? "UPI" : s.method);
      add("city", s.city, "City");
      add("min", s.minAmount, "Minimum amount", s.minAmount ? inr(s.minAmount) : undefined);
      break;
    case "products":
      add("category", s.category, "Category");
      add("q", s.productQuery, "Search");
      add("max", s.maxPrice, "Maximum price", s.maxPrice ? inr(s.maxPrice) : undefined);
      break;
  }
  return { page, path: `/${page}`, params, filters };
}

/** What has to change to get from the user's current view to the target. Empty `set`/`cleared` + same page = nothing. */
export function navigationChanges(t: NavTarget, ctx: Pick<AppContext, "route" | "filters">): NavChanges {
  const openedPage = ctx.route !== t.path;
  const have = openedPage ? {} : (ctx.filters ?? {});
  const set = t.filters.filter((f) => have[f.key] !== t.params[f.key]).map((f) => f.label);
  const cleared = Object.keys(have).filter((k) => !(k in t.params));
  return { openedPage, set, cleared };
}
