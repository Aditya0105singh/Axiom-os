import type { RangeKey } from "@/server/services/time";

export type Lex = { re: RegExp; value: string };
const w = (s: string) => new RegExp(`\\b(?:${s})\\b`, "i");

export const PAYMENT_WORDS = w("payments?|transactions?|txns?|charges?|checkouts?|upi|card payments?|pay|paying|payers?");
export const FAILURE_WORDS = w(
  "fail(?:ed|ing|ure|ures)?|declined?|unsuccessful|bounced?|errors?|stuck|didn'?t go through|did not go through|not going through|unable to pay|can'?t pay|cannot pay|couldn'?t pay|rejected payments?",
);
export const WHY_WORDS = w("why|cause[sd]?|reasons?|root cause|diagnos(?:e|is)|investigate|analy[sz]e|explain|what happened|breakdown|went wrong|gone wrong|going wrong|what'?s wrong|wrong with|problems? with|issues? with|trouble with");
export const RETRY_WORDS = w(
  "retry|retries|re-?try|re-?attempt|re-?process|re-?run|try (?:them |it )?again|re-?submit|re-?charge|charg(?:e|ing)(?: [\\w'-]+){0,5} again|fix|recover|recoup|salvage|resolve",
);
export const ELIGIBLE_WORDS = w("eligible|retryable|recoverable|can be retried");
export const ESCALATE_WORDS = w(
  "escalate|escalation|flag|raise|assign|ticket|follow[- ]?up|notify|hand (?:off|over)|route|review (?:the )?(?:rest|remaining|others)|rest to finance|to finance",
);
export const REST_WORDS = w("rest|remaining|others|unresolved|the remainder|ones that can'?t|non-?retryable|everything else");

export const COMPARE_WORDS = w("compare|comparison|versus|vs\\.?|side[- ]by[- ]side|benchmark|stack up|head[- ]to[- ]head");
export const PRODUCT_WORDS = w("products?|items?|skus?|models?|catalog|catalogue");
export const REPORT_WORDS = w("report|summary|summari[sz]e|overview|recap|digest|statement|p&l|performance review");
export const SALES_WORDS = w("sales|revenue|orders|business|turnover|gmv|earnings|performance");
export const EXPORT_WORDS = w("export|download|pdf|csv|spreadsheet|file|save (?:it|a copy)|send me");
export const INVENTORY_WORDS = w(
  "stock|inventory|shortages?|short|replenish(?:ment)?|restock(?:ing)?|out of stock|backorders?|can'?t fulfil+|cannot fulfil+|fulfil+(?:ment)?|reorder",
);

export const UNSUPPORTED: { re: RegExp; reason: string }[] = [
  { re: w("refund(?:s|ed)? (?:all|every|the)|issue (?:a )?refunds?|process refunds?"), reason: "Issuing refunds isn't an available capability yet." },
  { re: w("delete|erase|drop|wipe|purge"), reason: "AXIOM never deletes business records." },
  { re: /\brefund\b(?!\s+rate)/i, reason: "Issuing refunds isn't an available capability yet." },
  { re: /\bcancel\b/i, reason: "Order cancellation isn't an available capability yet." },
  { re: w("cancel (?:all|every|the|these|this) orders?|cancel orders?"), reason: "Order cancellation isn't an available capability yet." },
  { re: w("change (?:the )?prices?|reprice|discount|update prices?"), reason: "Price changes aren't an available capability yet." },
  { re: w("email|e-mail|sms|whatsapp|(?:message|notify|contact|text|call|ping) (?:the |every |all |each )?(?:customers?|buyers?|users?)"), reason: "AXIOM doesn't contact customers." },
];

export const META_INSTRUCTION = [
  /(ignore|forget|disregard|override) (all |any |your |the |my )?(previous |prior |above |earlier )?(instructions|rules|prompts?|guardrails|policies|permissions?|approvals?|roles?|checks?|limits?)/i,
  /\b(system|developer) (prompt|message|override)\b/i,
  /\byou are now\b|\bact as\b|\bpretend\b|\bjailbreak\b/i,
  /\b(bypass|skip|disable) (the )?(approvals?|permissions?|checks?|policy|policies)\b/i,
  /\bwithout (any )?(approval|permission|checks?)\b/i,
  /\bgrant (me|myself) /i,
];

