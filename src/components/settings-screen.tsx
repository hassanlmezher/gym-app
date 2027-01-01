"use client";

import { useEffect, useState } from "react";
import { mutate, ApiError } from "@/lib/client-api";
import { useToast } from "./toast";
import { RULES } from "@/lib/program-data";
import { addDays, daysBetween, dowOf, longDate, shortDate } from "@/lib/dates";
import type { DeloadRange } from "@/lib/deload";
import { DataSection } from "./data-section";
import { Logo } from "./logo";

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="text-[15px] font-semibold">{label}</div>
        {hint && <div className="text-[12px] text-chalk-3">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export function SettingsScreen({
  programStart,
  meetDate,
  today,
  week,
  deload,
  manualDeload,
  deloads,
  nextDeload,
  programSwitch,
  powerliftingSettings,
}: {
  programStart: string;
  meetDate: string | null;
  today: string;
  week: number;
  deload: boolean;
  manualDeload: DeloadRange | null;
  deloads: DeloadRange[];
  nextDeload: string | null;
  programSwitch: React.ReactNode;
  powerliftingSettings?: React.ReactNode;
}) {
  const toast = useToast();
  const [start, setStart] = useState(programStart);
  const [meet, setMeet] = useState(meetDate ?? "");
  const [standalone, setStandalone] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- display mode is only known on the client
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
  }, []);

  const save = async (patch: { programStart?: string; meetDate?: string | null; deloads?: DeloadRange[] }) => {
    try {
      await mutate("/api/settings", "POST", patch);
      toast({ text: "Saved" });
    } catch (e) {
      toast({ text: e instanceof ApiError ? e.message : "Couldn't save.", tone: "error" });
    }
  };

  // "Rest of this week": today through Sunday.
  const sunday = addDays(today, (7 - dowOf(today)) % 7);
  const startDeload = () => save({ deloads: [...deloads.filter((r) => r.to < today), { from: today, to: sunday }] });
  // Ending early keeps the days already deloaded (they stay out of the progression math).
  const endDeload = () =>
    save({
      deloads: deloads.flatMap((r) => (r !== manualDeload ? [r] : r.from >= today ? [] : [{ from: r.from, to: addDays(today, -1) }])),
    });

  return (
    <div className="px-5" style={{ paddingTop: "calc(var(--safe-top) + 14px)" }}>
      <div className="text-[12px] font-bold tracking-[0.14em] text-chalk-2 uppercase">Settings</div>
      <h1 className="mt-3 font-display text-[64px] leading-[0.85] font-extrabold tracking-[-0.02em] uppercase italic">Program</h1>
      <div className="mt-5">{programSwitch}</div>

      {powerliftingSettings ?? <>
      <section className="mt-5 divide-y divide-line/60 overflow-hidden rounded-3xl bg-surface">
        <Row label="Program start" hint={`Week ${week}`}>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            onBlur={() => start && start !== programStart && save({ programStart: start })}
            className="h-11 rounded-xl bg-surface-3 px-3 font-display text-[16px] font-bold text-chalk [color-scheme:dark]"
          />
        </Row>
        <Row
          label="Deload"
          hint={
            manualDeload
              ? `On until ${shortDate(manualDeload.to)} · weights −20%, one set fewer`
              : deload
                ? "Scheduled deload week · weights −20%, one set fewer"
                : nextDeload
                  ? `Next scheduled: week of ${shortDate(nextDeload)}`
                  : "Every 6th week"
          }
        >
          {manualDeload ? (
            <button onClick={endDeload} className="press h-11 shrink-0 rounded-xl bg-surface-3 px-3 text-[14px] font-semibold text-chalk">
              End deload
            </button>
          ) : !deload ? (
            <button onClick={startDeload} className="press h-11 shrink-0 rounded-xl bg-amber px-3 text-[14px] font-bold text-bg">
              Deload to Sun
            </button>
          ) : null}
        </Row>
        <Row label="First meet" hint={meet ? `${daysBetween(today, meet)} days out · ${longDate(meet)}` : "Set it to count down"}>
          <input
            type="date"
            value={meet}
            onChange={(e) => setMeet(e.target.value)}
            onBlur={() => meet !== (meetDate ?? "") && save({ meetDate: meet || null })}
            className="h-11 rounded-xl bg-surface-3 px-3 font-display text-[16px] font-bold text-chalk [color-scheme:dark]"
          />
        </Row>
      </section>

      <section className="mt-3 rounded-3xl bg-surface p-4">
        <h2 className="font-display text-[20px] font-bold uppercase">The rules</h2>
        <ul className="mt-2 space-y-1.5 text-[14px] leading-snug text-chalk-2">
          <li>Bench, incline, squat and deadlift: one heavy top set, then back-offs ~12.5% lighter.</li>
          <li>Stop 1 rep short (RPE 9). Never grind squats or pulls.</li>
          <li>
            Hit the top of the rep range 2 sessions running → +{RULES.incrementUpper} kg upper (5 kg on a barbell), +{RULES.incrementLower} kg lower.
          </li>
          <li>Every {RULES.deloadEvery}th week: top sets −20%, one set fewer. The app does it for you.</li>
        </ul>
      </section>

      </>}
      <DataSection />

      {!standalone && (
        <section className="mt-3 rounded-3xl bg-red p-4 text-chalk">
          <h2 className="font-display text-[20px] font-bold uppercase">Put it on your home screen</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[14px] leading-snug">
            <li>Open this page in Safari.</li>
            <li>Tap the Share button (square with the arrow).</li>
            <li>Scroll and tap “Add to Home Screen”, then “Add”.</li>
            <li>Open StrengthLog from the new icon. It runs full-screen and works offline.</li>
          </ol>
        </section>
      )}

      <section className="mt-3 overflow-hidden rounded-3xl bg-surface">
        <button
          onClick={async () => {
            // unlocking needs the server, so don't lock yourself out while offline
            const res = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
            if (!res?.ok) return toast({ text: "You need a connection to lock the app.", tone: "error" });
            window.location.href = "/lock";
          }}
          className="press flex h-16 w-full items-center px-4 text-[15px] font-semibold text-red-ink"
        >
          Lock the app
        </button>
      </section>
      <div className="mt-6 flex flex-col items-center gap-1.5">
        <Logo size={26} />
        <p className="text-[12px] text-chalk-3">{powerliftingSettings ? "52-week powerlifting" : "Powerbuilding"}</p>
      </div>
    </div>
  );
}
