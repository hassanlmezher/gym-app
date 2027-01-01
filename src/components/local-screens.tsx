"use client";

/** The four tabs, each fed from the on-device data. */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getServerState, getState, startStore, subscribe, sync } from "@/lib/local-store";
import { getBodyweight, getDayViews, getPowerliftingViews, getPRs, getSessions, getStreak, programWeek, type Snapshot } from "@/lib/views";
import { addDays, localISODate, weekStart } from "@/lib/dates";
import { TodayScreen } from "./today-screen";
import { BodyScreen } from "./body-screen";
import { HistoryScreen } from "./history-screen";
import { SettingsScreen } from "./settings-screen";
import { deloadOn, manualDeloadOn, nextAutoDeload } from "@/lib/deload";
import { defaultPowerlifting, meetDateFor, powerliftingWeek, POWERLIFTING_WEEKS } from "@/lib/powerlifting";
import { PowerliftingOverview, PowerliftingPlanSettings, ProgramSwitch } from "./powerlifting-plan";

export function useLocalState() {
  useEffect(startStore, []);
  return useSyncExternalStore(subscribe, getState, getServerState);
}

const phoneToday = () => localISODate(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Today's date, re-checked when the app comes back to the foreground. */
function useToday() {
  const [today, setToday] = useState(phoneToday);
  useEffect(() => {
    const check = () => setToday(phoneToday());
    document.addEventListener("visibilitychange", check);
    const id = setInterval(check, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(id);
    };
  }, []);
  return today;
}

function WithData({ children }: { children: (data: Snapshot) => React.ReactNode }) {
  const { ready, data, syncing, locked } = useLocalState();
  if (data?.programDays.some((day) => day.program !== "powerlifting")) return children(data);
  if (!ready) return null;
  return (
    <div className="px-5 pt-24 text-center">
      <p className="text-[15px] text-chalk-2">
        {syncing ? "Downloading your data…" : locked ? "Unlock to download your data." : "Connect to the internet once to download your data. After that the app works offline."}
      </p>
      {!syncing && (
        <button onClick={() => (locked ? window.location.assign("/lock") : void sync())} className="press mt-4 h-12 rounded-2xl bg-red px-6 font-semibold text-chalk">
          {locked ? "Unlock" : "Try again"}
        </button>
      )}
    </div>
  );
}

function Today({ data }: { data: Snapshot }) {
  const today = useToday();
  const views = useMemo(() => {
    const monday = weekStart(today);
    return getDayViews(data, Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }, [data, today]);
  const streak = useMemo(() => getStreak(data, today), [data, today]);
  return <TodayScreen today={today} views={views} streak={streak} meetDate={data.settings?.meetDate ?? null} programSwitch={<Switch data={data} today={today} />} />;
}

function Switch({ data, today }: { data: Snapshot; today: string }) {
  return <ProgramSwitch active={data.settings?.activeProgram ?? "powerbuilding"} today={today}
    savedPlan={data.settings?.powerlifting} available={!!data.settings && data.programDays.filter((d) => d.program === "powerlifting").length === 7} />;
}

function PowerliftingToday({ data }: { data: Snapshot }) {
  const today = useToday();
  const plan = useMemo(() => data.settings?.powerlifting ?? defaultPowerlifting(today), [data.settings?.powerlifting, today]);
  const currentWeek = powerliftingWeek(plan.start, today);
  const [previewWeek, setPreviewWeek] = useState<number | null>(null);
  const week = previewWeek ?? Math.min(POWERLIFTING_WEEKS, Math.max(1, currentWeek));
  const views = useMemo(() => getPowerliftingViews(data,
    Array.from({ length: 7 }, (_, i) => addDays(plan.start, (week - 1) * 7 + i)), plan), [data, plan, week]);
  return <TodayScreen key={views[0].date} today={today} views={views} meetDate={meetDateFor(plan)} powerlifting
    programSwitch={<Switch data={data} today={today} />}
    planOverview={<PowerliftingOverview week={week} currentWeek={currentWeek} onWeek={setPreviewWeek} plan={plan} />}
    backToToday={previewWeek !== null && currentWeek >= 1 && currentWeek <= POWERLIFTING_WEEKS ? () => setPreviewWeek(null) : undefined} />;
}

function Body({ data }: { data: Snapshot }) {
  const today = useToday();
  const rows = useMemo(() => getBodyweight(data), [data]);
  return <BodyScreen today={today} initial={rows} />;
}

function History({ data }: { data: Snapshot }) {
  const program = data.settings?.activeProgram ?? "powerbuilding";
  const prs = useMemo(() => getPRs(data, program), [data, program]);
  const sessions = useMemo(() => getSessions(data, 60, program), [data, program]);
  return <HistoryScreen key={program} prs={prs} sessions={sessions} />;
}

function Settings({ data }: { data: Snapshot }) {
  const today = useToday();
  const start = data.settings?.programStart ?? today;
  const { week } = programWeek(start, today);
  const s = { programStart: start, deloads: data.settings?.deloads ?? [] };
  const powerlifting = data.settings?.activeProgram === "powerlifting";
  const plan = data.settings?.powerlifting ?? defaultPowerlifting(today);
  return (
    <SettingsScreen
      programStart={start}
      meetDate={data.settings?.meetDate ?? null}
      today={today}
      week={week}
      deload={deloadOn(s, today)}
      manualDeload={manualDeloadOn(s, today)}
      deloads={s.deloads}
      nextDeload={nextAutoDeload(s, today)}
      programSwitch={<Switch data={data} today={today} />}
      powerliftingSettings={powerlifting ? <PowerliftingPlanSettings key={JSON.stringify(plan)} plan={plan} /> : undefined}
    />
  );
}

export const LocalToday = () => <WithData>{(d) => d.settings?.activeProgram === "powerlifting" ? <PowerliftingToday data={d} /> : <Today data={d} />}</WithData>;
export const LocalBody = () => <WithData>{(d) => <Body data={d} />}</WithData>;
export const LocalHistory = () => <WithData>{(d) => <History data={d} />}</WithData>;
export const LocalSettings = () => <WithData>{(d) => <Settings data={d} />}</WithData>;
