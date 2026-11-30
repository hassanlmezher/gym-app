"use client";

/**
 * Sound effects, synthesized live with Web Audio: no files to download, no licences, works offline.
 * Kept quiet and short on purpose — they confirm an action, they don't perform.
 * The audio session is set to "ambient" so it mixes with music and respects the iPhone silent switch.
 */

type Sfx = "tap" | "up" | "down" | "clank" | "done" | "whoosh" | "close" | "undo" | "error" | "unlock" | "thunk" | "chime";

const KEY = "sl-sound";
const MASTER = 0.55;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let lastTick = 0;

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
      // gentle glue so stacked sounds never clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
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

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(c: AudioContext, t: number, type: OscillatorType, f0: number, f1: number, peak: number, attack: number, decay: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
  env(g, t, peak, attack, decay);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + attack + decay + 0.02);
}

function hiss(c: AudioContext, t: number, filter: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack: number, decay: number) {
  const s = c.createBufferSource();
  s.buffer = noise;
  const bq = c.createBiquadFilter();
  bq.type = filter;
  bq.Q.value = q;
  bq.frequency.setValueAtTime(f0, t);
  bq.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
  const g = c.createGain();
  env(g, t, peak, attack, decay);
  s.connect(bq).connect(g).connect(master!);
  s.start(t);
  s.stop(t + attack + decay + 0.02);
}

export function sfx(kind: Sfx) {
  if (!soundEnabled()) return;
  const c = audio();
  if (!c || !master) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case "tap": // soft woody click
      tone(c, t, "triangle", 1500, 1100, 0.06, 0.002, 0.035);
      break;
    case "up":
    case "down": {
      // stepper tick, pitched by direction; throttled so held buttons purr instead of buzz
      const now = performance.now();
      if (now - lastTick < 45) return;
      lastTick = now;
      tone(c, t, "triangle", kind === "up" ? 1250 : 950, kind === "up" ? 1400 : 820, 0.05, 0.002, 0.03);
      break;
    }
    case "clank": // a plate set down on the rack: low thump + short metallic ring
      tone(c, t, "sine", 140, 55, 0.32, 0.003, 0.16);
      hiss(c, t, "bandpass", 2600, 1800, 1.2, 0.09, 0.002, 0.06);
      [523, 1307, 2093].forEach((f, i) => tone(c, t + 0.008, "sine", f, f * 0.995, 0.05 - i * 0.012, 0.002, 0.32 - i * 0.07));
      break;
    case "done": // exercise / circuit finished: two bright notes up
      tone(c, t, "triangle", 784, 784, 0.12, 0.004, 0.14);
      tone(c, t + 0.11, "triangle", 1175, 1175, 0.12, 0.004, 0.26);
      tone(c, t + 0.11, "sine", 2350, 2350, 0.025, 0.004, 0.2);
      break;
    case "whoosh": // sheet slides up
      hiss(c, t, "bandpass", 350, 1600, 0.9, 0.05, 0.08, 0.16);
      break;
    case "close": // sheet slides away
      hiss(c, t, "bandpass", 1400, 380, 0.9, 0.035, 0.04, 0.14);
      break;
    case "undo":
      tone(c, t, "triangle", 760, 440, 0.07, 0.004, 0.11);
      break;
    case "error":
      tone(c, t, "square", 190, 170, 0.03, 0.004, 0.09);
      tone(c, t + 0.12, "square", 160, 150, 0.03, 0.004, 0.12);
      break;
    case "unlock": // three quick rising notes
      [659, 880, 1319].forEach((f, i) => tone(c, t + i * 0.07, "triangle", f, f, 0.1, 0.004, 0.18));
      break;
    case "thunk": // weigh-in logged: soft low knock + tick
      tone(c, t, "sine", 220, 110, 0.22, 0.003, 0.12);
      tone(c, t + 0.01, "triangle", 1600, 1600, 0.04, 0.002, 0.05);
      break;
    case "chime": // rest over
      [784, 784, 1046].forEach((f, i) => tone(c, t + i * 0.18, "triangle", f, f, 0.16, 0.01, 0.16));
      break;
  }
}
