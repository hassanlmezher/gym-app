"use client";

import { sfx } from "@/lib/sound";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

interface RestState {
  endAt: number;
  total: number;
  label: string;
}

interface RestCtx {
  rest: RestState | null;
  remaining: number; // seconds
  start: (seconds: number, label: string) => void;
  add: (seconds: number) => void;
  stop: () => void;
}

const Ctx = createContext<RestCtx | null>(null);
const KEY = "sl-rest-v1";

export { primeAudio } from "@/lib/sound";

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [rest, setRest] = useState<RestState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null") as RestState | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a running rest from localStorage after hydration
      if (saved && saved.endAt > Date.now()) setRest(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest]);

  const remaining = rest ? Math.max(0, Math.ceil((rest.endAt - now) / 1000)) : 0;

  useEffect(() => {
    if (rest && remaining === 0 && !fired.current) {
      fired.current = true;
      sfx("restOver");
      const id = setTimeout(() => {
        setRest(null);
        localStorage.removeItem(KEY);
      }, 4000);
      return () => clearTimeout(id);
    }
  }, [rest, remaining]);

  // 3-2-1 countdown before the rest ends
  useEffect(() => {
    if (remaining >= 1 && remaining <= 3) sfx("countdown");
  }, [remaining]);

  const start = useCallback((seconds: number, label: string) => {
    const r = { endAt: Date.now() + seconds * 1000, total: seconds, label };
    fired.current = false;
    setNow(Date.now());
    setRest(r);
    localStorage.setItem(KEY, JSON.stringify(r));
  }, []);

  const add = useCallback((seconds: number) => {
    setRest((r) => {
      if (!r) return r;
      const n = { ...r, endAt: Math.max(Date.now(), r.endAt) + seconds * 1000, total: r.total + seconds };
      fired.current = false;
      localStorage.setItem(KEY, JSON.stringify(n));
      return n;
    });
  }, []);

  const stop = useCallback(() => {
    setRest(null);
    localStorage.removeItem(KEY);
  }, []);

  const value = useMemo(() => ({ rest, remaining, start, add, stop }), [rest, remaining, start, add, stop]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRest() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useRest outside provider");
  return c;
}

export const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
