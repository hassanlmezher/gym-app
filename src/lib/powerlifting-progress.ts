import { roundTo } from "./progression";
import type { SetRow } from "./views";

export type TrainingTarget = {
  weightKg: number;
  reps: number;
  setCount: number;
  session: "primary" | "work" | "recovery" | "meet";
  hard?: boolean;
};

export function parseTrainingTarget(value: unknown): TrainingTarget | null {
  if (!value || typeof value !== "object") return null;
  const { weightKg, reps, setCount, session, hard } = value as Partial<TrainingTarget>;
  if (typeof weightKg !== "number" || !Number.isFinite(weightKg) || weightKg < 0 || weightKg > 600) return null;
  if (typeof reps !== "number" || !Number.isInteger(reps) || reps < 1 || reps > 100) return null;
  if (typeof setCount !== "number" || !Number.isInteger(setCount) || setCount < 1 || setCount > 20) return null;
  if (session !== "primary" && session !== "work" && session !== "recovery" && session !== "meet") return null;
  if (hard !== undefined && typeof hard !== "boolean") return null;
  return { weightKg, reps, setCount, session, ...(hard ? { hard } : {}) };
}

export const roundMainLoad = (kg: number) => Math.max(20, roundTo(kg));
export const percentOfMax = (kg: number, maxKg: number) => Math.round((kg / maxKg) * 100);

export function adjustment(row: Pick<SetRow, "trainingTarget" | "weightKg" | "reps">) {
  const target = row.trainingTarget;
  if (!target) return 1;
  const weightRatio = target.weightKg ? row.weightKg / target.weightKg : 1;
  const repsRatio = row.reps < target.reps ? (row.reps ? 0.95 : 0.925) : 1;
  return Math.max(0.925, Math.min(1, weightRatio, repsRatio, target.hard ? 0.95 : 1));
}

export function trainingSessions(rows: SetRow[], before: string): SetRow[][] {
  const sessions = new Map<string, SetRow[]>();
  for (const row of rows) {
    if (row.date >= before || !row.trainingTarget || row.trainingTarget.session === "meet" || row.trainingTarget.session === "recovery") continue;
    const session = sessions.get(row.date) ?? [];
    session.push(row);
    sessions.set(row.date, session);
  }
  return [...sessions.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, session]) => session);
}

export function trainingMax(initial: number, sessions: SetRow[][], bench: boolean) {
  let estimate = initial;
  let successes = 0;
  for (const session of sessions) {
    const factor = Math.min(...session.map(adjustment));
    const target = session[0].trainingTarget!;
    if (factor < 1) {
      estimate = Math.max(20, roundTo(estimate * factor));
      successes = 0;
    } else if (target.session === "primary" && session.length >= target.setCount) {
      successes++;
      if (successes === 2) {
        estimate = Math.min(550, estimate + (bench ? 2.5 : 5));
        successes = 0;
      }
    }
  }
  return estimate;
}

const ACCESSORY_START: Record<string, number> = {
  "machine-row": 40, "lat-pulldown": 75, "cable-pushdown": 15,
};

export function accessoryTarget(slug: string, repMin: number, repMax: number, recent?: SetRow[], startingWeightKg?: number) {
  const start = startingWeightKg ?? ACCESSORY_START[slug] ?? 20;
  if (!recent?.length) return { weightKg: start, reps: repMin };
  const last = recent[0].trainingTarget!;
  const factor = Math.min(...recent.map(adjustment));
  const reps = Math.max(repMin, Math.min(repMax, last.reps));
  if (startingWeightKg !== undefined && recent.length >= last.setCount &&
      recent.every((row) => row.weightKg > 0 && row.reps >= row.trainingTarget!.reps && !row.trainingTarget!.hard)) {
    const weightKg = Math.min(...recent.map((row) => row.weightKg));
    if (weightKg !== last.weightKg) return { weightKg, reps };
  }
  if (factor < 1) return { weightKg: Math.max(2.5, roundTo(last.weightKg * factor)), reps };
  if (recent.length < last.setCount) return { weightKg: last.weightKg, reps };
  return reps < repMax ? { weightKg: last.weightKg, reps: reps + 1 } : { weightKg: Math.min(600, last.weightKg + 2.5), reps: repMin };
}
