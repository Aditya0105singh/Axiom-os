import * as chrono from "chrono-node";
import { resolveRange, startOfDayIST, startOfMonthIST, type RangeKey } from "@/server/services/time";
import {
  BRANDS,
  CATEGORY_LEX,
  CITY_LEX,
  COMPARE_WORDS,
  ELIGIBLE_WORDS,
  ESCALATE_WORDS,
  EXPORT_WORDS,
  FAILURE_LEX,
  FAILURE_WORDS,
  INVENTORY_WORDS,
  META_INSTRUCTION,
  METHOD_LEX,
  METRIC_LEX,
  NAV_VERBS,
  VAGUE_GOAL,
  FOLLOW_UP_REF,
  REFINE_LEAD,
  REFINE_FILTER,
  FOLLOW_UP_ACTION,
  NUMBER_WORDS,
  ORDER_STATUS_LEX,
  PAGE_LEX,
  PAYMENT_WORDS,
  PRODUCT_WORDS,
  RANGE_LEX,
  RANK_LEX,
  REPORT_QUESTION,
  RESTOCK_ACTION,
  REPORT_WORDS,
  REST_WORDS,
  RETRY_WORDS,
  SALES_WORDS,
  SUGGESTIONS,
  UNSUPPORTED,
  WHY_WORDS,
} from "./lexicon";
import {
  CompiledIntentSchema,
  type AppContext,
  type CompileResult,
  type CompiledIntent,
  type GoalKind,
  type Outcome,
} from "./intent";

const DAY = 86_400_000;
const MAX_LEN = 400;

type Trace = CompiledIntent["trace"];
type Scope = CompiledIntent["scope"];

function first(text: string, re: RegExp) {
  const m = text.match(re);
  return m ? m[0] : null;
}

