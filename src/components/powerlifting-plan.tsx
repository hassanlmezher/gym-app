"use client";

import { useState, type FormEvent } from "react";
import { mutate } from "@/lib/client-api";
import { longDate } from "@/lib/dates";
import {
  defaultPowerlifting, LIFTS, meetDateFor, parsePowerlifting, powerliftingDeload, powerliftingPhase,
  POWERLIFTING_WEEKS, type PowerliftingSettings, type Program,
} from "@/lib/powerlifting";
import { useToast } from "./toast";

export function ProgramSwitch({
  active, today, savedPlan, available,
}: {
  active: Program; today: string; savedPlan?: PowerliftingSettings | null; available: boolean;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  async function select(program: Program) {
    if (program === active || saving) return;
    setSaving(true);
    try {
      await mutate("/api/settings", "POST", {
        activeProgram: program,
        ...(program === "powerlifting" && !savedPlan ? { powerlifting: defaultPowerlifting(today) } : {}),
      });
    } catch {
      toast({ text: "Couldn't save the program switch on this device.", tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="group" aria-label="Training program" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
      {(["powerbuilding", "powerlifting"] as const).map((program) => (
        <button
          key={program}
          type="button"
          aria-pressed={active === program}
          disabled={saving || (program === "powerlifting" && !available)}
          onClick={() => void select(program)}
          className={`press min-h-11 rounded-xl px-1 text-[13px] font-bold disabled:opacity-50 ${active === program ? "bg-red text-chalk" : "text-chalk-2"}`}
        >
          {program === "powerbuilding" ? "Powerbuilding" : "Powerlifting"}
        </button>
      ))}
      {!available && <p className="col-span-2 px-2 pb-1 text-[12px] text-chalk-2">Connect to sync the powerlifting program.</p>}
    </div>
  );
}

export function PowerliftingOverview({
  week, currentWeek, onWeek, plan,
}: {
  week: number; currentWeek: number; onWeek: (week: number) => void; plan: PowerliftingSettings;
}) {
  const options = Array.from({ length: POWERLIFTING_WEEKS }, (_, i) => i + 1);
  return (
    <section aria-label="Powerlifting block" className="mt-4 rounded-3xl bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="powerlifting-week" className="font-display text-[21px] font-bold uppercase">Training block</label>
        <select
          id="powerlifting-week"
          value={week}
          onChange={(e) => onWeek(Number(e.target.value))}
          className="min-h-11 max-w-full rounded-xl bg-surface-3 px-2 text-[13px] font-semibold"
        >
          {options.map((w) => (
            <option key={w} value={w}>
              Week {w} · {powerliftingDeload(w) ? "Deload" : powerliftingPhase(w)}{w === currentWeek ? " (current)" : ""}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-1 text-[13px] text-chalk-2">Starts {longDate(plan.start)} · Meet or mock meet {longDate(meetDateFor(plan))}, {meetDateFor(plan).slice(0, 4)}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {LIFTS.map(({ slug, label, goal }) => (
          <div key={slug} className="rounded-xl bg-bg px-2 py-2">
            <dt className="text-[12px] font-semibold text-chalk-2">{label}</dt>
            <dd className="font-display text-[23px] leading-tight font-bold text-red-ink">{goal} kg</dd>
            <dd className="text-[11px] text-chalk-2">{plan.maxes[slug]} kg estimated max</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[12px] text-chalk-2">575 kg target total</p>
      <p className="mt-2 text-[13px] leading-snug text-chalk-2">Warm up first. Do the listed reps and leave the extra reps in the tank.</p>
      <details className="mt-2 text-[13px] leading-snug text-chalk-2">
        <summary className="cursor-pointer font-semibold text-red-ink">Why are some workouts short?</summary>
        <p className="mt-1">Monday of week 1 has 13 working sets across three exercises. Friday has six sets so you can focus on sumo and recover for Saturday. Bench works your front shoulders and triceps. Rows and pulldowns work your upper back and biceps.</p>
      </details>
    </section>
  );
}

export function PowerliftingPlanSettings({ plan }: { plan: PowerliftingSettings }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const input = "min-h-11 min-w-0 w-full rounded-xl bg-surface-3 px-3 text-[14px] font-semibold";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = parsePowerlifting({
      start: data.get("start"),
      meetDay: Number(data.get("meetDay")),
      maxes: Object.fromEntries(LIFTS.map(({ slug }) => [slug, Number(data.get(slug))])),
    });
    if (!next) {
      toast({ text: "Choose a Monday start and estimated maxes from 20 to 550 kg.", tone: "error" });
      return;
    }
    setSaving(true);
    try {
      await mutate("/api/settings", "POST", { powerlifting: next });
      toast({ text: "Powerlifting settings saved" });
    } catch {
      toast({ text: "Couldn't save the plan on this device.", tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form onSubmit={save} className="space-y-3 rounded-3xl bg-surface p-4">
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0 text-[13px] font-semibold">Start Monday
            <input className={input} type="date" name="start" defaultValue={plan.start} required />
          </label>
          <label className="min-w-0 text-[13px] font-semibold">Meet day in week 52
            <select className={input} name="meetDay" defaultValue={plan.meetDay}>
              <option value={4}>Friday</option><option value={5}>Saturday</option><option value={6}>Sunday</option>
            </select>
          </label>
        </div>
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-1 font-display text-[20px] font-bold uppercase">Estimated maxes (kg)</legend>
          {LIFTS.map(({ slug, label }) => (
            <label key={slug} className="min-w-0 text-[13px] font-semibold">{label}
              <input className={input} name={slug} type="number" inputMode="decimal" min={20} max={550} step="any" defaultValue={plan.maxes[slug]} required />
            </label>
          ))}
        </fieldset>
        <p className="text-[13px] text-chalk-2">Enter what you could lift once today. The app uses these numbers to pick starting weights for your sets. Review them after each deload.</p>
        <button disabled={saving} className="press min-h-11 w-full rounded-xl bg-red px-3 font-bold disabled:opacity-50">Save powerlifting settings</button>
      </form>
      <PowerliftingGuide />
    </>
  );
}

const READINGS = [
  ["ACSM strength training guidelines", "https://pubmed.ncbi.nlm.nih.gov/41843416/"],
  ["Strength loading and sets", "https://bjsm.bmj.com/content/early/2023/07/06/bjsports-2023-106807"],
  ["Training frequency at matched volume", "https://pmc.ncbi.nlm.nih.gov/articles/PMC8363540/"],
  ["Periodization and maximal strength", "https://pubmed.ncbi.nlm.nih.gov/35044672/"],
  ["RPE and autoregulation", "https://pubmed.ncbi.nlm.nih.gov/33520457/"],
  ["Powerlifting tapers", "https://www.mdpi.com/2075-4663/8/9/125"],
  ["IPF technical rules", "https://www.powerlifting.sport/rules/codes/info/technical-rules"],
];

function PowerliftingGuide() {
  return (
    <details className="mt-3 rounded-3xl bg-surface p-4">
      <summary className="cursor-pointer font-display text-[20px] font-bold uppercase">Training and meet guide</summary>
      <div className="mt-3 space-y-3 text-[14px] leading-snug text-chalk-2">
        <p>Weeks 1–12 build volume. Weeks 13–24 and 25–36 shift toward heavier work. Weeks 37–48 emphasize competition lifts and commands. Every fourth week through 48 cuts sets and load. Weeks 49–52 rehearse openers, taper and finish on the platform.</p>
        <p>Monday pairs squat and bench. Tuesday is light sumo and back work. Thursday is bench volume. Friday is heavy sumo. Saturday is lighter squat and long-pause bench. Wednesday and Sunday are rest days in the regular blocks.</p>
        <p>Warm up before each main lift. Start with an empty bar for squat and bench and a light pull from normal plate height for sumo. Build with roughly 5 reps at 40%, 3 at 55%, 2 at 65% and singles above that as needed. Skip any warm-up at or above your first work weight.</p>
        <p>The first single is one clean practice rep after warming up. The sets that follow supply most of the work. Reps in the tank are extra reps you could still do with good form. If you finish a set with fewer than the listed number left, lower the next set by 2.5–5%. Stop if you lose position. The app assumes 1.25 kg plates. Round down if your gym only has 2.5 kg plates.</p>
        <p>Review your estimated maxes after each deload. If the last two regular sessions for a lift were clearly easier than prescribed, try raising the estimate by 2.5 kg for bench or 2.5–5 kg for squat or sumo. A recent clean single or double can also inform a new estimate. Keep the weight steady when effort feels right, and lower the estimate if you repeatedly overshoot. For accessories, add the smallest increment when all sets reach the high end of the rep range with three reps still in the tank.</p>
        <p>Week 50 rehearses openers. On the platform, open with a weight you can make on a bad day. Take a conservative second and judge the third from how it moves. A 575 kg total is a stretch target and placing depends on the field. If you compete in the IPF men’s division, 94 kg falls in the 105 kg class. Check the federation’s rules and entry requirements when you pick a meet.</p>
        <ul className="space-y-1">
          {READINGS.map(([label, href]) => <li key={href}><a className="text-red-ink underline underline-offset-4" href={href} target="_blank" rel="noreferrer">{label}</a></li>)}
        </ul>
      </div>
    </details>
  );
}
