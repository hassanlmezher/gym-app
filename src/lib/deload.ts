/**
 * Deload calendar. Two sources:
 *  - automatic: every 6th week, counted from the program start — or, once a deload has been
 *    taken by hand, from the Monday after it ended (so the next one isn't due a week later);
 *  - manual: date ranges started from Settings ("deload the rest of this week").
 * Pure functions, shared by the server and the phone.
 */
import { RULES } from "./program-data";
import { addDays, daysBetween, weekStart } from "./dates";

export interface DeloadRange {
  from: string;
  to: string;
}

export interface DeloadSettings {
  programStart: string;
  deloads?: DeloadRange[] | null;
}

export function manualDeloadOn(s: DeloadSettings | null | undefined, date: string): DeloadRange | null {
  return s?.deloads?.find((r) => date >= r.from && date <= r.to) ?? null;
}

export function deloadOn(s: DeloadSettings | null | undefined, date: string): boolean {
  if (!s) return false;
  if (manualDeloadOn(s, date)) return true;
  const lastEnded = (s.deloads ?? [])
    .map((r) => r.to)
    .filter((to) => to < date)
    .sort()
    .pop();
  const anchor = lastEnded ? addDays(weekStart(lastEnded), 7) : s.programStart;
  if (date < anchor) return false;
  const week = Math.floor(daysBetween(anchor, date) / 7) + 1;
  return week % RULES.deloadEvery === 0;
}

/** First day of the next automatic deload after `today` (null if none within a year). */
export function nextAutoDeload(s: DeloadSettings | null | undefined, today: string): string | null {
  if (!s) return null;
  for (let d = addDays(today, 1), i = 0; i < 366; d = addDays(d, 1), i++) {
    if (deloadOn(s, d) && !manualDeloadOn(s, d)) return d;
  }
  return null;
}

/** Remember the answer per date: suggestions ask about every logged session. */
export function deloadMemo(s: DeloadSettings | null | undefined) {
  const cache = new Map<string, boolean>();
  return (date: string) => {
    let v = cache.get(date);
    if (v === undefined) cache.set(date, (v = deloadOn(s, date)));
    return v;
  };
}

/** Validates a list sent by the client. */
export function parseDeloads(v: unknown): DeloadRange[] | null {
  if (!Array.isArray(v) || v.length > 100) return null;
  const iso = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const out: DeloadRange[] = [];
  for (const r of v) {
    if (!r || !iso(r.from) || !iso(r.to) || r.from > r.to) return null;
    out.push({ from: r.from, to: r.to });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : 1));
}
