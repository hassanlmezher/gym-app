import type { Pattern, AbPattern } from "@/lib/program-data";
import { ANKLE_Y, GROUND, type Joints, type Pose, type Vec, frame } from "./rig";

export type Shape =
  | { k: "plate"; c: Vec; r: number }
  | { k: "db"; c: Vec; vertical?: boolean }
  | { k: "line"; a: Vec; b: Vec; w?: number; tone?: "steel" | "cable" | "frame" }
  | { k: "rect"; x: number; y: number; w: number; h: number; rot?: number; cx?: number; cy?: number };

export interface Motion {
  /** start pose (usually the "loaded"/rest position) */
  a: Pose;
  /** end pose */
  b: Pose;
  /** seconds a→b and b→a */
  go: number;
  back: number;
  holdA?: number;
  holdB?: number;
  /** equipment drawn behind the figure */
  behind?: (j: Joints) => Shape[];
  /** equipment drawn in front of the figure */
  front?: (j: Joints) => Shape[];
  /** draw a front-facing figure instead (used for lateral raises) */
  frontView?: boolean;
}

const A = ANKLE_Y;
const hand = (j: Joints) => j.armN[2];
const handF = (j: Joints) => j.armF[2];
const barbell = (j: Joints, r = 17): Shape[] => [{ k: "plate", c: hand(j), r }];
const dbs = (j: Joints, vertical = false): Shape[] => [{ k: "db", c: hand(j), vertical }];
const flatBench = (x: number, y: number, w: number): Shape[] => [
  { k: "rect", x, y, w, h: 6 },
  { k: "line", a: [x + 8, y + 6], b: [x + 8, GROUND], w: 4, tone: "frame" },
  { k: "line", a: [x + w - 8, y + 6], b: [x + w - 8, GROUND], w: 4, tone: "frame" },
];
const cable = (from: Vec) => (j: Joints): Shape[] => [
  { k: "line", a: from, b: hand(j), w: 1.6, tone: "cable" },
  { k: "plate", c: from, r: 4 },
];

/* standing defaults */
const STAND_HIP: Vec = [118, 73];
const legsStand = { legN: { t: [121, A] as Vec }, legF: { t: [116, A] as Vec } };