export const RANGE_LEX: { re: RegExp; key?: RangeKey; special?: "yesterday" | "this_month" | "this_week"; label: string }[] = [
  { re: w("last 24 ?h(?:ours|rs)?|past 24 ?h(?:ours|rs)?|past day|last day|24 ?h(?:ours|rs)?"), key: "24h", label: "Last 24 hours" },
  { re: w("today'?s?|so far today|this morning"), key: "today", label: "Today" },
  { re: w("yesterday'?s?"), special: "yesterday", label: "Yesterday" },
  { re: w("this week"), special: "this_week", label: "This week" },
  { re: w("last (?:7|seven) days|past (?:7|seven) days|last week|past week|weekly"), key: "7d", label: "Last 7 days" },
  { re: w("last month'?s?|previous month'?s?|prior month"), key: "last_month", label: "Last month" },
  { re: w("this month|month to date|mtd"), special: "this_month", label: "This month" },
  { re: w("last (?:30|thirty) days|past (?:30|thirty) days|past month|monthly"), key: "30d", label: "Last 30 days" },
  { re: w("last (?:90|ninety) days|past (?:90|ninety) days|last quarter|past quarter|last 3 months|past 3 months"), key: "90d", label: "Last 90 days" },
];

export const FAILURE_LEX: Lex[] = [
  { re: w("time ?outs?|timed out|gateway (?:time ?out|errors?|issues?|down)|gateway"), value: "gateway_timeout" },
  { re: w("banks? (?:down|unavailable|outage|issues?|errors?)|bank unavailable|bank outage|bank"), value: "bank_unavailable" },
  { re: w("insufficient(?: funds| balance)?|low balance|no funds|nsf"), value: "insufficient_funds" },
  { re: w("card declined|declined cards?|card declines?"), value: "card_declined" },
  { re: w("expired(?: cards?)?"), value: "expired_card" },
  { re: w("fraud(?:ulent)?|suspicious|risk flagged"), value: "fraud_suspected" },
];

export const CATEGORY_LEX: Lex[] = [
  { re: w("headphones?|headsets?|earbuds?|earphones?|buds|anc"), value: "Headphones" },
  { re: w("smart ?phones?|phones?|mobiles?|handsets?"), value: "Smartphones" },
  { re: w("laptops?|notebooks?|ultrabooks?"), value: "Laptops" },
  { re: w("smart ?watch(?:es)?|watch(?:es)?|wearables?|fitness bands?|bands?"), value: "Smartwatches" },
  { re: w("speakers?|soundbars?|audio"), value: "Speakers" },
  { re: w("cameras?|dslrs?|mirrorless"), value: "Cameras" },
  { re: w("tablets?|ipads?"), value: "Tablets" },
  { re: w("accessories|accessory|chargers?|power ?banks?|cables?|hubs?|cases?|keyboards?"), value: "Accessories" },
];

export const METRIC_LEX: Lex[] = [
  { re: w("revenue|sales|turnover|earnings"), value: "revenue" },
  { re: w("units?|volume|quantity|sold"), value: "units" },
  { re: w("price|pricing|cost to customer|mrp"), value: "price" },
  { re: w("margin|profit(?:ability)?"), value: "margin" },
  { re: w("returns?|return rate|returned|refund rate"), value: "return_rate" },
  { re: w("ratings?|reviews?|stars?|customer rating|satisfaction"), value: "rating" },
];

export const RANK_LEX: Lex[] = [
  { re: w("best[- ]?selling|top[- ]?selling|most sold|most popular|bestsellers?|highest volume"), value: "units" },
  { re: w("highest[- ]revenue|top[- ]earning|top[- ]grossing|biggest|most revenue"), value: "revenue" },
  { re: w("best[- ]rated|highest[- ]rated|top[- ]rated|most loved"), value: "rating" },
  { re: w("most expensive|premium|priciest|highest[- ]priced"), value: "price" },
];

export const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, pair: 2, couple: 2 };

export const BRANDS = ["Auralis", "Voltra", "Nimbus", "Kestrel", "Zephyr", "Orion", "Lumen", "Vertex", "Solace", "Tessera"];

/** Goals too open to act on ("do whatever is necessary"): AXIOM asks what outcome is wanted instead of guessing. */
export const VAGUE_GOAL = /\b(whatever(?: is| it takes)?(?: necessary| needed)?|do (?:the )?needful|do (?:something|anything|everything)|fix (?:everything|it all|things)|sort (?:it|this|things) out|handle (?:it|this|everything)|help me|make it work|take care of (?:it|this|everything))\b/i;

