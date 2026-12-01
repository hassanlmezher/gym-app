ALTER TABLE "ab_cycle_state" ADD COLUMN "history" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
UPDATE "ab_cycle_state" SET "history" = jsonb_build_object("last_completed_date"::text, "last_completed_key") WHERE "last_completed_date" IS NOT NULL AND "last_completed_key" IS NOT NULL;
