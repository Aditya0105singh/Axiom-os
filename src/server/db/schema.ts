import {
  pgTable,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  real,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/* ───────────────────────── Business domain ───────────────────────── */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role", { enum: ["analyst", "ops_manager", "finance_manager"] }).notNull(),
  title: text("title").notNull(),
});

export const customers = pgTable("customers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  city: text("city").notNull(),
  segment: text("segment", { enum: ["new", "regular", "vip"] }).notNull(),
  // Free-text field written by support agents. Treated as untrusted data by the engine.
  note: text("note"),
  createdAt: ts("created_at").notNull(),
});

export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    sku: text("sku").notNull().unique(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    brand: text("brand").notNull(),
    price: money("price").notNull(),
    cost: money("cost").notNull(),
    rating: real("rating").notNull(),
    reviewCount: integer("review_count").notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("products_category_idx").on(t.category)],
);

export const inventory = pgTable("inventory", {
  productId: text("product_id")
    .primaryKey()
    .references(() => products.id),
  onHand: integer("on_hand").notNull(),
  reserved: integer("reserved").notNull(),
  reorderPoint: integer("reorder_point").notNull(),
  version: integer("version").notNull().default(1),
  updatedAt: ts("updated_at").notNull(),
});

export const ORDER_STATUSES = [
  "pending",
  "payment_failed",
  "paid",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    number: integer("number").notNull().unique(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    status: text("status", { enum: ORDER_STATUSES }).notNull(),
    total: money("total").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [
    index("orders_created_idx").on(t.createdAt),
    index("orders_status_idx").on(t.status),
    index("orders_customer_idx").on(t.customerId),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    qty: integer("qty").notNull(),
    unitPrice: money("unit_price").notNull(),
    returnedQty: integer("returned_qty").notNull().default(0),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_product_idx").on(t.productId)],
);

export const PAYMENT_STATUSES = ["succeeded", "failed", "retry_pending", "refunded"] as const;
export const FAILURE_CODES = [
  "gateway_timeout",
  "bank_unavailable",
  "insufficient_funds",
  "card_declined",
  "expired_card",
  "fraud_suspected",
] as const;

export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    amount: money("amount").notNull(),
    method: text("method", { enum: ["upi", "card", "netbanking", "wallet"] }).notNull(),
    status: text("status", { enum: PAYMENT_STATUSES }).notNull(),
    failureCode: text("failure_code", { enum: FAILURE_CODES }),
    retryCount: integer("retry_count").notNull().default(0),
    gatewayRef: text("gateway_ref"),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull(),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [
    index("payments_created_idx").on(t.createdAt),
    index("payments_status_idx").on(t.status),
    index("payments_order_idx").on(t.orderId),
  ],
);

export const tasks = pgTable("tasks", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  kind: text("kind", { enum: ["payment_review", "inventory_review", "general"] }).notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  status: text("status", { enum: ["open", "resolved"] }).notNull(),
  assigneeRole: text("assignee_role"),
  createdBy: text("created_by").notNull(),
  workflowRunId: text("workflow_run_id"),
  createdAt: ts("created_at").notNull(),
  resolvedBy: text("resolved_by"),
  resolvedAt: ts("resolved_at"),
  resolutionNote: text("resolution_note"),
});

export const restockDrafts = pgTable(
  "restock_drafts",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    quantity: integer("quantity").notNull(),
    unitCost: money("unit_cost").notNull(),
    reason: text("reason").notNull(),
    status: text("status", { enum: ["draft", "submitted", "discarded"] }).notNull(),
    createdBy: text("created_by").notNull(),
    workflowRunId: text("workflow_run_id"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("restock_product_idx").on(t.productId)],
);

export const reports = pgTable("reports", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  params: jsonb("params").notNull(),
  data: jsonb("data").notNull(),
  workflowRunId: text("workflow_run_id"),
  createdAt: ts("created_at").notNull(),
});

/* ───────────────────────── Intent engine ───────────────────────── */

export const intentRequests = pgTable("intent_requests", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  text: text("text").notNull(),
  context: jsonb("context").notNull(),
  compiled: jsonb("compiled"),
  status: text("status", { enum: ["compiled", "clarification", "unsupported", "rejected"] }).notNull(),
  confidence: real("confidence"),
  provider: text("provider").notNull(),
  createdAt: ts("created_at").notNull(),
});

