"use client";

/**
 * Gym-app style cues (interval-timer countdown, set check, record fanfare),
 * synthesized with Web Audio: no files to download, works offline.
 * The audio session is set to "ambient" so it mixes with music and respects the iPhone silent switch.
 */

type Sfx = "tap" | "set" | "exercise" | "workout" | "unlock" | "countdown" | "restOver";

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

/** [frequency Hz, start s, length s, peak, wave] */
type Note = [number, number, number, number, OscillatorType?];

const CUES: Record<Sfx, Note[]> = {
  // dry UI click
  tap: [[1800, 0, 0.025, 0.05, "triangle"]],
  // set checked off: quick two-note "ba-ding"
  set: [[880, 0, 0.07, 0.16], [1319, 0.07, 0.22, 0.18]],
  // exercise finished: rising achievement arpeggio
  exercise: [[784, 0, 0.1, 0.14, "triangle"], [988, 0.09, 0.1, 0.14, "triangle"], [1319, 0.18, 0.35, 0.18, "triangle"]],
  // workout finished: record-style fanfare ending on a held chord
  workout: [
    [523, 0, 0.12, 0.14, "triangle"], [659, 0.11, 0.12, 0.14, "triangle"], [784, 0.22, 0.12, 0.14, "triangle"],
    [1047, 0.36, 0.7, 0.14, "triangle"], [1319, 0.36, 0.7, 0.09, "triangle"], [1568, 0.36, 0.7, 0.07, "triangle"],
  ],
  unlock: [[988, 0, 0.08, 0.12], [1319, 0.08, 0.16, 0.14]],
  // interval timer: short beep at 3, 2, 1 ...
  countdown: [[880, 0, 0.14, 0.22, "square"]],
  // ... then one long, higher beep on zero
  restOver: [[1760, 0, 0.7, 0.24, "square"]],
};

/** One note with a fast attack; long notes hold before fading so timer beeps stay solid. */
function play(c: AudioContext, [freq, at, length, peak, type = "sine"]: Note) {
  const t = c.currentTime + 0.005 + at;
  const o = c.createOscillator();
  const g = c.createGain();
  // square waves are much louder to the ear than sines at the same peak
  const level = type === "square" ? peak * 0.5 : peak;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 0.005);
  g.gain.setValueAtTime(level, t + length * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + length + 0.02);
}

export function sfx(kind: Sfx) {
  if (!soundEnabled()) return;
  const c = audio();
  if (!c || !master) return;
  CUES[kind].forEach((n) => play(c, n));
}
