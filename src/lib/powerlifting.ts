import { addDays, daysBetween, dowOf, isISODate, weekStart } from "./dates";
import type { ExerciseSlot, SetKind, SetPrescription } from "./program-data";

export type Program = "powerbuilding" | "powerlifting";

export const LIFTS = [
  { slug: "bench-press", label: "Bench", goal: 145 },
  { slug: "squat", label: "Squat", goal: 190 },
  { slug: "deadlift", label: "Sumo deadlift", goal: 240 },
] as const;

type Lift = (typeof LIFTS)[number]["slug"];
export interface PowerliftingSettings {
  start: string;
  maxes: Record<Lift, number>;
  meetDay: 4 | 5 | 6; // Friday, Saturday or Sunday of week 52 (Monday = 0)
}

export function defaultPowerlifting(today: string): PowerliftingSettings {
  const monday = weekStart(today);
  return {
    start: monday === today ? today : addDays(monday, 7),
    maxes: { "bench-press": 90, squat: 127.5, deadlift: 170 },
    meetDay: 4,
  };
}

export function parsePowerlifting(value: unknown): PowerliftingSettings | null {
  if (!value || typeof value !== "object") return null;
  const { start, maxes, meetDay } = value as Partial<PowerliftingSettings>;
  if (!isISODate(start) || !/^20\d{2}-/.test(start) || dowOf(start) !== 1 || addDays(start, 0) !== start) return null;
  if (!maxes || !LIFTS.every(({ slug }) => Number.isFinite(maxes[slug]) && maxes[slug] >= 20 && maxes[slug] <= 550)) return null;
  if (meetDay !== 4 && meetDay !== 5 && meetDay !== 6) return null;
  return { start, maxes: { ...maxes }, meetDay };
}

export const POWERLIFTING_WEEKS = 52;
export const meetDateFor = (plan: PowerliftingSettings) => addDays(plan.start, (POWERLIFTING_WEEKS - 1) * 7 + plan.meetDay);
export const powerliftingWeek = (start: string, date: string) => Math.floor(daysBetween(start, date) / 7) + 1;

const PHASES = [
  { name: "Base", end: 12 },
  { name: "Strength I", end: 24 },
  { name: "Strength II", end: 36 },
  { name: "Competition practice", end: 48 },
] as const;

export function powerliftingPhase(week: number) {
  if (week === 52) return "Meet week";
  if (week >= 51) return "Taper";
  if (week >= 49) return "Peak";
  return PHASES.find((phase) => week <= phase.end)!.name;
}

export const powerliftingDeload = (week: number) => week >= 1 && week <= 48 && week % 4 === 0;

export function powerliftingEffortCue(rpe: number) {
  const repsLeft = 10 - rpe;
  if (repsLeft < 1) return "Keep the rep clean and avoid an all-out grind";
  if (!Number.isInteger(repsLeft)) return `Aim to have ${Math.floor(repsLeft)}–${Math.ceil(repsLeft)} reps left`;
  return `Keep at least ${repsLeft} ${repsLeft === 1 ? "rep" : "reps"} in the tank`;
}

type Prescription = [sets: number, reps: number, percent: number, rpe: number];
type Loading = {
  single: [percent: number, rpe: number];
  squat: Prescription;
  bench: Prescription;
  deadlift: Prescription;
  benchVolume: Prescription;
  squatVolume: Prescription;
  pausedBench: Prescription;
  sumoPractice: Prescription;
};

const BLOCKS: Loading[] = [
  { single: [82, 6], squat: [4, 5, 70, 7], bench: [4, 5, 70, 7], deadlift: [3, 4, 72, 7], benchVolume: [4, 6, 66, 7], squatVolume: [3, 5, 65, 6], pausedBench: [3, 5, 62, 6], sumoPractice: [2, 3, 64, 6] },
  { single: [85, 7], squat: [4, 4, 74, 7.5], bench: [4, 4, 74, 7.5], deadlift: [3, 4, 74, 7.5], benchVolume: [4, 5, 69, 7], squatVolume: [3, 4, 68, 6.5], pausedBench: [3, 4, 65, 6.5], sumoPractice: [3, 2, 67, 6] },
  { single: [87, 7.5], squat: [4, 3, 78, 8], bench: [4, 3, 78, 8], deadlift: [3, 3, 77, 8], benchVolume: [4, 4, 72, 7], squatVolume: [3, 3, 70, 7], pausedBench: [3, 3, 68, 6.5], sumoPractice: [3, 2, 69, 6] },
  { single: [89, 8], squat: [3, 2, 81, 8], bench: [4, 2, 80, 8], deadlift: [3, 2, 79, 8], benchVolume: [3, 3, 74, 7], squatVolume: [3, 2, 72, 7], pausedBench: [3, 3, 68, 6.5], sumoPractice: [2, 2, 70, 6] },
];

const liftSets = ([n, reps, percent, rpe]: Prescription, restSec: number, kind: SetKind = "work"): SetPrescription[] =>
  Array.from({ length: n }, () => ({ kind, repMin: reps, repMax: reps, restSec, percent, rpe }));

const NAMES: Record<Lift, string> = {
  squat: "Competition Squat",
  "bench-press": "Competition Bench",
  deadlift: "Sumo Deadlift",
};

const CUES: Record<Lift, string> = {
  squat: "Wait for Squat and Rack. Hip crease below the top of the knee. Use safeties or spotters.",
  "bench-press": "Practice Start, Press and Rack. Pause motionless on the chest. Use a spotter or safeties.",
  deadlift: "Use your sumo stance and reset each rep. Stand tall with knees locked. Wait for Down, then guide the bar to the floor.",
};