export const workflowPlans = pgTable("workflow_plans", {
  id: text("id").primaryKey(),
  intentId: text("intent_id").notNull(),
  goal: jsonb("goal").notNull(),
  steps: jsonb("steps").notNull(),
  alternatives: jsonb("alternatives").notNull(),
  cost: real("cost").notNull(),
  expanded: integer("expanded").notNull(),
  createdAt: ts("created_at").notNull(),
});

export const RUN_STATUSES = [
  "planned",
  "awaiting_approval",
  "running",
  "succeeded",
  "partially_succeeded",
  "failed",
  "rejected",
  "stale",
] as const;

export const workflowRuns = pgTable("workflow_runs", {
  id: text("id").primaryKey(),
  planId: text("plan_id").notNull(),
  intentId: text("intent_id").notNull(),
  userId: text("user_id").notNull(),
  status: text("status", { enum: RUN_STATUSES }).notNull(),
  preview: jsonb("preview"),
  snapshot: jsonb("snapshot"),
  workspace: jsonb("workspace"),
  summary: jsonb("summary"),
  createdAt: ts("created_at").notNull(),
  updatedAt: ts("updated_at").notNull(),
});

export const workflowSteps = pgTable(
  "workflow_steps",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").notNull(),
    idx: integer("idx").notNull(),
    capability: text("capability").notNull(),
    input: jsonb("input"),
    status: text("status", { enum: ["pending", "running", "succeeded", "failed", "skipped", "blocked"] }).notNull(),
    output: jsonb("output"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    startedAt: ts("started_at"),
    finishedAt: ts("finished_at"),
  },
  (t) => [index("workflow_steps_run_idx").on(t.runId)],
);

export const approvals = pgTable("approvals", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  requestedBy: text("requested_by").notNull(),
  requiredPermission: text("required_permission").notNull(),
  decision: text("decision", { enum: ["pending", "approved", "rejected", "expired"] }).notNull(),
  approverId: text("approver_id"),
  reason: text("reason"),
  kind: text("kind", { enum: ["retry_gate", "retry_handoff"] }).notNull().default("retry_gate"),
  /** Snapshot shown to the approver: exact records, amounts and row versions (the simulation). */
  payload: jsonb("payload"),
  decisionNote: text("decision_note"),
  childRunId: text("child_run_id"),
  createdAt: ts("created_at").notNull(),
  decidedAt: ts("decided_at"),
});

export const auditEvents = pgTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    runId: text("run_id"),
    stepId: text("step_id"),
    actorId: text("actor_id").notNull(),
    action: text("action").notNull(),
    resourceType: text("resource_type"),
    resourceId: text("resource_id"),
    authorization: text("authorization", { enum: ["allowed", "denied", "n/a"] }).notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    verification: text("verification", { enum: ["passed", "failed", "n/a"] }).notNull(),
    detail: text("detail"),
    durationMs: integer("duration_ms"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("audit_run_idx").on(t.runId), index("audit_created_idx").on(t.createdAt)],
);

export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  runId: text("run_id").notNull(),
  capability: text("capability").notNull(),
  result: jsonb("result"),
  createdAt: ts("created_at").notNull(),
});

/** Sandbox payment gateway ledger: the source of truth used for reconciliation. */
export const gatewayAttempts = pgTable(
  "gateway_attempts",
  {
    id: text("id").primaryKey(),
    paymentId: text("payment_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    outcome: text("outcome", { enum: ["succeeded", "declined"] }).notNull(),
    responseLost: boolean("response_lost").notNull().default(false),
    createdAt: ts("created_at").notNull(),
  },
  // Unique key: the gateway can never record two charges for one idempotency key, even under races.
  (t) => [index("gateway_payment_idx").on(t.paymentId), uniqueIndex("gateway_idem_uq").on(t.idempotencyKey)],
);

export const demoSettings = pgTable("demo_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const benchmarkResults = pgTable(
  "benchmark_results",
  {
    runId: text("run_id").notNull(),
    caseId: text("case_id").notNull(),
    category: text("category").notNull(),
    passed: boolean("passed").notNull(),
    detail: jsonb("detail").notNull(),
    durationMs: integer("duration_ms").notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.caseId] })],
);

/** Fixed-window request counters shared by every server instance (serverless-safe rate limiting). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: ts("window_start").notNull(),
  count: integer("count").notNull(),
});

/** Visitor sandboxes (shared database only): each one is a private copy of the scenario data. */
export const sandboxes = pgTable("sandboxes", {
  id: text("id").primaryKey(),
  createdAt: ts("created_at").notNull(),
  lastResetAt: ts("last_reset_at").notNull(),
  lastSeenAt: ts("last_seen_at").notNull(),
});
