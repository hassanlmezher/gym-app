/** Ab rotation rules, shared by the API route and the phone's local copy so both change the same way. */
import { AB_ORDER, type AbKey } from "./program-data";

export interface AbRow {
  /** next circuit to do */
  pointer: string;
  lastCompletedDate: string | null;
  lastCompletedKey: string | null;
  /** date → circuit done that day */
  history?: Record<string, string> | null;
}

export const asAbKey = (k: string): AbKey => (AB_ORDER.includes(k as AbKey) ? (k as AbKey) : "A");
export const rotateAb = (k: AbKey, n: number) => AB_ORDER[(AB_ORDER.indexOf(k) + n) % AB_ORDER.length];

/** Mark (or unmark) the circuit for one date. Returns the same row when nothing changes. */
export function toggleAb<T extends AbRow>(row: T, date: string, done: boolean): T {
  const history = { ...(row.history ?? {}) };
  if (done === !!history[date]) return row;
  let pointer = row.pointer;
  if (done) {
    const key = asAbKey(pointer);
    history[date] = key;
    pointer = rotateAb(key, 1);
  } else {
    // only undoing the latest day steps the rotation back
    if (Object.keys(history).every((d) => d <= date)) pointer = history[date];
    delete history[date];
  }
  const last = Object.keys(history).sort().pop() ?? null;
  return { ...row, pointer, history, lastCompletedDate: last, lastCompletedKey: last ? history[last] : null };
}
