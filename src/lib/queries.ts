import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { AB_ORDER, RULES, type AbKey, type ExerciseSlot } from "./program-data";
import { addDays, daysBetween, dowOf, weekStart } from "./dates";
import { e1rm, suggest, type Suggestion } from "./progression";

const { exercises, programDays, setLogs, bodyweightLogs, abCycleState, appSettings } = schema;

export async function getSettings() {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  return row ?? null;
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
}

export interface DayView {
  date: string;
  programDay: { id: number; dayOfWeek: number; name: string; split: string; focus: string; note: string | null };
  slots: SlotView[];
  week: number;
  deload: boolean;
}

export async function getDayView(date: string, dayOfWeek = dowOf(date)): Promise<DayView | null> {
  const [day] = await db.select().from(programDays).where(eq(programDays.dayOfWeek, dayOfWeek));
  if (!day) return null;
  const settings = await getSettings();
  const { week, deload } = programWeek(settings?.programStart, date);

  const ids = [...new Set(day.slots.map((s) => s.exercise))];
  const exRows = ids.length ? await db.select().from(exercises).where(inArray(exercises.slug, ids)) : [];
  const bySlug = new Map(exRows.map((e) => [e.slug, e]));
  const exIds = exRows.map((e) => e.id);

  // History for these exercises (last ~16 weeks is plenty for the progression rule)
  const since = addDays(date, -120);
  const hist = exIds.length
    ? await db
        .select({
          exerciseId: setLogs.exerciseId,
          programDayId: setLogs.programDayId,
          date: setLogs.date,
          setNumber: setLogs.setNumber,
          weightKg: setLogs.weightKg,
          reps: setLogs.reps,
        })
        .from(setLogs)
        .where(and(inArray(setLogs.exerciseId, exIds), gte(setLogs.date, since)))
        .orderBy(desc(setLogs.date), asc(setLogs.setNumber))
    : [];

  const slots: SlotView[] = day.slots.map((slot, slotIndex) => {
    const ex = bySlug.get(slot.exercise)!;
    const mine = hist.filter((h) => h.exerciseId === ex.id && h.programDayId === day.id);
    const past = mine.filter((h) => h.date < date);
    const today = mine.filter((h) => h.date === date);
    // If never done on this day, borrow the latest set 1 from another day (e.g. pull-ups Tue ↔ Fri)
    const other = hist.find((h) => h.exerciseId === ex.id && h.programDayId !== day.id && h.setNumber === 1 && h.date < date) ?? null;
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
      suggestion: suggest(sets, past, ex.bodyPart, { deload, fallback: past.length ? null : other }),
      logged: today.map((t) => ({ setNumber: t.setNumber, weightKg: t.weightKg, reps: t.reps })),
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

export async function getWeekPlan() {
  return db
    .select({ dayOfWeek: programDays.dayOfWeek, split: programDays.split, focus: programDays.focus })
    .from(programDays)
    .orderBy(asc(programDays.dayOfWeek));
}

/** dates (this week) that have at least one logged set */
export async function getTrainedDates(from: string, to: string) {
  const rows = await db
    .selectDistinct({ date: setLogs.date })
    .from(setLogs)
    .where(and(gte(setLogs.date, from), sql`${setLogs.date} <= ${to}`));
  return rows.map((r) => r.date);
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

export async function getAbState(today: string): Promise<AbState> {
  let [row] = await db.select().from(abCycleState).where(eq(abCycleState.id, 1));
  if (!row) {
    [row] = await db.insert(abCycleState).values({ id: 1, pointer: "A" }).onConflictDoNothing().returning();
    row ??= { id: 1, pointer: "A", lastCompletedDate: null, lastCompletedKey: null };
  }
  const pointer = (AB_ORDER.includes(row.pointer as AbKey) ? row.pointer : "A") as AbKey;
  if (row.lastCompletedDate === today && row.lastCompletedKey) {
    return { key: row.lastCompletedKey as AbKey, done: true, next: pointer, lastCompletedDate: row.lastCompletedDate };
  }
  const next = AB_ORDER[(AB_ORDER.indexOf(pointer) + 1) % AB_ORDER.length];
  return { key: pointer, done: false, next, lastCompletedDate: row.lastCompletedDate };
}

/* ───────── bodyweight ───────── */

export async function getBodyweight(limit = 400) {
  const rows = await db
    .select({ date: bodyweightLogs.date, weightKg: bodyweightLogs.weightKg })
    .from(bodyweightLogs)
    .orderBy(desc(bodyweightLogs.date))
    .limit(limit);
  return rows.reverse();
}

export interface WeekTrend {
  week: string; // monday
  avg: number;
  n: number;
  changePct: number | null; // vs previous week's avg, as fraction
}

export function weeklyTrend(rows: { date: string; weightKg: number }[]): WeekTrend[] {
  const m = new Map<string, number[]>();
  for (const r of rows) {
    const w = weekStart(r.date);
    const arr = m.get(w) ?? [];
    arr.push(r.weightKg);
    m.set(w, arr);
  }
  const weeks = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return weeks.map(([week, vals], i) => {
    const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
    const prev = i > 0 && daysBetween(weeks[i - 1][0], week) === 7 ? weeks[i - 1][1] : null;
    const prevAvg = prev ? prev.reduce((s, v) => s + v, 0) / prev.length : null;
    return { week, avg, n: vals.length, changePct: prevAvg ? (avg - prevAvg) / prevAvg : null };
  });
}

/** consecutive most-recent weeks above the gain threshold */
export function fastGainStreak(trend: WeekTrend[]) {
  let streak = 0;
  for (let i = trend.length - 1; i >= 0; i--) {
    const c = trend[i].changePct;
    if (c != null && c > RULES.gainFlagPct) streak++;
    else break;
  }
  return streak;
}

/* ───────── history + PRs ───────── */

export async function getSessions(limit = 60) {
  const rows = await db
    .select({
      date: setLogs.date,
      programDayId: setLogs.programDayId,
      split: programDays.split,
      focus: programDays.focus,
      exerciseId: setLogs.exerciseId,
      exercise: exercises.name,
      isMainLift: exercises.isMainLift,
      addedWeight: exercises.addedWeight,
      setNumber: setLogs.setNumber,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      isTopSet: setLogs.isTopSet,
    })
    .from(setLogs)
    .innerJoin(programDays, eq(programDays.id, setLogs.programDayId))
    .innerJoin(exercises, eq(exercises.id, setLogs.exerciseId))
    .where(gte(setLogs.date, addDays(new Date().toISOString().slice(0, 10), -limit * 3)))
    .orderBy(desc(setLogs.date), asc(setLogs.exerciseId), asc(setLogs.setNumber));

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

export async function getPRs(): Promise<LiftPR[]> {
  const mains = await db.select().from(exercises).where(eq(exercises.isMainLift, true));
  if (!mains.length) return [];
  const rows = await db
    .select({ exerciseId: setLogs.exerciseId, date: setLogs.date, weightKg: setLogs.weightKg, reps: setLogs.reps })
    .from(setLogs)
    .where(inArray(setLogs.exerciseId, mains.map((m) => m.id)))
    .orderBy(asc(setLogs.date));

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
