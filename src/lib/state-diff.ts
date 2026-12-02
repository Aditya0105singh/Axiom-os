/** One changed field: which record, which field, and its value before and after. */
export type FieldChange = { record: string | null; field: string; before: unknown; after: unknown };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Field-level diff of two stored audit states. Handles a single object, or lists of objects keyed by `id`
 * (one row per record). Fields only present on one side are reported with `undefined` on the other.
 */
export function diffStates(before: unknown, after: unknown): FieldChange[] {
  const out: FieldChange[] = [];
  const diffObj = (record: string | null, a: Record<string, unknown>, b: Record<string, unknown>) => {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) if (k !== "id" && !same(a[k], b[k])) out.push({ record, field: k, before: a[k], after: b[k] });
  };
  const keyed = (v: unknown) => (Array.isArray(v) && v.every((x) => isObj(x) && "id" in x) ? new Map(v.map((x) => [String((x as { id: unknown }).id), x as Record<string, unknown>])) : null);
  const ka = before == null ? new Map() : keyed(before);
  const kb = after == null ? new Map() : keyed(after);
  if (ka && kb && (Array.isArray(before) || Array.isArray(after))) {
    for (const id of [...new Set([...ka.keys(), ...kb.keys()])]) diffObj(id, ka.get(id) ?? {}, kb.get(id) ?? {});
    return out;
  }
  if ((before == null || isObj(before)) && (after == null || isObj(after))) {
    diffObj(null, (before as Record<string, unknown>) ?? {}, (after as Record<string, unknown>) ?? {});
    return out;
  }
  if (!same(before, after)) out.push({ record: null, field: "value", before, after });
  return out;
}
