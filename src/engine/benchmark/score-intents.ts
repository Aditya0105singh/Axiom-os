import type { CompileResult } from "../intent";
import type { IntentCase } from "./intent-cases";

/** What a case exercises: context (uses a selection), clarification, unsupported/rejected, or plain compilation. */
export type CaseKind = "context" | "clarification" | "unsupported" | "compiled";
export type CaseResult = { id: string; set: string; kind: CaseKind; text: string; passed: boolean; got: string; problems: string[] };

/** Scores one compile result against a benchmark expectation. Pure. */
export function scoreIntent(c: IntentCase, r: CompileResult): CaseResult {
  const e = c.expect;
  const problems: string[] = [];
  const status = e.status ?? "compiled";
  if (r.status !== status) problems.push(`status ${r.status}, expected ${status}`);
  if (r.status === "compiled") {
    const i = r.intent;
    if (e.goal && i.goal !== e.goal) problems.push(`goal ${i.goal}, expected ${e.goal}`);
    for (const o of e.outcomes ?? []) if (!i.outcomes.includes(o)) problems.push(`missing outcome ${o}`);
    const s = e.scope ?? {};
    const sc = i.scope as Record<string, unknown>;
    const check = (k: string, got: unknown, want: unknown) => {
      if (want !== undefined && JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${k} ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    };
    check("range", i.scope.range?.key, s.rangeKey);
    check("category", sc.category, s.category);
    check("topN", sc.topN, s.topN);
    check("rankBy", sc.rankBy, s.rankBy);
    check("failureCodes", sc.failureCodes, s.failureCodes);
    check("minAmount", sc.minAmount, s.minAmount);
    check("maxPrice", sc.maxPrice, s.maxPrice);
    check("orderNumber", sc.orderNumber, s.orderNumber);
    check("page", sc.page, s.page);
    check("city", sc.city, s.city);
    check("method", sc.method, s.method);
    check("orderStatus", sc.orderStatus, s.orderStatus);
    check("exportFormat", sc.exportFormat, s.exportFormat);
  }
  const got = r.status === "compiled" ? r.intent.goal : r.status === "clarification" ? `clarification:${r.clarification.slot}` : r.status;
  const kind: CaseKind = status === "clarification" ? "clarification" : status === "unsupported" || status === "rejected" ? "unsupported" : c.selection?.length ? "context" : "compiled";
  return { id: c.id, set: c.set, kind, text: c.text, passed: problems.length === 0, got, problems };
}
