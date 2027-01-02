"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { mutate } from "@/lib/client-api";
import { daysBetween, longDate } from "@/lib/dates";
import {
  defaultPowerlifting, LIFTS, meetSearchDate, parsePowerlifting, powerliftingDay,
  type PowerliftingSettings, type Program,
} from "@/lib/powerlifting";
import { useToast } from "./toast";
import type { getPowerliftingGoalProgress } from "@/lib/views";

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

export function PowerliftingOverview({ today, plan, progress }: { today: string; plan: PowerliftingSettings; progress: ReturnType<typeof getPowerliftingGoalProgress> }) {
  const { phase, week, deload } = powerliftingDay(plan, today);
  const daysOut = plan.meetDate ? daysBetween(today, plan.meetDate) : null;
  const startsSearch = meetSearchDate(plan);
  const searchNow = daysOut === null && today >= startsSearch;
  return (
    <section aria-label="Powerlifting block" className="mt-4 rounded-3xl bg-surface p-4">
      <h2 className="font-display text-[21px] font-bold uppercase">{phase === "Upcoming" ? "Starts " + longDate(plan.start) : `Week ${week} · ${deload ? "Deload" : phase}`}</h2>
      <dl aria-label="Progress toward main lift goals" className="mt-2 grid grid-cols-3 gap-2">
        {progress.map(({ slug, label, goal, best }) => (
          <div key={slug} className="min-w-0 rounded-xl bg-bg px-2 py-2">
            <dt className="text-[12px] font-semibold text-chalk">{label}</dt>
            <dd className="mt-0.5 text-[12px] font-semibold text-chalk-2 tnum"><span className="text-red-ink">{Math.round(best * 10) / 10}</span> / {goal} kg</dd>
            <dd className="mt-1.5">
              <progress aria-label={`${label} goal progress`} max={goal} value={Math.min(best, goal)} className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-surface-3 [&::-webkit-progress-bar]:bg-surface-3 [&::-webkit-progress-value]:bg-red-ink [&::-moz-progress-bar]:bg-red-ink" />
              <span className="mt-1 block text-[11px] font-semibold text-chalk-2 tnum">{Math.round(best / goal * 100)}%</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[12px] text-chalk-2">Best estimates from your starting maxes and logged sets of 1–5 reps.</p>
      <div className="mt-3 text-[13px] leading-snug text-chalk-2">
        {plan.meetDate && daysOut !== null && daysOut >= 0 ? (
          <p>Meet {longDate(plan.meetDate)}, {plan.meetDate.slice(0, 4)}. Your final three weeks follow this date.</p>
        ) : searchNow ? (
          <p className="font-semibold text-chalk">Start looking for a meet. Check registration deadlines and save the date once you’ve picked one.</p>
        ) : daysOut === null ? (
          <p>Start looking for a meet around {longDate(startsSearch)}, {startsSearch.slice(0, 4)}.</p>
        ) : <p>Meet completed. Add your next meet when you’re ready.</p>}
        <Link href="/settings#powerlifting-meet" className="mt-1 inline-flex min-h-10 items-center font-semibold text-red-ink underline underline-offset-4">
          {plan.meetDate && daysOut !== null && daysOut >= 0 ? "Edit meet date" : "Enter meet date"}
        </Link>
      </div>
    </section>
  );
}

export function PowerliftingPlanSettings({ plan, today }: { plan: PowerliftingSettings; today: string }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const input = "min-h-11 min-w-0 w-full rounded-xl bg-surface-3 px-3 text-[14px] font-semibold";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = parsePowerlifting({
      start: data.get("start"),
      meetDay: plan.meetDay,
      meetDate: data.get("meetDate") || null,
      unilateralStartKg: plan.unilateralStartKg,
      maxes: Object.fromEntries(LIFTS.map(({ slug }) => [slug, Number(data.get(slug))])),
    });
    if (!next) {
      toast({ text: "Choose a start date, valid starting maxes, and a meet date on or after your start.", tone: "error" });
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
          <label className="min-w-0 text-[13px] font-semibold">Start date
            <input className={input} type="date" name="start" defaultValue={plan.start} required />
          </label>
          <label id="powerlifting-meet" className="min-w-0 scroll-mt-6 text-[13px] font-semibold">Competition date
            <input className={input} type="date" name="meetDate" defaultValue={plan.meetDate ?? ""} min={plan.meetDate && plan.meetDate < today ? plan.meetDate : today} />
          </label>
        </div>
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-1 font-display text-[20px] font-bold uppercase">Starting maxes (kg)</legend>
          {LIFTS.map(({ slug, label }) => (
            <label key={slug} className="min-w-0 text-[13px] font-semibold">{label}
              <input className={input} name={slug} type="number" inputMode="decimal" min={20} max={550} step="any" defaultValue={plan.maxes[slug]} required />
            </label>
          ))}
        </fieldset>
        <p className="text-[13px] text-chalk-2">These are the starting estimates for the plan. The app adjusts your training weights from your logged sets.</p>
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
        <p>Weeks 1–12 build volume. Weeks 13–24 and 25–36 shift toward heavier work. Weeks 37–48 emphasize competition lifts and commands. Every fourth week through 48 cuts sets and load. The last three weeks before your booked meet rehearse openers, taper and finish on the platform.</p>
        <p>Monday pairs squat and bench. Tuesday is light sumo and back work. Thursday is bench volume. Friday is lighter squat and long-pause bench. Saturday is your main sumo session. Wednesday and Sunday are rest days in the regular blocks.</p>
        <p>Warm up before each main lift. Start with an empty bar for squat and bench and a light pull from normal plate height for sumo. Build with roughly 5 reps at 40%, 3 at 55%, 2 at 65% and singles above that as needed. Skip any warm-up at or above your first work weight.</p>
        <p>The first single is one clean practice rep after warming up. The sets that follow supply most of the work. Reps in the tank are extra reps you could still do with good form. If you finish a set with fewer than the listed number left, lower the next set by 2.5–5%. Stop if you lose position. The app assumes 1.25 kg plates. Round down if your gym only has 2.5 kg plates.</p>
        <p>Tap Did it when you hit the weight and reps at the suggested effort. Use Different result to log lighter or heavier weights, missed reps, or sets that felt too hard. The app lowers targets when sets are too hard and raises your estimated max after two successful heavy sessions for that lift. Deload and meet prep sets stay out of these increases.</p>
        <p>On the platform, open with a weight you can make on a bad day. Take a conservative second and judge the third from how it moves. A 575 kg total is a stretch target and placing depends on the field. If you compete in the IPF men’s division, 94 kg falls in the 105 kg class. Check the federation’s rules and entry requirements when you pick a meet.</p>
        <ul className="space-y-1">
          {READINGS.map(([label, href]) => <li key={href}><a className="text-red-ink underline underline-offset-4" href={href} target="_blank" rel="noreferrer">{label}</a></li>)}
        </ul>
      </div>
    </details>
  );
}
