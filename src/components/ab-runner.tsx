"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AbMove } from "@/lib/program-data";
import { LiftDemo } from "./lift-demo";
import { IconCheck, IconChevronDown } from "./icons";
import { fmtClock } from "./rest-timer";
import { haptic } from "@/lib/haptics";

const REST_SECONDS = 40;

type Phase = { name: "ready" } | { name: "count" | "work" | "rest"; endAt: number };

/** One ab move: 3-2-1, then the set (timed, or until Done), then a fixed 40 s rest, then Start again. */
export function AbRunner({
  move,
  sets,
  restUntil,
  onSet,
  onClose,
}: {
  move: AbMove;
  sets: number;
  restUntil: number;
  onSet: (restUntil: number) => void;
  onClose: () => void;
}) {
  // opening counts down straight away, unless a rest is still running
  const [phase, setPhase] = useState<Phase>(() =>
    restUntil > Date.now() ? { name: "rest", endAt: restUntil } : { name: "count", endAt: Date.now() + 3000 },
  );
  const [now, setNow] = useState(() => Date.now());
  const finished = useRef(0);
  const left = phase.name === "ready" ? 0 : Math.max(0, Math.ceil((phase.endAt - now) / 1000));

  const go = (name: "count" | "work" | "rest", endAt: number) => {
    setNow(Date.now());
    setPhase({ name, endAt });
  };

  const finishSet = useCallback(() => {
    const endAt = Date.now() + REST_SECONDS * 1000;
    haptic("thud");
    onSet(endAt);
    setNow(Date.now());
    setPhase({ name: "rest", endAt });
  }, [onSet]);

  useEffect(() => {
    if (phase.name === "ready") return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t < phase.endAt || finished.current === phase.endAt) return;
      // each countdown ends exactly once
      finished.current = phase.endAt;
      if (phase.name === "work") return finishSet();
      haptic("thud");
      // reps moves have no clock, so endAt is only an id for them
      setPhase(phase.name === "count" ? { name: "work", endAt: move.seconds ? t + move.seconds * 1000 : Infinity } : { name: "ready" });
    }, 200);
    return () => clearInterval(id);
  }, [phase, move.seconds, finishSet]);

  // keep the screen on while a set or rest is running
  useEffect(() => {
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    return () => void lock?.then((l) => l?.release());
  }, []);

  const timed = !!move.seconds;
  const label =
    phase.name === "count" ? "Get ready" : phase.name === "work" ? (timed ? "Go" : "Do your reps") : phase.name === "rest" ? "Rest" : "Ready";

  return (
    <div className="absolute inset-0 z-10 mx-auto flex max-w-[480px] flex-col bg-bg px-5" style={{ paddingTop: "var(--safe-top)", paddingBottom: "calc(var(--safe-bottom) + 12px)" }}>
      <div className="flex items-center gap-2 pt-2">
        <button onClick={onClose} aria-label="Back to circuit" className="press -ml-2 grid size-11 place-items-center rounded-full text-chalk-2">
          <IconChevronDown size={26} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h3 className="font-display text-[24px] leading-tight font-bold uppercase">{move.name}</h3>
          <p className="text-[12px] text-chalk-3">{move.prescription}</p>
        </div>
        <div className="size-9" />
      </div>
      <LiftDemo pattern={move.pattern} label={move.name} className="mt-3 block h-[200px] w-full overflow-hidden rounded-2xl bg-surface" />
      <div className="flex flex-1 flex-col items-center justify-center text-center" aria-live="polite">
        <div className={`text-[14px] font-bold tracking-[0.14em] uppercase ${phase.name === "rest" ? "text-chalk-2" : "text-red-ink"}`}>{label}</div>
        <div className="mt-2 font-display text-[132px] leading-none font-extrabold tnum">
          {phase.name === "count" ? left || 1 : phase.name === "rest" || (phase.name === "work" && timed) ? fmtClock(left) : "GO"}
        </div>
        <div className="mt-4 font-display text-[24px] font-bold text-chalk-2 uppercase tnum">
          {sets} {sets === 1 ? "set" : "sets"} done
        </div>
      </div>
      <div className="h-16 shrink-0">
        {phase.name === "ready" && (
          <button
            onClick={() => {
              haptic();
              go("count", Date.now() + 3000);
            }}
            className="press h-16 w-full rounded-2xl bg-red font-display text-[22px] font-extrabold tracking-wide text-chalk uppercase"
          >
            Start
          </button>
        )}
        {phase.name === "work" && !timed && (
          <button onClick={finishSet} className="press flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-chalk font-display text-[22px] font-extrabold text-bg uppercase">
            <IconCheck size={24} /> Done
          </button>
        )}
      </div>
    </div>
  );
}
