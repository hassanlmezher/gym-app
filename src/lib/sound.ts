"use client";

/**
 * Two cues only: a "ta-dum" streaming-style intro on unlock and a short blip when a set is confirmed.
 * Synthesized with Web Audio: no files to download, works offline.
 * The audio session is set to "ambient" so it mixes with music and respects the iPhone silent switch.
 */

type Sfx = "unlock" | "set";

const KEY = "sl-sound";
const MASTER = 0.7;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export function soundEnabled() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) !== "off";
}

export function setSoundEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "ambient";
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Unlock audio on the first touch (iOS only allows it inside a gesture). */
export function primeAudio() {
  audio();
}

/** One note: fast attack, then an exponential fade over `length` seconds. */
function note(c: AudioContext, freq: number, at: number, length: number, peak: number, type: OscillatorType = "sine") {
  const t = c.currentTime + 0.005 + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + length + 0.02);
}

export function sfx(kind: Sfx) {
  if (!soundEnabled()) return;
  const c = audio();
  if (!c || !master) return;
  if (kind === "set") return note(c, 880, 0, 0.15, 0.2);
  // "ta": a short deep hit
  [73, 147, 220].forEach((f) => note(c, f, 0, 0.22, 0.22, "triangle"));
  // "dum": a bigger hit with a long ringing tail (upper notes carry it on phone speakers)
  [73, 147].forEach((f) => note(c, f, 0.2, 1.2, 0.3, "triangle"));
  [220, 294, 440, 587].forEach((f) => note(c, f, 0.2, 1.1, 0.07, "sawtooth"));
}
