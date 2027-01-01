ALTER TABLE "app_settings" ADD COLUMN "active_program" text DEFAULT 'powerbuilding' NOT NULL;
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "powerlifting" jsonb;
--> statement-breakpoint
ALTER TABLE "program_days" ADD COLUMN "program" text DEFAULT 'powerbuilding' NOT NULL;
--> statement-breakpoint
DROP INDEX "program_days_dow_idx";
--> statement-breakpoint
CREATE UNIQUE INDEX "program_days_program_dow_idx" ON "program_days" USING btree ("program","day_of_week");
--> statement-breakpoint
INSERT INTO "program_days" ("program", "day_of_week", "name", "split", "focus", "note", "slots") VALUES
  ('powerlifting', 0, 'Sunday', 'Rest', 'Recovery', 'Full rest.', '[]'),
  ('powerlifting', 1, 'Monday', 'Strength', 'Squat and bench', NULL, '[]'),
  ('powerlifting', 2, 'Tuesday', 'Sumo', 'Sumo technique and upper back', NULL, '[]'),
  ('powerlifting', 3, 'Wednesday', 'Rest', 'Recovery', 'Full rest.', '[]'),
  ('powerlifting', 4, 'Thursday', 'Bench', 'Bench volume', NULL, '[]'),
  ('powerlifting', 5, 'Friday', 'Sumo', 'Primary sumo deadlift', NULL, '[]'),
  ('powerlifting', 6, 'Saturday', 'Skill', 'Squat and pause bench', NULL, '[]')
ON CONFLICT ("program", "day_of_week") DO NOTHING;
