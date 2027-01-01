import { RULES, type SetPrescription } from "./program-data";

export interface LoggedSet {
  programDayId?: number;
  date: string;
  setNumber: number;
  weightKg: number;
  reps: number;
}

export const roundTo = (kg: number, step = 2.5) => Math.round(kg / step) * step;

export const BARBELL = new Set(["bench", "incline-bench", "squat", "deadlift", "rdl", "barbell-row"]);

export interface WeightGrid {
  step: number;
  min: number;
}

/**
 * Loadable weights. Dumbbells, stacks and belt plates move in 2.5 kg.
 * The smallest barbell plate is 2.5 kg per side, so a barbell moves in 5 kg from the 20 kg bar.
 */
export function weightGrid(ex: { pattern: string; addedWeight: boolean }): WeightGrid {
  if (BARBELL.has(ex.pattern)) return { step: 5, min: 20 };
  return { step: 2.5, min: ex.addedWeight ? 0 : 2.5 };
}

export const snap = (kg: number, g: WeightGrid) => Math.max(g.min, roundTo(kg, g.step));

/** Epley estimated 1RM */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

export interface Suggestion {
  /** suggested weight per set (index = set number − 1) */
  weights: (number | null)[];
  /** why: shown under the number */
  reason: "first" | "progress" | "repeat" | "deload";
  /** the increment applied, when progressing */
  delta?: number;
  /** what was hit last time on set 1 */
  last?: { weightKg: number; reps: number; date: string };
}

/**
 * Progression rule from the program:
 * add 2.5 kg (upper) / 5 kg (lower) to the top set once the top of the rep range is hit
 * 2 sessions in a row; otherwise repeat. Back-off sets sit ~12.5% under the top set.
 * Straight-set exercises progress when every set hit the top of the range, twice running.
 */
export function suggest(
  sets: SetPrescription[],
  history: LoggedSet[], // this exercise on this program day (or every day, for shared lifts), any order
  bodyPart: string,
  opts: { grid: WeightGrid; deload?: boolean; fallback?: LoggedSet | null; repMaxFor?: (programDayId: number, setIndex: number) => number | undefined },
): Suggestion {
  const { grid } = opts;
  const byDate = new Map<string, LoggedSet[]>();
  for (const h of history) {
    const arr = byDate.get(h.date) ?? [];
    arr.push(h);
    byDate.set(h.date, arr);
  }
  const sessions = [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, s]) => ({ date, sets: s.sort((x, y) => x.setNumber - y.setNumber) }));

  const hasTop = sets[0]?.kind === "top";
  const inc = Math.max(grid.step, bodyPart === "lower" ? RULES.incrementLower : RULES.incrementUpper);
  const first = sessions[0]?.sets.find((s) => s.setNumber === 1) ?? sessions[0]?.sets[0];

  // judge each set against the range of the day it was done on
  const repMax = (h: LoggedSet, i: number) => (h.programDayId != null ? opts.repMaxFor?.(h.programDayId, i) : undefined) ?? sets[i].repMax;

  let base: number | null = null;
  let reason: Suggestion["reason"] = "first";
  let delta: number | undefined;

  if (first) {
    base = first.weightKg;
    reason = "repeat";
    const hitTop = (session: (typeof sessions)[number]) => {
      if (hasTop) {
        const top = session.sets.find((s) => s.setNumber === 1);
        return !!top && top.reps >= repMax(top, 0) && top.weightKg >= (first?.weightKg ?? 0);
      }
      const done = session.sets.filter((s) => s.setNumber <= sets.length);
      return done.length >= sets.length && done.every((s, i) => s.reps >= sets[i].repMax && s.weightKg >= (first?.weightKg ?? 0));
    };
    const recent = sessions.slice(0, RULES.sessionsToProgress);
    if (recent.length === RULES.sessionsToProgress && recent.every(hitTop)) {
      // Only progress once per streak: if the weight already went up between those sessions, it's fresh.
      const weights = recent.map((r) => r.sets.find((s) => s.setNumber === 1)?.weightKg ?? 0);
      if (weights.every((w) => w === weights[0])) {
        base = first.weightKg + inc;
        reason = "progress";
        delta = inc;
      }
    }
  } else if (opts.fallback) {
    base = opts.fallback.weightKg;
    reason = "repeat";
  }

  if (base != null && opts.deload) {
    // 80% of what was actually lifted last time — never of a progression bump that hasn't been earned yet
    base = snap((first?.weightKg ?? base) * RULES.deloadFactor, grid);
    reason = "deload";
    delta = undefined;
  }

  const weights = sets.map((p, i) => {
    if (base == null) return null;
    if (hasTop && p.kind === "backoff") return snap(base * RULES.backoffFactor, grid);
    if (!hasTop && i > 0) {
      // straight sets: keep what was used last time for that set when repeating (deload: 80% of it)
      const prev = sessions[0]?.sets.find((s) => s.setNumber === i + 1);
      if (reason === "repeat" && prev) return snap(prev.weightKg, grid);
      if (reason === "deload" && prev) return snap(prev.weightKg * RULES.deloadFactor, grid);
    }
    return snap(base, grid);
  });

  return {
    weights,
    reason,
    delta,
    last: first ? { weightKg: first.weightKg, reps: first.reps, date: sessions[0].date } : undefined,
  };
}

/** Plates per side for a 20 kg bar, from heaviest. Competition colours. */
export const PLATES = [
  { kg: 25, color: "#d7262e", h: 1, w: 7 },
  { kg: 20, color: "#2457c5", h: 1, w: 6.5 },
  { kg: 15, color: "#e9b824", h: 0.9, w: 6 },
  { kg: 10, color: "#2f9a4f", h: 0.8, w: 5.5 },
  { kg: 5, color: "#ece6da", h: 0.62, w: 4.5 },
  { kg: 2.5, color: "#1c1d1f", h: 0.52, w: 4 },
] as const;

const SMALL_PLATE = { kg: 1.25, color: "#adb5bd", h: 0.44, w: 3 } as const;

export function platesPerSide(total: number, bar = 20, smallPlates = false) {
  let rem = (total - bar) / 2;
  const out: ((typeof PLATES)[number] | typeof SMALL_PLATE)[] = [];
  if (rem <= 0) return out;
  for (const p of PLATES) {
    while (rem >= p.kg - 1e-6 && out.length < 12) {
      out.push(p);
      rem -= p.kg;
    }
  }
  if (smallPlates && rem >= SMALL_PLATE.kg - 1e-6 && out.length < 12) out.push(SMALL_PLATE);
  return out;
}
