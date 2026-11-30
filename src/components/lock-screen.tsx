"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { haptic } from "@/lib/haptics";
import { LogoMark } from "./logo";

gsap.registerPlugin(useGSAP);

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function LockScreen({ length, next }: { length: number; next: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline()
          // load the bar the way a meet does: red 25 on first, then blue, yellow, green slide up the sleeve
          .fromTo(".lock-plate [data-logo-bar], .lock-plate [data-logo-collar]", { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.45, ease: "expo.out" })
          .fromTo(
            ['[data-logo-plate="25"]', '[data-logo-plate="20"]', '[data-logo-plate="15"]', '[data-logo-plate="10"]'].map((q) => `.lock-plate ${q}`).join(","),
            { x: -90, opacity: 0 },
            { x: 0, opacity: 1, duration: 0.42, ease: "back.out(1.6)", stagger: 0.11 },
            "-=0.15",
          )
          .fromTo(".lock-in", { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: "expo.out", stagger: 0.06 }, "-=0.6")
          .fromTo(".lock-key", { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: "expo.out", stagger: 0.025, clearProps: "all" }, "-=0.4");
      });
    },
    { scope: root },
  );

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passcode: value }),
      });
      if (res.ok) {
        haptic("thud");
        // lockout: the bar drives up and settles
        gsap.fromTo(".lock-plate", { y: 0 }, { y: -18, duration: 0.25, ease: "power3.out", yoyo: true, repeat: 1 });
        window.location.replace(next);
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Wrong passcode.");
      haptic("thud");
      gsap.fromTo(dots.current, { x: -14 }, { x: 0, duration: 0.6, ease: "elastic.out(1.2, 0.25)" });
      setCode("");
    } catch {
      setError("No connection. Try again.");
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const press = (key: string) => {
    if (busy) return;
    haptic();
    if (key === "del") return setCode((c) => c.slice(0, -1));
    const nextCode = (code + key).slice(0, length);
    setCode(nextCode);
    setError(null);
    if (nextCode.length === length) void submit(nextCode);
  };

  return (
    <main
      ref={root}
      className="mx-auto flex min-h-dvh max-w-[480px] flex-col items-center px-8"
      style={{ paddingTop: "calc(var(--safe-top) + 7vh)", paddingBottom: "calc(var(--safe-bottom) + 24px)" }}
    >
      <div className="lock-plate">
        <LogoMark size={128} />
      </div>
      <h1 className="lock-in mt-3 font-display text-[40px] leading-none font-extrabold tracking-tight uppercase italic">
        Strength<span className="text-red">Log</span>
      </h1>
      <p className="lock-in mt-2 text-[15px] text-chalk-2">Enter your passcode</p>

      <div ref={dots} className="lock-in mt-8 flex gap-3.5" aria-live="polite" aria-label={`${code.length} of ${length} digits entered`}>
        {Array.from({ length }, (_, i) => (
          <span key={i} className={`size-3.5 rounded-full transition-colors duration-150 ${i < code.length ? "bg-chalk" : "bg-surface-3"}`} />
        ))}
      </div>
      <p className="mt-4 h-5 text-[14px] font-medium text-red-ink" role="alert">
        {error}
      </p>

      <div className="mt-auto grid w-full max-w-[300px] grid-cols-3 gap-x-6 gap-y-4">
        {KEYS.map((key, i) =>
          key === "" ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              onClick={() => press(key)}
              aria-label={key === "del" ? "Delete" : key}
              className="lock-key press grid aspect-square place-items-center rounded-full bg-surface font-display text-[34px] font-semibold active:bg-surface-3"
            >
              {key === "del" ? (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" />
                  <path d="M12.5 9.5l5 5M17.5 9.5l-5 5" />
                </svg>
              ) : (
                key
              )}
            </button>
          ),
        )}
      </div>
    </main>
  );
}
