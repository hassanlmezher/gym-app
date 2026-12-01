/**
 * Beast Powerlifting Program — source of truth for the seed.
 * Transcribed from the "Beast Powerlifting Program" doc. Edit here, then run `npm run db:seed`.
 */

export type BodyPart = "upper" | "lower" | "core";
export type Pattern =
  | "bench"
  | "incline-bench"
  | "db-press"
  | "incline-db-press"
  | "ohp"
  | "pushdown"
  | "overhead-ext"
  | "lateral-raise"
  | "pullup"
  | "barbell-row"
  | "pendlay-row"
  | "lat-pulldown"
  | "machine-row"
  | "cable-row"
  | "face-pull"
  | "curl"
  | "hammer-curl"
  | "squat"
  | "deadlift"
  | "rdl"
  | "leg-press"
  | "leg-curl"
  | "seated-leg-curl"
  | "leg-extension"
  | "calf-raise"
  | "split-squat";

export type Category = "press" | "pull" | "squat" | "hinge";

export interface ExerciseSeed {
  slug: string;
  name: string;
  bodyPart: BodyPart;
  category: Category;
  pattern: Pattern;
  notes?: string;
  /** Big-3 + weighted pull-up: tracked on the PR board */
  isMainLift?: boolean;
  /** Load is added weight (belt) rather than total load */
  addedWeight?: boolean;
  /** Logged per hand (dumbbells) */
  perHand?: boolean;
}

export type SetKind = "top" | "backoff" | "work";

export interface SetPrescription {
  kind: SetKind;
  repMin: number;
  repMax: number;
  restSec: number;
}

export interface ExerciseSlot {
  exercise: string; // slug
  note?: string;
  sets: SetPrescription[];
}

export type Split = "Push" | "Pull" | "Legs" | "Upper" | "Lower" | "Rest";

export interface ProgramDaySeed {
  dayOfWeek: number; // 0 = Sunday … 6 = Saturday (JS getDay)
  name: string; // "Monday"
  split: Split;
  focus: string; // "Bench Day"
  note?: string;
  slots: ExerciseSlot[];
}

export const EXERCISES: ExerciseSeed[] = [
  { slug: "bench-press", name: "Barbell Bench Press", bodyPart: "upper", category: "press", pattern: "bench", isMainLift: true, notes: "Shoulder blades pinned, feet driving. Touch, pause, press." },
  { slug: "incline-db-press", name: "Incline Dumbbell Press", bodyPart: "upper", category: "press", pattern: "incline-db-press", perHand: true },
  { slug: "db-shoulder-press", name: "Dumbbell Shoulder Press", bodyPart: "upper", category: "press", pattern: "ohp", perHand: true },
  { slug: "cable-pushdown", name: "Cable Triceps Pushdowns", bodyPart: "upper", category: "press", pattern: "pushdown" },
  { slug: "cable-lateral-raise", name: "Cable Lateral Raises", bodyPart: "upper", category: "press", pattern: "lateral-raise" },
  // Dropped from the program (doc rev 16+): kept so past sessions still show in History.
  { slug: "weighted-pullup", name: "Weighted Pull-Ups", bodyPart: "upper", category: "pull", pattern: "pullup", addedWeight: true, notes: "Log the weight on the belt. Dead hang to chin over bar." },
  { slug: "barbell-row", name: "Barbell Row", bodyPart: "upper", category: "pull", pattern: "barbell-row" },
  { slug: "pendlay-row", name: "Pendlay Row", bodyPart: "upper", category: "pull", pattern: "pendlay-row", isMainLift: true, notes: "Back flat, bar dead-stops on the floor every rep. Explode it into the lower ribs." },
  { slug: "lat-pulldown", name: "Lat Pulldown", bodyPart: "upper", category: "pull", pattern: "lat-pulldown", notes: "Chest up, pull the bar to the top of the chest, elbows drive down to the ribs." },
  { slug: "machine-row", name: "Machine Row", bodyPart: "upper", category: "pull", pattern: "machine-row" },
  { slug: "face-pull", name: "Face Pulls", bodyPart: "upper", category: "pull", pattern: "face-pull" },
  { slug: "db-curl", name: "Dumbbell Curls", bodyPart: "upper", category: "pull", pattern: "curl", perHand: true },
  { slug: "squat", name: "Squat", bodyPart: "lower", category: "squat", pattern: "squat", isMainLift: true, notes: "Brace, sit between the hips, break parallel. Leave one rep in the tank." },
  { slug: "rdl", name: "Romanian Deadlift", bodyPart: "lower", category: "hinge", pattern: "rdl" },
  { slug: "leg-press", name: "Leg Press", bodyPart: "lower", category: "squat", pattern: "leg-press" },
  { slug: "seated-leg-curl", name: "Seated Leg Curls", bodyPart: "lower", category: "hinge", pattern: "seated-leg-curl" },
  { slug: "standing-calf-raise", name: "Standing Calf Raises", bodyPart: "lower", category: "squat", pattern: "calf-raise" },
  { slug: "incline-bench", name: "Incline Bench Press", bodyPart: "upper", category: "press", pattern: "incline-bench" },
  { slug: "flat-db-bench", name: "Flat Dumbbell Bench Press", bodyPart: "upper", category: "press", pattern: "db-press", perHand: true },
  { slug: "single-arm-cable-row", name: "Single-Arm Cable Row", bodyPart: "upper", category: "pull", pattern: "cable-row" },
  { slug: "overhead-triceps-ext", name: "Overhead Triceps Extension", bodyPart: "upper", category: "press", pattern: "overhead-ext" },
  { slug: "hammer-curl", name: "Hammer Curls", bodyPart: "upper", category: "pull", pattern: "hammer-curl", perHand: true },
  { slug: "deadlift", name: "Deadlift", bodyPart: "lower", category: "hinge", pattern: "deadlift", isMainLift: true, notes: "Wedge in, push the floor away, lock out with the glutes. Controlled down." },
  { slug: "bulgarian-split-squat", name: "Bulgarian Split Squats", bodyPart: "lower", category: "squat", pattern: "split-squat", perHand: true },
  { slug: "leg-extension", name: "Leg Extensions", bodyPart: "lower", category: "squat", pattern: "leg-extension" },
  { slug: "leg-curl", name: "Leg Curls", bodyPart: "lower", category: "hinge", pattern: "leg-curl" },
];

