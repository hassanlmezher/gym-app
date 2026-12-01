/** Ab rotation rules, shared by the API route and the phone's local copy so both change the same way. */
import { AB_ORDER, type AbKey } from "./program-data";

export interface AbRow {
  /** next circuit to do */
  pointer: string;
  lastCompletedDate: string | null;
  lastCompletedKey: string | null;
  /** date → circuit done that day */
  history?: Record<string, string> | null;
  /** date → move name → sets done */
  setCounts?: Record<string, AbSets> | null;
}

export type AbSets = Record<string, number>;

/** Keeps only sane counts from an untrusted request body. */
export const cleanSets = (v: unknown): AbSets =>
  Object.fromEntries(
    Object.entries(v && typeof v === "object" ? v : {})
      .filter(([k, n]) => k.length <= 60 && Number.isInteger(n) && (n as number) > 0 && (n as number) < 100)
      .slice(0, 12),
  ) as AbSets;

export const asAbKey = (k: string): AbKey => (AB_ORDER.includes(k as AbKey) ? (k as AbKey) : "A");
export const rotateAb = (k: AbKey, n: number) => AB_ORDER[(AB_ORDER.indexOf(k) + n) % AB_ORDER.length];

/** Mark (or unmark) the circuit for one date. Returns the same row when nothing changes. */
export function toggleAb<T extends AbRow>(row: T, date: string, done: boolean, sets?: unknown): T {
  const history = { ...(row.history ?? {}) };
  if (done === !!history[date]) return row;
  const setCounts = { ...(row.setCounts ?? {}) };
  let pointer = row.pointer;
  if (done) {
    const key = asAbKey(pointer);
    history[date] = key;
    setCounts[date] = cleanSets(sets);
    pointer = rotateAb(key, 1);
  } else {
    // only undoing the latest day steps the rotation back
    if (Object.keys(history).every((d) => d <= date)) pointer = history[date];
    delete history[date];
    delete setCounts[date];
  }
  const last = Object.keys(history).sort().pop() ?? null;
  return { ...row, pointer, history, setCounts, lastCompletedDate: last, lastCompletedKey: last ? history[last] : null };
}
