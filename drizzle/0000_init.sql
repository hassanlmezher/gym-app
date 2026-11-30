CREATE TABLE "ab_cycle_state" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"pointer" text DEFAULT 'A' NOT NULL,
	"last_completed_date" date,
	"last_completed_key" text
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"program_start" date NOT NULL,
	"meet_date" date,
	"timezone" text DEFAULT 'Asia/Beirut' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bodyweight_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"weight_kg" numeric(5, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exercises" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"body_part" text NOT NULL,
	"category" text NOT NULL,
	"pattern" text NOT NULL,
	"notes" text,
	"is_main_lift" boolean DEFAULT false NOT NULL,
	"added_weight" boolean DEFAULT false NOT NULL,
	"per_hand" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "program_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"day_of_week" smallint NOT NULL,
	"name" text NOT NULL,
	"split" text NOT NULL,
	"focus" text NOT NULL,
	"note" text,
	"slots" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "set_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"program_day_id" integer NOT NULL,
	"exercise_id" integer NOT NULL,
	"date" date NOT NULL,
	"set_number" smallint NOT NULL,
	"weight_kg" numeric(6, 2) NOT NULL,
	"reps" smallint NOT NULL,
	"is_top_set" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_program_day_id_program_days_id_fk" FOREIGN KEY ("program_day_id") REFERENCES "public"."program_days"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bodyweight_logs_date_idx" ON "bodyweight_logs" USING btree ("date");--> statement-breakpoint
CREATE UNIQUE INDEX "exercises_slug_idx" ON "exercises" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "program_days_dow_idx" ON "program_days" USING btree ("day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "set_logs_unique_idx" ON "set_logs" USING btree ("date","program_day_id","exercise_id","set_number");--> statement-breakpoint
CREATE INDEX "set_logs_exercise_date_idx" ON "set_logs" USING btree ("exercise_id","date");