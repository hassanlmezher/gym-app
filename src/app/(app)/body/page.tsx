import { BodyScreen } from "@/components/body-screen";
import { getBodyweight } from "@/lib/queries";
import { todayISO } from "@/lib/api";

export const metadata = { title: "Bodyweight · StrengthLog" };

export default async function BodyPage() {
  const [today, rows] = await Promise.all([todayISO(), getBodyweight()]);
  return <BodyScreen today={today} initial={rows} />;
}

// Always fresh from the database: this is a live log, never a build-time snapshot.
export const dynamic = "force-dynamic";
