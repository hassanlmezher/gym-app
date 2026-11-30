/** How a write changes the snapshot. Mirrors what each API route does to the database. */
import { AB_ORDER, type AbKey } from "./program-data";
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
    const rest = s.setLogs.filter((x) => !sameSet(x, row));
    return { ...s, setLogs: post ? [...rest, { ...row, isTopSet: !!row.isTopSet }] : rest };
  }
  if (op.url === "/api/bodyweight") {
    const row = op.body as { date: string; weightKg: number };
    const rest = s.bodyweight.filter((x) => x.date !== row.date);
    return { ...s, bodyweight: post ? [...rest, { date: row.date, weightKg: Math.round(row.weightKg * 10) / 10 }] : rest };
  }
  if (op.url === "/api/abs") {
    const { date } = op.body as { date: string };
    const ab = s.ab;
    if (post) {
      if (ab.lastCompletedDate === date) return s;
      const key = (AB_ORDER.includes(ab.pointer as AbKey) ? ab.pointer : "A") as AbKey;
      const next = AB_ORDER[(AB_ORDER.indexOf(key) + 1) % AB_ORDER.length];
      return { ...s, ab: { pointer: next, lastCompletedDate: date, lastCompletedKey: key } };
    }
    if (ab.lastCompletedDate !== date || !ab.lastCompletedKey) return s;
    return { ...s, ab: { pointer: ab.lastCompletedKey, lastCompletedDate: null, lastCompletedKey: null } };
  }
  if (op.url === "/api/settings" && s.settings) return { ...s, settings: { ...s.settings, ...(op.body as object) } };
  return s;
}
