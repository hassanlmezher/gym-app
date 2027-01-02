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
  meetDay: 4 | 5 | 6; // Legacy projected meet weekday
  meetDate?: string | null;
  unilateralStartKg?: number;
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
  const { start, maxes, meetDay, meetDate, unilateralStartKg } = value as Partial<PowerliftingSettings>;
  if (!isISODate(start) || !/^20\d{2}-/.test(start) || addDays(start, 0) !== start) return null;
  if (!maxes || !LIFTS.every(({ slug }) => Number.isFinite(maxes[slug]) && maxes[slug] >= 20 && maxes[slug] <= 550)) return null;
  if (meetDay !== 4 && meetDay !== 5 && meetDay !== 6) return null;
  if (meetDate != null && (!isISODate(meetDate) || !/^20\d{2}-/.test(meetDate) || addDays(meetDate, 0) !== meetDate || meetDate < start)) return null;
  if (unilateralStartKg !== undefined && (!Number.isFinite(unilateralStartKg) || unilateralStartKg < 2.5 || unilateralStartKg > 600)) return null;
  return { start, maxes: { ...maxes }, meetDay, meetDate: meetDate ?? null, unilateralStartKg };
}

const firstFullWeek = (start: string) => dowOf(start) === 1 ? start : addDays(weekStart(start), 7);
export const meetSearchDate = (plan: PowerliftingSettings) => addDays(firstFullWeek(plan.start), 51 * 7 + plan.meetDay - 84);
const trainingWeekFor = (week: number) => week <= 48 ? week : 37 + ((week - 49) % 12);
const weekOf = (start: string, date: string) => Math.max(1, Math.floor(daysBetween(firstFullWeek(start), date) / 7) + 1);
const isDeload = (week: number) => week % 4 === 0;
const phaseFor = (week: number) => ["Build volume", "Build strength", "Heavier strength", "Competition practice"][Math.floor((week - 1) / 12)];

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
  1: [["single-leg-seated-leg-curl", 3, 8, 12, 90], ["single-leg-extension", 2, 8, 10, 120]],
  2: [["machine-row", 3, 8, 12, 120], ["lat-pulldown", 2, 8, 12, 120]],
  4: [["lat-pulldown", 3, 8, 12, 120], ["cable-pushdown", 3, 10, 15, 90]],
  5: [["machine-row", 2, 8, 12, 120]],
  6: [["single-leg-seated-leg-curl", 2, 8, 12, 90]],
};

function accessories(day: number, deload: boolean, specific: boolean): ExerciseSlot[] {
  return (ACCESSORIES[day] ?? []).map(([exercise, n, repMin, repMax, restSec]) => ({
    exercise,
    repsPerLeg: exercise.startsWith("single-leg-"),
    sets: Array.from({ length: deload ? 1 : specific ? Math.max(1, n - 1) : n }, () => ({
      kind: "work", repMin, repMax, restSec, rpe: deload ? 5 : 7,
    })),
  }));
}

function regularSession(week: number, day: number): ExerciseSlot[] {
  const block = BLOCKS[Math.floor((week - 1) / 12)];
  const wave = (week - 1) % 4;
  const deload = isDeload(week);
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
    5: () => [lift("squat", liftSets(weight(block.squatVolume), 210)),
      lift("bench-press", liftSets(weight(block.pausedBench), 180), "Long-Pause Bench", "Pause for two full seconds on the chest. Keep your setup the same as competition bench.")],
    6: () => [primary("deadlift", block.deadlift)],
  };
  return [...(sessions[day]?.() ?? []), ...accessories(day, deload, week > 36)];
}

const ATTEMPT_LIFTS = ["squat", "bench-press", "deadlift"] as const;
type Day = { slots: ExerciseSlot[]; phase: string; split?: string; focus?: string; note?: string; deload?: boolean };

function meetPrep(daysOut: number): Day {
  if (daysOut < 0) return { phase: "Recovery", slots: [], note: "Recover after your meet. Regular training returns eight days after competition." };
  if (daysOut === 0) {
    const slots = ATTEMPT_LIFTS.map((slug) => lift(slug, [
      ...liftSets([1, 1, 88, 8], 360, "top"),
      ...liftSets([1, 1, 95, 9], 360, "top"),
      ...liftSets([1, 1, 100, 9.5], 360, "top"),
    ], NAMES[slug], CUES[slug] + " Treat these as starting bids. Choose each attempt based on how your warm-ups and previous attempts move."));
    return { phase: "Meet day", split: "Meet", focus: "Competition attempts", slots };
  }
  const phase = daysOut > 14 ? "Opener practice" : "Taper";
  const easy = (slug: Lift, percent: number) => lift(slug, liftSets([2, 2, percent, 6], 180));
  const heavy = (slug: Lift, percent: number, backoffs: number) => lift(slug, [
    ...liftSets([1, 1, percent, 8], 300, "top"),
    ...liftSets([backoffs, 2, 72, 7], 240, "backoff"),
  ]);
  switch (daysOut) {
    case 21: return { phase, focus: "Squat and bench opener practice", slots: [heavy("squat", 89, 2), heavy("bench-press", 89, 2)] };
    case 19: return { phase, focus: "Light squat and bench", slots: [easy("squat", 65), easy("bench-press", 67)] };
    case 17: return { phase, focus: "Sumo opener practice", slots: [heavy("deadlift", 89, 2), easy("bench-press", 65)] };
    case 14: return { phase, focus: "Squat and bench, fewer sets", slots: [heavy("squat", 87, 1), heavy("bench-press", 87, 1)] };
    case 11: return { phase, focus: "Light bench practice", slots: [easy("bench-press", 66)] };
    case 9: return { phase, focus: "Last heavier sumo single", slots: [heavy("deadlift", 85, 0)] };
    case 7: return { phase, focus: "Squat and bench singles", slots: [lift("squat", liftSets([2, 1, 75, 6], 180)), lift("bench-press", liftSets([2, 1, 79, 7], 210))] };
    case 4: return { phase, focus: "Final easy technique", slots: ATTEMPT_LIFTS.map((slug) => lift(slug, liftSets([slug === "deadlift" ? 1 : 2, 1, slug === "deadlift" ? 55 : 62, 5], 180))) };
    default: return { phase, slots: [], note: "Rest and recover for the meet." };
  }
}

export function powerliftingDay(plan: PowerliftingSettings, date: string): Day & { week: number } {
  const week = weekOf(plan.start, date);
  if (date < plan.start) return { week: 1, phase: "Upcoming", slots: [], note: "Your first workout is on your start date." };
  if (plan.meetDate) {
    const daysOut = daysBetween(date, plan.meetDate);
    if (daysOut >= -7 && daysOut <= 21) return { week, split: daysOut > 14 ? "Peak" : "Taper", ...meetPrep(daysOut) };
  }
  const trainingWeek = trainingWeekFor(week);
  const day = dowOf(date);
  const weekend = day === 5 ? { split: "Skill", focus: "Light squat and pause bench" } : day === 6 ? { split: "Sumo", focus: "Primary sumo deadlift" } : {};
  return { week, phase: phaseFor(trainingWeek), deload: isDeload(trainingWeek), slots: regularSession(trainingWeek, day), ...weekend };
}
