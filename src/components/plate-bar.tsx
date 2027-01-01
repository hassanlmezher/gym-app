"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { platesPerSide } from "@/lib/progression";

/**
 * What to load on each side of a 20 kg bar, drawn like the real thing:
 * sleeve, collar, then plates by competition colour. New plates slide on along the sleeve.
 */
export function PlateBar({ weight, bar = 20, smallPlates = false }: { weight: number; bar?: number; smallPlates?: boolean }) {
  const plates = platesPerSide(weight, bar, smallPlates);
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<number>(plates.length);
  const H = 64;

  useGSAP(
    () => {
      if (!ref.current) return;
      const items = ref.current.querySelectorAll<HTMLElement>("[data-plate]");
      const from = prev.current;
      prev.current = items.length;
      const added = Array.from(items).slice(Math.min(from, items.length));
      if (added.length && from !== items.length) {
        gsap.fromTo(added, { x: 26, opacity: 0 }, { x: 0, opacity: 1, duration: 0.38, ease: "back.out(2.2)", stagger: 0.04 });
      }
    },
    { dependencies: [plates.map((p) => p.kg).join(",")], scope: ref },
  );

  const summary = weight < bar ? `Under the ${bar} kg bar` : plates.length ? plates.map((p) => p.kg).join(" + ") : "Empty bar";
  const left = weight - bar - plates.reduce((s, p) => s + p.kg, 0) * 2;

  return (
    <div className="flex items-center gap-3">
      <div ref={ref} className="relative flex h-16 flex-1 items-center" aria-hidden>
        {/* sleeve */}
        <div className="absolute inset-x-0 top-1/2 h-[9px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-[#b7bcc0] to-[#6d7276]" />
        {/* collar */}
        <div className="relative z-10 h-[30px] w-[9px] rounded-[3px] bg-gradient-to-b from-[#c9cdd1] to-[#7c8186]" />
        <div className="relative z-10 ml-[3px] flex items-center gap-[2px]">
          {plates.map((p, i) => (
            <span
              key={`${i}-${p.kg}`}
              data-plate
              className="block rounded-[3px] shadow-[inset_0_-3px_0_rgb(0_0_0/0.25),inset_0_2px_0_rgb(255_255_255/0.12)]"
              style={{ width: p.w * 2.2, height: H * p.h, background: p.color }}
            />
          ))}
        </div>
      </div>
      <div className="w-[104px] shrink-0 text-right leading-tight">
        <div className="text-[11px] font-semibold tracking-wider text-chalk-3 uppercase">Per side</div>
        <div className="font-display text-[17px] font-bold text-chalk tnum">{summary}</div>
        {left > 0.01 && <div className="text-[11px] text-amber">+{left} kg won&apos;t load</div>}
      </div>
    </div>
  );
}
