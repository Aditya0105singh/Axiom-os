import type { AppContext } from "@/engine/intent";
import { VIEW_PARAMS } from "@/engine/nav-target";

/** Derives structured application context from the page the user came from. */
const SEL = /^(payment|product|order):((?:pay|prd)_\d{4,6}|\d{5})$/;

export function contextFromRoute(route: string | undefined, sel?: string): AppContext {
  const r = route && route.startsWith("/") ? route.slice(0, 200) : "/workspace";
  const [path, qs] = r.split("?");
  const selection: AppContext["selection"] = [];
  const order = path.match(/^\/orders\/(\d{5})$/);
  if (order) selection.push({ type: "order", id: order[1] });
  for (const part of (sel ?? "").split(",").slice(0, 50)) {
    const m = part.match(SEL);
    if (m && !selection.some((s) => s.id === m[2])) selection.push({ type: m[1] as AppContext["selection"][number]["type"], id: m[2] });
  }
  const filters: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(qs ?? "")) if ((VIEW_PARAMS as readonly string[]).includes(k)) filters[k] = v.slice(0, 40);
  return { route: path, selection, filters };
}
