import type { Pattern, AbPattern } from "@/lib/program-data";
import { ANKLE_Y, GROUND, type Joints, type Pose, type Vec, frame, dir } from "./rig";

/**
 * Exercise demos. Side view, lifter faces right. Every pose is placed from real form cues:
 * bar over mid-foot, forearms vertical under the bar, elbows pinned where the lift pins them, etc.
 * Angles: dir(θ) = (sin θ, cos θ) → 0° down, 90° right, 180° up, −90° left.
 */

export type Shape =
  | { k: "plate"; c: Vec; r: number }
  | { k: "db"; c: Vec; vertical?: boolean }
  | { k: "line"; a: Vec; b: Vec; w?: number; tone?: "steel" | "cable" | "frame" | "pad" }
  | { k: "rect"; x: number; y: number; w: number; h: number; rot?: number; cx?: number; cy?: number }
  | { k: "dot"; c: Vec; r: number; tone?: "steel" | "pad" };

export interface Motion {
  a: Pose;
  b: Pose;
  /** seconds a→b and b→a */
  go: number;
  back: number;
  holdA?: number;
  holdB?: number;
  behind?: (j: Joints) => Shape[];
  front?: (j: Joints) => Shape[];
  /** custom renderer (front-view moves) */
  custom?: "lateral-raise" | "russian-twist";
  noGround?: boolean;
  /** crop for this move (defaults to 0 0 240 150) */
  viewBox?: string;
}

const A = ANKLE_Y;
const add = (p: Vec, q: Vec): Vec => [p[0] + q[0], p[1] + q[1]];
const mul = (p: Vec, k: number): Vec => [p[0] * k, p[1] * k];
const hand = (j: Joints) => j.armN[2];

/* ── equipment helpers ── */
const PLATE_R = 15;
const barbell = (j: Joints): Shape[] => [{ k: "plate", c: hand(j), r: PLATE_R }];
const dbs = (j: Joints, vertical = false): Shape[] => [{ k: "db", c: hand(j), vertical }];
const legs = (x1: number, x2: number, top: number): Shape[] => [
  { k: "line", a: [x1, top], b: [x1, GROUND], w: 4, tone: "frame" },
  { k: "line", a: [x2, top], b: [x2, GROUND], w: 4, tone: "frame" },
];
/** a pad that sits under the back, along the torso */
const backPad = (j: Joints, from: number, to: number, off = 10): Shape => {
  const perp: Vec = [-j.torsoDir[1], j.torsoDir[0]]; // toward the chest
  const base = add(j.hip, mul(perp, -off));
  return { k: "line", a: add(base, mul(j.torsoDir, from)), b: add(base, mul(j.torsoDir, to)), w: 7, tone: "pad" };
};
const cable = (from: Vec) => (j: Joints): Shape[] => [
  { k: "line", a: from, b: hand(j), w: 1.6, tone: "cable" },
  { k: "dot", c: from, r: 4, tone: "steel" },
];

/* standing defaults */
const stand = { legN: { t: [121, A] as Vec, p: [1, -0.1] as Vec }, legF: { t: [116, A] as Vec, p: [1, -0.1] as Vec } };

