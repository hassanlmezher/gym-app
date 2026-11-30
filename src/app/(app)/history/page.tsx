import { HistoryScreen } from "@/components/history-screen";
import { getPRs, getSessions } from "@/lib/queries";

export const metadata = { title: "History · StrengthLog" };

export default async function HistoryPage() {
  const [prs, sessions] = await Promise.all([getPRs(), getSessions()]);
  return <HistoryScreen prs={prs} sessions={sessions} />;
}

// Always fresh from the database: this is a live log, never a build-time snapshot.
export const dynamic = "force-dynamic";
