import { LocalHistory } from "@/components/local-screens";

export const metadata = { title: "History · StrengthLog" };

// A static shell: the data comes from the phone, so the page opens without a connection.
export default function HistoryPage() {
  return <LocalHistory />;
}