function lift(exercise: Lift, sets: SetPrescription[], name = NAMES[exercise], note = CUES[exercise]): ExerciseSlot {
  return { exercise, name, sets, note };
}

type Accessory = [slug: string, sets: number, repMin: number, repMax: number, rest: number];
const ACCESSORIES: Record<number, Accessory[]> = {
  1: [["seated-leg-curl", 3, 8, 12, 90]],
  2: [["machine-row", 3, 8, 12, 120], ["lat-pulldown", 2, 8, 12, 120]],
  4: [["lat-pulldown", 3, 8, 12, 120], ["cable-pushdown", 3, 10, 15, 90]],
  5: [["seated-leg-curl", 2, 8, 12, 90]],
  6: [["leg-press", 2, 8, 10, 120], ["machine-row", 2, 8, 12, 120]],
};

function accessories(day: number, deload: boolean, specific: boolean): ExerciseSlot[] {
  return (ACCESSORIES[day] ?? []).map(([exercise, n, repMin, repMax, restSec]) => ({
    exercise,
    sets: Array.from({ length: deload ? 1 : specific ? Math.max(1, n - 1) : n }, () => ({
      kind: "work", repMin, repMax, restSec, rpe: deload ? 5 : 7,
    })),
  }));
}

export function powerliftingSession(week: number, day: number, meetDay: PowerliftingSettings["meetDay"]):
  { slots: ExerciseSlot[]; focus?: string; note?: string } {
  if (week < 1 || week > POWERLIFTING_WEEKS) {
    return { slots: [], note: week < 1 ? "Your block starts on the Monday shown in the plan." : "Block complete." };
  }
  if (week === 52) {
    const offset = (day + 6) % 7;
    if (offset === meetDay) {
      const attempts = ([["squat", 420], ["bench-press", 360], ["deadlift", 420]] as const).map(([slug, rest]) =>
        lift(slug, [...liftSets([1, 1, 88, 8], rest, "top"), ...liftSets([1, 1, 95, 9], rest, "top"), ...liftSets([1, 1, 100, 9.5], rest, "top")]),
      );
      return { slots: attempts, focus: "Meet or mock meet" };
    }
    if (offset === meetDay - 4) {
      return { slots: [lift("squat", liftSets([2, 1, 65, 5], 180)), lift("bench-press", liftSets([2, 1, 65, 5], 180)), lift("deadlift", liftSets([1, 1, 60, 5], 180))], focus: "Final technique session" };
    }
    return { slots: [], note: offset < meetDay ? "Rest before the platform." : "Recover after the platform." };
  }

  if (week >= 49) {
    const top: Prescription = week === 49 ? [1, 1, 90, 8] : week === 50 ? [1, 1, 89, 8] : [1, 1, 85, 7];
    const back: Prescription = week === 49 ? [3, 2, 78, 7.5] : week === 50 ? [2, 2, 75, 7] : [1, 2, 70, 6];
    const prime = (slug: Lift) => lift(slug, [...liftSets(top, 300, "top"), ...liftSets(back, 240, "backoff")]);
    if (day === 1) return { slots: [prime("squat"), prime("bench-press")], focus: week === 50 ? "Opener rehearsal" : "Squat and bench singles" };
    if (day === 4) return { slots: [lift("bench-press", liftSets(week === 51 ? [2, 2, 62, 6] : [3, 3, 69, 7], 180))] };
    if (day === 5) return { slots: [prime("deadlift")], focus: week === 50 ? "Sumo opener rehearsal" : "Sumo single" };
    if (day === 6 && week < 51) return { slots: [lift("squat", liftSets([2, 2, 65, 6], 180)), lift("bench-press", liftSets([2, 2, 65, 6], 180))] };
    return { slots: [], note: "Recover for the next competition-lift session." };
  }

  const block = BLOCKS[Math.floor((week - 1) / 12)];
  const wave = (week - 1) % 4;
  const deload = powerliftingDeload(week);
  const weight = (prescription: Prescription): Prescription => {
    const [sets, reps, percent, rpe] = prescription;
    return deload ? [Math.ceil(sets / 2), Math.min(reps, 3), percent - 10, 6] :
      [sets, reps, percent + wave * 2, rpe];
  };
  const primary = (slug: Lift, prescription: Prescription) => {
    const [percent, rpe] = block.single;
    const checkIn = week % 12 === 11;
    const top = liftSets([1, 1, checkIn ? Math.max(88, percent + 2) : percent + wave, checkIn ? 8 : Math.min(8, rpe + wave * 0.5)], 300, "top");
    return lift(slug, [...(deload ? [] : top), ...liftSets(weight(prescription), 240, deload ? "work" : "backoff")]);
  };
  const sessions: Record<number, () => ExerciseSlot[]> = {
    1: () => [primary("squat", block.squat), primary("bench-press", block.bench)],
    2: () => [lift("deadlift", liftSets(weight(block.sumoPractice), 180), "Sumo Technique", "Reset every rep and match your competition stance. Keep every rep fast.")],
    4: () => [lift("bench-press", liftSets(weight(block.benchVolume), 210))],
    5: () => [primary("deadlift", block.deadlift)],
    6: () => [lift("squat", liftSets(weight(block.squatVolume), 210)),
      lift("bench-press", liftSets(weight(block.pausedBench), 180), "Long-Pause Bench", "Pause for two full seconds on the chest. Keep your setup the same as competition bench.")],
  };
  return { slots: [...(sessions[day]?.() ?? []), ...accessories(day, deload, week > 36)] };
}
