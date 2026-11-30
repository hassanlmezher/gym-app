"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import Counter from "./reactbits/Counter";
import ClickSpark, { type ClickSparkHandle } from "./reactbits/ClickSpark";
import { TrendChart, rolling7, type Point } from "./trend-chart";
import { IconCheck, IconMinus, IconPlus, IconFlame, IconUndo } from "./icons";
import { mutate, ApiError } from "@/lib/client-api";
import { haptic } from "@/lib/haptics";
import { addDays, daysBetween, localISODate, shortDate, weekStart, dayShort } from "@/lib/dates";
import { RULES } from "@/lib/program-data";
import { useToast } from "./toast";
import { sfx } from "@/lib/sound";

gsap.registerPlugin(useGSAP);

const GOAL = 100;
type Range = "1M" | "3M" | "All";

function weekly(rows: Point[]) {
  const m = new Map<string, number[]>();
  for (const r of rows) {
    const w = weekStart(r.date);
    m.set(w, [...(m.get(w) ?? []), r.value]);
  }
  const weeks = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([week, v]) => ({ week, avg: v.reduce((s, x) => s + x, 0) / v.length }));
  return weeks.map((w, i) => {
    const prev = i > 0 && daysBetween(weeks[i - 1].week, w.week) === 7 ? weeks[i - 1] : null;
    return { ...w, change: prev ? (w.avg - prev.avg) / prev.avg : null };
  });
}

function useHold(fn: () => void) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (t.current) clearTimeout(t.current);
  };
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      fn();
      let d = 380;
      const loop = () => {
        t.current = setTimeout(() => {
          fn();
          d = Math.max(50, d * 0.8);
          loop();
        }, d);
      };
      loop();
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

