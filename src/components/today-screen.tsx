"use client";

import { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import type { DayView, SlotView, getStreak } from "@/lib/views";
import { repRange } from "@/lib/program-data";
import { powerliftingEffortCue } from "@/lib/powerlifting";
import { percentOfMax, type TrainingTarget } from "@/lib/powerlifting-progress";
import { addDays, DAY_NAMES, daysBetween, dowOf, shortDate } from "@/lib/dates";
import { mutate, ApiError } from "@/lib/client-api";
import { ExerciseSheet, fmtKg, type LoggedMap } from "./exercise-sheet";
import { LiftDemo } from "./lift-demo";
import { IconArrowUp, IconCheck } from "./icons";
import { useToast } from "./toast";
import { LogoMark } from "./logo";

gsap.registerPlugin(useGSAP);

type LogState = Record<string, LoggedMap>; // key: `${date}:${exerciseId}`
const k = (date: string, exId: number) => `${date}:${exId}`;

function seedLogs(views: DayView[]): LogState {
  const s: LogState = {};
  for (const v of views) for (const slot of v.slots) s[k(v.date, slot.exercise.id)] = Object.fromEntries(slot.logged.map((l) => [l.setNumber, l]));
  return s;
}

const SPLIT_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

export function TodayScreen({
  today,
  views,
  streak,
  meetDate,
  programSwitch,
  powerlifting = false,
  planOverview,
  initialWorkoutDate = today,
}: {
  today: string;
  views: DayView[];
  streak?: ReturnType<typeof getStreak>;
  meetDate: string | null;
  programSwitch: React.ReactNode;
  powerlifting?: boolean;
  planOverview?: React.ReactNode;
  initialWorkoutDate?: string;
}) {
  const toast = useToast();

  const byDate = useMemo(() => new Map(views.map((v) => [v.date, v])), [views]);
  const initialDate = byDate.has(initialWorkoutDate) ? initialWorkoutDate : views[0].date;
  const [selected, setSelected] = useState(initialDate);
  const [prevToday, setPrevToday] = useState(today);
  if (prevToday !== today) {
    setPrevToday(today);
    setSelected(initialDate);
  }
  const view = byDate.get(selected) ?? byDate.get(initialDate)!;
  const viewDate = view.date;

  // Local optimistic copies, re-seeded whenever the on-device data changes.
  const [logs, setLogs] = useState<LogState>(() => seedLogs(views));
  const [prevViews, setPrevViews] = useState(views);
  if (prevViews !== views) {
    setPrevViews(views);
    setLogs(seedLogs(views));
  }

  const [openSlot, setOpenSlot] = useState<number | null>(null);

  const isToday = selected === today;
  const isRest = view.programDay.split === "Rest";
  const totalSets = view.slots.reduce((s, x) => s + x.sets.length, 0);
  const doneSets = view.slots.reduce((s, x) => s + Object.keys(logs[k(viewDate, x.exercise.id)] ?? {}).filter((n) => Number(n) <= x.sets.length).length, 0);
  const mins = Math.round(view.slots.reduce((s, x) => s + x.sets.reduce((a, p) => a + p.restSec + 45, 0), 0) / 60);
  const daysToMeet = meetDate ? daysBetween(today, meetDate) : null;
  const tomorrow = byDate.get(addDays(viewDate, 1));

  /* ── motion: title + list stagger whenever the shown day changes ── */
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline()
          .fromTo(".hero-word", { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: "expo.out" })
          .fromTo(".hero-sub", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5, ease: "expo.out" }, "-=0.5")
          .fromTo(".stagger-in", { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.45, ease: "expo.out", stagger: 0.04, clearProps: "all" }, "-=0.45");
      });
    },
    { scope: root, dependencies: [selected] },
  );

  const progressRef = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      if (!progressRef.current) return;
      gsap.to(progressRef.current, { scaleX: totalSets ? doneSets / totalSets : 0, duration: 0.7, ease: "expo.out" });
    },
    { dependencies: [doneSets, totalSets] },
  );

  /* ── writes ── */
  const logSet = async (slot: SlotView, setNumber: number, weightKg: number, reps: number, trainingTarget?: TrainingTarget | null) => {
    const key = k(viewDate, slot.exercise.id);
    const prev = logs[key]?.[setNumber];
    setLogs((s) => ({ ...s, [key]: { ...s[key], [setNumber]: { weightKg, reps, trainingTarget } } }));
    try {
      const res = await mutate("/api/sets", "POST", {
        programDayId: view.programDay.id,
        exerciseId: slot.exercise.id,
        date: viewDate,
        setNumber,
        weightKg,
        reps,
        trainingTarget,
        isTopSet: slot.sets[setNumber - 1]?.kind === "top",
      });
      if (res.queued) toast({ text: "Saved on this phone. Will sync when back online.", tone: "offline" });
    } catch (e) {
      setLogs((s) => {
        const m = { ...s[key] };
        if (prev) m[setNumber] = prev;
        else delete m[setNumber];
        return { ...s, [key]: m };
      });
      toast({ text: e instanceof ApiError ? e.message : "Couldn't save that set.", tone: "error" });
    }
  };

  const undoSet = async (slot: SlotView, setNumber: number) => {
    const key = k(viewDate, slot.exercise.id);
    const prev = logs[key]?.[setNumber];
    if (!prev) return;
    setLogs((s) => {
      const m = { ...s[key] };
      delete m[setNumber];
      return { ...s, [key]: m };
    });
    try {
      await mutate("/api/sets", "DELETE", { programDayId: view.programDay.id, exerciseId: slot.exercise.id, date: viewDate, setNumber });
      toast({
        text: `Set ${setNumber} removed`,
        action: {
          label: "Undo",
          run: () => {
            void logSet(slot, setNumber, prev.weightKg, prev.reps, prev.trainingTarget);
          },
        },
      });
    } catch {
      setLogs((s) => ({ ...s, [key]: { ...s[key], [setNumber]: prev } }));
      toast({ text: "Couldn't remove that set.", tone: "error" });
    }
  };

  const slot = openSlot != null ? view.slots[openSlot] : null;
  const nextSlotIndex = openSlot != null ? view.slots.findIndex((s, i) => i > openSlot && Object.keys(logs[k(viewDate, s.exercise.id)] ?? {}).length < s.sets.length) : -1;

  const weekStrip = (
    <nav aria-label="Training week" className="mt-5 grid grid-cols-7 gap-1.5">
      {views.map((v) => {
        const dow = v.programDay.dayOfWeek;
        const d = v.date;
        const on = d === selected;
        const isT = d === today;
        const trained = v.slots.some((s) => Object.keys(logs[k(d, s.exercise.id)] ?? {}).length > 0);
        const rest = v.programDay.split === "Rest";
        return (
          <button
            key={d}
            type="button"
            onClick={() => {
              setOpenSlot(null);
              setSelected(d);
            }}
            aria-pressed={on}
            aria-current={isT ? "date" : undefined}
            aria-label={`${DAY_NAMES[dow]}: ${rest ? "rest" : v.programDay.split}`}
            className={`press relative flex h-[62px] flex-col items-center justify-center rounded-2xl ${
              on ? "bg-chalk text-bg" : isT ? "bg-surface-3 text-chalk" : "bg-surface text-chalk-2"
            }`}
          >
            <span className={`text-[11px] font-bold ${on ? "text-bg/60" : "text-chalk-3"}`}>{powerlifting ? DAY_NAMES[dow].slice(0, 3) : SPLIT_LETTER[dow]}</span>
            <span className="font-display text-[13.5px] leading-tight font-bold tracking-tight uppercase">{rest ? "Rest" : v.programDay.split === "Strength" ? "S+B" : v.programDay.split}</span>
            {isT && !on && <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-red" />}
            {trained && (
              <span className={`absolute -top-1 -right-1 grid size-4 place-items-center rounded-full ${on ? "bg-red text-chalk" : "bg-chalk text-bg"}`}>
                <IconCheck size={10} />
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div ref={root} className="px-5" style={{ paddingTop: "calc(var(--safe-top) + 14px)" }}>
      {programSwitch}
      {/* top line */}
      <div className="flex items-center justify-between text-[12px] font-bold tracking-[0.14em] text-chalk-2 uppercase">
        <span className="flex items-center gap-2">
          <LogoMark size={22} className="-my-1" />
          
          {isToday ? "Today" : DAY_NAMES[dowOf(selected)]} · {shortDate(selected)}
        </span>
        <span className="tnum">
          Wk {view.week}
          {view.deload && <span className="ml-1.5 rounded-full bg-amber px-2 py-0.5 text-bg">Deload</span>}
          {daysToMeet != null && daysToMeet >= 0 && <span className="text-chalk-3"> · {daysToMeet}d to meet</span>}
        </span>
      </div>

      {powerlifting && weekStrip}

      {/* hero */}
      <header className="mt-3">
        <h1 className={`overflow-hidden font-display leading-[0.82] font-extrabold tracking-[-0.025em] uppercase italic ${powerlifting ? "text-[clamp(58px,17vw,86px)]" : "text-[92px]"}`}>
          <span className="hero-word inline-block pr-2">{isRest ? "Rest" : view.programDay.split}</span>
        </h1>
        <p className="hero-sub mt-2 font-display text-[22px] font-semibold text-chalk-2 uppercase">
          {isRest ? (view.programDay.note ?? "Recover. Eat. Sleep.") : view.programDay.focus}
        </p>
      </header>

      {planOverview}
      {streak && <section aria-label="Streak" className="mt-4 rounded-3xl bg-surface px-4 py-3">
        <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.14em] text-chalk-3 uppercase">
          <span>Streak · since {shortDate(streak.since)} {streak.since.slice(0, 4)}</span>
          <span className={streak.todayDone ? "text-red-ink" : ""}>{streak.todayDone ? "Today counted" : "Finish today +1"}</span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-4">
          {([[streak.years, "year"], [streak.months, "month"], [streak.days, "day"]] as const).map(([n, unit]) => (
            <span key={unit} className="flex items-baseline gap-1">
              <span className="font-display text-[34px] leading-none font-extrabold tnum">{n}</span>
              <span className="text-[12px] font-semibold text-chalk-2">{n === 1 ? unit : `${unit}s`}</span>
            </span>
          ))}
        </div>
      </section>}

      {!powerlifting && weekStrip}

      {!isToday && byDate.has(today) && (
        <button onClick={() => { setSelected(today); }} className="press mt-3 w-full rounded-xl bg-surface py-2.5 text-[13px] font-semibold text-chalk-2">
          Viewing {DAY_NAMES[dowOf(selected)]} · back to today
        </button>
      )}

      {powerlifting && viewDate > today && !isRest && (
        <p className="mt-3 text-[13px] text-chalk-2">Log sets for {DAY_NAMES[dowOf(viewDate)]}, {shortDate(viewDate)}.</p>
      )}

      {isRest ? (
        <div className="mt-6 space-y-4">
          {tomorrow && tomorrow.programDay.split !== "Rest" && (
            <button onClick={() => { setSelected(tomorrow.date); }} className="stagger-in press block w-full rounded-3xl bg-surface p-4 text-left">
              <div className="text-[12px] font-bold tracking-[0.14em] text-chalk-3 uppercase">Next day · {DAY_NAMES[tomorrow.programDay.dayOfWeek]}</div>
              <div className="mt-1 font-display text-[30px] leading-none font-extrabold uppercase">
                {tomorrow.programDay.split} <span className="text-chalk-2">· {tomorrow.programDay.focus}</span>
              </div>
              <div className="mt-2 text-[13px] text-chalk-2">{tomorrow.slots.map((s) => s.exercise.name).join(" · ")}</div>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* progress */}
          <div className="stagger-in mt-5 flex items-center gap-3">
            <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
              <span ref={progressRef} className="absolute inset-0 origin-left scale-x-0 rounded-full bg-red" />
            </div>
            <span className="text-[13px] font-semibold text-chalk-2 tnum">
              {doneSets}/{totalSets} sets · ~{mins} min
            </span>
          </div>

          {/* exercises */}
          <ol className="mt-4 space-y-2.5">
            {view.slots.map((s, i) => {
              const l = logs[k(viewDate, s.exercise.id)] ?? {};
              const n = Object.keys(l).filter((x) => Number(x) <= s.sets.length).length;
              const complete = n >= s.sets.length;
              const top =
                l[1]?.weightKg ??
                (s.suggestion.reason === "deload" ? s.suggestion.weights[0] : null) ??
                s.previous?.sets.find((p) => p.setNumber === 1)?.weightKg ??
                s.suggestion.weights[0];
              const unit = s.exercise.addedWeight ? "+kg" : "kg";
              return (
                <li key={`${s.exercise.id}-${i}`} className="stagger-in">
                  <button
                    onClick={() => setOpenSlot(i)}
                    className={`press flex w-full items-stretch gap-3 rounded-3xl p-3 text-left transition-colors ${complete ? "bg-surface/60" : "bg-surface"}`}
                  >
                    <div className={`relative w-[76px] shrink-0 overflow-hidden rounded-2xl bg-bg ${complete ? "opacity-50" : ""}`}>
                      <LiftDemo pattern={s.exercise.pattern} still fit stillAt={0.55} className="absolute inset-0 h-full w-full" />
                      {s.exercise.isMainLift && <span className="absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-red" aria-label="Main lift" />}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                      <div>
                        <div className={`text-[17px] leading-tight font-semibold ${complete ? "text-chalk-2" : ""}`}>{s.exercise.name}</div>
                        {s.planned ? <PlannedSets slot={s} /> : <div className="mt-0.5 text-[13px] text-chalk-3">{describeSets(s)}</div>}
                        {n > 0 && <SetsLine label="Did" sets={Object.entries(l).map(([num, x]) => ({ setNumber: Number(num), ...x }))} />}
                        {s.previous && <SetsLine label="Last" sets={s.previous.sets} />}
                      </div>
                      <div className="mt-2 flex gap-1" aria-label={`${n} of ${s.sets.length} sets done`}>
                        {s.sets.map((p, j) => (
                          <span
                            key={j}
                            className={`h-2 flex-1 max-w-7 rounded-full ${l[j + 1] ? (p.kind === "top" ? "bg-red" : "bg-chalk") : p.kind === "top" ? "bg-red/25" : "bg-surface-3"}`}
                          />
                        ))}
                      </div>
                    </div>
                    {(complete || !s.planned) && <div className="flex shrink-0 flex-col items-end justify-center">
                      {complete ? (
                        <span className="grid size-11 place-items-center rounded-full bg-chalk text-bg">
                          <IconCheck size={22} />
                        </span>
                      ) : top != null ? (
                        <>
                          <span className="font-display text-[30px] leading-none font-extrabold tnum">{fmtKg(top)}</span>
                          <span className="flex items-center gap-0.5 text-[11px] font-bold tracking-wide uppercase">
                            {s.suggestion.reason === "progress" && !l[1] ? (
                              <span className="flex items-center text-red-ink">
                                <IconArrowUp size={11} />
                                Try +{s.suggestion.delta}
                              </span>
                            ) : (
                              <span className="text-chalk-3">{unit}</span>
                            )}
                          </span>
                        </>
                      ) : (
                        <span className="rounded-full bg-surface-3 px-2.5 py-1 text-[11px] font-bold tracking-wide text-chalk-2 uppercase">Set weight</span>
                      )}
                    </div>}
                  </button>
                </li>
              );
            })}
          </ol>

        </>
      )}

      {slot && (
        <ExerciseSheet
          key={`${viewDate}-${openSlot}`}
          slot={slot}
          logged={logs[k(viewDate, slot.exercise.id)] ?? {}}
          onLog={(n, w, r, target) => void logSet(slot, n, w, r, target)}
          onUndo={(n) => void undoSet(slot, n)}
          onClose={() => setOpenSlot(null)}
          nextName={nextSlotIndex >= 0 ? view.slots[nextSlotIndex].exercise.name : undefined}
          onNext={nextSlotIndex >= 0 ? () => setOpenSlot(nextSlotIndex) : undefined}
        />
      )}
    </div>
  );
}

function SetsLine({ label, sets }: { label: string; sets: { setNumber: number; weightKg: number; reps: number }[] }) {
  const text = [...sets]
    .sort((a, b) => a.setNumber - b.setNumber)
    .map((x) => `${fmtKg(x.weightKg)}×${x.reps}`)
    .join(" · ");
  return (
    <div className={`mt-0.5 text-[13px] tnum ${label === "Did" ? "font-semibold text-chalk" : "text-chalk-2"}`}>
      {label}: {text}
    </div>
  );
}

function PlannedSets({ slot }: { slot: SlotView }) {
  const groups = new Map<string, { count: number; label: string; effort?: string }>();
  slot.sets.forEach((set, i) => {
    const target = slot.targets?.[i];
    const weight = target?.weightKg;
    const reps = `${target?.reps ?? repRange(set)} ${(target?.reps ?? set.repMax) === 1 ? "rep" : "reps"}${slot.repsPerLeg ? " per leg" : ""}`;
    const percent = weight != null && slot.referenceMaxKg ? ` · ${percentOfMax(weight, slot.referenceMaxKg)}% of max` : "";
    const label = weight == null ? reps : `${reps} at ${fmtKg(weight)} kg${percent}`;
    const key = `${label}:${set.rpe}`;
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { count: 1, label, effort: set.rpe === undefined ? undefined : powerliftingEffortCue(set.rpe) });
  });
  return (
    <span className="mt-1 block space-y-1.5 text-[13px] leading-snug">
      {[...groups].map(([key, { count, label, effort }]) => (
        <span key={key} className="block">
          <span className="block font-semibold text-chalk tnum">{count} {count === 1 ? "set" : "sets"} of {label}</span>
          {effort && <span className="block text-chalk-2">{effort}</span>}
        </span>
      ))}
    </span>
  );
}

function describeSets(s: SlotView) {
  const top = s.sets.filter((x) => x.kind === "top");
  const back = s.sets.filter((x) => x.kind === "backoff");
  const work = s.sets.filter((x) => x.kind === "work");
  const parts: string[] = [];
  if (top.length) parts.push(`${top.length}×${repRange(top[0])} heavy`);
  if (back.length) parts.push(`${back.length}×${repRange(back[0])}`);
  if (work.length) parts.push(`${work.length}×${repRange(work[0])}`);
  const rest = s.sets[0]?.restSec ?? 0;
  const restTxt = rest % 60 === 0 ? `${rest / 60} min` : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}`;
  return `${parts.join(" + ")} · ${restTxt} rest`;
}
