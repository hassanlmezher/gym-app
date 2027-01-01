import {
  pgTable,
  serial,
  text,
  integer,
  smallint,
  numeric,
  boolean,
  date,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { ExerciseSlot } from "@/lib/program-data";
import type { PowerliftingSettings, Program } from "@/lib/powerlifting";
import type { TrainingTarget } from "@/lib/powerlifting-progress";

export const exercises = pgTable(
  "exercises",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    bodyPart: text("body_part").notNull(), // upper | lower | core
    category: text("category").notNull(), // press | pull | squat | hinge
    pattern: text("pattern").notNull(), // drives the demo animation
    notes: text("notes"),
    isMainLift: boolean("is_main_lift").notNull().default(false),
    addedWeight: boolean("added_weight").notNull().default(false),
    perHand: boolean("per_hand").notNull().default(false),
  },
  (t) => [uniqueIndex("exercises_slug_idx").on(t.slug)],
);

export const programDays = pgTable(
  "program_days",
  {
    id: serial("id").primaryKey(),
    program: text("program").$type<Program>().notNull().default("powerbuilding"),
    dayOfWeek: smallint("day_of_week").notNull(), // 0 Sun … 6 Sat
    name: text("name").notNull(),
    split: text("split").notNull(), // Push | Pull | Legs | Upper | Lower | Rest
    focus: text("focus").notNull(),
    note: text("note"),
    /** ordered exercise slots with prescribed sets/reps/rest */
    slots: jsonb("slots").$type<ExerciseSlot[]>().notNull(),
  },
  (t) => [uniqueIndex("program_days_program_dow_idx").on(t.program, t.dayOfWeek)],
);

export const setLogs = pgTable(
  "set_logs",
  {
    id: serial("id").primaryKey(),
    programDayId: integer("program_day_id")
      .notNull()
      .references(() => programDays.id),
    exerciseId: integer("exercise_id")
      .notNull()
      .references(() => exercises.id),
    date: date("date").notNull(),
    setNumber: smallint("set_number").notNull(),
    weightKg: numeric("weight_kg", { precision: 6, scale: 2, mode: "number" }).notNull(),
    reps: smallint("reps").notNull(),
    isTopSet: boolean("is_top_set").notNull().default(false),
    trainingTarget: jsonb("training_target").$type<TrainingTarget>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("set_logs_unique_idx").on(t.date, t.programDayId, t.exerciseId, t.setNumber),
    index("set_logs_exercise_date_idx").on(t.exerciseId, t.date),
  ],
);

export const bodyweightLogs = pgTable(
  "bodyweight_logs",
  {
    id: serial("id").primaryKey(),
    date: date("date").notNull(),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2, mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("bodyweight_logs_date_idx").on(t.date)],
);

export const abCycleState = pgTable("ab_cycle_state", {
  id: smallint("id").primaryKey().default(1), // single row
  pointer: text("pointer").notNull().default("A"), // next circuit to do: A | B | C
  lastCompletedDate: date("last_completed_date"),
  lastCompletedKey: text("last_completed_key"),
  /** every day the abs were done: date → circuit */
  history: jsonb("history").$type<Record<string, string>>().notNull().default({}),
  /** sets done per move: date → move name → count */
  setCounts: jsonb("set_counts").$type<Record<string, Record<string, number>>>().notNull().default({}),
});

/** single-row app settings: program start (drives deload weeks) + meet date */
export const appSettings = pgTable("app_settings", {
  id: smallint("id").primaryKey().default(1),
  programStart: date("program_start").notNull(),
  activeProgram: text("active_program").$type<Program>().notNull().default("powerbuilding"),
  powerlifting: jsonb("powerlifting").$type<PowerliftingSettings>(),
  meetDate: date("meet_date"),
  timezone: text("timezone").notNull().default("Asia/Beirut"),
  /** deloads taken by hand: [{ from, to }] (YYYY-MM-DD, inclusive) */
  deloads: jsonb("deloads").$type<{ from: string; to: string }[]>().notNull().default([]),
});

export type Exercise = typeof exercises.$inferSelect;
export type ProgramDay = typeof programDays.$inferSelect;
export type SetLog = typeof setLogs.$inferSelect;
export type BodyweightLog = typeof bodyweightLogs.$inferSelect;
