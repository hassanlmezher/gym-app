"use client";

import { useEffect } from "react";
import { primeAudio } from "@/lib/sound";

/** Registers the service worker and keeps the tz cookie in step with the phone's timezone. */
export function SWRegister() {
  useEffect(() => {
    // iOS only starts audio inside a gesture: wake the sound engine on the first touch anywhere.
    const wake = () => primeAudio();
    window.addEventListener("pointerdown", wake, { once: true, capture: true });
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && !document.cookie.includes(`tz=${encodeURIComponent(tz)}`)) {
      document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
    }
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          const urls = performance
            .getEntriesByType("resource")
            .map((e) => e.name)
            .filter((u) => u.includes("/_next/static/"));
          reg.active?.postMessage({ type: "warm", urls });
        })
        .catch(() => {});
    }
  }, []);
  return null;
}
