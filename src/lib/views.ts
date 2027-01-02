/**
 * Everything the screens show, computed from the on-device snapshot. Pure functions: no network,
 * no database, so the app behaves the same with or without a connection.
 */
import type { Exercise, ProgramDay } from "@/db/schema";
import type { AbRow } from "./ab";
import { RULES, type ExerciseSlot } from "./program-data";
import { addDays, daysBetween, dowOf } from "./dates";
import { e1rm, roundTo, suggest, type Suggestion, weightGrid } from "./progression";
import { deloadMemo, deloadOn, type DeloadRange, type DeloadSettings } from "./deload";
import { LIFTS, powerliftingDay, type PowerliftingSettings, type Program } from "./powerlifting";
import { accessoryTarget, adjustment, roundMainLoad, trainingMax, trainingSessions, type TrainingTarget } from "./powerlifting-progress";

export interface SetRow {
  programDayId: number;
  exerciseId: number;
  date: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  isTopSet: boolean;
  trainingTarget?: TrainingTarget | null;
}
export interface Snapshot {
  exercises: Exercise[];
  programDays: ProgramDay[];
  setLogs: SetRow[];
  bodyweight: { date: string; weightKg: number }[];
  ab: AbRow;
  settings: {
    programStart: string;
    meetDate: string | null;
    deloads?: DeloadRange[] | null;
    activeProgram?: Program;
    powerlifting?: PowerliftingSettings | null;
  } | null;
}

export function programWeek(start: string | null | undefined, today: string) {
  if (!start) return { week: 1, deload: false };
  const week = Math.floor(Math.max(0, daysBetween(start, today)) / 7) + 1;
  return { week, deload: week % RULES.deloadEvery === 0 };
}

export interface SlotView {
  slotIndex: number;
  exercise: {
    id: number;
    slug: string;
    name: string;
    bodyPart: string;
    category: string;
    pattern: string;
    notes: string | null;
    isMainLift: boolean;
    addedWeight: boolean;
    perHand: boolean;
  };
  note?: string;
  repsPerLeg?: boolean;
  sets: ExerciseSlot["sets"];
  /** sets dropped this week because of deload */
  droppedSets: number;
  suggestion: Suggestion;
  planned?: boolean;
  referenceMaxKg?: number;
  targets?: TrainingTarget[];
  logged: Pick<SetRow, "setNumber" | "weightKg" | "reps" | "trainingTarget">[];
  /** what was actually done the last time this lift came up on this program day */
  previous: { date: string; sets: { setNumber: number; weightKg: number; reps: number }[] } | null;
}

export interface DayView {
  date: string;
  programDay: { id: number; dayOfWeek: number; name: string; split: string; focus: string; note: string | null };
  slots: SlotView[];
  week: number;
  deload: boolean;
}

type HistRow = Omit<SetRow, "isTopSet">;

/** Variations that count as the same lift. Any exercise listed on two days is shared automatically. */
const SAME_LIFT = [["leg-curl", "seated-leg-curl"]];
const groupOf = (slug: string) => SAME_LIFT.find((g) => g.includes(slug)) ?? [slug];

/** Top-of-range reps for set `i` as prescribed on the day a shared-history set was logged. */
const repMaxOn = (days: ProgramDay[], group: string[]) => (programDayId: number, i: number) =>
  days.find((d) => d.id === programDayId)?.slots.find((s) => group.includes(s.exercise))?.sets[i]?.repMax;

