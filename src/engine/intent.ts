import { z } from "zod";
import { RANGE_KEYS } from "@/server/services/time";

export const GOAL_KINDS = [
  "investigate_payment_failures",
  "resolve_payment_failures",
  "compare_products",
  "sales_report",
  "inventory_shortages",
  "navigate",
] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export const OUTCOMES = ["identify", "diagnose", "check_eligibility", "retry", "escalate", "compare", "aggregate", "export", "find_shortages", "restock", "navigate"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const FAILURE_CODE_VALUES = ["gateway_timeout", "bank_unavailable", "insufficient_funds", "card_declined", "expired_card", "fraud_suspected"] as const;
export const COMPARE_METRICS = ["revenue", "units", "price", "margin", "return_rate", "rating"] as const;
export const RANK_BY = ["revenue", "units", "rating", "price"] as const;
export const NAV_PAGES = ["overview", "orders", "order", "payments", "products", "approvals", "audit", "workspace"] as const;
export const PAYMENT_METHODS = ["upi", "card", "netbanking", "wallet"] as const;
export const ORDER_STATUS_VALUES = ["payment_failed", "paid", "shipped", "delivered", "cancelled", "refunded"] as const;

export const RangeSchema = z.object({
  key: z.enum(RANGE_KEYS).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  label: z.string(),
});

export const ScopeSchema = z.object({
  range: RangeSchema.optional(),
  failureCodes: z.array(z.enum(FAILURE_CODE_VALUES)).optional(),
  paymentIds: z.array(z.string().regex(/^pay_\d+$/)).max(500).optional(),
  orderNumber: z.number().int().positive().optional(),
  category: z.string().optional(),
  productIds: z.array(z.string().regex(/^prd_\d+$/)).max(10).optional(),
  productQuery: z.string().max(80).optional(),
  topN: z.number().int().min(2).max(10).optional(),
  rankBy: z.enum(RANK_BY).optional(),
  metrics: z.array(z.enum(COMPARE_METRICS)).optional(),
  exportFormat: z.enum(["csv", "pdf"]).optional(),
  minAmount: z.number().nonnegative().optional(),
  maxPrice: z.number().positive().optional(),
  city: z.string().max(40).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  orderStatus: z.enum(ORDER_STATUS_VALUES).optional(),
  customerQuery: z.string().max(60).optional(),
  page: z.enum(NAV_PAGES).optional(),
});

export const TraceSchema = z.object({ slot: z.string(), value: z.string(), matched: z.string() });

/** The only shape an objective can take after compilation. Validated on every path, whatever produced it. */
export const CompiledIntentSchema = z.object({
  goal: z.enum(GOAL_KINDS),
  outcomes: z.array(z.enum(OUTCOMES)).min(1),
  scope: ScopeSchema,
  summary: z.string().max(240),
  trace: z.array(TraceSchema),
});
export type CompiledIntent = z.infer<typeof CompiledIntentSchema>;

export const ClarificationSchema = z.object({
  question: z.string(),
  slot: z.string(),
  /** Each option appends a phrase to the original objective, which is then recompiled. Transparent and replayable. */
  options: z.array(z.object({ label: z.string(), append: z.string(), scopeChange: z.boolean().optional() })).min(1),
  /** The UI offers a record picker (search by ID, or pick from recent failures) before any option. */
  picker: z.enum(["payment"]).optional(),
});
export type Clarification = z.infer<typeof ClarificationSchema>;

export type CompileResult =
  | { status: "compiled"; intent: CompiledIntent; confidence: number }
  | { status: "clarification"; partial: Partial<CompiledIntent>; clarification: Clarification; confidence: number }
  | { status: "unsupported"; reason: string; suggestions: string[]; confidence: number; code?: "empty" | "capability_missing" | "no_match" }
  | { status: "rejected"; reason: string; confidence: number };

/** Structured application context sent by the client. Identity never comes from here. */
export const ContextSchema = z.object({
  route: z.string().max(200).default("/"),
  selection: z
    .array(z.object({ type: z.enum(["order", "payment", "product"]), id: z.string().max(40) }))
    .max(50)
    .default([]),
  filters: z.record(z.string(), z.string().max(80)).default({}),
  /** The objective the user ran just before this one, for follow-ups like "fix the ones that are eligible". */
  previous: z.object({ text: z.string().max(400) }).optional(),
});
export type AppContext = z.infer<typeof ContextSchema>;
