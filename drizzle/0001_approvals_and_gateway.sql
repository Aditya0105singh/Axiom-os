ALTER TABLE "approvals" ADD COLUMN "kind" text DEFAULT 'retry_gate' NOT NULL;--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN "payload" jsonb;--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN "decision_note" text;--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN "child_run_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "gateway_idem_uq" ON "gateway_attempts" USING btree ("idempotency_key");