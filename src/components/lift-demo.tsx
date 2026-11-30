"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { LIFTS, ABS, type Motion } from "@/lib/figure/motions";
import { renderFrame } from "@/lib/figure/render";

gsap.registerPlugin(useGSAP);

export function motionFor(pattern: string): Motion | null {
  return (LIFTS as Record<string, Motion>)[pattern] ?? (ABS as Record<string, Motion>)[pattern] ?? null;
}

/**
 * Looping movement demo drawn from the 2D rig. Plays only while on screen.
 * `still` renders a single frozen frame (used for list thumbnails).
 */
export function LiftDemo({
  pattern,
  still = false,
  stillAt = 0.62,
  className = "",
  label,
  speed = 1,
  fit = false,
  viewBox,
}: {
  pattern: string;
  still?: boolean;
  stillAt?: number;
  className?: string;
  label?: string;
  speed?: number;
  /** crop the viewBox to the figure (still thumbnails) */
  fit?: boolean;
  viewBox?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const motion = motionFor(pattern);

  // Static frame (also the first paint before GSAP takes over).
  const initial = motion ? renderFrame(motion, still ? stillAt : 0) : "";

  useGSAP(
    () => {
      if (still || !motion || !gRef.current || !svgRef.current) return;
      const g = gRef.current;
      const state = { t: 0 };
      const draw = () => {
        g.innerHTML = renderFrame(motion, state.t);
      };
      const mm = gsap.matchMedia();
      mm.add(
        { reduce: "(prefers-reduced-motion: reduce)", ok: "(prefers-reduced-motion: no-preference)" },
        (ctx) => {
          if (ctx.conditions?.reduce) {
            state.t = 0.6;
            draw();
            return;
          }
          const tl = gsap.timeline({ repeat: -1, paused: true, onUpdate: draw });
          tl.to(state, { t: 1, duration: motion.go, ease: "sine.inOut" })
            .to(state, { t: 1, duration: motion.holdB ?? 0.15 })
            .to(state, { t: 0, duration: motion.back, ease: "sine.inOut" })
            .to(state, { t: 0, duration: motion.holdA ?? 0.15 });
          tl.timeScale(speed);
          const io = new IntersectionObserver(([e]) => (e.isIntersecting ? tl.play() : tl.pause()), { threshold: 0.15 });
          io.observe(svgRef.current!);
          return () => io.disconnect();
        },
      );
    },
    { dependencies: [pattern, still, speed] },
  );

  // keep the frozen frame in sync if the pattern changes; thumbnails crop tight to the figure
  useEffect(() => {
    if (!still || !gRef.current || !motion || !svgRef.current) return;
    gRef.current.innerHTML = renderFrame(motion, stillAt);
    if (fit) {
      const ground = gRef.current.querySelector(".fx-ground");
      ground?.setAttribute("display", "none");
      const b = gRef.current.getBBox();
      ground?.removeAttribute("display");
      const pad = Math.max(b.width, b.height) * 0.12;
      const size = Math.max(b.width, b.height) + pad * 2;
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      svgRef.current.setAttribute("viewBox", `${(cx - size / 2).toFixed(1)} ${(cy - size / 2).toFixed(1)} ${size.toFixed(1)} ${size.toFixed(1)}`);
    }
  }, [still, stillAt, motion, fit]);

  if (!motion) return null;
  return (
    <svg
      ref={svgRef}
      viewBox={viewBox ?? motion.viewBox ?? "0 0 240 150"}
      className={className}
      role="img"
      aria-label={label ? `${label} demonstration` : "Exercise demonstration"}
      preserveAspectRatio="xMidYMid meet"
    >
      <g ref={gRef} dangerouslySetInnerHTML={{ __html: initial }} />
    </svg>
  );
}
