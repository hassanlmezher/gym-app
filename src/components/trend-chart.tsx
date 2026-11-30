"use client";

import { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { daysBetween, shortDate } from "@/lib/dates";

gsap.registerPlugin(useGSAP);

export interface Point {
  date: string;
  value: number;
  /** optional second line for the tooltip, e.g. "100 × 3" */
  note?: string;
}

/**
 * One-axis trend chart: raw points as quiet dots, a smoothed line in red, optional target line.
 * Drag a thumb across it to read any day. Draws itself on when the data changes.
 */
export function TrendChart({
  points,
  smooth,
  target,
  unit = "kg",
  height = 210,
  label,
  smoothLabel = "7-day average",
  rawLabel = "Daily",
}: {
  points: Point[];
  smooth?: Point[];
  target?: { value: number; label: string };
  unit?: string;
  height?: number;
  label: string;
  smoothLabel?: string;
  rawLabel?: string;
}) {
  const W = 353;
  const H = height;
  const pad = { l: 34, r: 10, t: 14, b: 24 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const [hover, setHover] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const geo = useMemo(() => {
    if (!points.length) return null;
    const first = points[0].date;
    const last = points[points.length - 1].date;
    const span = Math.max(1, daysBetween(first, last));
    const vals = [...points.map((p) => p.value), ...(smooth ?? []).map((p) => p.value)];
    if (target) vals.push(target.value);
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    const padV = Math.max(0.6, (hi - lo) * 0.12);
    lo = Math.floor(lo - padV);
    hi = Math.ceil(hi + padV);
    const x = (d: string) => pad.l + (points.length === 1 ? iw / 2 : (daysBetween(first, d) / span) * iw);
    const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * ih;
    const line = (arr: Point[]) =>
      arr.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
    const ticks = [lo, (lo + hi) / 2, hi];
    return { x, y, line, ticks, first, last };
  }, [points, smooth, target, iw, ih, pad.l, pad.t]);

  useGSAP(
    () => {
      if (!svg.current) return;
      const path = svg.current.querySelector<SVGPathElement>(".trend-line");
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (path) {
          const len = path.getTotalLength();
          gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.9, ease: "power2.out" });
        }
        gsap.fromTo(svg.current!.querySelectorAll(".trend-dot"), { scale: 0, transformOrigin: "center" }, { scale: 1, duration: 0.35, ease: "back.out(2)", stagger: 0.008 });
      });
    },
    { dependencies: [points.length, points[points.length - 1]?.value] },
  );

  if (!geo) {
    return (
      <div className="grid place-items-center rounded-2xl bg-bg text-[14px] text-chalk-3" style={{ height }}>
        No entries yet
      </div>
    );
  }

  const pick = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    let best = 0;
    let bd = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(geo.x(p.date) - px);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setHover(best);
  };

  const h = hover != null ? points[hover] : null;
  const hs = h && smooth ? smooth.find((s) => s.date === h.date) : null;
  const fmt = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

  return (
    <figure className="relative">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full touch-pan-y select-none"
        role="img"
        aria-label={`${label}: ${points.length} entries from ${shortDate(geo.first)} to ${shortDate(geo.last)}, latest ${fmt(points[points.length - 1].value)} ${unit}`}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons ? pick(e.clientX) : undefined)}
        onPointerLeave={() => setHover(null)}
        onPointerUp={(e) => e.pointerType !== "mouse" && setTimeout(() => setHover(null), 1600)}
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={geo.y(t)} y2={geo.y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={pad.l - 6} y={geo.y(t) + 4} textAnchor="end" className="fill-chalk-3 text-[10px] tnum">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {target && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={geo.y(target.value)} y2={geo.y(target.value)} stroke="var(--chalk-2)" strokeWidth="1.2" strokeDasharray="4 4" />
            <text x={W - pad.r} y={geo.y(target.value) - 5} textAnchor="end" className="fill-chalk-2 text-[10px] font-semibold">
              {target.label}
            </text>
          </g>
        )}
        {points.map((p) => (
          <circle key={p.date} className="trend-dot" cx={geo.x(p.date)} cy={geo.y(p.value)} r={smooth ? 3 : 4} fill={smooth ? "var(--chalk-3)" : "var(--red)"} stroke="var(--surface)" strokeWidth="2" />
        ))}
        {smooth && smooth.length > 1 && (
          <path className="trend-line" d={geo.line(smooth)} fill="none" stroke="var(--red)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {!smooth && points.length > 1 && (
          <path className="trend-line" d={geo.line(points)} fill="none" stroke="var(--red)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
        )}
        {h && (
          <g pointerEvents="none">
            <line x1={geo.x(h.date)} x2={geo.x(h.date)} y1={pad.t} y2={H - pad.b} stroke="var(--chalk-2)" strokeWidth="1" />
            <circle cx={geo.x(h.date)} cy={geo.y(h.value)} r="6" fill="var(--chalk)" stroke="var(--surface)" strokeWidth="2.5" />
          </g>
        )}
        <text x={pad.l} y={H - 6} className="fill-chalk-3 text-[10px]">
          {shortDate(geo.first)}
        </text>
        <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-chalk-3 text-[10px]">
          {shortDate(geo.last)}
        </text>
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 rounded-xl bg-surface-3 px-3 py-1.5 text-[12px] shadow-[0_6px_18px_rgb(0_0_0/0.5)]"
          style={{ left: `clamp(0px, calc(${(geo.x(h.date) / W) * 100}% - 60px), calc(100% - 128px))`, width: 128 }}
        >
          <div className="text-chalk-3">{shortDate(h.date)}</div>
          <div className="font-display text-[18px] leading-tight font-bold tnum">
            {fmt(h.value)} {unit}
          </div>
          {h.note && <div className="text-chalk-2">{h.note}</div>}
          {hs && <div className="text-chalk-2 tnum">avg {fmt(hs.value)}</div>}
        </div>
      )}
      {smooth && (
        <figcaption className="mt-2 flex gap-4 text-[12px] text-chalk-2">
          <span className="flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full bg-red" /> {smoothLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-chalk-3" /> {rawLabel}
          </span>
          {target && (
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t border-dashed border-chalk-2" /> Goal
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

/** trailing 7-day mean (by calendar days) for each point */
export function rolling7(points: Point[]): Point[] {
  return points.map((p) => {
    const win = points.filter((q) => {
      const d = daysBetween(q.date, p.date);
      return d >= 0 && d < 7;
    });
    return { date: p.date, value: win.reduce((s, q) => s + q.value, 0) / win.length };
  });
}
