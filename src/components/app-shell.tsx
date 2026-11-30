"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { IconBody, IconHistory, IconSettings, IconToday, IconWifiOff } from "./icons";
import { RestTimerProvider, useRest, fmtClock } from "./rest-timer";
import { ToastProvider, useToast } from "./toast";
import { flushOutbox, onOutboxChange, pendingCount } from "@/lib/client-api";
import { sfx } from "@/lib/sound";

gsap.registerPlugin(useGSAP);

const TABS = [
  { href: "/", label: "Today", Icon: IconToday },
  { href: "/history", label: "History", Icon: IconHistory },
  { href: "/body", label: "Body", Icon: IconBody },
  { href: "/settings", label: "Settings", Icon: IconSettings },
];

function TabBar() {
  const path = usePathname();
  const active = Math.max(0, TABS.findIndex((t) => (t.href === "/" ? path === "/" : path.startsWith(t.href))));
  const ind = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  useGSAP(
    () => {
      if (!ind.current) return;
      const x = `${active * 100}%`;
      if (first.current) {
        gsap.set(ind.current, { xPercent: active * 100 });
        first.current = false;
        return;
      }
      void x;
      gsap.to(ind.current, { xPercent: active * 100, duration: 0.45, ease: "expo.out" });
    },
    { dependencies: [active] },
  );

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-bg/88 backdrop-blur-xl"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <div className="relative mx-auto grid h-[var(--tabbar-h)] max-w-[480px] grid-cols-4">
        <span ref={ind} aria-hidden className="pointer-events-none absolute top-0 left-0 flex h-full w-1/4 justify-center">
          <span className="h-[3px] w-9 rounded-b-full bg-red" />
        </span>
        {TABS.map(({ href, label, Icon }, i) => (
          <Link
            key={href}
            href={href}
            prefetch
            aria-current={i === active ? "page" : undefined}
            onClick={() => i !== active && sfx("tap")}
            className={`press flex flex-col items-center justify-center gap-1 text-[11px] font-semibold tracking-wide uppercase ${
              i === active ? "text-chalk" : "text-chalk-3"
            }`}
          >
            <Icon size={25} />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Floating rest countdown, visible anywhere in the app while a rest is running. */
function RestPill() {
  const { rest, remaining, stop, add } = useRest();
  const ref = useRef<HTMLDivElement>(null);
  const shown = !!rest;
  useGSAP(
    () => {
      if (!ref.current) return;
      gsap.to(ref.current, { y: shown ? 0 : 90, opacity: shown ? 1 : 0, duration: shown ? 0.5 : 0.25, ease: shown ? "expo.out" : "power2.in" });
    },
    { dependencies: [shown] },
  );
  const done = rest && remaining === 0;
  const pct = rest ? Math.min(1, 1 - remaining / rest.total) : 0;
  return (
    <div
      ref={ref}
      className="fixed inset-x-0 z-30 flex justify-center px-4 opacity-0"
      style={{ bottom: "calc(var(--tabbar-h) + var(--safe-bottom) + 10px)", transform: "translateY(90px)" }}
      aria-live="polite"
    >
      {rest && (
        <div className={`relative flex h-14 w-full max-w-[440px] items-center gap-3 overflow-hidden rounded-2xl pr-2 pl-4 shadow-[0_12px_32px_rgb(0_0_0/0.55)] ${done ? "bg-red" : "bg-surface-3"}`}>
          <span className="absolute inset-y-0 left-0 bg-chalk/[0.07]" style={{ width: `${pct * 100}%` }} aria-hidden />
          <div className="relative min-w-0 flex-1 leading-tight">
            <div className="text-[11px] font-semibold tracking-wider text-chalk-2 uppercase">{done ? "Rest over" : "Resting"}</div>
            <div className="truncate text-[13px] text-chalk-2">{done ? "Next set. Go." : rest.label}</div>
          </div>
          <div className="relative font-display text-[30px] leading-none font-bold tnum">{fmtClock(remaining)}</div>
          {!done && (
            <button onClick={() => { sfx("up"); add(30); }} className="press relative h-10 shrink-0 rounded-xl bg-surface px-2.5 font-display text-[15px] font-bold">
              +30
            </button>
          )}
          <button onClick={() => { sfx("tap"); stop(); }} className="press relative h-10 shrink-0 rounded-xl bg-surface px-2.5 font-display text-[15px] font-bold uppercase">
            {done ? "OK" : "Skip"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Replays queued offline writes when the connection returns. */
function Connectivity() {
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(0);
  const toast = useToast();
  const router = useRouter();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- connectivity is only known on the client
    setOffline(!navigator.onLine);
    setPending(pendingCount());
    const off = onOutboxChange(setPending);
    const sync = async () => {
      setOffline(false);
      const n = await flushOutbox();
      if (n > 0) {
        sfx("done");
        toast({ text: `Synced ${n} offline ${n === 1 ? "entry" : "entries"}` });
        router.refresh();
      }
    };
    const down = () => setOffline(true);
    window.addEventListener("online", sync);
    window.addEventListener("offline", down);
    if (navigator.onLine && pendingCount()) void sync();
    // iOS doesn't always fire "online" for a home-screen app: retry when it comes back to the foreground and every 30 s.
    const vis = () => document.visibilityState === "visible" && pendingCount() && void sync();
    document.addEventListener("visibilitychange", vis);
    const iv = setInterval(() => pendingCount() && navigator.onLine && void sync(), 30_000);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      clearInterval(iv);
      off();
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", down);
    };
  }, [toast, router]);

  if (!offline && !pending) return null;
  return (
    <div
      className="fixed left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-amber px-3 py-1 text-[12px] font-semibold text-bg"
      style={{ top: "calc(var(--safe-top) + 6px)" }}
    >
      <IconWifiOff size={14} />
      {offline ? "Offline" : "Syncing"}
      {pending > 0 && ` · ${pending} to sync`}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <RestTimerProvider>
        <Connectivity />
        <div className="mx-auto min-h-dvh max-w-[480px]" style={{ paddingBottom: "calc(var(--tabbar-h) + var(--safe-bottom) + 84px)" }}>
          {children}
        </div>
        <RestPill />
        <TabBar />
      </RestTimerProvider>
    </ToastProvider>
  );
}
