"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import type { DayView, AbState, SlotView } from "@/lib/queries";
import type { AbKey } from "@/lib/program-data";
import { DAY_NAMES, daysBetween, dowOf, localISODate, shortDate } from "@/lib/dates";
import { mutate, ApiError } from "@/lib/client-api";
import { ExerciseSheet, fmtKg, type LoggedMap } from "./exercise-sheet";
import { AbCard, AbSheet } from "./abs";
import { LiftDemo } from "./lift-demo";
import { IconArrowUp, IconCheck } from "./icons";
import { useToast } from "./toast";
import { sfx } from "@/lib/sound";

gsap.registerPlugin(useGSAP);

type LogState = Record<string, LoggedMap>; // key: `${date}:${exerciseId}`
const k = (date: string, exId: number) => `${date}:${exId}`;

function seedLogs(views: DayView[]): LogState {
  const s: LogState = {};
  for (const v of views) for (const slot of v.slots) s[k(v.date, slot.exercise.id)] = Object.fromEntries(slot.logged.map((l) => [l.setNumber, { weightKg: l.weightKg, reps: l.reps }]));
  return s;
}

const SPLIT_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

export function TodayScreen({
  today,
  views,
  abs,
  meetDate,
}: {
  today: string;
  views: DayView[];
  abs: AbState;
  meetDate: string | null;
}) {
  const router = useRouter();
  const toast = useToast();

  // If the cached page is from an earlier day (offline), follow the phone's clock.
  const [localToday, setLocalToday] = useState(today);
  useEffect(() => {
    const t = localISODate(Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (t !== today) {
      // The phone's clock is only knowable after hydration; this runs at most once per stale page.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocalToday(t);
      if (navigator.onLine) router.refresh();
    }
  }, [today, router]);

  const byDate = useMemo(() => new Map(views.map((v) => [v.date, v])), [views]);
  const fallbackFor = (d: string) => views.find((v) => v.programDay.dayOfWeek === dowOf(d));
  const [selected, setSelected] = useState(localToday);
  const [prevToday, setPrevToday] = useState(localToday);
  if (prevToday !== localToday) {
    setPrevToday(localToday);
    setSelected(localToday);
  }
  const view = byDate.get(selected) ?? fallbackFor(selected)!;
  const viewDate = byDate.has(selected) ? selected : view.date;

  // Local optimistic copies, re-seeded whenever the server sends fresh props (router.refresh).
  const [logs, setLogs] = useState<LogState>(() => seedLogs(views));
  const [ab, setAb] = useState<{ key: AbKey; done: boolean; next: AbKey }>({ key: abs.key, done: abs.done, next: abs.next });
  const [prevProps, setPrevProps] = useState({ views, abs });
  if (prevProps.views !== views || prevProps.abs !== abs) {
    setPrevProps({ views, abs });
    setLogs(seedLogs(views));
    setAb({ key: abs.key, done: abs.done, next: abs.next });
  }

  const [openSlot, setOpenSlot] = useState<number | null>(null);
  const [abOpen, setAbOpen] = useState(false);

  const isToday = selected === localToday;
  const isRest = view.programDay.split === "Rest";
  const totalSets = view.slots.reduce((s, x) => s + x.sets.length, 0);
  const doneSets = view.slots.reduce((s, x) => s + Object.keys(logs[k(viewDate, x.exercise.id)] ?? {}).filter((n) => Number(n) <= x.sets.length).length, 0);
  const mins = Math.round(view.slots.reduce((s, x) => s + x.sets.reduce((a, p) => a + p.restSec + 45, 0), 0) / 60);
  const daysToMeet = meetDate ? daysBetween(localToday, meetDate) : null;
  const tomorrow = views.find((v) => v.programDay.dayOfWeek === (dowOf(selected) + 1) % 7);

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
  const logSet = async (slot: SlotView, setNumber: number, weightKg: number, reps: number) => {
    const key = k(viewDate, slot.exercise.id);
    const prev = logs[key]?.[setNumber];
    setLogs((s) => ({ ...s, [key]: { ...s[key], [setNumber]: { weightKg, reps } } }));
    try {
      const res = await mutate("/api/sets", "POST", {
        programDayId: view.programDay.id,
        exerciseId: slot.exercise.id,
        date: viewDate,
        setNumber,
        weightKg,
        reps,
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
            sfx("set");
            void logSet(slot, setNumber, prev.weightKg, prev.reps);
          },
        },
      });
    } catch {
      setLogs((s) => ({ ...s, [key]: { ...s[key], [setNumber]: prev } }));
      toast({ text: "Couldn't remove that set.", tone: "error" });
    }
  };

  const abDone = async () => {
    const before = ab;
    setAb({ key: ab.key, done: true, next: ab.next });
    try {
      await mutate("/api/abs", "POST", { date: localToday });
    } catch {
      setAb(before);
      toast({ text: "Couldn't save the circuit.", tone: "error" });
    }
  };
  const abUndo = async () => {
    const before = ab;
    setAb({ key: ab.key, done: false, next: ab.next });
    try {
      await mutate("/api/abs", "DELETE", { date: localToday });
    } catch {
      setAb(before);
    }
  };

  const slot = openSlot != null ? view.slots[openSlot] : null;
  const nextSlotIndex = openSlot != null ? view.slots.findIndex((s, i) => i > openSlot && Object.keys(logs[k(viewDate, s.exercise.id)] ?? {}).length < s.sets.length) : -1;

  return (
    <div ref={root} className="px-5" style={{ paddingTop: "calc(var(--safe-top) + 14px)" }}>
      {/* top line */}
      <div className="flex items-center justify-between text-[12px] font-bold tracking-[0.14em] text-chalk-2 uppercase">
        <span>
          {isToday ? "Today" : DAY_NAMES[dowOf(selected)]} · {shortDate(selected)}
        </span>
        <span className="tnum">
          Wk {view.week}
          {view.deload && <span className="ml-1.5 rounded-full bg-amber px-2 py-0.5 text-bg">Deload</span>}
          {daysToMeet != null && daysToMeet >= 0 && <span className="text-chalk-3"> · {daysToMeet}d to meet</span>}
        </span>
      </div>

      {/* hero */}
      <header className="mt-3">
        <h1 className="overflow-hidden font-display text-[92px] leading-[0.82] font-extrabold tracking-[-0.025em] uppercase italic">
          <span className="hero-word inline-block pr-2">{isRest ? "Rest" : view.programDay.split}</span>
        </h1>
        <p className="hero-sub mt-2 font-display text-[22px] font-semibold text-chalk-2 uppercase">
          {isRest ? (view.programDay.note ?? "Recover. Eat. Sleep.") : view.programDay.focus}
        </p>
      </header>

      {/* week strip */}
      <nav aria-label="This week" className="mt-5 grid grid-cols-7 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
          const v = views.find((x) => x.programDay.dayOfWeek === dow)!;
          const d = v.date;
          const on = d === selected;
          const isT = d === localToday;
          const trained = v.slots.some((s) => Object.keys(logs[k(d, s.exercise.id)] ?? {}).length > 0);
          const rest = v.programDay.split === "Rest";
          return (
            <button
              key={dow}
              onClick={() => {
                sfx("tap");
                setSelected(d);
              }}
              aria-pressed={on}
              aria-label={`${DAY_NAMES[dow]}: ${rest ? "rest" : v.programDay.split}`}
              className={`press relative flex h-[62px] flex-col items-center justify-center rounded-2xl ${
                on ? "bg-chalk text-bg" : isT ? "bg-surface-3 text-chalk" : "bg-surface text-chalk-2"
              }`}
            >
              <span className={`text-[11px] font-bold ${on ? "text-bg/60" : "text-chalk-3"}`}>{SPLIT_LETTER[dow]}</span>
              <span className="font-display text-[13.5px] leading-tight font-bold tracking-tight uppercase">{rest ? "Rest" : v.programDay.split}</span>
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

      {!isToday && (
        <button onClick={() => { sfx("tap"); setSelected(localToday); }} className="press mt-3 w-full rounded-xl bg-surface py-2.5 text-[13px] font-semibold text-chalk-2">
          Viewing {DAY_NAMES[dowOf(selected)]} · back to today
        </button>
      )}

      {isRest ? (
        <div className="mt-6 space-y-4">
          {isToday ? (
            <div className="stagger-in">
              <AbCard abKey={ab.key} done={ab.done} next={ab.next} onOpen={() => setAbOpen(true)} featured />
            </div>
          ) : (
            <p className="stagger-in rounded-3xl bg-surface p-4 text-[14px] text-chalk-2">The ab circuit shows up here on the day. It rotates A → B → C on its own.</p>
          )}
          {tomorrow && tomorrow.programDay.split !== "Rest" && (
            <button onClick={() => { sfx("tap"); setSelected(tomorrow.date); }} className="stagger-in press block w-full rounded-3xl bg-surface p-4 text-left">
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
              const top = l[1]?.weightKg ?? s.suggestion.weights[0];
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
                        <div className="mt-0.5 text-[13px] text-chalk-3">{describeSets(s)}</div>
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
                    <div className="flex shrink-0 flex-col items-end justify-center">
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
                                {s.suggestion.delta} {unit}
                              </span>
                            ) : (
                              <span className="text-chalk-3">{unit}</span>
                            )}
                          </span>
                        </>
                      ) : (
                        <span className="rounded-full bg-surface-3 px-2.5 py-1 text-[11px] font-bold tracking-wide text-chalk-2 uppercase">Set weight</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>

          {isToday && (
            <div className="stagger-in mt-5">
              <AbCard abKey={ab.key} done={ab.done} next={ab.next} onOpen={() => setAbOpen(true)} />
            </div>
          )}
        </>
      )}

      {slot && (
        <ExerciseSheet
          key={`${viewDate}-${openSlot}`}
          slot={slot}
          logged={logs[k(viewDate, slot.exercise.id)] ?? {}}
          onLog={(n, w, r) => void logSet(slot, n, w, r)}
          onUndo={(n) => void undoSet(slot, n)}
          onClose={() => setOpenSlot(null)}
          othersDone={view.slots.every((s, i) => i === openSlot || s.sets.every((_, j) => logs[k(viewDate, s.exercise.id)]?.[j + 1]))}
          nextName={nextSlotIndex >= 0 ? view.slots[nextSlotIndex].exercise.name : undefined}
          onNext={nextSlotIndex >= 0 ? () => setOpenSlot(nextSlotIndex) : undefined}
        />
      )}
      {abOpen && <AbSheet abKey={ab.key} done={ab.done} next={ab.next} onDone={abDone} onUndo={abUndo} onClose={() => setAbOpen(false)} />}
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

function describeSets(s: SlotView) {
  const top = s.sets.filter((x) => x.kind === "top");
  const back = s.sets.filter((x) => x.kind === "backoff");
  const work = s.sets.filter((x) => x.kind === "work");
  const parts: string[] = [];
  if (top.length) parts.push(`${top.length}×${top[0].repMin}–${top[0].repMax} heavy`);
  if (back.length) parts.push(`${back.length}×${back[0].repMin}–${back[0].repMax}`);
  if (work.length) parts.push(`${work.length}×${work[0].repMin}–${work[0].repMax}`);
  const rest = s.sets[0]?.restSec ?? 0;
  const restTxt = rest % 60 === 0 ? `${rest / 60} min` : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}`;
  return `${parts.join(" + ")} · ${restTxt} rest`;
}