export const LIFTS: Record<Pattern, Motion> = {
  squat: {
    a: { hip: [116, 72], torso: 174, armN: { f: [-3, -9], p: [-1, 0.6] }, ...{ legN: { t: [124, A] as Vec }, legF: { t: [119, A] as Vec } } },
    b: { hip: [96, 104], torso: 140, armN: { f: [-3, -9], p: [-1, 0.6] }, ...{ legN: { t: [124, A] as Vec }, legF: { t: [119, A] as Vec } } },
    go: 1.3,
    back: 1.0,
    holdA: 0.5,
    front: (j) => [{ k: "plate", c: [j.shoulder[0] + frame(j.torsoDir, [-2, -6])[0], j.shoulder[1] + frame(j.torsoDir, [-2, -6])[1]], r: 17 }],
  },
  deadlift: {
    a: { hip: [100, 92], torso: 124, head: -25, armN: { a: [2, 2] }, legN: { t: [126, A], p: [1, -0.3] }, legF: { t: [121, A], p: [1, -0.3] } },
    b: { hip: [117, 72], torso: 180, head: 0, armN: { a: [2, 2] }, legN: { t: [126, A] }, legF: { t: [121, A] } },
    go: 1.0,
    back: 1.2,
    holdA: 0.6,
    holdB: 0.4,
    front: (j) => barbell(j, 18),
  },
  rdl: {
    a: { hip: [116, 73], torso: 178, armN: { a: [0, 0] }, ...legsStand },
    b: { hip: [100, 78], torso: 100, head: -20, armN: { a: [0, 0] }, ...legsStand },
    go: 1.5,
    back: 1.1,
    holdA: 0.3,
    front: (j) => barbell(j, 15),
  },
  bench: {
    a: { hip: [146, 96], torso: -92, head: -8, armN: { f: [3, 44], p: [0, 1] }, legN: { t: [172, A], p: [0.3, -1] }, legF: { t: [168, A], p: [0.3, -1] } },
    b: { hip: [146, 96], torso: -92, head: -8, armN: { f: [12, 12], p: [0.2, 1] }, legN: { t: [172, A], p: [0.3, -1] }, legF: { t: [168, A], p: [0.3, -1] } },
    go: 1.4,
    back: 0.9,
    holdA: 0.4,
    holdB: 0.25,
    behind: () => flatBench(70, 101, 96),
    front: (j) => barbell(j, 17),
  },
  "incline-bench": {
    a: { hip: [136, 104], torso: -128, head: -6, armN: { t: [104, 28], p: [0, 1] }, legN: { t: [170, A], p: [0.4, -1] }, legF: { t: [166, A], p: [0.4, -1] } },
    b: { hip: [136, 104], torso: -128, head: -6, armN: { f: [8, 12], p: [0, 1] }, legN: { t: [170, A], p: [0.4, -1] }, legF: { t: [166, A], p: [0.4, -1] } },
    go: 1.4,
    back: 0.9,
    holdA: 0.4,
    behind: () => [
      { k: "rect", x: 90, y: 60, w: 6, h: 58, rot: -38, cx: 112, cy: 104 },
      { k: "rect", x: 112, y: 106, w: 34, h: 6 },
      { k: "line", a: [122, 112], b: [122, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [100, 104], b: [100, GROUND], w: 4, tone: "frame" },
    ],
    front: (j) => barbell(j, 16),
  },
  "db-press": {
    a: { hip: [146, 96], torso: -92, head: -8, armN: { f: [2, 44], p: [0, 1] }, legN: { t: [172, A], p: [0.3, -1] }, legF: { t: [168, A], p: [0.3, -1] } },
    b: { hip: [146, 96], torso: -92, head: -8, armN: { f: [2, 10], p: [0.1, 1] }, legN: { t: [172, A], p: [0.3, -1] }, legF: { t: [168, A], p: [0.3, -1] } },
    go: 1.3,
    back: 0.9,
    holdA: 0.3,
    behind: () => flatBench(70, 101, 96),
    front: (j) => dbs(j),
  },
  "incline-db-press": {
    a: { hip: [136, 104], torso: -128, head: -6, armN: { f: [-2, 44], p: [0, 1] }, legN: { t: [170, A], p: [0.4, -1] }, legF: { t: [166, A], p: [0.4, -1] } },
    b: { hip: [136, 104], torso: -128, head: -6, armN: { f: [-2, 10], p: [0, 1] }, legN: { t: [170, A], p: [0.4, -1] }, legF: { t: [166, A], p: [0.4, -1] } },
    go: 1.3,
    back: 0.9,
    holdA: 0.3,
    behind: () => [
      { k: "rect", x: 90, y: 60, w: 6, h: 58, rot: -38, cx: 112, cy: 104 },
      { k: "rect", x: 112, y: 106, w: 34, h: 6 },
      { k: "line", a: [122, 112], b: [122, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [100, 104], b: [100, GROUND], w: 4, tone: "frame" },
    ],
    front: (j) => dbs(j),
  },
  ohp: {
    a: { hip: [110, 100], torso: 180, armN: { f: [2, 8], p: [-0.4, 1] }, legN: { t: [146, A], p: [0.4, -1] }, legF: { t: [142, A], p: [0.4, -1] } },
    b: { hip: [110, 100], torso: 180, armN: { f: [46, 3], p: [-0.4, 1] }, legN: { t: [146, A], p: [0.4, -1] }, legF: { t: [142, A], p: [0.4, -1] } },
    go: 1.0,
    back: 1.3,
    holdA: 0.3,
    behind: () => [
      { k: "rect", x: 92, y: 102, w: 30, h: 6 },
      { k: "rect", x: 92, y: 50, w: 6, h: 54 },
      { k: "line", a: [107, 108], b: [107, GROUND], w: 4, tone: "frame" },
    ],
    front: (j) => dbs(j),
  },
  pushdown: {
    a: { hip: [116, 73], torso: 172, armN: { f: [-16, 14], p: [-1, 0] }, ...legsStand },
    b: { hip: [116, 73], torso: 172, armN: { f: [-44, 10], p: [-1, 0] }, ...legsStand },
    go: 0.8,
    back: 1.2,
    holdB: 0.3,
    behind: cable([150, 6]),
    front: (j) => [{ k: "line", a: [hand(j)[0] - 5, hand(j)[1]], b: [hand(j)[0] + 5, hand(j)[1]], w: 3, tone: "steel" }],
  },
  "overhead-ext": {
    a: { hip: [116, 73], torso: 178, armN: { f: [18, -16], p: [0.2, -1] }, ...legsStand },
    b: { hip: [116, 73], torso: 178, armN: { f: [44, 2], p: [0.2, -1] }, ...legsStand },
    go: 0.9,
    back: 1.3,
    holdA: 0.2,
    front: (j) => dbs(j, true),
  },
  "lateral-raise": {
    frontView: true,
    a: { hip: [120, 73], torso: 180, armN: { a: [-8, -8] }, legN: { t: [126, A] } },
    b: { hip: [120, 73], torso: 180, armN: { a: [-88, -92] }, legN: { t: [126, A] } },
    go: 0.9,
    back: 1.3,
    holdB: 0.25,
    holdA: 0.2,
  },
  pullup: {
    a: { hip: [114, 100], torso: 182, head: 0, armN: { t: [120, 12], p: [1, 0] }, legN: { a: [-6, -50] }, legF: { a: [-2, -42] } },
    b: { hip: [116, 70], torso: 172, head: -10, armN: { t: [122, 12], p: [1, 0] }, legN: { a: [-6, -50] }, legF: { a: [-2, -42] } },
    go: 1.0,
    back: 1.4,
    holdA: 0.4,
    holdB: 0.2,
    behind: () => [{ k: "line", a: [70, 12], b: [178, 12], w: 4, tone: "steel" }],
    front: (j) => [{ k: "rect", x: 104, y: hand(j)[1] - 8 - 0, w: 0, h: 0 }],
  },
  "barbell-row": {
    a: { hip: [100, 80], torso: 116, head: -25, armN: { a: [2, 2] }, legN: { t: [124, A], p: [1, -0.2] }, legF: { t: [119, A], p: [1, -0.2] } },
    b: { hip: [100, 80], torso: 116, head: -25, armN: { f: [-24, 10], p: [-1, -0.6] }, legN: { t: [124, A], p: [1, -0.2] }, legF: { t: [119, A], p: [1, -0.2] } },
    go: 0.8,
    back: 1.2,
    holdB: 0.3,
    front: (j) => barbell(j, 15),
  },
  "machine-row": {
    a: { hip: [100, 104], torso: 172, armN: { f: [-4, 44], p: [-1, 0] }, legN: { t: [140, A], p: [0.4, -1] }, legF: { t: [136, A], p: [0.4, -1] } },
    b: { hip: [100, 104], torso: 184, armN: { f: [-8, 8], p: [-1, 0] }, legN: { t: [140, A], p: [0.4, -1] }, legF: { t: [136, A], p: [0.4, -1] } },
    go: 0.8,
    back: 1.2,
    holdB: 0.35,
    behind: () => [
      { k: "rect", x: 84, y: 106, w: 30, h: 6 },
      { k: "line", a: [99, 112], b: [99, GROUND], w: 4, tone: "frame" },
      { k: "rect", x: 132, y: 54, w: 6, h: 34 },
      { k: "line", a: [160, 20], b: [160, GROUND], w: 5, tone: "frame" },
    ],
    front: (j) => [{ k: "line", a: [hand(j)[0], hand(j)[1] - 6], b: [hand(j)[0], hand(j)[1] + 6], w: 3, tone: "steel" }],
  },
  "cable-row": {
    a: { hip: [96, 112], torso: 168, armN: { f: [-2, 44], p: [-1, 0] }, armF: { f: [-14, 8], p: [-1, 0] }, legN: { t: [150, A], p: [0.4, -1] }, legF: { t: [146, A], p: [0.4, -1] } },
    b: { hip: [96, 112], torso: 182, armN: { f: [-10, 6], p: [-1, 0] }, armF: { f: [-14, 8], p: [-1, 0] }, legN: { t: [150, A], p: [0.4, -1] }, legF: { t: [146, A], p: [0.4, -1] } },
    go: 0.8,
    back: 1.2,
    holdB: 0.35,
    behind: (j) => [
      { k: "rect", x: 76, y: 114, w: 40, h: 6 },
      { k: "line", a: [96, 120], b: [96, GROUND], w: 4, tone: "frame" },
      { k: "line", a: [206, 10], b: [206, GROUND], w: 6, tone: "frame" },
      ...cable([204, 86])(j),
    ],
  },
  "face-pull": {
    a: { hip: [114, 73], torso: 186, armN: { f: [36, 40], p: [0, 1] }, legN: { t: [126, A] }, legF: { t: [108, A] } },
    b: { hip: [114, 73], torso: 184, armN: { f: [44, 6], p: [-1, -0.2] }, legN: { t: [126, A] }, legF: { t: [108, A] } },
    go: 0.8,
    back: 1.2,
    holdB: 0.4,
    behind: (j) => [{ k: "line", a: [214, 4], b: [214, GROUND], w: 6, tone: "frame" }, ...cable([212, 26])(j)],
  },
  curl: {
    a: { hip: [116, 73], torso: 180, armN: { a: [-4, -2] }, ...legsStand },
    b: { hip: [116, 73], torso: 180, armN: { a: [-6, 150] }, ...legsStand },
    go: 0.9,
    back: 1.4,
    holdB: 0.25,
    front: (j) => dbs(j),
  },
  "hammer-curl": {
    a: { hip: [116, 73], torso: 180, armN: { a: [-4, -2] }, ...legsStand },
    b: { hip: [116, 73], torso: 180, armN: { a: [-6, 150] }, ...legsStand },
    go: 0.9,
    back: 1.4,
    holdB: 0.25,
    front: (j) => dbs(j, true),
  },
  "leg-press": {
    a: { hip: [82, 116], torso: -118, head: 20, armN: { t: [92, 118], p: [0, 1] }, legN: { t: [146, 70], p: [-0.3, -1] }, footN: 160 },
    b: { hip: [82, 116], torso: -118, head: 20, armN: { t: [92, 118], p: [0, 1] }, legN: { t: [116, 92], p: [-0.3, -1] }, footN: 160 },
    go: 1.3,
    back: 1.0,
    holdA: 0.3,
    behind: () => [
      { k: "rect", x: 44, y: 84, w: 6, h: 44, rot: -62, cx: 66, cy: 118 },
      { k: "rect", x: 64, y: 118, w: 34, h: 6 },
      { k: "line", a: [100, GROUND], b: [200, 40], w: 3, tone: "frame" },
    ],
    front: (j) => {
      const f = j.legN[2];
      return [{ k: "rect", x: f[0] - 3, y: f[1] - 16, w: 6, h: 30, rot: 40, cx: f[0], cy: f[1] }];
    },
  },
  "leg-curl": {
    a: { hip: [116, 100], torso: -92, head: -6, armN: { t: [74, 110], p: [0, 1] }, legN: { a: [90, 92] }, footN: 0 },
    b: { hip: [116, 100], torso: -92, head: -6, armN: { t: [74, 110], p: [0, 1] }, legN: { a: [90, 178] }, footN: 90 },
    go: 0.8,
    back: 1.3,
    holdB: 0.3,
    behind: () => flatBench(58, 106, 96),
    front: (j) => [{ k: "plate", c: j.legN[2], r: 4.5 }],
  },
  "seated-leg-curl": {
    a: { hip: [104, 104], torso: 176, armN: { t: [112, 104], p: [-0.2, 1] }, legN: { a: [90, 84] }, footN: 170 },
    b: { hip: [104, 104], torso: 176, armN: { t: [112, 104], p: [-0.2, 1] }, legN: { a: [90, -8] }, footN: 90 },
    go: 0.8,
    back: 1.3,
    holdB: 0.3,
    behind: () => [
      { k: "rect", x: 86, y: 108, w: 40, h: 6 },
      { k: "rect", x: 84, y: 56, w: 6, h: 54 },
      { k: "line", a: [106, 114], b: [106, GROUND], w: 4, tone: "frame" },
    ],
    front: (j) => [{ k: "plate", c: [j.legN[2][0] + 2, j.legN[2][1] - 4], r: 4.5 }],
  },
  "leg-extension": {
    a: { hip: [104, 104], torso: 176, armN: { t: [108, 112], p: [-0.2, 1] }, legN: { a: [90, -4] }, footN: 90 },
    b: { hip: [104, 104], torso: 176, armN: { t: [108, 112], p: [-0.2, 1] }, legN: { a: [90, 92] }, footN: 175 },
    go: 0.9,
    back: 1.3,
    holdB: 0.35,
    behind: () => [
      { k: "rect", x: 86, y: 108, w: 40, h: 6 },
      { k: "rect", x: 84, y: 56, w: 6, h: 54 },
      { k: "line", a: [106, 114], b: [106, GROUND], w: 4, tone: "frame" },
    ],
    front: (j) => [{ k: "plate", c: [j.legN[2][0] + 1, j.legN[2][1] + 3], r: 4.5 }],
  },
  "calf-raise": {
    a: { hip: [116, 73], torso: 180, armN: { a: [-2, -2] }, legN: { t: [119, A], p: [1, -0.1] }, legF: { t: [116, A], p: [1, -0.1] }, footN: 90 },
    b: { hip: [116, 63], torso: 180, armN: { a: [-2, -2] }, legN: { t: [119, A - 8], p: [1, -0.1] }, legF: { t: [116, A - 8], p: [1, -0.1] }, footN: 52 },
    go: 0.7,
    back: 1.1,
    holdB: 0.5,
    behind: () => [{ k: "rect", x: 112, y: 140, w: 36, h: 0 }],
    front: (j) => dbs(j, true),
  },
  "split-squat": {
    a: { hip: [112, 70], torso: 176, armN: { a: [0, 0] }, legN: { t: [142, A], p: [1, -0.3] }, legF: { t: [74, 102], p: [0, 1] }, footF: 0 },
    b: { hip: [104, 96], torso: 168, armN: { a: [0, 0] }, legN: { t: [142, A], p: [1, -0.3] }, legF: { t: [74, 102], p: [0, 1] }, footF: 0 },
    go: 1.3,
    back: 1.0,
    holdA: 0.3,
    behind: () => flatBench(46, 104, 40),
    front: (j) => dbs(j, true),
  },
};

/* ───────── ab circuit ───────── */
const FLOOR_HIP: Vec = [132, 130];

export const ABS: Record<AbPattern, Motion> = {
  crunch: {
    a: { hip: FLOOR_HIP, torso: -94, head: 0, armN: { f: [12, 2], p: [0.4, -1] }, legN: { t: [164, A], p: [0, -1] }, legF: { t: [160, A], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -122, head: 14, armN: { f: [12, 2], p: [0.4, -1] }, legN: { t: [164, A], p: [0, -1] }, legF: { t: [160, A], p: [0, -1] } },
    go: 0.8,
    back: 1.1,
    holdB: 0.3,
  },
  bicycle: {
    a: { hip: FLOOR_HIP, torso: -116, head: 12, armN: { f: [12, 2], p: [0.4, -1] }, legN: { t: [128, 106], p: [1, -1] }, legF: { t: [184, 116], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -116, head: 12, armN: { f: [12, 2], p: [0.4, -1] }, legN: { t: [184, 116], p: [0, -1] }, legF: { t: [128, 106], p: [1, -1] } },
    go: 0.7,
    back: 0.7,
    holdA: 0.1,
    holdB: 0.1,
  },
  "reverse-crunch": {
    a: { hip: FLOOR_HIP, torso: -92, armN: { t: [104, 136], p: [0, -1] }, legN: { t: [160, 102], p: [0, -1] }, footN: 70 },
    b: { hip: [128, 122], torso: -80, armN: { t: [104, 136], p: [0, -1] }, legN: { t: [126, 86], p: [0.4, -1] }, footN: 70 },
    go: 0.9,
    back: 1.2,
    holdB: 0.25,
  },
  situp: {
    a: { hip: FLOOR_HIP, torso: -92, armN: { f: [10, 6], p: [0, -1] }, legN: { t: [164, A], p: [0, -1] }, legF: { t: [160, A], p: [0, -1] } },
    b: { hip: FLOOR_HIP, torso: -184, head: 10, armN: { f: [10, 6], p: [0, -1] }, legN: { t: [164, A], p: [0, -1] }, legF: { t: [160, A], p: [0, -1] } },
    go: 1.1,
    back: 1.3,
    holdB: 0.2,
  },
  "side-plank-dip": {
    a: { hip: [126, 112], torso: -70, head: -8, armN: { a: [2, -90] }, legN: { a: [97, 97] }, footN: 180 },
    b: { hip: [126, 126], torso: -80, head: -4, armN: { a: [2, -90] }, legN: { a: [91, 91] }, footN: 180 },
    go: 0.8,
    back: 0.9,
    holdA: 0.4,
  },
  "flutter-kick": {
    a: { hip: FLOOR_HIP, torso: -92, armN: { t: [116, 137] }, legN: { a: [104, 104] }, legF: { a: [116, 116] }, footN: 170, footF: 170 },
    b: { hip: FLOOR_HIP, torso: -92, armN: { t: [116, 137] }, legN: { a: [116, 116] }, legF: { a: [104, 104] }, footN: 170, footF: 170 },
    go: 0.4,
    back: 0.4,
  },
  "mountain-climber": {
    a: { hip: [112, 104], torso: 106, head: -20, armN: { t: [152, A], p: [-1, 0] }, legN: { t: [56, A], p: [0, 1] }, legF: { t: [62, A], p: [0, 1] }, footN: 150, footF: 150 },
    b: { hip: [116, 100], torso: 110, head: -20, armN: { t: [152, A], p: [-1, 0] }, legN: { t: [130, 122], p: [0, 1] }, legF: { t: [62, A], p: [0, 1] }, footN: 120, footF: 150 },
    go: 0.8,
    back: 0.8,
    holdB: 0.15,
  },
  "russian-twist": {
    a: { hip: [116, 130], torso: -150, head: 14, armN: { t: [134, 128], p: [0, 1] }, legN: { t: [156, 114], p: [0, -1] }, legF: { t: [152, 116], p: [0, -1] }, footN: 110 },
    b: { hip: [116, 130], torso: -146, head: 14, armN: { t: [146, 92], p: [0, 1] }, legN: { t: [156, 114], p: [0, -1] }, legF: { t: [152, 116], p: [0, -1] }, footN: 110 },
    go: 0.6,
    back: 0.6,
    holdA: 0.15,
    holdB: 0.15,
  },
  "leg-raise": {
    a: { hip: FLOOR_HIP, torso: -92, armN: { t: [116, 137] }, legN: { a: [96, 96] }, footN: 175 },
    b: { hip: FLOOR_HIP, torso: -92, armN: { t: [116, 137] }, legN: { a: [176, 176] }, footN: 260 },
    go: 1.1,
    back: 1.5,
    holdB: 0.2,
    holdA: 0.1,
  },
};

void handF;
void STAND_HIP;