const s = (kind: SetKind, n: number, repMin: number, repMax: number, restSec: number): SetPrescription[] =>
  Array.from({ length: n }, () => ({ kind, repMin, repMax, restSec }));

export const PROGRAM_DAYS: ProgramDaySeed[] = [
  {
    dayOfWeek: 1,
    name: "Monday",
    split: "Push",
    focus: "Bench Day",
    slots: [
      { exercise: "bench-press", sets: [...s("top", 1, 2, 4, 240), ...s("backoff", 2, 5, 7, 180)] },
      { exercise: "incline-db-press", sets: s("work", 3, 8, 10, 120) },
      { exercise: "db-shoulder-press", sets: s("work", 3, 8, 10, 120) },
      { exercise: "cable-pushdown", sets: s("work", 3, 12, 15, 90) },
      { exercise: "cable-lateral-raise", sets: s("work", 4, 12, 15, 90) },
    ],
  },
  {
    dayOfWeek: 2,
    name: "Tuesday",
    split: "Pull",
    focus: "Row Day",
    slots: [
      { exercise: "pendlay-row", sets: [...s("top", 1, 3, 5, 240), ...s("backoff", 3, 6, 8, 180)] },
      { exercise: "lat-pulldown", sets: s("work", 3, 8, 10, 120) },
      { exercise: "machine-row", sets: s("work", 3, 8, 10, 120) },
      { exercise: "face-pull", sets: s("work", 3, 15, 20, 90) },
      { exercise: "db-curl", sets: s("work", 3, 10, 12, 90) },
    ],
  },
  {
    dayOfWeek: 3,
    name: "Wednesday",
    split: "Legs",
    focus: "Squat Day",
    slots: [
      { exercise: "squat", sets: [...s("top", 1, 2, 3, 300), ...s("backoff", 2, 5, 7, 240)] },
      { exercise: "rdl", sets: s("work", 3, 8, 10, 180) },
      { exercise: "leg-press", sets: s("work", 3, 10, 12, 180) },
      { exercise: "seated-leg-curl", sets: s("work", 3, 12, 15, 120) },
      { exercise: "standing-calf-raise", sets: s("work", 4, 12, 15, 90) },
    ],
  },
  {
    dayOfWeek: 4,
    name: "Thursday",
    split: "Rest",
    focus: "Rest Day",
    note: "Full rest.",
    slots: [],
  },
  {
    dayOfWeek: 5,
    name: "Friday",
    split: "Upper",
    focus: "Volume Day",
    slots: [
      { exercise: "incline-bench", sets: [...s("top", 1, 4, 6, 240), ...s("backoff", 3, 6, 8, 180)] },
      { exercise: "lat-pulldown", sets: [...s("top", 1, 6, 8, 180), ...s("backoff", 2, 8, 10, 120)] },
      { exercise: "flat-db-bench", sets: s("work", 3, 10, 12, 120) },
      { exercise: "single-arm-cable-row", sets: s("work", 3, 8, 10, 120) },
      { exercise: "overhead-triceps-ext", sets: s("work", 3, 12, 15, 90) },
      { exercise: "hammer-curl", sets: s("work", 3, 12, 15, 90) },
    ],
  },
  {
    dayOfWeek: 6,
    name: "Saturday",
    split: "Lower",
    focus: "Deadlift Day",
    slots: [
      { exercise: "deadlift", sets: [...s("top", 1, 2, 2, 300), ...s("backoff", 2, 3, 5, 240)] },
      { exercise: "bulgarian-split-squat", note: "Reps per leg", sets: s("work", 3, 8, 10, 180) },
      { exercise: "leg-extension", sets: s("work", 3, 12, 15, 120) },
      { exercise: "leg-curl", sets: s("work", 3, 10, 12, 120) },
    ],
  },
  {
    dayOfWeek: 0,
    name: "Sunday",
    split: "Rest",
    focus: "Rest Day",
    note: "Full rest. Drink your shakes.",
    slots: [],
  },
];

