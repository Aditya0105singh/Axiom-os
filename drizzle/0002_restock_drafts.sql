CREATE TABLE "restock_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost" numeric(12, 2) NOT NULL,
	"reason" text NOT NULL,
	"status" text NOT NULL,
	"created_by" text NOT NULL,
	"workflow_run_id" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "restock_drafts" ADD CONSTRAINT "restock_drafts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "restock_product_idx" ON "restock_drafts" USING btree ("product_id");