export function BodyScreen({ today: serverToday, initial }: { today: string; initial: { date: string; weightKg: number }[] }) {
  const toast = useToast();
  const [today, setToday] = useState(serverToday);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- phone clock is only known after hydration
  useEffect(() => setToday(localISODate(Intl.DateTimeFormat().resolvedOptions().timeZone)), []);

  const toPoints = (xs: typeof initial) => xs.map((r) => ({ date: r.date, value: r.weightKg }));
  const [rows, setRows] = useState<Point[]>(() => toPoints(initial));
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setRows(toPoints(initial));
  }

  const latest = rows[rows.length - 1];
  const todays = rows.find((r) => r.date === today);
  const [draft, setDraft] = useState<number>(todays?.value ?? latest?.value ?? 90);
  const [range, setRange] = useState<Range>("3M");
  const spark = useRef<ClickSparkHandle>(null);
  const root = useRef<HTMLDivElement>(null);

  const step = useCallback((d: number) => {
    haptic();
    sfx(d > 0 ? "up" : "down");
    setDraft((v) => Math.round((v + d) * 10) / 10);
  }, []);
  const up = useHold(useCallback(() => step(0.1), [step]));
  const down = useHold(useCallback(() => step(-0.1), [step]));

  const shown = useMemo(() => {
    if (range === "All") return rows;
    const from = addDays(today, range === "1M" ? -30 : -91);
    return rows.filter((r) => r.date >= from);
  }, [rows, range, today]);
  const smooth = useMemo(() => rolling7(rows).filter((p) => shown.some((s) => s.date === p.date)), [rows, shown]);

  const weeks = useMemo(() => weekly(rows), [rows]);
  const thisWeek = weeks[weeks.length - 1];
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    const c = weeks[i].change;
    if (c != null && c > RULES.gainFlagPct) streak++;
    else break;
  }
  const flagged = streak >= RULES.gainFlagWeeks;
  const weekAgo = rows.filter((r) => daysBetween(r.date, today) >= 7).pop();
  const delta = latest && weekAgo ? latest.value - weekAgo.value : null;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(".stagger-in", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: "expo.out", stagger: 0.05, clearProps: "all" });
      });
    },
    { scope: root },
  );

  const save = async () => {
    const value = Math.round(draft * 10) / 10;
    if (value < 30 || value > 250) return toast({ text: "Weight must be 30–250 kg.", tone: "error" });
    haptic("thud");
    sfx("thunk");
    spark.current?.spark();
    const before = rows;
    setRows((rs) => [...rs.filter((r) => r.date !== today), { date: today, value }].sort((a, b) => (a.date < b.date ? -1 : 1)));
    try {
      const res = await mutate("/api/bodyweight", "POST", { date: today, weightKg: value });
      if (res.queued) toast({ text: "Saved on this phone. Will sync when online.", tone: "offline" });
    } catch (e) {
      setRows(before);
      sfx("error");
      toast({ text: e instanceof ApiError ? e.message : "Couldn't save.", tone: "error" });
    }
  };

  const remove = async (date: string) => {
    const before = rows;
    const gone = rows.find((r) => r.date === date);
    setRows((rs) => rs.filter((r) => r.date !== date));
    try {
      await mutate("/api/bodyweight", "DELETE", { date });
      if (gone)
        toast({
          text: `Removed ${shortDate(date)}`,
          action: {
            label: "Undo",
            run: () => {
              setRows((rs) => [...rs, gone].sort((a, b) => (a.date < b.date ? -1 : 1)));
              void mutate("/api/bodyweight", "POST", { date, weightKg: gone.value });
            },
          },
        });
    } catch {
      setRows(before);
    }
  };

  const toGoal = latest ? GOAL - latest.value : null;

  return (
    <div ref={root} className="px-5" style={{ paddingTop: "calc(var(--safe-top) + 14px)" }}>
      <div className="text-[12px] font-bold tracking-[0.14em] text-chalk-2 uppercase">Bodyweight · bulk to {GOAL} kg</div>

      {/* hero number */}
      <div className="mt-3 flex items-end justify-between">
        <div className="font-display leading-none font-extrabold">
          {latest ? (
            <span className="flex items-baseline">
              <Counter value={latest.value} decimals={1} fontSize={88} fontWeight={800} intro duration={0.8} />
              <span className="ml-1.5 text-[24px] font-semibold text-chalk-3">kg</span>
            </span>
          ) : (
            <span className="text-[64px] text-chalk-3 uppercase italic">No data</span>
          )}
        </div>
        <div className="pb-2 text-right">
          {delta != null && (
            <div className={`font-display text-[22px] font-bold tnum ${delta >= 0 ? "text-chalk" : "text-chalk-2"}`}>
              {delta >= 0 ? "+" : "−"}
              {Math.abs(delta).toFixed(1)} kg
            </div>
          )}
          <div className="text-[12px] text-chalk-3">{delta != null ? "vs a week ago" : latest ? `Logged ${shortDate(latest.date)}` : ""}</div>
        </div>
      </div>
      {toGoal != null && (
        <div className="mt-3">
          <div className="relative h-2 overflow-hidden rounded-full bg-surface-2">
            <span className="absolute inset-y-0 left-0 rounded-full bg-red" style={{ width: `${Math.min(100, Math.max(2, (latest!.value / GOAL) * 100))}%` }} />
          </div>
          <div className="mt-1.5 text-[13px] text-chalk-2 tnum">{toGoal > 0 ? `${toGoal.toFixed(1)} kg to ${GOAL}` : `Past ${GOAL} kg by ${(-toGoal).toFixed(1)}`}</div>
        </div>
      )}

      {/* weigh-in */}
      <section className="stagger-in mt-5 rounded-3xl bg-surface p-4" aria-label="Weigh in">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[20px] font-bold uppercase">{todays ? "Today’s weigh-in" : "Weigh in"}</h2>
          <span className="text-[12px] text-chalk-3">Morning, after the bathroom</span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <button aria-label="Minus 0.1 kilograms" {...down} className="press grid size-16 touch-none place-items-center rounded-full bg-surface-3">
            <IconMinus size={26} />
          </button>
          <div className="font-display leading-none font-extrabold">
            <Counter value={draft} decimals={1} fontSize={64} fontWeight={800} duration={0.4} intro={false} />
          </div>
          <button aria-label="Plus 0.1 kilograms" {...up} className="press grid size-16 touch-none place-items-center rounded-full bg-surface-3">
            <IconPlus size={26} />
          </button>
        </div>
        <ClickSpark ref={spark} sparkColor={["#f1ebdf", "#e0262f"]} sparkCount={12} sparkRadius={40} duration={480} className="mt-4 block">
          <button
            onClick={save}
            className={`press flex h-16 w-full items-center justify-center gap-2 rounded-2xl font-display text-[21px] font-extrabold tracking-wide uppercase ${
              todays && todays.value === Math.round(draft * 10) / 10 ? "bg-chalk text-bg" : "bg-red text-chalk shadow-[0_8px_24px_rgb(224_38_47/0.35)]"
            }`}
          >
            {todays && todays.value === Math.round(draft * 10) / 10 ? (
              <>
                <IconCheck size={22} /> Logged today
              </>
            ) : (
              <>{todays ? "Update" : "Log"} {draft.toFixed(1)} kg</>
            )}
          </button>
        </ClickSpark>
      </section>

      {/* pace */}
      {thisWeek?.change != null && (
        <section
          className={`stagger-in mt-3 flex items-start gap-3 rounded-3xl p-4 ${flagged ? "bg-[var(--amber-wash)] text-amber" : "bg-surface"}`}
          aria-label="Weekly pace"
        >
          {flagged && <IconFlame size={22} className="mt-0.5 shrink-0" />}
          <div>
            <div className={`font-display text-[20px] font-bold uppercase ${flagged ? "" : "text-chalk"}`}>
              {thisWeek.change >= 0 ? "+" : "−"}
              {Math.abs(thisWeek.change * 100).toFixed(2)}% this week
            </div>
            <p className={`mt-0.5 text-[13px] leading-snug ${flagged ? "text-amber/90" : "text-chalk-2"}`}>
              {flagged
                ? `Gaining over 1% a week for ${streak} weeks running. Trim the surplus a little (around 200 kcal) — stay strong, not just heavy.`
                : thisWeek.change > 0.005
                  ? "In the 0.5–1% band. Good lean-bulk pace."
                  : thisWeek.change > 0
                    ? "Slow gain. Add ~200 kcal if it stays here."
                    : "Flat or down. Eat a bit more — protein first."}
            </p>
          </div>
        </section>
      )}

      {/* chart */}
      <section className="stagger-in mt-3 rounded-3xl bg-surface p-4" aria-label="Trend">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-[20px] font-bold uppercase">Trend</h2>
          <div className="flex rounded-xl bg-bg p-1" role="tablist" aria-label="Range">
            {(["1M", "3M", "All"] as Range[]).map((r) => (
              <button
                key={r}
                role="tab"
                aria-selected={range === r}
                onClick={() => {
                  sfx("tap");
                  setRange(r);
                }}
                className={`press h-9 min-w-12 rounded-lg px-3 text-[13px] font-bold ${range === r ? "bg-surface-3 text-chalk" : "text-chalk-3"}`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <TrendChart points={shown} smooth={smooth} target={{ value: GOAL, label: `${GOAL} kg goal` }} label="Bodyweight" />
      </section>

      {/* recent */}
      {rows.length > 0 && (
        <section className="stagger-in mt-3 rounded-3xl bg-surface p-2" aria-label="Recent entries">
          <h2 className="px-2 pt-2 pb-1 font-display text-[20px] font-bold uppercase">Recent</h2>
          <ul>
            {[...rows]
              .reverse()
              .slice(0, 10)
              .map((r, i, arr) => {
                const prev = arr[i + 1];
                const d = prev ? r.value - prev.value : null;
                return (
                  <li key={r.date} className="flex h-14 items-center gap-3 rounded-2xl px-2">
                    <span className="w-10 text-[12px] font-bold text-chalk-3 uppercase">{dayShort(r.date)}</span>
                    <span className="flex-1 text-[14px] text-chalk-2">{shortDate(r.date)}</span>
                    {d != null && (
                      <span className="w-14 text-right text-[13px] text-chalk-3 tnum">
                        {d >= 0 ? "+" : "−"}
                        {Math.abs(d).toFixed(1)}
                      </span>
                    )}
                    <span className="w-16 text-right font-display text-[20px] font-bold tnum">{r.value.toFixed(1)}</span>
                    <button onClick={() => { sfx("undo"); void remove(r.date); }} aria-label={`Delete ${shortDate(r.date)}`} className="press grid size-11 place-items-center rounded-full text-chalk-3">
                      <IconUndo size={18} />
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}
    </div>
  );
}
