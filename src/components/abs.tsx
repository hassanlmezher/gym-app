"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { AB_DAYS, type AbKey, type AbMove } from "@/lib/program-data";
import type { AbSets } from "@/lib/ab";
import { shortDate } from "@/lib/dates";
import { AbRunner } from "./ab-runner";
import { LiftDemo } from "./lift-demo";
import { IconCheck, IconChevronDown, IconChevronRight, IconUndo } from "./icons";
import { haptic } from "@/lib/haptics";

gsap.registerPlugin(useGSAP);

export function AbCard({
  abKey,
  done,
  next,
  onOpen,
  featured = false,
  locked = false,
}: {
  abKey: AbKey;
  done: boolean;
  next: AbKey;
  onOpen: () => void;
  featured?: boolean;
  /** a future day: preview only */
  locked?: boolean;
}) {
  const moves = AB_DAYS[abKey];
  return (
    <button onClick={onOpen} className={`press block w-full rounded-3xl text-left ${featured ? "bg-surface-2" : "bg-surface"} p-4`}>
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <h3 className="font-display text-[26px] leading-none font-extrabold tracking-tight uppercase">Abs</h3>
          <span className="font-display text-[26px] leading-none font-extrabold text-red">Day {abKey}</span>
        </div>
        {done ? (
          <span className="flex items-center gap-1.5 rounded-full bg-chalk px-3 py-1 text-[12px] font-bold text-bg uppercase">
            <IconCheck size={13} /> Done
          </span>
        ) : (
          <IconChevronRight size={22} className="text-chalk-3" />
        )}
      </div>
      <p className="mt-1 text-[13px] text-chalk-2">
        {locked ? "Tick it off on the day" : done ? `Next up: Day ${next}. It rotates automatically.` : "Bodyweight circuit · 3 rounds · ~10 min"}
      </p>
      <ul className="mt-3 grid grid-cols-3 gap-2">
        {moves.map((m) => (
          <li key={m.name} className={`overflow-hidden rounded-2xl bg-bg ${done ? "opacity-50" : ""}`}>
            <LiftDemo pattern={m.pattern} still fit stillAt={0.75} className="block h-[64px] w-full" />
            <div className="px-2 pb-2">
              <div className="line-clamp-2 min-h-[30px] text-[12px] leading-tight font-semibold">{m.name}</div>
              <div className="text-[10px] tracking-wide text-chalk-3 uppercase">{m.zone}</div>
            </div>
          </li>
        ))}
      </ul>
    </button>
  );
}

/** Sets counted but not yet saved with "Circuit done", kept on the phone. */
interface Draft {
  sets: AbSets;
  restUntil: number;
}
const draftKey = (date: string) => `sl-ab-v1:${date}`;
function readDraft(date: string, fallback: AbSets): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(date)) || "null") as Draft | null;
    if (d?.sets) return d;
  } catch {
    /* ignore */
  }
  return { sets: fallback, restUntil: 0 };
}
const setsLabel = (n: number) => `${n} ${n === 1 ? "set" : "sets"}`;

