/**
 * Tiny 2D rig for looping exercise demos.
 * Angles use one convention everywhere: dir(θ) = (sin θ, cos θ) in SVG space,
 * so 0° points down, 90° points right (the way the lifter faces), 180° points up, −90° points left.
 */

export type Vec = [number, number];

export const BONES = {
  torso: 40,
  neck: 6,
  head: 8.5,
  upperArm: 24,
  foreArm: 22,
  thigh: 33,
  shin: 31,
  foot: 10,
} as const;

export const GROUND = 140;
export const ANKLE_Y = 136;

/** A limb is driven by an IK target (absolute, or in the torso frame) or by absolute FK angles. */
export interface Limb {
  /** absolute target for hand/ankle */
  t?: Vec;
  /** target in torso frame from the shoulder (arms) or hip (legs): [along torso, perpendicular toward facing side] */
  f?: Vec;
  /** FK: absolute angles [upper, lower] */
  a?: Vec;
  /** target as a world-space offset from the root joint (shoulder for arms, hip for legs) */
  s?: Vec;
  /** preferred direction the middle joint (elbow/knee) bulges toward */
  p?: Vec;
  /** press mode: hand position relative to the shoulder with the forearm kept vertical under it
   *  (elbow straight below the hand); the upper arm takes whatever side-view length that gives */
  v?: Vec;
  /** side-view foreshortening of the upper segment (an elbow flared out to the side looks shorter), 0–1 */
  k?: number;
}

export interface Pose {
  hip: Vec;
  torso: number;
  head?: number;
  armN: Limb;
  armF?: Limb;
  legN: Limb;
  legF?: Limb;
  footN?: number;
  footF?: number;
}

export interface Joints {
  hip: Vec;
  shoulder: Vec;
  neck: Vec;
  head: Vec;
  torsoDir: Vec;
  armN: [Vec, Vec, Vec]; // shoulder, elbow, hand
  armF: [Vec, Vec, Vec];
  legN: [Vec, Vec, Vec, Vec]; // hip, knee, ankle, toe
  legF: [Vec, Vec, Vec, Vec];
}

const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (deg: number): Vec => [Math.sin(rad(deg)), Math.cos(rad(deg))];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k];
const len = (a: Vec) => Math.hypot(a[0], a[1]);
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];
const rot = (a: Vec, r: number): Vec => [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)];

/** Two-bone IK. Returns [root, mid, end]. Clamps to full reach so limbs straighten instead of breaking. */
function ik(root: Vec, target: Vec, l1: number, l2: number, prefer: Vec): [Vec, Vec, Vec] {
  const v = sub(target, root);
  const d0 = Math.max(len(v), 0.0001);
  const d = Math.min(Math.max(d0, Math.abs(l1 - l2) + 0.5), l1 + l2 - 0.001);
  const u = mul(v, 1 / d0);
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const A = Math.acos(Math.min(1, Math.max(-1, cosA)));
  const c1 = add(root, mul(rot(u, A), l1));
  const c2 = add(root, mul(rot(u, -A), l1));
  const mid = dot(sub(c1, root), prefer) >= dot(sub(c2, root), prefer) ? c1 : c2;
  const end = add(root, mul(u, d));
  return [root, mid, end];
}

function fk(root: Vec, a: Vec, l1: number, l2: number): [Vec, Vec, Vec] {
  const mid = add(root, mul(dir(a[0]), l1));
  return [root, mid, add(mid, mul(dir(a[1]), l2))];
}

/** torso frame → absolute offset: along = toward the head, perp = toward the facing side */
export function frame(torsoDir: Vec, f: Vec): Vec {
  // perpendicular rotated 90° clockwise in screen space so upright torso perp = +x (facing right)
  const perp: Vec = [-torsoDir[1], torsoDir[0]];
  return add(mul(torsoDir, f[0]), mul(perp, f[1]));
}

function solveLimb(root: Vec, limb: Limb, L1: number, l2: number, torsoDir: Vec, defPrefer: Vec): [Vec, Vec, Vec] {
  const l1 = L1 * (limb.k ?? 1);
  if (limb.a) return fk(root, limb.a, l1, l2);
  if (limb.v) {
    const handPt = add(root, limb.v);
    let elbow: Vec = [handPt[0], handPt[1] + l2];
    const d = len(sub(elbow, root));
    if (d > L1) elbow = add(root, mul(sub(elbow, root), L1 / d));
    return [root, elbow, handPt];
  }
  const target = limb.t ?? (limb.s ? add(root, limb.s) : add(root, frame(torsoDir, limb.f ?? [0, 0])));
  return ik(root, target, l1, l2, limb.p ?? defPrefer);
}

export function solve(p: Pose): Joints {
  const torsoDir = dir(p.torso);
  const shoulder = add(p.hip, mul(torsoDir, BONES.torso));
  const neck = add(shoulder, mul(torsoDir, BONES.neck));
  const headDir = dir(p.torso + (p.head ?? 0));
  const head = add(neck, mul(headDir, BONES.head));

  const armN = solveLimb(shoulder, p.armN, BONES.upperArm, BONES.foreArm, torsoDir, [-0.3, 1]);
  const armF = solveLimb(shoulder, p.armF ?? p.armN, BONES.upperArm, BONES.foreArm, torsoDir, [-0.3, 1]);
  const ln = solveLimb(p.hip, p.legN, BONES.thigh, BONES.shin, torsoDir, [1, -0.2]);
  const lf = solveLimb(p.hip, p.legF ?? p.legN, BONES.thigh, BONES.shin, torsoDir, [1, -0.2]);
  const toeN = add(ln[2], mul(dir(p.footN ?? 90), BONES.foot));
  const toeF = add(lf[2], mul(dir(p.footF ?? p.footN ?? 90), BONES.foot));

  return {
    hip: p.hip,
    shoulder,
    neck,
    head,
    torsoDir,
    armN,
    armF,
    legN: [...ln, toeN],
    legF: [...lf, toeF],
  };
}

/* ── interpolation ── */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpV = (a: Vec | undefined, b: Vec | undefined, t: number): Vec | undefined =>
  a && b ? [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] : (a ?? b);

function lerpLimb(a: Limb | undefined, b: Limb | undefined, t: number): Limb | undefined {
  if (!a || !b) return a ?? b;
  return {
    t: lerpV(a.t, b.t, t),
    f: lerpV(a.f, b.f, t),
    a: lerpV(a.a, b.a, t),
    s: lerpV(a.s, b.s, t),
    v: lerpV(a.v, b.v, t),
    p: lerpV(a.p, b.p, t),
    k: a.k != null || b.k != null ? lerp(a.k ?? 1, b.k ?? 1, t) : undefined,
  };
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    hip: lerpV(a.hip, b.hip, t)!,
    torso: lerp(a.torso, b.torso, t),
    head: lerp(a.head ?? 0, b.head ?? 0, t),
    armN: lerpLimb(a.armN, b.armN, t)!,
    armF: lerpLimb(a.armF, b.armF, t),
    legN: lerpLimb(a.legN, b.legN, t)!,
    legF: lerpLimb(a.legF, b.legF, t),
    footN: lerp(a.footN ?? 90, b.footN ?? 90, t),
    footF: lerp(a.footF ?? a.footN ?? 90, b.footF ?? b.footN ?? 90, t),
  };
}
