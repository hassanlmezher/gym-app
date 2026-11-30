import { TodayScreen } from "@/components/today-screen";
import { getAbState, getDayViews, getSettings } from "@/lib/queries";
import { addDays, weekStart } from "@/lib/dates";
import { todayISO } from "@/lib/api";

export default async function TodayPage() {
  const today = await todayISO();
  const monday = weekStart(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [views, abs, settings] = await Promise.all([
    getDayViews(dates),
    getAbState(today),
    getSettings(),
  ]);
  return (
    <TodayScreen
      today={today}
      views={views}
      abs={abs}
      meetDate={settings?.meetDate ?? null}
    />
  );
}

// Always fresh from the database: this is a live log, never a build-time snapshot.
export const dynamic = "force-dynamic";
