"use client";

import { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import type { LiftPR } from "@/lib/queries";
import { TrendChart } from "./trend-chart";
import { LiftDemo } from "./lift-demo";
import { IconTrophy, IconChevronDown } from "./icons";
import { dayShort, shortDate } from "@/lib/dates";
import { fmtKg } from "./exercise-sheet";
import { sfx } from "@/lib/sound";

gsap.registerPlugin(useGSAP);

type Session = {
  date: string;
  split: string;
  focus: string;
  volume: number;
  exercises: { exerciseId: number; name: string; isMainLift: boolean; addedWeight: boolean; sets: { setNumber: number; weightKg: number; reps: number; isTopSet: boolean }[] }[];
};

const SHORT: Record<string, string> = { squat: "Squat", "bench-press": "Bench", deadlift: "Deadlift", "weighted-pullup": "Pull-up" };
const PATTERN: Record<string, string> = { squat: "squat", "bench-press": "bench", deadlift: "deadlift", "weighted-pullup": "pullup" };

export function HistoryScreen({ prs, sessions }: { prs: LiftPR[]; sessions: Session[] }) {
  const [sel, setSel] = useState(prs.find((p) => p.series.length)?.slug ?? prs[0]?.slug);
  const [open, setOpen] = useState<string | null>(sessions[0] ? sessions[0].date + sessions[0].split : null);
  const root = useRef<HTMLDivElement>(null);
  const lift = prs.find((p) => p.slug === sel);
  const total = prs.filter((p) => p.slug !== "weighted-pullup").reduce((s, p) => s + (p.best?.e1rm ?? 0), 0);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(".stagger-in", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: "expo.out", stagger: 0.04, clearProps: "all" });
      });
    },
    { scope: root },
  );

  const series = useMemo(
    () => (lift?.series ?? []).map((s) => ({ date: s.date, value: Math.round(s.e1rm * 10) / 10, note: `${fmtKg(s.weightKg)} × ${s.reps}` })),
    [lift],
  );

  return (
    <div ref={root} className="px-5" style={{ paddingTop: "calc(var(--safe-top) + 14px)" }}>
      <div className="text-[12px] font-bold tracking-[0.14em] text-chalk-2 uppercase">History · Personal records</div>
      <h1 className="mt-3 font-display text-[64px] leading-[0.85] font-extrabold tracking-[-0.02em] uppercase italic">
        {total > 0 ? (
          <>
            {Math.round(total)}
            <span className="ml-2 text-[22px] font-semibold tracking-normal text-chalk-3 not-italic">kg est. total</span>
          </>
        ) : (
          "PR Board"
        )}
      </h1>
      <p className="mt-1.5 text-[13px] text-chalk-2">Estimated 1-rep maxes from your best sets (Epley). Tap a lift for its line.</p>

      {/* PR board */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {prs.map((p) => {
          const on = p.slug === sel;
          return (
            <button
              key={p.slug}
              onClick={() => {
                sfx("tap");
                setSel(p.slug);
              }}
              aria-pressed={on}
              className={`stagger-in press relative overflow-hidden rounded-3xl p-3.5 text-left ${on ? "bg-chalk text-bg" : "bg-surface"}`}
            >
              <div className="flex items-center justify-between">
                <span className={`font-display text-[19px] font-bold uppercase ${on ? "" : "text-chalk"}`}>{SHORT[p.slug] ?? p.name}</span>
                <span className="overflow-hidden rounded-xl bg-bg">
                  <LiftDemo pattern={PATTERN[p.slug]} still fit stillAt={0.4} className="block h-10 w-12" />
                </span>
              </div>
              {p.best ? (
                <>
                  <div className="mt-2 font-display text-[40px] leading-none font-extrabold tnum">
                    {p.addedWeight ? "+" : ""}
                    {fmtKg(p.heaviest!.weightKg)}
                    <span className={`ml-1 text-[16px] font-semibold ${on ? "text-bg/55" : "text-chalk-3"}`}>× {p.heaviest!.reps}</span>
                  </div>
                  <div className={`mt-1 text-[12px] ${on ? "text-bg/65" : "text-chalk-3"}`}>
                    e1RM {Math.round(p.best.e1rm)} kg · {shortDate(p.best.date)}
                  </div>
                </>
              ) : (
                <div className={`mt-3 text-[13px] ${on ? "text-bg/60" : "text-chalk-3"}`}>No sets logged yet</div>
              )}
            </button>
          );
        })}
      </div>

      {lift && (
        <section className="stagger-in mt-3 rounded-3xl bg-surface p-4" aria-label={`${lift.name} trend`}>
          <div className="mb-2 flex items-center gap-2">
            <IconTrophy size={20} className="text-red-ink" />
            <h2 className="font-display text-[20px] font-bold uppercase">{lift.name}</h2>
            <span className="ml-auto text-[12px] text-chalk-3">best e1RM per session</span>
          </div>
          <TrendChart points={series} label={`${lift.name} estimated 1RM`} height={180} />
        </section>
      )}

      {/* sessions */}
      <h2 className="stagger-in mt-6 font-display text-[24px] font-extrabold uppercase">Sessions</h2>
      {sessions.length === 0 && <p className="mt-2 text-[14px] text-chalk-3">Log your first set and it shows up here.</p>}
      <ul className="mt-2 space-y-2">
        {sessions.map((s) => {
          const id = s.date + s.split;
          const isOpen = open === id;
          const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
          return (
            <li key={id} className="stagger-in overflow-hidden rounded-3xl bg-surface">
              <button onClick={() => { sfx("tap"); setOpen(isOpen ? null : id); }} aria-expanded={isOpen} className="press flex w-full items-center gap-3 p-4 text-left">
                <div className="w-11 text-center">
                  <div className="text-[11px] font-bold text-chalk-3 uppercase">{dayShort(s.date)}</div>
                  <div className="font-display text-[24px] leading-none font-extrabold tnum">{Number(s.date.slice(8))}</div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[20px] leading-tight font-bold uppercase">
                    {s.split} <span className="text-chalk-3">· {s.focus}</span>
                  </div>
                  <div className="text-[12px] text-chalk-3 tnum">
                    {shortDate(s.date)} · {s.exercises.length} lifts · {sets} sets · {Math.round(s.volume).toLocaleString()} kg moved
                  </div>
                </div>
                <IconChevronDown size={20} className={`text-chalk-3 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && (
                <ul className="border-t border-line/60 px-4 pt-1 pb-3">
                  {s.exercises.map((e) => (
                    <li key={e.exerciseId} className="flex items-start justify-between gap-3 py-2">
                      <span className={`text-[14px] ${e.isMainLift ? "font-semibold text-chalk" : "text-chalk-2"}`}>{e.name}</span>
                      <span className="flex flex-wrap justify-end gap-1">
                        {e.sets.map((x) => (
                          <span
                            key={x.setNumber}
                            className={`rounded-lg px-2 py-0.5 font-display text-[14px] font-bold tnum ${x.isTopSet ? "bg-red/20 text-red-ink" : "bg-surface-2 text-chalk-2"}`}
                          >
                            {e.addedWeight ? "+" : ""}
                            {fmtKg(x.weightKg)}×{x.reps}
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