/* ───────────────────────── Ab circuit ───────────────────────── */

export type AbKey = "A" | "B" | "C";
export type AbPattern =
  | "crunch"
  | "bicycle"
  | "reverse-crunch"
  | "situp"
  | "heel-touch"
  | "flutter-kick"
  | "mountain-climber"
  | "russian-twist"
  | "leg-raise";

export interface AbMove {
  zone: "Upper abs" | "Side / obliques" | "Lower abs";
  name: string;
  cue?: string;
  prescription: string; // "3 × AMRAP"
  pattern: AbPattern;
  /** seconds per set, for moves done on the clock */
  seconds?: number;
}

export const AB_DAYS: Record<AbKey, AbMove[]> = {
  A: [
    { zone: "Upper abs", name: "Crunches", cue: "Hands lightly behind head, chin off chest", prescription: "3 × AMRAP", pattern: "crunch" },
    { zone: "Side / obliques", name: "Bicycle Crunches", prescription: "3 × AMRAP each side", pattern: "bicycle" },
    { zone: "Lower abs", name: "Reverse Crunches", cue: "Knees to chest, lift hips off floor", prescription: "3 × AMRAP", pattern: "reverse-crunch" },
  ],
  B: [
    { zone: "Upper abs", name: "Full Sit-Ups", prescription: "3 × AMRAP", pattern: "situp" },
    { zone: "Side / obliques", name: "Heel Touches", cue: "Shoulders up, reach side to side for each heel", prescription: "3 × 30–45 sec", pattern: "heel-touch", seconds: 45 },
    { zone: "Lower abs", name: "Flutter Kicks", prescription: "3 × 30–45 sec", pattern: "flutter-kick", seconds: 45 },
  ],
  C: [
    { zone: "Upper abs", name: "Slow Mountain Climbers", cue: "Controlled, not sprinted", prescription: "3 × AMRAP", pattern: "mountain-climber" },
    { zone: "Side / obliques", name: "Russian Twists", cue: "Feet lifted off floor, no weight", prescription: "3 × AMRAP", pattern: "russian-twist" },
    { zone: "Lower abs", name: "Lying Leg Raises", cue: "Flat on back, legs straight", prescription: "3 × AMRAP", pattern: "leg-raise" },
  ],
};

export const AB_ORDER: AbKey[] = ["A", "B", "C"];

/* ───────────────────────── Rules ───────────────────────── */

export const RULES = {
  /** kg added to a top set once the top of the rep range is hit 2 sessions running */
  incrementUpper: 2.5,
  incrementLower: 5,
  sessionsToProgress: 2,
  /** back-off sets = top set minus ~10–15% */
  backoffFactor: 0.875,
  /** deload every 6th week: −20% top set, drop one set */
  deloadEvery: 6,
  deloadFactor: 0.8,
  /** weekly bodyweight gain that triggers the gentle flag (fraction of bodyweight) */
  gainFlagPct: 0.01,
  gainFlagWeeks: 3,
} as const;

/** "2" for a fixed target, "3–5" for a range. */
export const repRange = (s: { repMin: number; repMax: number }) => (s.repMin === s.repMax ? `${s.repMin}` : `${s.repMin}–${s.repMax}`);