function buildDayView(
  snapDays: ProgramDay[],
  date: string,
  day: ProgramDay,
  bySlug: Map<string, Exercise>,
  hist: HistRow[],
  settings: DeloadSettings | null | undefined,
  isDeload: (date: string) => boolean,
): DayView {
  const { week } = programWeek(settings?.programStart, date);
  const deload = isDeload(date);
  const slots: SlotView[] = day.slots.map((slot, slotIndex) => {
    const ex = bySlug.get(slot.exercise)!;
    // A lift trained twice a week has one history, so each day picks up where the other left off.
    const group = groupOf(slot.exercise);
    const ids = new Set(group.map((slug) => bySlug.get(slug)?.id));
    const mine = hist.filter((h) => ids.has(h.exerciseId));
    // Deload sessions don't set the bar: suggestions and pre-fill come from the last normal session,
    // so after a deload every lift goes straight back to where it was.
    const past = mine.filter((h) => h.date < date && !isDeload(h.date));
    const today = mine.filter((h) => h.date === date);
    const lastDate = past.reduce((max, h) => (h.date > max ? h.date : max), "");
    // Per set: the newest numbers for that set, so a cut-short session doesn't hide the older ones.
    const lastPerSet = new Map<number, HistRow>();
    for (const h of past) if (!lastPerSet.has(h.setNumber)) lastPerSet.set(h.setNumber, h); // `past` is newest first
    const previous = lastDate
      ? { date: lastDate, sets: [...lastPerSet.values()].map((h) => ({ setNumber: h.setNumber, weightKg: h.weightKg, reps: h.reps })) }
      : null;
    const droppedSets = deload && slot.sets.length > 1 ? 1 : 0;
    const sets = droppedSets ? slot.sets.slice(0, slot.sets.length - droppedSets) : slot.sets;
    return {
      slotIndex,
      exercise: {
        id: ex.id,
        slug: ex.slug,
        name: ex.name,
        bodyPart: ex.bodyPart,
        category: ex.category,
        pattern: ex.pattern,
        notes: ex.notes,
        isMainLift: ex.isMainLift,
        addedWeight: ex.addedWeight,
        perHand: ex.perHand,
      },
      note: slot.note,
      sets,
      droppedSets,
      suggestion: suggest(sets, past, ex.bodyPart, { grid: weightGrid(ex), deload, repMaxFor: repMaxOn(snapDays, group) }),
      logged: today.map((t) => ({ setNumber: t.setNumber, weightKg: t.weightKg, reps: t.reps })),
      previous,
    };
  });
  return {
    date,
    programDay: { id: day.id, dayOfWeek: day.dayOfWeek, name: day.name, split: day.split, focus: day.focus, note: day.note },
    slots,
    week,
    deload,
  };
}

const byDateThenSet = (a: SetRow, b: SetRow) => (a.date === b.date ? a.setNumber - b.setNumber : a.date < b.date ? 1 : -1);

export function getDayViews(snap: Snapshot, dates: string[]): DayView[] {
  if (!dates.length) return [];
  const sorted = [...dates].sort();
  const since = addDays(sorted[0], -120); // ~16 weeks is plenty for the progression rule
  const days = snap.programDays.filter((d) => d.program !== "powerlifting");
  const dayIds = new Set(days.map((d) => d.id));
  const hist = snap.setLogs.filter((h) => dayIds.has(h.programDayId) && h.date >= since && h.date <= sorted[sorted.length - 1]).sort(byDateThenSet);
  const bySlug = new Map(snap.exercises.map((e) => [e.slug, e]));
  const isDeload = deloadMemo(snap.settings);
  return dates.flatMap((date) => {
    const day = days.find((d) => d.dayOfWeek === dowOf(date));
    return day ? [buildDayView(days, date, day, bySlug, hist, snap.settings, isDeload)] : [];
  });
}

function withLegacyTargets(logs: SetRow[], slug: string, plan: PowerliftingSettings, initial?: number) {
  const regularPlan = { ...plan, meetDate: null };
  return logs.map((row): SetRow => {
    if (row.trainingTarget || row.date < plan.start) return row;
    const session = powerliftingDay(regularPlan, row.date);
    if (session.deload || session.week > 48) return row;
    const slot = session.slots.find((exercise) => exercise.exercise === slug);
    const set = slot?.sets[row.setNumber - 1];
    if (!slot || !set) return row;
    const primary = slot.sets[0]?.kind === "top";
    const weightKg = initial && set.percent !== undefined ? roundMainLoad(initial * set.percent / 100) : row.weightKg;
    return { ...row, trainingTarget: { weightKg, reps: set.repMin, setCount: slot.sets.length, session: primary ? "primary" : "work" } };
  });
}