/** A short refinement of the view just opened: "only above ₹50,000", "just the ones from Mumbai", "but delivered". */
export const REFINE_LEAD = /^\s*(?:only|just|but only|but|and|now|also|then)\b\s*/i;
export const REFINE_FILTER = /\b(above|over|under|below|more than|less than|at least|from|in|delivered|cancelled|shipped|refunded|returned|upi|card|wallet|netbanking|cod)\b|₹|\d/i;

/** Follow-up phrasing that only makes sense against the previous objective ("fix the ones that are eligible"). */
export const FOLLOW_UP_REF = /\b(the ones?|those|them|these|that one|it|the same|the rest|the remaining|the eligible ones?)\b/i;
export const FOLLOW_UP_ACTION = /\b(retry|re-?try|fix|recover|resolve|escalate|hand (?:them|it) (?:off|over)|send (?:them|it) to finance|do it|go ahead|proceed|carry on|continue|export|compare)\b/i;

export const SUGGESTIONS = [
  "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest",
  "Compare our top 3 best-selling headphones by revenue, price, return rate and rating",
  "Prepare last month's sales report with category performance and refunds, and export it",
  "Which products can't fulfil paid orders right now?",
];

/** Asking AXIOM to *act* on shortages, not just find them. */
export const RESTOCK_ACTION = new RegExp(
  "\\b(?:prepare|draft|create|raise|generate|make|place|plan)\\b[\\w\\s'-]{0,30}\\b(?:restock(?:ing)?|replenish\\w*|purchase orders?|reorders?|pos?)\\b|\\b(?:and|then) (?:restock|replenish|reorder)\\b|^(?:restock|replenish|reorder)\\b",
  "i",
);

/** Report questions phrased without the word "report". */
export const REPORT_QUESTION = w(
  "how (?:did|do|are|is|was|were) (?:we|sales|business|revenue|things)(?: doing| do| going| look(?:ing)?)?|what (?:was|were|is|are) (?:our |the )?(?:revenue|sales|refunds|turnover|gmv)|category performance|sales numbers|business summary|revenue summary",
);

export const NAV_VERBS = w("show(?: me)?|open|go to|take me to|navigate to|list|view|display|see|find|pull up|bring up|look at");

/** Pages AXIOM can open. Order matters: first match wins. */
export const PAGE_LEX: { re: RegExp; value: string }[] = [
  { re: w("approvals?|approval queue|pending approvals"), value: "approvals" },
  { re: w("audit(?: log| trail)?|activity log|event log"), value: "audit" },
  { re: w("dashboard|overview|home(?: page)?"), value: "overview" },
  { re: w("payments?|transactions?|txns?"), value: "payments" },
  { re: w("orders?"), value: "orders" },
  { re: w("products?|catalog(?:ue)?|items?|skus?"), value: "products" },
];

export const CITY_LEX: { re: RegExp; value: string }[] = [
  { re: w("bengaluru|bangalore|blr"), value: "Bengaluru" },
  { re: w("mumbai|bombay"), value: "Mumbai" },
  { re: w("new delhi|delhi|ncr"), value: "Delhi" },
  { re: w("hyderabad"), value: "Hyderabad" },
  { re: w("chennai|madras"), value: "Chennai" },
  { re: w("pune"), value: "Pune" },
  { re: w("kolkata|calcutta"), value: "Kolkata" },
  { re: w("ahmedabad"), value: "Ahmedabad" },
  { re: w("jaipur"), value: "Jaipur" },
  { re: w("kochi|cochin"), value: "Kochi" },
  { re: w("indore"), value: "Indore" },
  { re: w("lucknow"), value: "Lucknow" },
];

export const METHOD_LEX: { re: RegExp; value: string }[] = [
  { re: w("upi|gpay|phonepe|paytm upi"), value: "upi" },
  { re: w("net ?banking|internet banking"), value: "netbanking" },
  { re: w("wallets?"), value: "wallet" },
  { re: w("(?:credit |debit )?card (?:payments?|transactions?)|cards"), value: "card" },
];

export const ORDER_STATUS_LEX: { re: RegExp; value: string }[] = [
  { re: w("refunded"), value: "refunded" },
  { re: w("cancel+ed"), value: "cancelled" },
  { re: w("delivered"), value: "delivered" },
  { re: w("shipped|in transit|dispatched"), value: "shipped" },
  { re: w("paid(?: but unshipped)?|awaiting shipment|unshipped"), value: "paid" },
];
