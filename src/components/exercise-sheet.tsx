"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import Counter from "./reactbits/Counter";
import ClickSpark, { type ClickSparkHandle } from "./reactbits/ClickSpark";
import { LiftDemo } from "./lift-demo";
import { BARBELL, snap, weightGrid } from "@/lib/progression";
import { RULES, repRange } from "@/lib/program-data";
import { powerliftingEffortCue } from "@/lib/powerlifting";
import { percentOfMax, type TrainingTarget } from "@/lib/powerlifting-progress";
import { PlateBar } from "./plate-bar";
import { IconArrowUp, IconCheck, IconChevronDown, IconMinus, IconPlus, IconUndo } from "./icons";
import { useRest, fmtClock } from "./rest-timer";
import { haptic } from "@/lib/haptics";
import type { SlotView } from "@/lib/views";

gsap.registerPlugin(useGSAP);

export type LoggedMap = Record<number, { weightKg: number; reps: number; trainingTarget?: TrainingTarget | null }>;

const KIND_LABEL = { top: "Top set", backoff: "Back-off", work: "Working" } as const;

export function setLabel(kind: "top" | "backoff" | "work") {
  return KIND_LABEL[kind];
}

export const fmtKg = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(Math.abs(n * 10 - Math.round(n * 10)) < 1e-6 ? 1 : 2));

function useRepeat(fn: () => void) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = useCallback(() => {
    if (t.current) clearTimeout(t.current);
    t.current = null;
  }, []);
  const start = useCallback(() => {
    fn();
    let delay = 380;
    const loop = () => {
      t.current = setTimeout(() => {
        fn();
        delay = Math.max(60, delay * 0.78);
        loop();
      }, delay);
    };
    loop();
  }, [fn]);
  useEffect(() => stop, [stop]);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      start();
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

function Stepper({ onStep, children, label }: { onStep: () => void; children: React.ReactNode; label: string }) {
  const handlers = useRepeat(onStep);
  return (
    <button
      type="button"
      aria-label={label}
      {...handlers}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onStep();
        }
      }}
      className="press grid size-16 shrink-0 touch-none place-items-center rounded-full bg-surface-3 text-chalk active:bg-line"
    >
      {children}
    </button>
  );
}