export const LIFTS: Record<Pattern, Motion> = {
  /* ───────── PRESS ───────── */

  // Flat bench: lockout over the shoulders, bar touches the lower chest, forearms stay vertical, feet planted.
  bench: {
    a: { hip: [150, 96], torso: -93, head: -6, armN: { v: [1, -46] }, legN: { t: [182, A], p: [0, -1] }, legF: { t: [178, A], p: [0, -1] } },
    b: { hip: [150, 96], torso: -93, head: -6, armN: { v: [15, -12] }, legN: { t: [182, A], p: [0, -1] }, legF: { t: [178, A], p: [0, -1] } },
    go: 1.5,
    back: 0.9,
    holdA: 0.4,
    holdB: 0.3,
    behind: () => [{ k: "line", a: [84, 106], b: [172, 106], w: 7, tone: "pad" }, ...legs(94, 162, 109)],
    front: barbell,
  },
  // Incline bench (~35°): bar from upper chest straight up over the shoulders.
  "incline-bench": {
    a: { hip: [140, 104], torso: -126, head: -8, armN: { v: [0, -46] }, legN: { t: [180, A], p: [0, -1] }, legF: { t: [176, A], p: [0, -1] } },
    b: { hip: [140, 104], torso: -126, head: -8, armN: { v: [12, -6] }, legN: { t: [180, A], p: [0, -1] }, legF: { t: [176, A], p: [0, -1] } },
    go: 1.5,
    back: 0.9,
    holdA: 0.4,
    holdB: 0.25,
    behind: (j) => [backPad(j, -6, 52), { k: "line", a: [128, 113], b: [164, 113], w: 7, tone: "pad" }, ...legs(140, 140, 116), { k: "line", a: [96, 102], b: [96, GROUND], w: 4, tone: "frame" }],
    front: barbell,
  },
  // Flat dumbbell press: bells beside the chest, press up and slightly in.
  "db-press": {
    a: { hip: [150, 96], torso: -93, head: -6, armN: { v: [2, -46] }, legN: { t: [182, A], p: [0, -1] }, legF: { t: [178, A], p: [0, -1] } },
    b: { hip: [150, 96], torso: -93, head: -6, armN: { v: [10, -10] }, legN: { t: [182, A], p: [0, -1] }, legF: { t: [178, A], p: [0, -1] } },
    go: 1.4,
    back: 0.9,
    holdA: 0.3,
    holdB: 0.2,
    behind: () => [{ k: "line", a: [84, 106], b: [172, 106], w: 7, tone: "pad" }, ...legs(94, 162, 109)],
    front: (j) => dbs(j),
  },
  "incline-db-press": {
    a: { hip: [140, 104], torso: -126, head: -8, armN: { v: [0, -46] }, legN: { t: [180, A], p: [0, -1] }, legF: { t: [176, A], p: [0, -1] } },
    b: { hip: [140, 104], torso: -126, head: -8, armN: { v: [11, -4] }, legN: { t: [180, A], p: [0, -1] }, legF: { t: [176, A], p: [0, -1] } },
    go: 1.4,
    back: 0.9,
    holdA: 0.3,
    holdB: 0.2,
    behind: (j) => [backPad(j, -6, 52), { k: "line", a: [128, 113], b: [164, 113], w: 7, tone: "pad" }, ...legs(140, 140, 116), { k: "line", a: [96, 102], b: [96, GROUND], w: 4, tone: "frame" }],
    front: (j) => dbs(j),
  },
  // Seated DB shoulder press: bells at ear height, elbows under the wrists, press to lockout overhead.
  ohp: {
    a: { hip: [112, 101], torso: 180, armN: { v: [9, -13] }, legN: { t: [148, A], p: [0.3, -1] }, legF: { t: [144, A], p: [0.3, -1] } },
    b: { hip: [112, 101], torso: 180, armN: { v: [3, -46] }, legN: { t: [148, A], p: [0.3, -1] }, legF: { t: [144, A], p: [0.3, -1] } },
    go: 1.0,
    back: 1.4,
    holdA: 0.3,
    holdB: 0.2,
    behind: (j) => [backPad(j, -4, 44), { k: "line", a: [96, 109], b: [126, 109], w: 7, tone: "pad" }, { k: "line", a: [110, 112], b: [110, GROUND], w: 4, tone: "frame" }],
    front: (j) => dbs(j),
  },
  // Cable pushdown: elbows pinned to the ribs, only the forearm moves.
  pushdown: {
    a: { hip: [116, 73], torso: 172, armN: { a: [-6, 118] }, ...stand },
    b: { hip: [116, 73], torso: 172, armN: { a: [-6, 4] }, ...stand },
    go: 0.8,
    back: 1.3,
    holdB: 0.35,
    behind: cable([150, 4]),
    front: (j) => [{ k: "line", a: [hand(j)[0] - 6, hand(j)[1]], b: [hand(j)[0] + 6, hand(j)[1]], w: 3, tone: "steel" }],
  },
  // Overhead triceps extension: upper arm stays vertical, bell lowers behind the head and extends up.
  "overhead-ext": {
    viewBox: "0 -34 240 184",
    a: { hip: [116, 73], torso: 178, armN: { a: [172, -14] }, ...stand },
    b: { hip: [116, 73], torso: 178, armN: { a: [172, -186] }, ...stand },
    go: 0.9,
    back: 1.4,
    holdA: 0.25,
    holdB: 0.2,
    front: (j) => dbs(j, true),
  },
  // Lateral raise (front view): slight elbow bend, raise to shoulder height, no higher.
  "lateral-raise": {
    custom: "lateral-raise",
    a: { hip: [120, 73], torso: 180, armN: { a: [-10, -6] }, legN: { t: [126, A] } },
    b: { hip: [120, 73], torso: 180, armN: { a: [-86, -96] }, legN: { t: [126, A] } },
    go: 0.9,
    back: 1.4,
    holdA: 0.2,
    holdB: 0.3,
  },

  /* ───────── PULL ───────── */

  // Weighted pull-up: dead hang → chest to the bar, chin clears it, belt plate hangs between the legs.
  pullup: {
    noGround: true,
    viewBox: "0 -6 240 180",
    a: { hip: [121, 108], torso: 181, head: 0, armN: { t: [128, 20], p: [0.4, 1] }, legN: { a: [12, -30] }, legF: { a: [6, -38] }, footN: 30, footF: 30 },
    b: { hip: [107, 68], torso: 168, head: -6, armN: { t: [128, 20], p: [0.4, 1] }, legN: { a: [18, -24] }, legF: { a: [12, -32] }, footN: 30, footF: 30 },
    go: 1.0,
    back: 1.5,
    holdA: 0.45,
    holdB: 0.3,
    behind: () => [
      { k: "line", a: [128, 20], b: [204, 20], w: 3, tone: "frame" },
      { k: "line", a: [204, -10], b: [204, 160], w: 6, tone: "frame" },
    ],
    front: (j) => [
      { k: "dot", c: [128, 20], r: 3.6, tone: "steel" },
      { k: "line", a: j.hip, b: add(j.hip, [4, 18]), w: 1.4, tone: "cable" },
      { k: "plate", c: add(j.hip, [4, 26]), r: 8 },
    ],
  },
  // Barbell row: torso ~30° above flat, bar from arms' length to the lower ribs, elbows drive back.
  "barbell-row": {
    a: { hip: [100, 82], torso: 115, head: -20, armN: { s: [0, 50], p: [-1, 0] }, legN: { t: [126, A], p: [1, -0.2] }, legF: { t: [121, A], p: [1, -0.2] } },
    b: { hip: [100, 82], torso: 115, head: -20, armN: { s: [-20, 19], p: [-0.6, -1] }, legN: { t: [126, A], p: [1, -0.2] }, legF: { t: [121, A], p: [1, -0.2] } },
    go: 0.8,
    back: 1.3,
    holdB: 0.35,
    front: barbell,
  },
  // Pendlay row: back near parallel, bar dead-stops on the floor every rep, exploded up into the lower ribs.
  "pendlay-row": {
    a: { hip: [98, 86], torso: 98, head: -24, armN: { t: [137, 124], p: [-1, 0] }, legN: { t: [126, A], p: [1, -0.25] }, legF: { t: [121, A], p: [1, -0.25] } },
    b: { hip: [98, 86], torso: 100, head: -24, armN: { t: [121, 94], p: [-0.5, -1] }, legN: { t: [126, A], p: [1, -0.25] }, legF: { t: [121, A], p: [1, -0.25] } },
    go: 0.45,
    back: 0.75,
    holdA: 0.55,
    holdB: 0.12,
    front: barbell,
  },
  // Lat pulldown: thighs locked under the pad, chest up, bar from arms' length overhead to the top of the chest.
  "lat-pulldown": {
    viewBox: "0 -26 240 176",
    a: { hip: [104, 108], torso: 184, head: -4, armN: { s: [9, -48], p: [0.2, 1] }, legN: { t: [144, A], p: [0.3, -1] }, legF: { t: [140, A], p: [0.3, -1] } },
    b: { hip: [104, 108], torso: 194, head: -10, armN: { s: [13, 4], p: [-0.6, 1] }, legN: { t: [144, A], p: [0.3, -1] }, legF: { t: [140, A], p: [0.3, -1] } },
    go: 0.9,
    back: 1.4,
    holdB: 0.35,
    behind: (j) => [
      { k: "line", a: [88, 116], b: [124, 116], w: 7, tone: "pad" },
      { k: "line", a: [104, 119], b: [104, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [128, 92], b: [148, 92], w: 7, tone: "pad" },
      { k: "line", a: [188, -26], b: [188, GROUND], w: 6, tone: "frame" },
      { k: "line", a: [118, -18], b: [188, -18], w: 4, tone: "frame" },
      ...cable([118, -18])(j),
    ],
    front: (j) => [{ k: "line", a: [hand(j)[0] - 9, hand(j)[1] - 2], b: [hand(j)[0] + 9, hand(j)[1] - 2], w: 3.5, tone: "steel" }],
  },
  // Chest-supported machine row: arms long → handles to the ribs, elbows back past the torso.
  "machine-row": {
    a: { hip: [98, 104], torso: 172, armN: { s: [42, 6], p: [-0.3, 1] }, legN: { t: [140, A], p: [0.3, -1] }, legF: { t: [136, A], p: [0.3, -1] } },
    b: { hip: [98, 104], torso: 176, armN: { s: [-4, 14], p: [-1, 0] }, legN: { t: [140, A], p: [0.3, -1] }, legF: { t: [136, A], p: [0.3, -1] } },
    go: 0.8,
    back: 1.3,
    holdB: 0.45,
    behind: () => [
      { k: "line", a: [82, 112], b: [114, 112], w: 7, tone: "pad" },
      { k: "line", a: [98, 115], b: [98, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [114, 62], b: [114, 94], w: 7, tone: "pad" },
      { k: "line", a: [118, 78], b: [160, 78], w: 3, tone: "frame" },
      { k: "line", a: [160, 26], b: [160, GROUND], w: 5, tone: "frame" },
    ],
    front: (j) => [{ k: "line", a: [hand(j)[0], hand(j)[1] - 6], b: [hand(j)[0], hand(j)[1] + 6], w: 3, tone: "steel" }],
  },
  // Single-arm seated cable row: working arm reaches long, rows to the hip; other hand braces on the thigh.
  "cable-row": {
    a: { hip: [96, 112], torso: 168, armN: { s: [46, 10], p: [-0.3, 1] }, armF: { s: [26, 26], p: [0, 1] }, legN: { t: [154, A], p: [0.3, -1] }, legF: { t: [150, A], p: [0.3, -1] } },
    b: { hip: [96, 112], torso: 180, armN: { s: [-4, 16], p: [-1, 0] }, armF: { s: [26, 30], p: [0, 1] }, legN: { t: [154, A], p: [0.3, -1] }, legF: { t: [150, A], p: [0.3, -1] } },
    go: 0.8,
    back: 1.3,
    holdB: 0.4,
    behind: (j) => [
      { k: "line", a: [78, 120], b: [114, 120], w: 7, tone: "pad" },
      { k: "line", a: [96, 123], b: [96, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [210, 6], b: [210, GROUND], w: 6, tone: "frame" },
      ...cable([207, 80])(j),
    ],
    front: (j) => [{ k: "dot", c: hand(j), r: 3, tone: "steel" }],
  },
  // Face pull: rope at forehead height, pull to the face with elbows high, hands finish by the ears.
  "face-pull": {
    a: { hip: [114, 73], torso: 184, head: 0, armN: { s: [46, -10], p: [0, 1] }, legN: { t: [128, A] }, legF: { t: [104, A], p: [1, -0.2] } },
    b: { hip: [112, 73], torso: 188, head: 0, armN: { s: [4, -16], p: [-1, -0.25] }, legN: { t: [128, A] }, legF: { t: [104, A], p: [1, -0.2] } },
    go: 0.8,
    back: 1.3,
    holdB: 0.45,
    behind: (j) => [{ k: "line", a: [214, 0], b: [214, GROUND], w: 6, tone: "frame" }, ...cable([211, 26])(j)],
  },
  // Curls: elbow stays at the side, only the forearm moves.
  curl: {
    a: { hip: [116, 73], torso: 180, armN: { a: [4, 6] }, ...stand },
    b: { hip: [116, 73], torso: 180, armN: { a: [8, 152] }, ...stand },
    go: 0.9,
    back: 1.5,
    holdB: 0.3,
    front: (j) => dbs(j),
  },
  "hammer-curl": {
    a: { hip: [116, 73], torso: 180, armN: { a: [4, 6] }, ...stand },
    b: { hip: [116, 73], torso: 180, armN: { a: [8, 150] }, ...stand },
    go: 0.9,
    back: 1.5,
    holdB: 0.3,
    front: (j) => dbs(j, true),
  },

  /* ───────── SQUAT / LEGS ───────── */

  // High-bar squat: bar stays over mid-foot, knees track forward, hips sink below the knees.
  squat: {
    a: { hip: [117, 72], torso: 176, head: 0, armN: { f: [-3, -7], p: [-0.5, 1] }, legN: { t: [123, A], p: [1, -0.2] }, legF: { t: [119, A], p: [1, -0.2] } },
    b: { hip: [98, 110], torso: 138, head: -12, armN: { f: [-3, -7], p: [-0.5, 1] }, legN: { t: [123, A], p: [1, -0.2] }, legF: { t: [119, A], p: [1, -0.2] } },
    go: 1.4,
    back: 1.0,
    holdA: 0.5,
    holdB: 0.15,
    front: (j) => [{ k: "plate", c: add(j.shoulder, frame(j.torsoDir, [-3, -7])), r: PLATE_R }],
  },
  // Deadlift: bar over mid-foot, shoulders just ahead of it, arms straight; stand up and lock out with the hips.
  deadlift: {
    a: { hip: [98, 102], torso: 125, head: -30, armN: { t: [131, 125], p: [-1, 0] }, legN: { t: [125, A], p: [1, -0.3] }, legF: { t: [121, A], p: [1, -0.3] } },
    b: { hip: [117, 72], torso: 181, head: 0, armN: { t: [119, 125], p: [-1, 0] }, legN: { t: [125, A], p: [1, -0.1] }, legF: { t: [121, A], p: [1, -0.1] } },
    go: 1.1,
    back: 1.3,
    holdA: 0.6,
    holdB: 0.45,
    front: barbell,
  },
  // Romanian deadlift: soft knees, hips push back, bar slides down the legs to mid-shin, flat back.
  rdl: {
    a: { hip: [117, 72], torso: 180, armN: { a: [-2, -2] }, legN: { t: [122, A], p: [1, -0.1] }, legF: { t: [118, A], p: [1, -0.1] } },
    b: { hip: [96, 80], torso: 98, head: -18, armN: { a: [-12, -12] }, legN: { t: [122, A], p: [1, -0.1] }, legF: { t: [118, A], p: [1, -0.1] } },
    go: 1.6,
    back: 1.2,
    holdA: 0.3,
    holdB: 0.2,
    front: barbell,
  },
  // 45° leg press: sled travels on its rail, knees come toward the chest, feet stay flat on the platform.
  "leg-press": {
    a: { hip: [82, 116], torso: -120, head: 22, armN: { s: [10, 30], p: [0, 1] }, legN: { t: [136, 86], p: [-0.3, -1] }, footN: -135 },
    b: { hip: [82, 116], torso: -120, head: 22, armN: { s: [10, 30], p: [0, 1] }, legN: { t: [112, 110], p: [-0.3, -1] }, footN: -135 },
    go: 1.4,
    back: 1.0,
    holdA: 0.3,
    holdB: 0.1,
    behind: (j) => [
      backPad(j, -4, 50, 9),
      { k: "line", a: [66, 124], b: [100, 124], w: 7, tone: "pad" },
      { k: "line", a: [80, 127], b: [80, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [112, 124], b: [180, 56], w: 4, tone: "frame" },
      { k: "line", a: [112, 124], b: [112, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [180, 56], b: [180, GROUND], w: 4, tone: "frame" },
    ],
    front: (j) => {
      const f = j.legN[2];
      const along = dir(-135); // along the platform face
      const back = mul(dir(45), 4); // toward the rail
      const c = add(f, back);
      return [{ k: "line", a: add(c, mul(along, -12)), b: add(c, mul(along, 18)), w: 5, tone: "steel" }];
    },
  },
  // Lying leg curl: hips stay down on the pad, heel curls toward the glutes.
  "leg-curl": {
    a: { hip: [124, 99], torso: -90, head: 10, armN: { t: [66, 112], p: [0.2, -1] }, legN: { a: [90, 90] }, footN: 0 },
    b: { hip: [124, 99], torso: -90, head: 10, armN: { t: [66, 112], p: [0.2, -1] }, legN: { a: [90, 192] }, footN: 100 },
    go: 0.9,
    back: 1.4,
    holdB: 0.35,
    behind: () => [{ k: "line", a: [56, 108], b: [158, 108], w: 7, tone: "pad" }, ...legs(68, 148, 111)],
    front: (j) => {
      const d = j.legN[2];
      const k = j.legN[1];
      const sd: Vec = [(d[0] - k[0]) / 31, (d[1] - k[1]) / 31];
      const n: Vec = [sd[1], -sd[0]]; // back of the leg (up when prone)
      return [{ k: "dot", c: add(add(d, mul(sd, -3)), mul(n, 6.5)), r: 5, tone: "pad" }];
    },
  },
  // Seated leg curl: thigh pad holds the knees, legs curl from straight to well past 90°.
  "seated-leg-curl": {
    a: { hip: [104, 104], torso: 172, armN: { s: [12, 34], p: [-0.2, 1] }, legN: { a: [90, 82] }, footN: 170 },
    b: { hip: [104, 104], torso: 172, armN: { s: [12, 34], p: [-0.2, 1] }, legN: { a: [90, -14] }, footN: 80 },
    go: 0.9,
    back: 1.4,
    holdB: 0.35,
    behind: (j) => [backPad(j, -2, 44), { k: "line", a: [88, 112], b: [128, 112], w: 7, tone: "pad" }, { k: "line", a: [106, 115], b: [106, GROUND], w: 4, tone: "frame" }],
    front: (j) => {
      const d = j.legN[2];
      const k = j.legN[1];
      const sd: Vec = [(d[0] - k[0]) / 31, (d[1] - k[1]) / 31];
      const n: Vec = [-sd[1], sd[0]]; // back of the calf
      return [
        { k: "line", a: [118, 90], b: [136, 90], w: 6, tone: "pad" },
        { k: "dot", c: add(add(d, mul(sd, -3)), mul(n, 6.5)), r: 5, tone: "pad" },
      ];
    },
  },
  // Leg extension: knees at the pivot, kick to straight, squeeze, lower under control.
  "leg-extension": {
    a: { hip: [104, 104], torso: 172, armN: { s: [12, 34], p: [-0.2, 1] }, legN: { a: [90, -6] }, footN: 80 },
    b: { hip: [104, 104], torso: 172, armN: { s: [12, 34], p: [-0.2, 1] }, legN: { a: [90, 88] }, footN: 172 },
    go: 0.9,
    back: 1.4,
    holdB: 0.4,
    behind: (j) => [backPad(j, -2, 44), { k: "line", a: [88, 112], b: [138, 112], w: 7, tone: "pad" }, { k: "line", a: [106, 115], b: [106, GROUND], w: 4, tone: "frame" }],
    front: (j) => {
      const d = j.legN[2];
      const k = j.legN[1];
      const sd: Vec = [(d[0] - k[0]) / 31, (d[1] - k[1]) / 31];
      const n: Vec = [sd[1], -sd[0]]; // front of the shin
      return [{ k: "dot", c: add(add(d, mul(sd, -3)), mul(n, 6.5)), r: 5, tone: "pad" }];
    },
  },
  // Standing calf raise: balls of the feet on a step, heels drop below it, then rise all the way up.
  "calf-raise": {
    viewBox: "0 -14 240 164",
    a: { hip: [117, 69], torso: 180, armN: { a: [0, 0] }, legN: { t: [121, 132], p: [1, -0.05] }, legF: { t: [118, 132], p: [1, -0.05] }, footN: 112, footF: 112 },
    b: { hip: [121, 57], torso: 180, armN: { a: [0, 0] }, legN: { t: [125, 120], p: [1, -0.05] }, legF: { t: [122, 120], p: [1, -0.05] }, footN: 34, footF: 34 },
    go: 0.7,
    back: 1.2,
    holdA: 0.3,
    holdB: 0.6,
    behind: () => [{ k: "rect", x: 126, y: 128, w: 46, h: 12 }],
    front: (j) => dbs(j, true),
  },
  // Bulgarian split squat: rear foot laces-down on the bench, drop the back knee straight down.
  "split-squat": {
    a: { hip: [117, 77], torso: 174, armN: { a: [0, 0] }, legN: { t: [141, A], p: [1, -0.3] }, legF: { t: [76, 98], p: [0, 1] }, footF: -90 },
    b: { hip: [110, 104], torso: 166, armN: { a: [0, 0] }, legN: { t: [141, A], p: [1, -0.3] }, legF: { t: [76, 98], p: [0.1, 1] }, footF: -90 },
    go: 1.4,
    back: 1.0,
    holdA: 0.3,
    holdB: 0.15,
    behind: () => [{ k: "line", a: [36, 104], b: [84, 104], w: 7, tone: "pad" }, ...legs(44, 76, 107)],
    front: (j) => dbs(j, true),
  },
};

/* ───────── ab circuit ───────── */
const FLOOR_HIP: Vec = [132, 133];
const ABV = "36 50 196 100";

export const ABS: Record<AbPattern, Motion> = {
  // Crunch: lower back stays down, shoulder blades curl off the floor, chin off the chest.
  crunch: {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -92, head: 4, armN: { f: [13, -3], p: [1, 0.2], k: 0.45 }, legN: { t: [166, A], p: [0, -1] }, legF: { t: [162, A], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -120, head: 14, armN: { f: [13, -3], p: [1, 0.2], k: 0.45 }, legN: { t: [166, A], p: [0, -1] }, legF: { t: [162, A], p: [0, -1] } },
    go: 0.8,
    back: 1.2,
    holdB: 0.35,
  },
  // Bicycle: shoulders up, one knee pulls in while the other leg extends, then switch.
  bicycle: {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -116, head: 12, armN: { f: [13, -3], p: [1, 0.2], k: 0.45 }, legN: { t: [130, 104], p: [0.6, -1] }, legF: { t: [192, 122], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -116, head: 12, armN: { f: [13, -3], p: [1, 0.2], k: 0.45 }, legN: { t: [192, 122], p: [0, -1] }, legF: { t: [130, 104], p: [0.6, -1] } },
    go: 0.7,
    back: 0.7,
    holdA: 0.12,
    holdB: 0.12,
  },
  // Reverse crunch: knees start over the hips, curl the hips off the floor toward the chest.
  "reverse-crunch": {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -92, armN: { a: [91, 91] }, legN: { t: [162, 102], p: [-0.2, -1] }, footN: 80 },
    b: { hip: [128, 122], torso: -78, armN: { a: [91, 91] }, legN: { t: [132, 86], p: [-0.6, -1] }, footN: 60 },
    go: 0.9,
    back: 1.3,
    holdB: 0.3,
  },
  // Full sit-up: arms crossed on the chest, roll all the way up to sitting tall, lower slowly.
  situp: {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -92, armN: { f: [-9, 9], p: [0, -1], k: 0.7 }, legN: { t: [166, A], p: [0, -1] }, legF: { t: [162, A], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -188, head: 8, armN: { f: [-9, 9], p: [1, 0], k: 0.7 }, legN: { t: [166, A], p: [0, -1] }, legF: { t: [162, A], p: [0, -1] } },
    go: 1.1,
    back: 1.5,
    holdB: 0.25,
  },
  // Heel touches: knees bent, shoulders just off the floor, reach along the side toward the heel.
  "heel-touch": {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -104, head: 12, armN: { a: [118, 100] }, legN: { t: [160, A], p: [0, -1] }, legF: { t: [156, A], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -116, head: 16, armN: { a: [94, 92] }, legN: { t: [160, A], p: [0, -1] }, legF: { t: [156, A], p: [0, -1] } },
    go: 0.7,
    back: 0.7,
    holdB: 0.2,
  },
  // Flutter kicks: lower back pressed down, straight legs kick small and fast just off the floor.
  "flutter-kick": {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -96, head: 10, armN: { a: [91, 91] }, legN: { a: [103, 103] }, legF: { a: [113, 113] }, footN: 170, footF: 175 },
    b: { hip: FLOOR_HIP, torso: -96, head: 10, armN: { a: [91, 91] }, legN: { a: [113, 113] }, legF: { a: [103, 103] }, footN: 175, footF: 170 },
    go: 0.35,
    back: 0.35,
  },
  // Slow mountain climbers: hands under shoulders, body straight, drive one knee to the chest at a time.
  "mountain-climber": {
    viewBox: "20 60 210 90",
    a: { hip: [100, 106], torso: 108, head: -14, armN: { t: [137, A], p: [-1, 0] }, legN: { t: [41, 126], p: [0, 1] }, legF: { t: [45, 126], p: [0, 1] }, footN: 32, footF: 32 },
    b: { hip: [101, 105], torso: 109, head: -14, armN: { t: [137, A], p: [-1, 0] }, legN: { t: [106, 124], p: [1, 0.3] }, legF: { t: [45, 126], p: [0, 1] }, footN: 70, footF: 32 },
    go: 0.9,
    back: 0.9,
    holdB: 0.25,
  },
  // Russian twist (front view): lean back, feet up, rotate the shoulders and touch the floor each side.
  "russian-twist": {
    custom: "russian-twist",
    viewBox: "40 30 160 120",
    a: { hip: [120, 130], torso: 180, armN: { a: [0, 0] }, legN: { t: [0, 0] } },
    b: { hip: [120, 130], torso: 180, armN: { a: [1, 1] }, legN: { t: [0, 0] } },
    go: 0.8,
    back: 0.8,
    holdA: 0.2,
    holdB: 0.2,
  },
  // Lying leg raises: legs straight, lift to vertical, lower until the heels hover over the floor.
  "leg-raise": {
    viewBox: ABV,
    a: { hip: FLOOR_HIP, torso: -92, armN: { a: [91, 91] }, legN: { a: [96, 96] }, footN: 172 },
    b: { hip: FLOOR_HIP, torso: -92, armN: { a: [91, 91] }, legN: { a: [178, 178] }, footN: 262 },
    go: 1.2,
    back: 1.7,
    holdA: 0.15,
    holdB: 0.25,
  },
};