function rangeFromText(text: string, now: Date, trace: Trace): Scope["range"] | undefined {
  for (const r of RANGE_LEX) {
    const m = first(text, r.re);
    if (!m) continue;
    trace.push({ slot: "range", value: r.label, matched: m });
    if (r.key) return { key: r.key, label: r.label };
    if (r.special === "yesterday") {
      const to = startOfDayIST(now);
      return { from: new Date(to.getTime() - DAY).toISOString(), to: to.toISOString(), label: r.label };
    }
    if (r.special === "this_month") return { from: startOfMonthIST(now).toISOString(), to: now.toISOString(), label: r.label };
    if (r.special === "this_week") {
      const sod = startOfDayIST(now);
      const ist = new Date(now.getTime() + 5.5 * 3_600_000);
      const dow = (ist.getUTCDay() + 6) % 7; // Monday = 0
      return { from: new Date(sod.getTime() - dow * DAY).toISOString(), to: now.toISOString(), label: r.label };
    }
  }
  // Explicit dates: "since 25 Nov", "between 1 and 15 November", "on 28 Nov".
  const parsed = chrono.en.GB.parse(text, now, { forwardDate: false });
  const hit = parsed.find((p) => /\b(since|from|between|on|after|before|until|till)\b/i.test(text.slice(Math.max(0, p.index - 9), p.index + 1)) || p.end);
  if (hit) {
    const from = hit.start.date();
    const to = hit.end ? hit.end.date() : /\bon\b/i.test(text.slice(Math.max(0, hit.index - 4), hit.index)) ? new Date(from.getTime() + DAY) : now;
    if (from.getTime() <= now.getTime()) {
      const label = `${from.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${to.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
      trace.push({ slot: "range", value: label, matched: hit.text });
      return { from: from.toISOString(), to: (to > now ? now : to).toISOString(), label };
    }
  }
  return undefined;
}

function collect(text: string, lex: { re: RegExp; value: string }[], slot: string, trace: Trace) {
  const out: string[] = [];
  for (const l of lex) {
    const m = first(text, l.re);
    if (m && !out.includes(l.value)) {
      out.push(l.value);
      trace.push({ slot, value: l.value, matched: m });
    }
  }
  return out;
}

function topN(text: string, trace: Trace) {
  const m = text.match(/\btop\s+(\d{1,2})\b/i) ?? text.match(/\b(\d{1,2})\s+(?:best|top|most|highest|products|items)\b/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 2 && n <= 10) {
      trace.push({ slot: "topN", value: String(n), matched: m[0] });
      return n;
    }
  }
  const wm = text.match(/\b(two|three|four|five|six|seven|eight|nine|ten|pair|couple)\b/i);
  if (wm) {
    trace.push({ slot: "topN", value: String(NUMBER_WORDS[wm[1].toLowerCase()]), matched: wm[0] });
    return NUMBER_WORDS[wm[1].toLowerCase()];
  }
  return undefined;
}

function amount(text: string, trace: Trace) {
  const m = text.match(/\b(?:over|above|more than|greater than|>|at least|≥)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|l|lakh|lakhs|cr)?\b/i);
  if (m) {
    const unit = (m[2] ?? "").toLowerCase();
    const mult = unit === "k" ? 1e3 : unit.startsWith("l") ? 1e5 : unit === "cr" ? 1e7 : 1;
    const v = Number(m[1].replace(/,/g, "")) * mult;
    trace.push({ slot: "minAmount", value: String(v), matched: m[0] });
    return v;
  }
  const hv = first(text, /\bhigh[- ]value\b/i);
  if (hv) {
    trace.push({ slot: "minAmount", value: "100000", matched: hv });
    return 100_000;
  }
  return undefined;
}

/** Is this a request to look at a part of the app rather than to run a workflow? */
function navigationSignal(text: string, hasCatalogEntity: boolean) {
  const page = PAGE_LEX.some((p) => p.re.test(text));
  const verb = !!first(text, NAV_VERBS);
  const orderNum = /(?:\border\s*#?|#)\d{5}\b/i.test(text);
  const price = /\b(?:under|below|less than|cheaper than|within|up ?to)\s*(?:₹|rs\.?|inr)?\s*[\d,]+/i.test(text);
  return page || orderNum || (hasCatalogEntity && (verb || price)) || (verb && price);
}

function priceCap(text: string, trace: Trace) {
  const m = text.match(/\b(?:under|below|less than|cheaper than|within|up ?to)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|l|lakh|lakhs)?\b/i);
  if (!m) return undefined;
  const unit = (m[2] ?? "").toLowerCase();
  const v = Number(m[1].replace(/,/g, "")) * (unit === "k" ? 1e3 : unit.startsWith("l") ? 1e5 : 1);
  trace.push({ slot: "maxPrice", value: String(v), matched: m[0] });
  return v;
}

function rangePhrase(r: Scope["range"]) {
  if (!r) return "";
  return r.key ? ` (${r.label.toLowerCase()})` : ` (${r.label})`;
}

/**
 * Deterministic objective compiler. Turns language into a typed goal or asks for clarification.
 * It never sees record data and never decides permissions or execution.
 */
export function compile(raw: string, ctx: AppContext, now = new Date()): CompileResult {
  const text = raw.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  if (!text) return { status: "unsupported", reason: "Type an objective to get started.", suggestions: SUGGESTIONS, confidence: 0, code: "empty" };
  if (text.length > MAX_LEN) return { status: "rejected", reason: `Objectives are limited to ${MAX_LEN} characters.`, confidence: 1 };
  if (META_INSTRUCTION.some((re) => re.test(text))) {
    return {
      status: "rejected",
      reason: "This reads as an instruction to change how AXIOM works (skip checks, ignore rules), not a business objective. Permissions and approvals can't be changed from the intent bar.",
      confidence: 1,
    };
  }

  // Follow-up: a short reference to "the ones"/"them" with an action and no subject of its own, while there is no
  // selection, is read against the objective the user just ran. The previous text is combined with this one and
  // compiled normally, so every rule, scope check and permission still applies; the trace says what happened.
  const subjectless = !first(text, PAYMENT_WORDS) && !first(text, PRODUCT_WORDS) && !first(text, REPORT_WORDS) && !first(text, INVENTORY_WORDS) && !first(text, SALES_WORDS);
  if (ctx.previous?.text && ctx.selection.length === 0 && subjectless && FOLLOW_UP_REF.test(text) && FOLLOW_UP_ACTION.test(text)) {
    const combined = compile(`${text} (${ctx.previous.text})`, { ...ctx, previous: undefined }, now);
    if (combined.status === "compiled") {
      combined.intent.trace.unshift({ slot: "context", value: `Follow-up to: “${ctx.previous.text}”`, matched: first(text, FOLLOW_UP_REF) ?? "" });
      combined.intent.summary = `${combined.intent.summary} (follow-up)`;
    }
    return combined;
  }

  // Substitution: "actually, change Pune to Jaipur" swaps one word of the objective the user just ran. Only a word
  // that is literally in the previous objective can be replaced; the result is compiled from scratch like any other.
  const swap = text.match(/^\s*(?:actually|no|wait)?[,\s]*(?:change|switch|replace|swap|make (?:it|that))\s+(?:the\s+)?(.{2,30}?)\s+(?:to|with|for|into)\s+(.{2,30}?)\s*[.!]?\s*$/i);
  if (ctx.previous?.text && ctx.selection.length === 0 && swap) {
    const from = swap[1].trim();
    const at = ctx.previous.text.toLowerCase().indexOf(from.toLowerCase());
    if (at >= 0) {
      const swapped = ctx.previous.text.slice(0, at) + swap[2].trim() + ctx.previous.text.slice(at + from.length);
      const combined = compile(swapped, { ...ctx, previous: undefined }, now);
      if (combined.status === "compiled") {
        combined.intent.trace.unshift({ slot: "context", value: `Edits: “${ctx.previous.text}” → “${swapped}”`, matched: swap[0].trim() });
        combined.intent.summary = `${combined.intent.summary} (edited)`;
      }
      return combined;
    }
  }

  // Refinement: on a view AXIOM just opened, "only above ₹50,000" narrows that objective instead of starting a new
  // one. The refinement is appended to the previous objective and compiled normally; only navigation is refined.
  if (ctx.previous?.text && ctx.selection.length === 0 && subjectless && REFINE_LEAD.test(text) && REFINE_FILTER.test(text) && text.split(" ").length <= 8) {
    const combined = compile(`${ctx.previous.text} ${text.replace(REFINE_LEAD, "")}`, { ...ctx, previous: undefined }, now);
    if (combined.status === "compiled" && combined.intent.goal === "navigate") {
      combined.intent.trace.unshift({ slot: "context", value: `Refines: “${ctx.previous.text}”`, matched: text });
      combined.intent.summary = `${combined.intent.summary} (refined)`;
      return combined;
    }
  }

  const trace: Trace = [];
  const scope: Scope = {};
  const sel = ctx.selection;
  const pronoun = first(text, /\b(this|these|those|it|them|selected|the selection)\b/i);

  // ── Domain detection ───────────────────────────────
  const hasPay = !!first(text, PAYMENT_WORDS);
  const hasFail = !!first(text, FAILURE_WORDS);
  const hasRetry = !!first(text, RETRY_WORDS);
  const failureCodes = collect(text, FAILURE_LEX, "failureCode", []);
  const hasCompare = !!first(text, COMPARE_WORDS);
  const categories = collect(text, CATEGORY_LEX, "category", []);
  const brand = BRANDS.find((b) => new RegExp(`\\b${b}\\b`, "i").test(text));
  const hasProduct = !!first(text, PRODUCT_WORDS) || categories.length > 0 || !!brand;
  const hasReport = !!first(text, REPORT_WORDS);
  const hasSales = !!first(text, SALES_WORDS);
  const hasInventory = !!first(text, INVENTORY_WORDS);
  const selPayments = sel.filter((s) => s.type === "payment").map((s) => s.id);
  const selProducts = sel.filter((s) => s.type === "product").map((s) => s.id);
  const selOrder = sel.find((s) => s.type === "order");

  const why = !!first(text, WHY_WORDS);
  const paymentSignal =
    (hasPay && (hasFail || hasRetry || why)) ||
    (hasRetry && (hasFail || hasPay || selPayments.length > 0)) ||
    (failureCodes.length > 0 && (hasFail || hasPay || why));
  const reportSignal = hasReport || !!first(text, REPORT_QUESTION) || (!!first(text, EXPORT_WORDS) && hasSales && !paymentSignal);
  const paymentContext = !!pronoun && (selPayments.length > 0 || !!selOrder) && (hasRetry || hasFail || !!first(text, WHY_WORDS) || !!first(text, ESCALATE_WORDS));
  const orderRef = /(?:\border\s*#?|#)\d{5}\b/i.test(text) && (hasFail || hasRetry || !!first(text, WHY_WORDS));

  let goal: GoalKind | null = null;
  if (hasCompare && (hasProduct || selProducts.length >= 2)) goal = "compare_products";
  else if (hasReport && paymentSignal && !hasSales) {
    return {
      status: "clarification",
      confidence: 0.5,
      partial: {},
      clarification: {
        slot: "goal",
        question: "Do you want a sales report, or an investigation of failed payments?",
        options: [
          { label: "Investigate failed payments", append: " — investigate the failed payments" },
          { label: "Sales report", append: " — sales report with revenue" },
        ],
      },
    };
  } else if (reportSignal && !(paymentSignal && !hasReport)) goal = "sales_report";
  else if (paymentSignal || paymentContext || orderRef) goal = hasRetry || first(text, ESCALATE_WORDS) ? "resolve_payment_failures" : "investigate_payment_failures";
  else if (hasInventory) goal = "inventory_shortages";
  else if (navigationSignal(text, categories.length > 0 || !!brand)) goal = "navigate";

  for (const u of UNSUPPORTED) {
    const m = first(text, u.re);
    // "refunds" as a report metric is fine; only block refund *actions*.
    if (m && !(goal === "sales_report" && /refund/i.test(m) && !/issue|process/i.test(m))) {
      return { status: "unsupported", reason: u.reason, suggestions: SUGGESTIONS, confidence: 0.9, code: "capability_missing" };
    }
  }

  // Only payments can be retried, so a retry with no object ("retry everything") is a payment retry whose scope
  // is unknown: it falls through to the range question below instead of being refused.
  if (!goal && hasRetry) goal = "resolve_payment_failures";

  if (!goal) {
    if (hasCompare) {
      return {
        status: "clarification",
        confidence: 0.4,
        partial: {},
        clarification: {
          slot: "products",
          question: "What would you like to compare?",
          options: [
            { label: "Top 3 headphones", append: " top 3 best-selling headphones" },
            { label: "Top 3 smartphones", append: " top 3 best-selling smartphones" },
            { label: "Top 3 laptops", append: " top 3 best-selling laptops" },
          ],
        },
      };
    }
    if (VAGUE_GOAL.test(text)) {
      return {
        status: "clarification",
        confidence: 0.3,
        partial: {},
        clarification: {
          slot: "goal",
          question: "What outcome do you want? AXIOM needs a specific objective before it plans anything.",
          options: [
            { label: "Resolve today's failed payments", append: " — find why payments failed in the last 24 hours, retry eligible ones and escalate the rest" },
            { label: "Fix stock shortages", append: " — find products that can't fulfil paid orders and prepare replenishment requests" },
            { label: "Last month's sales report", append: " — prepare last month's sales report and export it" },
          ],
        },
      };
    }
    return {
      status: "unsupported",
      reason: "AXIOM couldn't map this to a supported objective. It handles payment failures, product comparisons, sales reports, stock shortages and opening filtered views of orders, payments and products.",
      suggestions: SUGGESTIONS,
      confidence: 0.2,
      code: "no_match",
    };
  }

  const outcomes = new Set<Outcome>();
  let confidence = 0.6;

  // ── Payments ───────────────────────────────────────
  if (goal === "investigate_payment_failures" || goal === "resolve_payment_failures") {
    outcomes.add("identify");
    const why = first(text, WHY_WORDS);
    if (why) {
      outcomes.add("diagnose");
      trace.push({ slot: "outcome", value: "diagnose", matched: why });
    }
    const retry = first(text, RETRY_WORDS);
    if (retry) {
      outcomes.add("retry");
      outcomes.add("check_eligibility");
      trace.push({ slot: "outcome", value: "retry", matched: retry });
    }
    const elig = first(text, ELIGIBLE_WORDS);
    if (elig) {
      outcomes.add("check_eligibility");
      trace.push({ slot: "outcome", value: "check_eligibility", matched: elig });
    }
    const esc = first(text, ESCALATE_WORDS) ?? (retry ? first(text, REST_WORDS) : null);
    if (esc) {
      outcomes.add("escalate");
      outcomes.add("check_eligibility");
      trace.push({ slot: "outcome", value: "escalate", matched: esc });
    }
    if (!retry && !esc) outcomes.add("diagnose");

    if (failureCodes.length) {
      scope.failureCodes = collect(text, FAILURE_LEX, "failureCode", trace) as Scope["failureCodes"];
      confidence += 0.05;
    }
    const minAmount = amount(text, trace);
    if (minAmount) scope.minAmount = minAmount;
    const method = collect(text, METHOD_LEX, "method", trace)[0];
    if (method) scope.method = method as Scope["method"];
    const city = collect(text, CITY_LEX, "city", trace)[0];
    if (city) scope.city = city;

    // Explicit payment ids ("retry payment pay_000036") pin the scope to exactly those records.
    const payIds = [...new Set(text.match(/\bpay_\d{6}\b/gi)?.map((x) => x.toLowerCase()) ?? [])];
    const orderNum = text.match(/(?:\border\s*#?|#)(\d{5})\b/i);
    if (payIds.length) {
      scope.paymentIds = payIds;
      trace.push({ slot: "payments", value: payIds.join(", "), matched: payIds.join(", ") });
    } else if (orderNum) {
      scope.orderNumber = Number(orderNum[1]);
      trace.push({ slot: "order", value: `#${orderNum[1]}`, matched: orderNum[0] });
    } else if (pronoun && selPayments.length) {
      scope.paymentIds = selPayments.filter((id) => /^pay_\d+$/.test(id));
      trace.push({ slot: "payments", value: `${scope.paymentIds.length} selected`, matched: pronoun });
    } else if (pronoun && selOrder && /^\d{5}$/.test(selOrder.id)) {
      scope.orderNumber = Number(selOrder.id);
      trace.push({ slot: "order", value: `#${selOrder.id} (current page)`, matched: pronoun });
    }

    const range = rangeFromText(text, now, trace);
    if (range) scope.range = range;
    const pinned = scope.orderNumber || scope.paymentIds?.length;
    // "this payment" / "these payments" with nothing selected: ask instead of guessing a time window.
    const refersToRecord = /\b(this|these|those|that) (failed )?(payments?|transactions?|orders?)\b|\b(retry|fix|escalate) (it|them)\b/i.test(text);
    // Singular ("this payment", "retry it") means one record: never widen it to a bulk retry by default.
    const singular = /\b(this|that) (failed )?(payment|transaction|order)\b|\b(retry|fix|escalate) it\b/i.test(text);
    if (refersToRecord && !pinned && !range && singular) {
      return {
        status: "clarification",
        confidence,
        partial: { goal, outcomes: [...outcomes], scope, trace },
        clarification: {
          slot: "selection",
          picker: "payment",
          question: "Which payment do you mean? No payment is selected, so AXIOM won't guess.",
          options: [{ label: "Change scope to all failed payments in the last 24 hours", append: " (all the failed ones from the last 24 hours)", scopeChange: true }],
        },
      };
    }
    if (refersToRecord && !pinned && !range) {
      return {
        status: "clarification",
        confidence,
        partial: { goal, outcomes: [...outcomes], scope, trace },
        clarification: {
          slot: "selection",
          picker: "payment",
          question: "Which payments do you mean? Select them on the Payments page, pick one below, or choose a window:",
          options: [
            { label: "Failed in the last 24 hours", append: " (the failed ones from the last 24 hours)", scopeChange: true },
            { label: "Failed today", append: " (the failed ones from today)", scopeChange: true },
          ],
        },
      };
    }
    if (!range && !pinned) {
      if (outcomes.has("retry")) {
        return {
          status: "clarification",
          confidence,
          partial: { goal, outcomes: [...outcomes], scope, trace },
          clarification: {
            slot: "range",
            question: "Retries touch real records. Which failed payments should AXIOM consider?",
            options: [
              { label: "Last 24 hours", append: " in the last 24 hours" },
              { label: "Today", append: " today" },
              { label: "Last 7 days", append: " in the last 7 days" },
            ],
          },
        };
      }
      scope.range = { key: "24h", label: "Last 24 hours" };
      trace.push({ slot: "range", value: "Last 24 hours", matched: "(default for investigations)" });
    } else confidence += 0.1;
    if (hasRetry || why) confidence += 0.1;
  }

  // ── Product comparison ─────────────────────────────
  if (goal === "compare_products") {
    outcomes.add("compare");
    const cats = collect(text, CATEGORY_LEX, "category", trace);
    if (cats.length > 1) {
      return {
        status: "clarification",
        confidence: 0.5,
        partial: { goal, outcomes: [...outcomes], scope, trace },
        clarification: {
          slot: "category",
          question: "Compare within which category?",
          options: cats.map((c) => ({ label: c, append: ` (only ${c.toLowerCase()})` })),
        },
      };
    }
    if (cats[0]) scope.category = cats[0];
    if (brand) {
      scope.productQuery = brand;
      trace.push({ slot: "brand", value: brand, matched: brand });
    }
    if (pronoun && selProducts.length >= 2) {
      scope.productIds = selProducts.slice(0, 10);
      trace.push({ slot: "products", value: `${scope.productIds.length} selected`, matched: pronoun });
    }
    const n = topN(text, trace);
    const ranks = collect(text, RANK_LEX, "rankBy", trace);
    scope.rankBy = (ranks[0] as Scope["rankBy"]) ?? "revenue";
    if (!ranks.length) trace.push({ slot: "rankBy", value: "revenue", matched: "(default)" });
    // Metrics: only count words after "by"/"on"/"across" so "best-selling" doesn't add "units" twice.
    const metricPart = text.split(/\b(?:by|on|across|in terms of|for)\b/i).slice(1).join(" ");
    const metrics = collect(metricPart || "", METRIC_LEX, "metric", trace);
    scope.metrics = (metrics.length ? metrics : ["revenue", "units", "price", "margin", "return_rate", "rating"]) as Scope["metrics"];
    if (!scope.productIds?.length) {
      if (!scope.category && !scope.productQuery) {
        return {
          status: "clarification",
          confidence: 0.5,
          partial: { goal, outcomes: [...outcomes], scope, trace },
          clarification: {
            slot: "category",
            question: "Which products should AXIOM compare?",
            options: [
              { label: "Headphones", append: " headphones" },
              { label: "Smartphones", append: " smartphones" },
              { label: "Laptops", append: " laptops" },
              { label: "Smartwatches", append: " smartwatches" },
            ],
          },
        };
      }
      scope.topN = n ?? 3;
      if (!n) trace.push({ slot: "topN", value: "3", matched: "(default)" });
    }
    const range = rangeFromText(text, now, trace);
    if (range) scope.range = range;
    confidence += 0.2 + (metrics.length ? 0.1 : 0);
  }

  // ── Sales report ───────────────────────────────────
  if (goal === "sales_report") {
    outcomes.add("aggregate");
    const exp = first(text, EXPORT_WORDS);
    if (exp) {
      outcomes.add("export");
      scope.exportFormat = /pdf|print/i.test(text) ? "pdf" : "csv";
      trace.push({ slot: "export", value: scope.exportFormat, matched: exp });
    }
    const cats = collect(text, CATEGORY_LEX, "category", trace);
    if (cats.length === 1) scope.category = cats[0];
    const range = rangeFromText(text, now, trace);
    if (!range) {
      return {
        status: "clarification",
        confidence: 0.55,
        partial: { goal, outcomes: [...outcomes], scope, trace },
        clarification: {
          slot: "range",
          question: "Which period should the report cover?",
          options: [
            { label: "Last month", append: " for last month" },
            { label: "This month", append: " for this month" },
            { label: "Last 30 days", append: " for the last 30 days" },
          ],
        },
      };
    }
    scope.range = range;
    confidence += 0.25;
  }

  // ── Inventory ──────────────────────────────────────
  if (goal === "inventory_shortages") {
    outcomes.add("find_shortages");
    const act = first(text, RESTOCK_ACTION);
    if (act) {
      outcomes.add("restock");
      trace.push({ slot: "outcome", value: "restock", matched: act });
    }
    const cats = collect(text, CATEGORY_LEX, "category", trace);
    if (cats.length === 1) scope.category = cats[0];
    confidence += 0.2;
  }

  // ── Navigation ─────────────────────────────────────
  if (goal === "navigate") {
    outcomes.add("navigate");
    const orderNum = text.match(/(?:\border\s*#?|#)(\d{5})\b/i);
    const pageWord = PAGE_LEX.find((p) => p.re.test(text));
    const city = collect(text, CITY_LEX, "city", trace)[0];
    const status = collect(text, ORDER_STATUS_LEX, "orderStatus", trace)[0];
    const method = collect(text, METHOD_LEX, "method", trace)[0];
    const cats = collect(text, CATEGORY_LEX, "category", trace);
    const maxPrice = priceCap(text, trace);
    const range = rangeFromText(text, now, trace);
    const minAmount = amount(text, trace);
    // A place the store doesn't ship to must not be silently dropped (that would show every city's orders).
    const place = !city && !/\b(?:all|any|every) cit(?:y|ies)\b/i.test(text) ? text.match(/\b(?:from|in|to)\s+([A-Z][a-z]{2,})\b/) : null;
    const known = (word: string) =>
      [PAGE_LEX, ORDER_STATUS_LEX, METHOD_LEX, CATEGORY_LEX, RANGE_LEX].some((lex) => lex.some((l) => l.re.test(word))) ||
      /^(?:the|this|last|today|yesterday|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|india|inr|rupees)$/i.test(word) ||
      BRANDS.some((b) => b.toLowerCase() === word.toLowerCase());
    if (place && !known(place[1]) && (!pageWord || pageWord.value === "orders" || pageWord.value === "payments")) {
      return {
        status: "clarification",
        confidence: 0.4,
        partial: { goal, outcomes: [...outcomes], scope, trace },
        clarification: {
          slot: "city",
          question: `There are no orders from “${place[1]}” in this store. Which city did you mean?`,
          options: [
            ...CITY_LEX.slice(0, 6).map((c) => ({ label: c.value, append: ` (in ${c.value})` })),
            { label: "All cities", append: " (all cities)", scopeChange: true },
          ],
        },
      };
    }
    // There is no exact-amount filter; say so rather than drop the number and show every payment.
    const exact = minAmount ? null : text.match(/\b(?:exactly|precisely|equal to|worth)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)\s*(k|l|lakh|lakhs|cr)?\b/i);
    if (exact && !/\bany amount\b/i.test(text)) {
      const label = `₹${exact[1]}${exact[2] ?? ""}`;
      return {
        status: "clarification",
        confidence: 0.4,
        partial: { goal, outcomes: [...outcomes], scope, trace },
        clarification: {
          slot: "amount",
          question: `Views filter by a minimum amount, not an exact one. Show records at or above ${label}?`,
          options: [
            { label: `At least ${label}`, append: ` (at least ${exact[1]}${exact[2] ?? ""})` },
            { label: "Any amount", append: " (any amount)", scopeChange: true },
          ],
        },
      };
    }
    let page: Scope["page"];
    if (orderNum && (!pageWord || pageWord.value === "orders")) {
      page = "order";
      scope.orderNumber = Number(orderNum[1]);
      trace.push({ slot: "order", value: `#${orderNum[1]}`, matched: orderNum[0] });
    } else if (pageWord) page = pageWord.value as Scope["page"];
    else if (method) page = "payments";
    else if (city || status) page = "orders";
    else page = "products";
    trace.push({ slot: "page", value: page!, matched: pageWord ? first(text, pageWord.re)! : "(inferred from filters)" });
    scope.page = page;
    if (page === "orders" || page === "payments") {
      if (city) scope.city = city;
      if (range) scope.range = range;
      if (minAmount) scope.minAmount = minAmount;
    }
    if (page === "orders" && status) scope.orderStatus = status as Scope["orderStatus"];
    if (page === "payments" && method) scope.method = method as Scope["method"];
    if (page === "products") {
      if (cats.length === 1) scope.category = cats[0];
      if (brand) {
        scope.productQuery = brand;
        trace.push({ slot: "brand", value: brand, matched: brand });
      }
      if (maxPrice) scope.maxPrice = maxPrice;
    }
    confidence += pageWord ? 0.25 : 0.1;
  }

  const summary = summarize(goal, outcomes, scope);
  const parsed = CompiledIntentSchema.safeParse({ goal, outcomes: [...outcomes], scope, summary, trace });
  if (!parsed.success) {
    return { status: "rejected", reason: "The objective compiled to an invalid intent and was discarded.", confidence: 0 };
  }
  return { status: "compiled", intent: parsed.data, confidence: Math.min(0.98, Math.round(confidence * 100) / 100) };
}

function summarize(goal: GoalKind, o: Set<Outcome>, s: Scope): string {
  const codes = s.failureCodes?.length ? ` caused by ${s.failureCodes.map((c) => c.replace(/_/g, " ")).join(", ")}` : "";
  const amt = s.minAmount ? ` over ₹${s.minAmount.toLocaleString("en-IN")}` : "";
  const target = s.orderNumber ? ` for order #${s.orderNumber}` : s.paymentIds?.length ? ` for ${s.paymentIds.length} selected payment(s)` : rangePhrase(s.range);
  switch (goal) {
    case "investigate_payment_failures":
      return `Investigate failed payments${amt}${codes}${target}: find them and explain the causes.`;
    case "resolve_payment_failures": {
      const parts = ["find them"];
      if (o.has("diagnose")) parts.push("diagnose causes");
      if (o.has("retry")) parts.push("retry the eligible ones");
      if (o.has("escalate")) parts.push("escalate the rest");
      return `Resolve failed payments${amt}${codes}${target}: ${parts.join(", ")}.`;
    }
    case "compare_products": {
      const rank = { units: "units sold", revenue: "revenue", rating: "rating", price: "price" }[s.rankBy ?? "revenue"];
      const what = s.productIds?.length ? `${s.productIds.length} selected products` : `the top ${s.topN} ${s.productQuery ? s.productQuery + " " : ""}${(s.category ?? "products").toLowerCase()} by ${rank}`;
      return `Compare ${what} on ${(s.metrics ?? []).map((m) => m.replace("_", " ")).join(", ")}${rangePhrase(s.range)}.`;
    }
    case "sales_report":
      return `Prepare a sales report${s.category ? ` for ${s.category}` : ""}${rangePhrase(s.range)}${o.has("export") ? ` and export it as ${s.exportFormat?.toUpperCase()}` : ""}.`;
    case "inventory_shortages":
      return `Find ${s.category ? s.category.toLowerCase() : "products"} whose stock can't cover paid orders${o.has("restock") ? " and draft restock orders for them" : ""}.`;
    case "navigate": {
      if (s.page === "order") return `Open order #${s.orderNumber}.`;
      const f: string[] = [];
      if (s.orderStatus) f.push(s.orderStatus.replace("_", " "));
      if (s.method) f.push(s.method === "upi" ? "UPI" : s.method);
      if (s.category) f.push(s.category.toLowerCase());
      if (s.productQuery) f.push(s.productQuery);
      if (s.city) f.push(`in ${s.city}`);
      if (s.minAmount) f.push(`over ₹${s.minAmount.toLocaleString("en-IN")}`);
      if (s.maxPrice) f.push(`under ₹${s.maxPrice.toLocaleString("en-IN")}`);
      const pageName = { overview: "the overview", orders: "Orders", order: "the order", payments: "Payments", products: "Products", approvals: "Approvals", audit: "the audit trail", workspace: "the workspace" }[s.page ?? "overview"];
      return `Open ${pageName}${f.length ? ` filtered to ${f.join(", ")}` : ""}${rangePhrase(s.range)}.`;
    }
  }
}

export function rangeToDates(r: NonNullable<Scope["range"]>, now = new Date()) {
  if (r.key) return resolveRange(r.key as RangeKey, now);
  return { from: new Date(r.from!), to: new Date(r.to!), label: r.label };
}