export function AbSheet({
  date,
  saved,
  last,
  abKey,
  done,
  next,
  onDone,
  onUndo,
  onClose,
}: {
  abKey: AbKey;
  done: boolean;
  next: AbKey;
  date: string;
  saved: AbSets;
  last: { date: string; sets: AbSets } | null;
  onDone: (sets: AbSets) => void;
  onUndo: () => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const moves = AB_DAYS[abKey];
  const [draft, setDraft] = useState(() => readDraft(date, saved));
  const [running, setRunning] = useState<AbMove | null>(null);
  const counts = done ? saved : draft.sets;

  const keep = (d: Draft) => {
    setDraft(d);
    localStorage.setItem(draftKey(date), JSON.stringify(d));
  };

  useGSAP(
    () => {
      gsap.fromTo(".sheet-backdrop", { opacity: 0 }, { opacity: 1, duration: 0.3 });
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline()
          .fromTo(panel.current, { yPercent: 100 }, { yPercent: 0, duration: 0.55, ease: "expo.out" })
          .fromTo(".ab-move", { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: "expo.out", stagger: 0.07 }, "-=0.35");
      });
    },
    { scope: root },
  );

  const close = useCallback(() => {
    gsap.to(root.current!.querySelector(".sheet-backdrop"), { opacity: 0, duration: 0.25 });
    gsap.to(panel.current, { yPercent: 100, duration: 0.3, ease: "power3.in", onComplete: onClose });
  }, [onClose]);

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", k);
    };
  }, [close]);

  return (
    <div ref={root} className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Ab circuit day ${abKey}`}>
      <div className="sheet-backdrop absolute inset-0 bg-black/70" onClick={close} />
      <div
        ref={panel}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[calc(100dvh-var(--safe-top)-8px)] max-w-[480px] flex-col overflow-hidden rounded-t-[28px] bg-surface"
      >
        <div className="mx-auto mt-2.5 h-[5px] w-10 shrink-0 rounded-full bg-line" />
        <div className="flex shrink-0 items-center gap-2 px-3 pt-1.5 pb-2">
          <button onClick={close} aria-label="Close" className="press grid size-11 place-items-center rounded-full text-chalk-2">
            <IconChevronDown size={26} />
          </button>
          <div className="flex-1 text-center">
            <h2 className="font-display text-[22px] leading-tight font-bold uppercase">
              Ab circuit · <span className="text-red">Day {abKey}</span>
            </h2>
            <p className="text-[12px] text-chalk-3">No equipment · rotate A → B → C</p>
          </div>
          <div className="size-11" />
        </div>
        <div className="scroll-area flex-1 px-4">
          <p className="pb-3 text-[13px] leading-snug text-chalk-2">
            3 rounds. Tap a move to start a set. 40 sec rest after every set.
          </p>
          <ol className="space-y-3 pb-4">
            {moves.map((m) => (
              <li key={m.name} className="ab-move overflow-hidden rounded-2xl bg-bg">
                <button type="button" disabled={done} onClick={() => { haptic(); setRunning(m); }} className="press block w-full text-left">
                <LiftDemo pattern={m.pattern} label={m.name} className="block h-[130px] w-full" />
                <div className="flex items-end justify-between gap-3 px-4 pb-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold tracking-wider text-red-ink uppercase">{m.zone}</div>
                    <div className="font-display text-[22px] leading-tight font-bold uppercase">{m.name}</div>
                    {m.cue && <div className="text-[13px] text-chalk-2">{m.cue}</div>}
                  </div>
                  <div className="shrink-0 text-right font-display text-[20px] font-bold text-chalk tnum">{m.prescription}</div>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line/60 px-4 py-2.5 text-[13px]">
                  <span className="text-chalk-3">{last?.sets[m.name] ? `Last time: ${setsLabel(last.sets[m.name])} · ${shortDate(last.date)}` : "No sets saved yet"}</span>
                  <span className={`shrink-0 font-bold uppercase tnum ${counts[m.name] ? "text-red-ink" : "text-chalk-2"}`}>{setsLabel(counts[m.name] ?? 0)} done</span>
                </div>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="shrink-0 border-t border-line/60 px-4 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 12px)" }}>
          {done ? (
            <div className="flex gap-2">
              <button
                onClick={() => {
                  haptic();
                  keep({ sets: saved, restUntil: 0 });
                  onUndo();
                }}
                aria-label="Undo circuit done"
                className="press grid h-16 w-16 place-items-center rounded-2xl bg-surface-3 text-chalk-2"
              >
                <IconUndo size={24} />
              </button>
              <div className="flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl bg-chalk font-display text-[19px] font-extrabold text-bg uppercase">
                <IconCheck size={22} /> Done · Day {next} next
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                haptic("thud");
                onDone(draft.sets);
                localStorage.removeItem(draftKey(date));
                setTimeout(close, 650);
              }}
              className="press flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-red font-display text-[22px] font-extrabold tracking-wide text-chalk uppercase shadow-[0_8px_24px_rgb(224_38_47/0.35)]"
            >
              <IconCheck size={24} /> Circuit done
            </button>
          )}
        </div>
      </div>
      {running && (
        <AbRunner
          move={running}
          sets={draft.sets[running.name] ?? 0}
          restUntil={draft.restUntil}
          onSet={(restUntil) => keep({ restUntil, sets: { ...draft.sets, [running.name]: (draft.sets[running.name] ?? 0) + 1 } })}
          onClose={() => setRunning(null)}
        />
      )}
    </div>
  );
}
