import type { AppContext } from "@/engine/intent";

/** Derives structured application context from the page the user came from. */
export function contextFromRoute(route: string | undefined): AppContext {
  const r = route && route.startsWith("/") ? route.slice(0, 200) : "/workspace";
  const [path, qs] = r.split("?");
  const selection: AppContext["selection"] = [];
  const order = path.match(/^\/orders\/(\d{5})$/);
  if (order) selection.push({ type: "order", id: order[1] });
  const filters: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(qs ?? "")) if (["status", "range", "code", "category", "stock"].includes(k)) filters[k] = v.slice(0, 40);
  return { route: path, selection, filters };
}
