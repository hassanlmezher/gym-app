import { LocalBody } from "@/components/local-screens";

export const metadata = { title: "Bodyweight · StrengthLog" };

// A static shell: the data comes from the phone, so the page opens without a connection.
export default function BodyPage() {
  return <LocalBody />;
}
