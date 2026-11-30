"use client";

import { useEffect, useState } from "react";
import { mutate, ApiError } from "@/lib/client-api";
import { useToast } from "./toast";
import { RULES } from "@/lib/program-data";
import { daysBetween, longDate } from "@/lib/dates";
import { DataSection } from "./data-section";
import { sfx, setSoundEnabled, soundEnabled } from "@/lib/sound";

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

export function SettingsScreen({ programStart, meetDate, today, week, deload }: { programStart: string; meetDate: string | null; today: string; week: number; deload: boolean }) {
  const toast = useToast();
  const [start, setStart] = useState(programStart);
  const [meet, setMeet] = useState(meetDate ?? "");
  const [standalone, setStandalone] = useState(true);
  const [sound, setSound] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- display mode is only known on the client
    setSound(soundEnabled());
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
  }, []);

  const save = async (patch: { programStart?: string; meetDate?: string | null }) => {
    try {
      await mutate("/api/settings", "POST", patch);
      sfx("tap");
      toast({ text: "Saved" });
    } catch (e) {
      toast({ text: e instanceof ApiError ? e.message : "Couldn't save.", tone: "error" });
    }
  };

  const nextDeload = RULES.deloadEvery - ((week - 1) % RULES.deloadEvery) - 1;

  return (
    <div className="px-5" style={{ paddingTop: "calc(var(--safe-top) + 14px)" }}>
      <div className="text-[12px] font-bold tracking-[0.14em] text-chalk-2 uppercase">Settings</div>
      <h1 className="mt-3 font-display text-[64px] leading-[0.85] font-extrabold tracking-[-0.02em] uppercase italic">Program</h1>

      <section className="mt-5 divide-y divide-line/60 overflow-hidden rounded-3xl bg-surface">
        <Row label="Program start" hint={`Week ${week}${deload ? " · deload week" : nextDeload === 0 ? "" : ` · deload in ${nextDeload} wk`}`}>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            onBlur={() => start && start !== programStart && save({ programStart: start })}
            className="h-11 rounded-xl bg-surface-3 px-3 font-display text-[16px] font-bold text-chalk [color-scheme:dark]"
          />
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

      <section className="mt-3 overflow-hidden rounded-3xl bg-surface">
        <Row label="Sound effects" hint="Timer beeps and set cues. Follows the silent switch.">
          <button
            role="switch"
            aria-checked={sound}
            aria-label="Sound effects"
            onClick={() => {
              const next = !sound;
              setSoundEnabled(next);
              setSound(next);
              if (next) sfx("tap");
            }}
            className={`press relative h-9 w-16 shrink-0 rounded-full transition-colors duration-200 ${sound ? "bg-red" : "bg-surface-3"}`}
          >
            <span
              className={`absolute top-1 left-1 size-7 rounded-full bg-chalk shadow transition-transform duration-200 ${sound ? "translate-x-7" : ""}`}
            />
          </button>
        </Row>
      </section>

      <section className="mt-3 rounded-3xl bg-surface p-4">
        <h2 className="font-display text-[20px] font-bold uppercase">The rules</h2>
        <ul className="mt-2 space-y-1.5 text-[14px] leading-snug text-chalk-2">
          <li>One heavy top set, then back-offs ~12.5% lighter.</li>
          <li>Stop 1 rep short (RPE 9). Never grind squats or pulls.</li>
          <li>
            Hit the top of the rep range 2 sessions running → +{RULES.incrementUpper} kg upper (5 kg on a barbell), +{RULES.incrementLower} kg lower.
          </li>
          <li>Every {RULES.deloadEvery}th week: top sets −20%, one set fewer. The app does it for you.</li>
          <li>Ab circuit A → B → C rotates by itself when you mark it done.</li>
        </ul>
      </section>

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
      <p className="mt-4 text-center text-[12px] text-chalk-3">StrengthLog · Beast Powerlifting Program</p>
    </div>
  );
}
