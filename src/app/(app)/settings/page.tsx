import { LocalSettings } from "@/components/local-screens";

export const metadata = { title: "Settings · StrengthLog" };

// A static shell: the data comes from the phone, so the page opens without a connection.
export default function SettingsPage() {
  return <LocalSettings />;
}
