/**
 * Everything the screens show, computed from the on-device snapshot. Pure functions: no network,
 * no database, so the app behaves the same with or without a connection.
 */
import type { Exercise, ProgramDay } from "@/db/schema";
import { AB_ORDER, RULES, type AbKey, type ExerciseSlot } from "./program-data";
import { addDays, daysBetween, dowOf } from "./dates";
import { e1rm, suggest, type Suggestion, weightGrid } from "./progression";

export interface SetRow {
  programDayId: number;
  exerciseId: number;
  date: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  isTopSet: boolean;
}
export interface Snapshot {
  exercises: Exercise[];
  programDays: ProgramDay[];
  setLogs: SetRow[];
  bodyweight: { date: string; weightKg: number }[];
  ab: { pointer: string; lastCompletedDate: string | null; lastCompletedKey: string | null };
  settings: { programStart: string; meetDate: string | null } | null;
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
  sets: ExerciseSlot["sets"];
  /** sets dropped this week because of deload */
  droppedSets: number;
  suggestion: Suggestion;
  logged: { setNumber: number; weightKg: number; reps: number }[];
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

/** Top-of-range reps for set `i` as prescribed on the day a shared-history set was logged. */
const repMaxOn = (days: ProgramDay[], slug: string) => (programDayId: number, i: number) =>
  days.find((d) => d.id === programDayId)?.slots.find((s) => s.exercise === slug)?.sets[i]?.repMax;

function buildDayView(snapDays: ProgramDay[], date: string, day: ProgramDay, bySlug: Map<string, Exercise>, hist: HistRow[], programStart: string | null | undefined): DayView {
  const { week, deload } = programWeek(programStart, date);
  const slots: SlotView[] = day.slots.map((slot, slotIndex) => {
    const ex = bySlug.get(slot.exercise)!;
    // Weighted pull-ups run Tue and Fri but share one history, so each day picks up where the other left off.
    // Other lifts keep a separate history per program day.
    const shared = ex.addedWeight;
    const mine = hist.filter((h) => h.exerciseId === ex.id && (shared || h.programDayId === day.id));
    const past = mine.filter((h) => h.date < date);
    const today = mine.filter((h) => h.date === date);
    // If never done on this day, borrow the latest set 1 from another day
    const other = hist.find((h) => h.exerciseId === ex.id && h.programDayId !== day.id && h.setNumber === 1 && h.date < date) ?? null;
    const lastDate = past.reduce((max, h) => (h.date > max ? h.date : max), "");
    const previous = lastDate
      ? { date: lastDate, sets: past.filter((h) => h.date === lastDate).map((h) => ({ setNumber: h.setNumber, weightKg: h.weightKg, reps: h.reps })) }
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
      suggestion: suggest(sets, past, ex.bodyPart, { grid: weightGrid(ex), deload, fallback: past.length ? null : other, repMaxFor: shared ? repMaxOn(snapDays, slot.exercise) : undefined }),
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
  const hist = snap.setLogs.filter((h) => h.date >= since && h.date <= sorted[sorted.length - 1]).sort(byDateThenSet);
  const bySlug = new Map(snap.exercises.map((e) => [e.slug, e]));
  return dates.flatMap((date) => {
    const day = snap.programDays.find((d) => d.dayOfWeek === dowOf(date));
    return day ? [buildDayView(snap.programDays, date, day, bySlug, hist, snap.settings?.programStart)] : [];
  });
}

/* ───────── ab rotation ───────── */

export interface AbState {
  /** the circuit to show today */
  key: AbKey;
  /** already done today */
  done: boolean;
  /** what comes next after today's */
  next: AbKey;
  lastCompletedDate: string | null;
}

export function getAbState(snap: Snapshot, today: string): AbState {
  const row = snap.ab;
  const pointer = (AB_ORDER.includes(row.pointer as AbKey) ? row.pointer : "A") as AbKey;
  if (row.lastCompletedDate === today && row.lastCompletedKey) {
    return { key: row.lastCompletedKey as AbKey, done: true, next: pointer, lastCompletedDate: row.lastCompletedDate };
  }
  const next = AB_ORDER[(AB_ORDER.indexOf(pointer) + 1) % AB_ORDER.length];
  return { key: pointer, done: false, next, lastCompletedDate: row.lastCompletedDate };
}

/* ───────── bodyweight ───────── */

export function getBodyweight(snap: Snapshot, limit = 400) {
  return [...snap.bodyweight].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-limit);
}

/* ───────── history + PRs ───────── */

export function getSessions(snap: Snapshot, limit = 60) {
  const days = new Map(snap.programDays.map((d) => [d.id, d]));
  const exs = new Map(snap.exercises.map((e) => [e.id, e]));
  const since = addDays(new Date().toISOString().slice(0, 10), -limit * 3);
  const rows = snap.setLogs
    .filter((r) => r.date >= since && days.has(r.programDayId) && exs.has(r.exerciseId))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.exerciseId - b.exerciseId || a.setNumber - b.setNumber))
    .map((r) => {
      const d = days.get(r.programDayId)!;
      const e = exs.get(r.exerciseId)!;
      return { ...r, split: d.split, focus: d.focus, exercise: e.name, isMainLift: e.isMainLift, addedWeight: e.addedWeight };
    });

  type Ex = { exerciseId: number; name: string; isMainLift: boolean; addedWeight: boolean; sets: { setNumber: number; weightKg: number; reps: number; isTopSet: boolean }[] };
  const sessions: { date: string; split: string; focus: string; volume: number; exercises: Ex[] }[] = [];
  for (const r of rows) {
    let s = sessions.find((x) => x.date === r.date && x.split === r.split);
    if (!s) {
      s = { date: r.date, split: r.split, focus: r.focus, volume: 0, exercises: [] };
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

export function getPRs(snap: Snapshot): LiftPR[] {
  const mains = snap.exercises.filter((e) => e.isMainLift);
  const rows = [...snap.setLogs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const order = ["squat", "bench-press", "deadlift", "weighted-pullup"];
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
