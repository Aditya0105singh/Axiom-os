export type RawSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Flattens Next's searchParams into plain strings (first value wins). */
export async function readParams(sp: RawSearchParams): Promise<Record<string, string | undefined>> {
  const raw = await sp;
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = Array.isArray(v) ? v[0] : v;
  return out;
}

export function oneOf<T extends string>(v: string | undefined, allowed: readonly T[]): T | undefined {
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export function pageParam(v: string | undefined) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function numParam(v: string | undefined, max = 1e9) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n <= max ? n : undefined;
}

export function textParam(v: string | undefined, max = 40) {
  const t = v?.trim().slice(0, max);
  return t && /^[\p{L}\p{N} .'-]+$/u.test(t) ? t : undefined;
}

/** Custom ISO date range from `from`/`to` params (used by AXIOM for "yesterday", "this month"). */
export function customRange(from: string | undefined, to: string | undefined) {
  const f = from ? new Date(from) : null;
  const t = to ? new Date(to) : null;
  if (!f || !t || Number.isNaN(f.getTime()) || Number.isNaN(t.getTime()) || f >= t) return undefined;
  return { from: f, to: t, label: `${f.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${t.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` };
}
