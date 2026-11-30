"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

type Tone = "default" | "error" | "offline";
interface Toast {
  id: number;
  text: string;
  tone: Tone;
  action?: { label: string; run: () => void };
}

type ToastInput = Omit<Toast, "id" | "tone"> & { tone?: Tone };
const Ctx = createContext<(t: ToastInput) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const show = useCallback((t: ToastInput) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ tone: "default", ...t, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), t.action ? 5000 : 2800);
  }, []);

  useGSAP(
    () => {
      if (!toast || !ref.current) return;
      gsap.fromTo(ref.current, { y: -24, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.42, ease: "expo.out" });
    },
    { dependencies: [toast?.id] },
  );

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 z-[80] flex justify-center px-4" style={{ top: "calc(var(--safe-top) + 10px)" }}>
        {toast && (
          <div
            ref={ref}
            role="status"
            className={`pointer-events-auto flex min-h-12 max-w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-[15px] font-medium shadow-[0_10px_30px_rgb(0_0_0/0.5)] ${
              toast.tone === "error" ? "bg-red text-chalk" : toast.tone === "offline" ? "bg-amber text-bg" : "bg-surface-3 text-chalk"
            }`}
          >
            <span>{toast.text}</span>
            {toast.action && (
              <button
                className="press -mr-1 rounded-lg px-2.5 py-1.5 font-display text-[15px] font-bold uppercase tracking-wide underline-offset-4"
                onClick={() => {
                  toast.action!.run();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
