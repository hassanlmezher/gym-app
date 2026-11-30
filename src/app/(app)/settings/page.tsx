import { SettingsScreen } from "@/components/settings-screen";
import { getSettings, programWeek } from "@/lib/queries";
import { todayISO } from "@/lib/api";

export const metadata = { title: "Settings · StrengthLog" };

export default async function SettingsPage() {
  const [settings, today] = await Promise.all([getSettings(), todayISO()]);
  const start = settings?.programStart ?? today;
  const { week, deload } = programWeek(start, today);
  return <SettingsScreen programStart={start} meetDate={settings?.meetDate ?? null} today={today} week={week} deload={deload} />;
}

// Always fresh from the database: this is a live log, never a build-time snapshot.
export const dynamic = "force-dynamic";