export function ExerciseSheet({
  slot,
  logged,
  onLog,
  onUndo,
  onClose,
  nextName,
  onNext,
}: {
  slot: SlotView;
  logged: LoggedMap;
  onLog: (setNumber: number, weightKg: number, reps: number, target?: TrainingTarget) => void;
  onUndo: (setNumber: number) => void;
  onClose: () => void;
  nextName?: string;
  onNext?: () => void;
}) {
  const { exercise: ex, sets, suggestion } = slot;
  const barbell = BARBELL.has(ex.pattern);
  const smallPlates = !!slot.planned && barbell;
  const grid = smallPlates ? { step: 2.5, min: 20 } : weightGrid(ex);
  const { step } = grid;
  const firstOpen = sets.findIndex((_, i) => !logged[i + 1]);
  const [active, setActive] = useState(firstOpen === -1 ? sets.length - 1 : firstOpen);
  const allDone = sets.every((_, i) => logged[i + 1]);

  const FIRST: Record<string, number> = { "lateral-raise": 5, "face-pull": 15, curl: 10, "hammer-curl": 12.5, "overhead-ext": 15 };
  const firstTime = FIRST[ex.pattern] ?? (barbell ? 20 : ex.addedWeight ? 0 : ex.perHand ? 12.5 : 20);
  // Pre-fill with what was done last time; the suggestion only covers sets with no history.
  // In a deload week the deloaded weight comes first (last normal session × 0.8).
  const lastTime = (i: number) => slot.previous?.sets.find((p) => p.setNumber === i + 1);
  const deloadWeight = (i: number) => (suggestion.reason === "deload" ? suggestion.weights[i] : null);
  const startWeight = (i: number) =>
    logged[i + 1]?.weightKg ?? (slot.planned ? suggestion.weights[i] : deloadWeight(i) ?? lastTime(i)?.weightKg ?? suggestion.weights[i]) ?? snap(firstTime, grid);
  const startReps = (i: number) => logged[i + 1]?.reps ?? (slot.planned ? sets[i].repMin : lastTime(i)?.reps ?? sets[i].repMax);
  const [weights, setWeights] = useState(() => sets.map((_, i) => startWeight(i)));
  const [reps, setReps] = useState(() => sets.map((_, i) => startReps(i)));
  const [editing, setEditing] = useState(false);
  const [actualMode, setActualMode] = useState(false);
  const [hard, setHard] = useState(false);

  // When the top set gets logged at a new weight, carry back-off weights along with it.
  const carryBackoff = (w: number) => {
    if (slot.planned || sets[0]?.kind !== "top" || w === lastTime(0)?.weightKg) return;
    setWeights((ws) => ws.map((x, i) => (i > 0 && !logged[i + 1] && sets[i].kind === "backoff" ? snap(w * RULES.backoffFactor, grid) : x)));
  };

  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const spark = useRef<ClickSparkHandle>(null);
  const chips = useRef<HTMLDivElement>(null);
  const { start: startRest, rest, remaining } = useRest();

  const target = slot.targets?.[active];
  const saved = logged[active + 1];
  const w = target && !actualMode ? saved?.weightKg ?? target.weightKg : weights[active];
  const r = target && !actualMode ? saved?.reps ?? target.reps : reps[active];
  const prescription = sets[active];
  const isLogged = !!logged[active + 1];
  const effort = prescription.rpe === undefined ? null : powerliftingEffortCue(prescription.rpe);

  /* ── enter / exit ── */
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ reduce: "(prefers-reduced-motion: reduce)", ok: "(prefers-reduced-motion: no-preference)" }, (c) => {
        const reduce = !!c.conditions?.reduce;
        gsap.fromTo(".sheet-backdrop", { opacity: 0 }, { opacity: 1, duration: 0.3 });
        if (reduce) {
          gsap.fromTo(panel.current, { opacity: 0 }, { opacity: 1, duration: 0.2 });
          return;
        }
        gsap
          .timeline()
          .fromTo(panel.current, { yPercent: 100 }, { yPercent: 0, duration: 0.55, ease: "expo.out" })
          .fromTo(".sheet-reveal", { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "expo.out", stagger: 0.05 }, "-=0.35");
      });
    },
    { scope: root },
  );

  const close = useCallback(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(root.current!.querySelector(".sheet-backdrop"), { opacity: 0, duration: 0.25 });
    gsap.to(panel.current, {
      yPercent: reduce ? 0 : 100,
      opacity: reduce ? 0 : 1,
      duration: reduce ? 0.15 : 0.32,
      ease: "power3.in",
      onComplete: onClose,
    });
  }, [onClose]);

  // Esc closes on desktop testing; Back gesture is native on iOS.
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.documentElement.style.overflow = "";
    };
  }, [close]);

  /* ── drag the grabber down to dismiss ── */
  const drag = useRef<{ y0: number; dy: number; t0: number } | null>(null);
  const onDragStart = (e: React.PointerEvent) => {
    drag.current = { y0: e.clientY, dy: 0, t0: performance.now() };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = Math.max(0, e.clientY - drag.current.y0);
    drag.current.dy = dy;
    gsap.set(panel.current, { y: dy * 0.9 });
  };
  const onDragEnd = () => {
    if (!drag.current) return;
    const { dy, t0 } = drag.current;
    const v = dy / Math.max(1, performance.now() - t0);
    drag.current = null;
    if (dy > 140 || v > 0.7) {
      gsap.set(panel.current, { y: 0, yPercent: (dy / panel.current!.offsetHeight) * 100 });
      close();
    } else gsap.to(panel.current, { y: 0, duration: 0.4, ease: "back.out(1.6)" });
  };

  /* ── controls ── */
  const bump = (d: number) => {
    haptic();
    // Next loadable weight in that direction, even if the current one is off the grid.
    const next = (x: number) => (d > 0 ? Math.floor(x / step + 1e-6) + 1 : Math.ceil(x / step - 1e-6) - 1) * step;
    setWeights((ws) => ws.map((x, i) => (i === active ? Math.max(grid.min, next(x)) : x)));
  };
  const bumpReps = (d: number) => {
    haptic();
    setReps((rs) => rs.map((x, i) => (i === active ? Math.max(0, Math.min(50, x + d)) : x)));
  };
  const incW = useCallback(() => bump(step), [active, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const decW = useCallback(() => bump(-step), [active, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const incR = useCallback(() => bumpReps(1), [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const decR = useCallback(() => bumpReps(-1), [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const select = (i: number) => {
    haptic();
    setActive(i);
    setEditing(false);
    setActualMode(false);
  };

  const enterActual = () => {
    setWeights((values) => values.map((value, i) => i === active ? w : value));
    setReps((values) => values.map((value, i) => i === active ? r : value));
    setHard(!!saved?.trainingTarget?.hard);
    setActualMode(true);
  };

  const log = () => {
    haptic("thud");
    spark.current?.spark();
    const setNo = active + 1;
    onLog(setNo, w, r, target ? { ...target, hard: actualMode && hard } : undefined);
    if (active === 0) carryBackoff(w);
    // stamp the chip
    const chip = chips.current?.querySelector<HTMLElement>(`[data-set="${setNo}"]`);
    if (chip && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.fromTo(chip, { scale: 1.35, rotate: -8 }, { scale: 1, rotate: 0, duration: 0.5, ease: "back.out(3)" });
    }
    const btn = root.current?.querySelector<HTMLElement>(".log-btn");
    if (btn) gsap.fromTo(btn, { scale: 0.94 }, { scale: 1, duration: 0.45, ease: "elastic.out(1, 0.45)" });

    const nextOpen = sets.findIndex((_, i) => i !== active && !logged[i + 1]);
    if (nextOpen !== -1) {
      startRest(prescription.restSec, `${ex.name} · next: set ${nextOpen + 1}`);
      setTimeout(() => setActive(nextOpen), 380);
    } else if (nextName) {
      startRest(prescription.restSec, `Next up: ${nextName}`);
    }
    setEditing(false);
    setActualMode(false);
  };

  const undo = () => {
    haptic();
    onUndo(active + 1);
  };

  /* ── derived text ── */
  const repsHit = r >= prescription.repMax;
  const unit = ex.addedWeight ? "kg added" : ex.perHand ? "kg / hand" : "kg";
  const reasonText = useMemo(() => {
    if (active !== 0 || !suggestion.last) return null;
    if (suggestion.reason === "progress") return `Try +${suggestion.delta} kg — you hit ${sets[0].repMax} reps twice running`;
    if (suggestion.reason === "deload") return "Deload week: go about 20% lighter, one set fewer";
    return `Last time: ${fmtKg(suggestion.last.weightKg)} × ${suggestion.last.reps}`;
  }, [active, suggestion, sets]);

  const decimals = Number.isInteger(w) ? 0 : Number.isInteger(w * 2) ? 1 : 2;

  return (
    <div ref={root} className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Log ${ex.name}`}>
      <div className="sheet-backdrop absolute inset-0 bg-black/70" onClick={close} />
      <div
        ref={panel}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[calc(100dvh-var(--safe-top)-8px)] max-w-[480px] flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-[0_-20px_60px_rgb(0_0_0/0.6)]"
      >
        {/* grabber + header */}
        <div className="shrink-0 touch-none" onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
          <div className="mx-auto mt-2.5 h-[5px] w-10 rounded-full bg-line" />
          <div className="flex items-center gap-2 px-3 pt-1.5 pb-1">
            <button onClick={close} aria-label="Close" className="press grid size-11 place-items-center rounded-full text-chalk-2">
              <IconChevronDown size={26} />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <h2 className="truncate font-display text-[22px] leading-tight font-bold tracking-tight uppercase">{ex.name}</h2>
              <p className="text-[12px] font-medium text-chalk-3">
                {sets.length} sets{slot.note ? ` · ${slot.note.toLowerCase()}` : ""}
                {slot.droppedSets ? " · deload" : ""}
              </p>
            </div>
            <div className="size-11" />
          </div>
        </div>

        <div className="scroll-area flex-1">
          {/* movement demo */}
          <div className="sheet-reveal relative mx-4 mt-1 overflow-hidden rounded-2xl bg-bg">
            <LiftDemo pattern={ex.pattern} label={ex.name} className="mx-auto block h-[150px] w-full" />
            {ex.notes && <p className="px-4 pb-3 text-[13px] leading-snug text-chalk-2">{ex.notes}</p>}
          </div>

          {/* set chips */}
          <div ref={chips} className="sheet-reveal no-scrollbar mt-4 flex gap-2 overflow-x-auto px-4 pt-2 pb-2">
            {sets.map((s, i) => {
              const l = logged[i + 1];
              const on = i === active;
              const planned = slot.targets?.[i];
              const prev = slot.previous?.sets.find((p) => p.setNumber === i + 1);
              return (
                <button
                  key={i}
                  data-set={i + 1}
                  onClick={() => select(i)}
                  aria-pressed={on}
                  className={`press relative flex min-h-[58px] min-w-[84px] shrink-0 flex-col items-start justify-start rounded-2xl px-3 py-2 text-left ${
                    on ? "bg-surface-3 ring-2 ring-red" : "bg-surface-2 text-chalk-2"
                  }`}
                >
                  <span className={`text-[10px] font-bold tracking-wider uppercase ${s.kind === "top" ? "text-red-ink" : ""}`}>
                    {slot.planned ? `Set ${i + 1}` : `${i + 1} · ${s.kind === "top" ? "Top" : s.kind === "backoff" ? "Back-off" : "Set"}`}
                  </span>
                  <span className="font-display text-[17px] leading-tight font-bold tnum">
                    {planned?.reps ?? repRange(s)} <span className="text-[12px] font-semibold text-chalk-3">{(planned?.reps ?? s.repMax) === 1 ? "rep" : "reps"}</span>
                  </span>
                  {slot.planned && suggestion.weights[i] != null && (
                    <span className="text-[12px] text-chalk-2">{fmtKg(suggestion.weights[i]!)} kg</span>
                  )}
                  {l && (
                    <span className="mt-1 text-[12px] leading-tight font-bold whitespace-nowrap text-chalk tnum">
                      Did {fmtKg(l.weightKg)}×{l.reps}
                    </span>
                  )}
                  {prev && (
                    <span className="mt-1 text-[12px] leading-tight whitespace-nowrap text-chalk-3 tnum">
                      Last {fmtKg(prev.weightKg)}×{prev.reps}
                    </span>
                  )}
                  {l && (
                    <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-red text-chalk">
                      <IconCheck size={12} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* weight */}
          <section className="sheet-reveal mt-4 px-4" aria-label="Weight">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold tracking-[0.12em] text-chalk-3 uppercase">
                {target ? (actualMode ? "Actual weight" : `Set ${active + 1} weight`) : `${setLabel(prescription.kind)} · weight`}
              </span>
              {active === 0 && suggestion.reason === "progress" && (
                <span className="flex items-center gap-1 rounded-full bg-red/15 px-2.5 py-1 text-[12px] font-bold text-red-ink">
                  <IconArrowUp size={13} /> Try +{suggestion.delta} kg
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              {(!target || actualMode) && <Stepper onStep={decW} label={`Minus ${step} kilograms`}>
                <IconMinus size={26} />
              </Stepper>}
              <button
                className="flex min-w-0 flex-1 items-baseline justify-center"
                onClick={() => setEditing(true)}
                disabled={!!target && !actualMode}
                aria-label={`Weight ${w} ${unit}${target && !actualMode ? "" : ". Tap to type."}`}
              >
                {editing ? (
                  <input
                    autoFocus
                    inputMode="decimal"
                    defaultValue={fmtKg(w)}
                    onBlur={(e) => {
                      const v = parseFloat(e.target.value.replace(",", "."));
                      if (Number.isFinite(v) && v >= 0 && v <= 600) setWeights((ws) => ws.map((x, i) => (i === active ? snap(v, grid) : x)));
                      setEditing(false);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    className="w-[200px] bg-transparent text-center font-display text-[84px] leading-none font-extrabold text-chalk outline-none tnum"
                  />
                ) : (
                  <span className="font-display leading-none font-extrabold text-chalk">
                    <Counter value={w} decimals={decimals} fontSize={84} fontWeight={800} duration={0.55} bounce={0.25} intro={false} />
                  </span>
                )}
                <span className="ml-1.5 font-display text-[20px] font-semibold text-chalk-3">{unit}</span>
              </button>
              {(!target || actualMode) && <Stepper onStep={incW} label={`Plus ${step} kilograms`}>
                <IconPlus size={26} />
              </Stepper>}
            </div>
            {target && slot.referenceMaxKg && (
              <p className="mt-1 text-center text-[13px] font-semibold text-red-ink">
                {fmtKg(target.weightKg)} kg target · {percentOfMax(target.weightKg, slot.referenceMaxKg)}% of your {fmtKg(slot.referenceMaxKg)} kg estimated max
              </p>
            )}
            {effort && (
              <div className="mt-2 rounded-xl bg-bg px-3 py-2.5 text-[13px] leading-snug text-chalk-2">
                <p className="font-semibold text-chalk">{effort}.</p>
                <p className="mt-0.5">Do only the listed reps. Lower the weight if the set feels harder than this.</p>
                {prescription.percent !== undefined && slot.referenceMaxKg !== undefined && (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-semibold text-red-ink">How was the weight picked?</summary>
                    <p className="mt-1">Your recent sets put your training max at {fmtKg(slot.referenceMaxKg)} kg. This set starts at {prescription.percent}% of that estimate. A harder set earlier in the session can lower the next target.</p>
                  </details>
                )}
              </div>
            )}
            {reasonText && <p className="mt-1 text-center text-[13px] text-chalk-2">{reasonText}</p>}
            {barbell && (
              <div className="mt-3 rounded-2xl bg-bg px-3 py-1.5">
                <PlateBar weight={w} smallPlates={smallPlates} />
              </div>
            )}
          </section>

          {/* reps */}
          <section className="sheet-reveal mt-4 px-4" aria-label="Reps">
            <div className="flex items-center justify-between rounded-2xl bg-surface-2 py-2 pr-2 pl-4">
              <div>
                <div className="text-[12px] font-bold tracking-[0.12em] text-chalk-3 uppercase">Reps</div>
                <div className={`text-[13px] font-medium ${repsHit ? "text-green" : "text-chalk-2"}`}>
                  {target ? `Target ${target.reps} ${target.reps === 1 ? "rep" : "reps"}${slot.repsPerLeg ? " per leg" : ""}` : repsHit ? "Top of range" : `Target ${repRange(prescription)}`}
                </div>
              </div>
              <div className="flex items-center gap-1">
                {(!target || actualMode) && <Stepper onStep={decR} label="One rep fewer">
                  <IconMinus size={24} />
                </Stepper>}
                <span className="w-[64px] text-center font-display leading-none font-extrabold">
                  <Counter value={r} fontSize={52} fontWeight={800} duration={0.45} intro={false} />
                </span>
                {(!target || actualMode) && <Stepper onStep={incR} label="One rep more">
                  <IconPlus size={24} />
                </Stepper>}
              </div>
            </div>
            {actualMode && <label className="mt-3 flex min-h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 text-[14px] text-chalk-2">
              <input type="checkbox" checked={hard} onChange={(e) => setHard(e.target.checked)} className="size-5 accent-red" /> Felt harder than planned
            </label>}
            {slot.repsPerLeg && (
              <p className="mt-2 text-[13px] text-chalk-2">Start with your weaker leg and match its reps on the other side. Log one set after both legs.</p>
            )}
            <p className="mt-2 text-center text-[12px] text-chalk-3">
              Rest {fmtClock(prescription.restSec)} after this set{!slot.planned && " · stop 1 rep short"}
            </p>
          </section>
          <div className="h-4" />
        </div>

        {/* action bar — thumb zone */}
        <div className="shrink-0 border-t border-line/60 bg-surface px-4 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 12px)" }}>
          {target ? (
            <div className="flex gap-2">
              {actualMode ? (
                <>
                  <button type="button" onClick={() => { setEditing(false); setActualMode(false); }} className="press min-h-14 rounded-2xl bg-surface-3 px-3 text-[14px] font-semibold">Cancel</button>
                  <button type="button" onClick={log} className="log-btn press min-h-14 flex-1 rounded-2xl bg-red px-3 font-bold">Save {fmtKg(w)} kg × {r}</button>
                </>
              ) : (
                <>
                  {isLogged && <button type="button" onClick={undo} aria-label="Undo this set" className="press grid min-h-14 w-12 place-items-center rounded-2xl bg-surface-3"><IconUndo size={22} /></button>}
                  <button type="button" onClick={enterActual} className="press min-h-14 flex-1 rounded-2xl bg-surface-3 px-2 text-[14px] font-semibold">{isLogged ? "Edit result" : "Different result"}</button>
                  {!isLogged && <button type="button" onClick={log} className="log-btn press min-h-14 flex-1 rounded-2xl bg-red px-2 font-bold">Did it</button>}
                  {allDone && onNext && nextName && <button type="button" onClick={onNext} className="press min-h-14 flex-1 rounded-2xl bg-chalk px-2 text-[14px] font-bold text-bg">Next lift</button>}
                </>
              )}
            </div>
          ) : allDone && onNext && nextName && logged[active + 1]?.weightKg === w && logged[active + 1]?.reps === r ? (
            <div className="flex gap-2">
              <button onClick={undo} aria-label="Undo this set" className="press grid h-16 w-16 place-items-center rounded-2xl bg-surface-3 text-chalk-2">
                <IconUndo size={24} />
              </button>
              <button
                onClick={() => {
                  haptic();
                  onNext();
                }}
                className="press flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl bg-chalk font-display text-[20px] font-extrabold tracking-wide text-bg uppercase"
              >
                <IconCheck size={22} /> Next: {nextName}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              {isLogged && (
                <button onClick={undo} aria-label="Undo this set" className="press grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-surface-3 text-chalk-2">
                  <IconUndo size={24} />
                </button>
              )}
              <ClickSpark ref={spark} sparkColor={slot.planned ? ["#f1ebdf", "#22d3ee", "#67e8f9"] : ["#f1ebdf", "#e0262f", "#ff5a52"]} sparkCount={14} sparkRadius={46} sparkSize={12} duration={520} className="flex-1">
                <button
                  onClick={log}
                  className="log-btn press flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-red font-display text-[22px] font-extrabold tracking-wide text-chalk uppercase shadow-[0_8px_24px_var(--accent-glow)] active:bg-red-press"
                >
                  {isLogged ? "Update" : "Log"} set {active + 1}
                  <span className="font-semibold text-chalk/70 tnum normal-case">
                    · {fmtKg(w)} × {r}
                  </span>
                </button>
              </ClickSpark>
            </div>
          )}
          {rest && remaining > 0 && (
            <p className="mt-2 text-center text-[13px] font-semibold text-chalk-2 tnum">Resting · {fmtClock(remaining)}</p>
          )}
        </div>
      </div>
    </div>
  );
}