export function getPowerliftingViews(snap: Snapshot, dates: string[], plan: PowerliftingSettings): DayView[] {
  const days = new Map(snap.programDays.filter((d) => d.program === "powerlifting").map((d) => [d.dayOfWeek, d]));
  const ids = new Set([...days.values()].map((d) => d.id));
  const bySlug = new Map(snap.exercises.map((e) => [e.slug, e]));
  const raw = snap.setLogs.filter((row) => ids.has(row.programDayId)).sort(byDateThenSet);
  const history = new Map(snap.exercises.map((ex) => [
    ex.id, withLegacyTargets(raw.filter((row) => row.exerciseId === ex.id), ex.slug, plan, plan.maxes[ex.slug as keyof typeof plan.maxes]),
  ]));
  return dates.map((date) => {
    const dow = dowOf(date);
    const day = days.get(dow);
    const session = powerliftingDay(plan, date);
    const slots = session.slots.flatMap((slot, slotIndex): SlotView[] => {
      const exercise = bySlug.get(slot.exercise);
      if (!exercise || !day) return [];
      const past = history.get(exercise.id) ?? [];
      const logged = raw.filter((row) => row.programDayId === day.id && row.exerciseId === exercise.id && row.date === date);
      const last = past.find((row) => row.programDayId === day.id && row.date < date && row.trainingTarget?.session !== "recovery" && row.trainingTarget?.session !== "meet");
      const previous = last ? { date: last.date, sets: past.filter((row) => row.date === last.date && row.programDayId === day.id) } : null;
      const sessions = trainingSessions(past, date);
      const base = plan.maxes[slot.exercise as keyof typeof plan.maxes];
      const max = base === undefined ? undefined : trainingMax(base, sessions, slot.exercise === "bench-press");
      const mode = session.phase === "Meet day" ? "meet" : session.deload || session.phase === "Taper" || session.phase === "Opener practice" ? "recovery" : slot.sets[0].kind === "top" ? "primary" : "work";
      const accessory = accessoryTarget(slot.exercise, slot.sets[0].repMin, slot.sets[0].repMax, sessions.at(-1), slot.repsPerLeg ? plan.unilateralStartKg : undefined);
      const targets = slot.sets.map((set, index): TrainingTarget => {
        const saved = logged.find((row) => row.setNumber === index + 1)?.trainingTarget;
        if (saved) return saved;
        const scale = mode === "meet" ? 1 : Math.min(1, ...logged.filter((row) => row.setNumber <= index).map(adjustment));
        const mainWeight = max !== undefined && set.percent !== undefined ? roundMainLoad(max * set.percent / 100) : null;
        const accessoryWeight = accessory.weightKg * (session.deload ? 0.8 : 1);
        return {
          weightKg: mainWeight === null ? Math.max(2.5, roundTo(accessoryWeight * scale)) : roundMainLoad(mainWeight * scale),
          reps: mainWeight === null ? accessory.reps : set.repMin,
          session: mode, setCount: slot.sets.length,
        };
      });
      return [{
        slotIndex,
        exercise: { ...exercise, name: slot.name ?? exercise.name, notes: slot.note ?? exercise.notes },
        sets: slot.sets, droppedSets: 0,
        repsPerLeg: slot.repsPerLeg,
        suggestion: { weights: targets.map((target) => target.weightKg), reason: "first" },
        targets, planned: true, referenceMaxKg: max, logged, previous,
      }];
    });
    return {
      date, week: session.week, deload: !!session.deload, slots,
      programDay: {
        id: day?.id ?? 0, dayOfWeek: dow, name: day?.name ?? "",
        split: slots.length ? session.split ?? day!.split : "Rest",
        focus: session.focus ?? day?.focus ?? "Workout",
        note: session.note ?? day?.note ?? null,
      },
    };
  });
}

/* ───────── streak ───────── */

const FIRST_GYM_DAY = "2026-07-11";
/** Days up to here predate the app's tracking and are worth a fixed 3 months 22 days. */
const COUNTED_THROUGH = "2026-11-30";
const COUNTED_DAYS = 114;

/** A training day counts when every prescribed set is logged; a rest day counts by being rested. */
function dayComplete(snap: Snapshot, date: string) {
  const day = snap.programDays.find((d) => d.program !== "powerlifting" && d.dayOfWeek === dowOf(date));
  if (!day) return false;
  const deload = deloadOn(snap.settings, date);
  return day.slots.every((slot) => {
    const id = snap.exercises.find((e) => e.slug === slot.exercise)?.id;
    const needed = slot.sets.length - (deload && slot.sets.length > 1 ? 1 : 0);
    const done = snap.setLogs.filter((r) => r.date === date && r.programDayId === day.id && r.exerciseId === id && r.setNumber <= needed);
    return done.length >= needed;
  });
}

/** Calendar length of `count` days starting on `start`. */
function calendarSpan(start: string, count: number) {
  const end = addDays(start, count);
  const [y1, m1, d1] = start.split("-").map(Number);
  const [y2, m2, d2] = end.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  const anchor = (n: number) => new Date(Date.UTC(y1, m1 - 1 + n, d1)).toISOString().slice(0, 10);
  if (months < 0) months = 0;
  return { years: Math.floor(months / 12), months: months % 12, days: daysBetween(anchor(months), end) };
}

export function getStreak(snap: Snapshot, today: string) {
  let count = COUNTED_DAYS;
  for (let d = addDays(COUNTED_THROUGH, 1); d <= today; d = addDays(d, 1)) if (dayComplete(snap, d)) count++;
  return { count, since: FIRST_GYM_DAY, todayDone: dayComplete(snap, today), ...calendarSpan(FIRST_GYM_DAY, count) };
}

/* ───────── bodyweight ───────── */

export function getBodyweight(snap: Snapshot, limit = 400) {
  return [...snap.bodyweight].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-limit);
}

/* ───────── history + PRs ───────── */

