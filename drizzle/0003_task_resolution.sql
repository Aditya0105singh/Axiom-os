ALTER TABLE "tasks" ADD COLUMN "resolved_by" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "resolution_note" text;