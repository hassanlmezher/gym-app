import { LockScreen } from "@/components/lock-screen";

export const metadata = { title: "StrengthLog — Locked" };

export default async function LockPage({ searchParams }: PageProps<"/lock">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  return <LockScreen length={(process.env.APP_PASSCODE ?? "").length || 6} next={next} />;
}