export function getPowerliftingGoalProgress(snap: Snapshot, plan: PowerliftingSettings, today: string) {
  const days = new Set(snap.programDays.filter((day) => day.program === "powerlifting").map((day) => day.id));
  return LIFTS.map(({ slug, label, goal }) => {
    const exerciseId = snap.exercises.find((exercise) => exercise.slug === slug)?.id;
    let best = plan.maxes[slug];
    for (const row of snap.setLogs) {
      if (row.exerciseId === exerciseId && days.has(row.programDayId) && row.date <= today && row.reps >= 1 && row.reps <= 5) {
        best = Math.max(best, e1rm(row.weightKg, row.reps));
      }
    }
    return { slug, label, goal, best };
  });
}

export function getSessions(snap: Snapshot, limit = 60, program?: Program) {
  const days = new Map(snap.programDays.map((d) => [d.id, d]));
  const exs = new Map(snap.exercises.map((e) => [e.id, e]));
  const since = addDays(new Date().toISOString().slice(0, 10), -limit * 3);
  const rows = snap.setLogs
    .filter((r) => r.date >= since && days.has(r.programDayId) && exs.has(r.exerciseId) && (!program || (days.get(r.programDayId)?.program ?? "powerbuilding") === program))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.exerciseId - b.exerciseId || a.setNumber - b.setNumber))
    .map((r) => {
      const d = days.get(r.programDayId)!;
      const e = exs.get(r.exerciseId)!;
      const plan = snap.settings?.powerlifting;
      const workout = d.program === "powerlifting" && plan ? powerliftingDay(plan, r.date) : null;
      const matching = workout?.slots.some((slot) => slot.exercise === e.slug) ? workout : null;
      return { ...r, split: matching?.split ?? d.split, focus: matching?.focus ?? d.focus, exercise: e.name, isMainLift: e.isMainLift, addedWeight: e.addedWeight };
    });

  type Ex = { exerciseId: number; name: string; isMainLift: boolean; addedWeight: boolean; sets: { setNumber: number; weightKg: number; reps: number; isTopSet: boolean }[] };
  const sessions: { date: string; programDayId: number; split: string; focus: string; volume: number; exercises: Ex[] }[] = [];
  for (const r of rows) {
    let s = sessions.find((x) => x.date === r.date && x.programDayId === r.programDayId);
    if (!s) {
      s = { date: r.date, programDayId: r.programDayId, split: r.split, focus: r.focus, volume: 0, exercises: [] };
      sessions.push(s);
    }
    let e = s.exercises.find((x) => x.exerciseId === r.exerciseId);
    if (!e) {
      e = { exerciseId: r.exerciseId, name: r.exercise, isMainLift: r.isMainLift, addedWeight: r.addedWeight, sets: [] };
      s.exercises.push(e);
    }
    e.sets.push({ setNumber: r.setNumber, weightKg: r.weightKg, reps: r.reps, isTopSet: r.isTopSet });
    s.volume += r.weightKg * r.reps;
  }
  return sessions.slice(0, limit);
}

export interface LiftPR {
  slug: string;
  name: string;
  addedWeight: boolean;
  best: { weightKg: number; reps: number; date: string; e1rm: number } | null;
  heaviest: { weightKg: number; reps: number; date: string } | null;
  /** best e1RM per session, oldest first */
  series: { date: string; e1rm: number; weightKg: number; reps: number }[];
}

export function getPRs(snap: Snapshot, program?: Program): LiftPR[] {
  const mains = snap.exercises.filter((e) => e.isMainLift && !(program === "powerlifting" && e.slug === "pendlay-row"));
  const dayIds = new Set(snap.programDays.filter((d) => !program || (d.program ?? "powerbuilding") === program).map((d) => d.id));
  const rows = snap.setLogs.filter((row) => dayIds.has(row.programDayId)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const order = ["squat", "bench-press", "deadlift", "pendlay-row"];
  return mains
    .sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug))
    .map((m) => {
      const mine = rows.filter((r) => r.exerciseId === m.id && r.reps > 0);
      const perDate = new Map<string, { e1rm: number; weightKg: number; reps: number }>();
      let best: LiftPR["best"] = null;
      let heaviest: LiftPR["heaviest"] = null;
      for (const r of mine) {
        const est = e1rm(r.weightKg, r.reps);
        const cur = perDate.get(r.date);
        if (!cur || est > cur.e1rm) perDate.set(r.date, { e1rm: est, weightKg: r.weightKg, reps: r.reps });
        if (!best || est > best.e1rm) best = { weightKg: r.weightKg, reps: r.reps, date: r.date, e1rm: est };
        if (!heaviest || r.weightKg > heaviest.weightKg || (r.weightKg === heaviest.weightKg && r.reps > heaviest.reps))
          heaviest = { weightKg: r.weightKg, reps: r.reps, date: r.date };
      }
      return {
        slug: m.slug,
        name: m.name,
        addedWeight: m.addedWeight,
        best,
        heaviest,
        series: [...perDate.entries()].map(([date, v]) => ({ date, ...v })),
      };
    });
}
