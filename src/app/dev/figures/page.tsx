import { notFound } from "next/navigation";
import { LIFTS, ABS } from "@/lib/figure/motions";
import { LiftDemo } from "@/components/lift-demo";

export default async function Figures({ searchParams }: { searchParams: Promise<{ p?: string; t?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { p, t: ts } = await searchParams;
  const times = ts ? ts.split(",").map(Number) : [0, 0.5, 1];
  const all = [...Object.keys(LIFTS), ...Object.keys(ABS)].filter((k) => !p || p.split(",").includes(k));
  return (
    <main className="space-y-2 bg-bg p-2">
      {all.map((k) => (
        <div key={k} className="rounded-xl bg-surface p-1">
          <div className="px-1 text-sm font-bold text-chalk">{k}</div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${times.length}, minmax(0, 1fr))` }}>
            {times.map((t) => (
              <div key={t} className="rounded bg-bg">
                <LiftDemo pattern={k} still stillAt={t} className="block w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </main>
  );
}
