/** How a write changes the snapshot. Mirrors what each API route does to the database. */
import { toggleAb } from "./ab";
import type { SetRow, Snapshot } from "./views";

export interface Op {
  id: string;
  url: string;
  method: "POST" | "DELETE";
  body: unknown;
  at: number;
  error?: string;
}

const sameSet = (a: SetRow, b: SetRow) => a.date === b.date && a.programDayId === b.programDayId && a.exerciseId === b.exerciseId && a.setNumber === b.setNumber;

export function applyOp(s: Snapshot, op: Op): Snapshot {
  const post = op.method === "POST";
  if (op.url === "/api/sets") {
    const row = op.body as SetRow;
    const trainingTarget = row.trainingTarget ?? s.setLogs.find((x) => sameSet(x, row))?.trainingTarget;
    const rest = s.setLogs.filter((x) => !sameSet(x, row));
    return { ...s, setLogs: post ? [...rest, { ...row, trainingTarget, isTopSet: !!row.isTopSet }] : rest };
  }
  if (op.url === "/api/bodyweight") {
    const row = op.body as { date: string; weightKg: number };
    const rest = s.bodyweight.filter((x) => x.date !== row.date);
    return { ...s, bodyweight: post ? [...rest, { date: row.date, weightKg: Math.round(row.weightKg * 10) / 10 }] : rest };
  }
  if (op.url === "/api/abs") {
    const { date, sets } = op.body as { date: string; sets?: unknown };
    return { ...s, ab: toggleAb(s.ab, date, post, sets) };
  }
  if (op.url === "/api/settings" && s.settings) return { ...s, settings: { ...s.settings, ...(op.body as object) } };
  return s;
}
