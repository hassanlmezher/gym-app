import { GROUND, solve, lerpPose, dir, type Vec, type Joints } from "./rig";
import type { Motion, Shape } from "./motions";

const f = (n: number) => n.toFixed(1);
const pl = (pts: Vec[]) => pts.map((p) => `${f(p[0])},${f(p[1])}`).join(" ");

const limb = (pts: Vec[], w: number, cls: string) =>
  `<polyline points="${pl(pts)}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" class="${cls}"/>`;

function shape(s: Shape): string {
  switch (s.k) {
    case "plate":
      return `<circle cx="${f(s.c[0])}" cy="${f(s.c[1])}" r="${s.r}" class="fx-plate"/><circle cx="${f(s.c[0])}" cy="${f(s.c[1])}" r="${(s.r * 0.62).toFixed(1)}" class="fx-plate-ring"/><circle cx="${f(s.c[0])}" cy="${f(s.c[1])}" r="${Math.max(1.6, s.r * 0.16).toFixed(1)}" class="fx-hub"/>`;
    case "dot":
      return `<circle cx="${f(s.c[0])}" cy="${f(s.c[1])}" r="${s.r}" class="${s.tone === "pad" ? "fx-pad" : "fx-hub"}"/>`;
    case "db": {
      const [x, y] = s.c;
      return s.vertical
        ? `<rect x="${f(x - 4.5)}" y="${f(y - 11)}" width="9" height="6" rx="1.5" class="fx-db"/><rect x="${f(x - 4.5)}" y="${f(y + 5)}" width="9" height="6" rx="1.5" class="fx-db"/><line x1="${f(x)}" y1="${f(y - 6)}" x2="${f(x)}" y2="${f(y + 6)}" class="fx-steel" stroke-width="2.4"/>`
        : `<rect x="${f(x - 11)}" y="${f(y - 4.5)}" width="6" height="9" rx="1.5" class="fx-db"/><rect x="${f(x + 5)}" y="${f(y - 4.5)}" width="6" height="9" rx="1.5" class="fx-db"/><line x1="${f(x - 6)}" y1="${f(y)}" x2="${f(x + 6)}" y2="${f(y)}" class="fx-steel" stroke-width="2.4"/>`;
    }
    case "line":
      return `<line x1="${f(s.a[0])}" y1="${f(s.a[1])}" x2="${f(s.b[0])}" y2="${f(s.b[1])}" stroke-width="${s.w ?? 3}" stroke-linecap="round" class="fx-${s.tone ?? "steel"}"/>`;
    case "rect":
      if (!s.w || !s.h) return "";
      return `<rect x="${f(s.x)}" y="${f(s.y)}" width="${s.w}" height="${s.h}" rx="2" class="fx-frame-fill"${
        s.rot ? ` transform="rotate(${s.rot} ${s.cx ?? s.x} ${s.cy ?? s.y})"` : ""
      }/>`;
  }
}

function sideFigure(j: Joints, m: Motion): string {
  const out: string[] = [];
  if (!m.noGround) out.push(`<line x1="8" y1="${GROUND}" x2="232" y2="${GROUND}" class="fx-ground" stroke-width="1.5"/>`);
  if (m.behind) out.push(...m.behind(j).map(shape));
  // far limbs
  out.push(limb(j.legF, 7.5, "fx-far"));
  out.push(limb(j.armF, 6.5, "fx-far"));
  // torso + head
  out.push(limb([j.hip, j.shoulder], 13, "fx-body"));
  out.push(limb([j.shoulder, j.neck], 6, "fx-body"));
  out.push(`<circle cx="${f(j.head[0])}" cy="${f(j.head[1])}" r="8.5" class="fx-head"/>`);
  // near leg (dark outline keeps it readable where it crosses the body)
  out.push(limb(j.legN, 11, "fx-outline"));
  out.push(limb(j.legN, 8, "fx-body"));
  if (m.front) out.push(...m.front(j).map(shape));
  // near arm last so the grip reads on top of the bar
  out.push(limb(j.armN, 10.5, "fx-outline"));
  out.push(limb(j.armN, 7, "fx-body"));
  out.push(`<circle cx="${f(j.armN[2][0])}" cy="${f(j.armN[2][1])}" r="3.6" class="fx-hand"/>`);
  return out.join("");
}

/** front view: used for lateral raises — symmetric arms from both shoulders */
function frontFigure(j: Joints, armAngle: number, foreAngle: number): string {
  const cx = 120;
  const hipY = 73;
  const shY = hipY - 40;
  const out: string[] = [`<line x1="8" y1="${GROUND}" x2="232" y2="${GROUND}" class="fx-ground" stroke-width="1.5"/>`];
  const legs: [Vec, Vec][] = [
    [[cx - 7, hipY], [cx - 10, 136]],
    [[cx + 7, hipY], [cx + 10, 136]],
  ];
  legs.forEach(([a, b]) => out.push(limb([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], 8.5, "fx-body")));
  out.push(`<rect x="${cx - 13}" y="${shY - 2}" width="26" height="${hipY - shY + 6}" rx="9" class="fx-torso"/>`);
  out.push(limb([[cx, shY], [cx, shY - 6]], 6, "fx-body"));
  out.push(`<circle cx="${cx}" cy="${shY - 15}" r="8.5" class="fx-head"/>`);
  for (const side of [-1, 1]) {
    const sh: Vec = [cx + side * 15, shY + 2];
    const d1 = dir(armAngle);
    const d2 = dir(foreAngle);
    const el: Vec = [sh[0] + side * -d1[0] * 24, sh[1] + d1[1] * 24];
    const hd: Vec = [el[0] + side * -d2[0] * 22, el[1] + d2[1] * 22];
    out.push(limb([sh, el, hd], 7, "fx-body"));
    out.push(
      `<rect x="${f(hd[0] - 4.5)}" y="${f(hd[1] - 9)}" width="9" height="6" rx="1.5" class="fx-db"/><rect x="${f(hd[0] - 4.5)}" y="${f(hd[1] + 3)}" width="9" height="6" rx="1.5" class="fx-db"/>`,
    );
  }
  void j;
  return out.join("");
}

/** front view: seated V, shoulders rotate side to side, hands touch the floor on each side */
function russianTwist(t: number): string {
  const s = t * 2 - 1; // −1 left … +1 right
  const e = Math.sign(s) * Math.pow(Math.abs(s), 0.8);
  const out: string[] = [`<line x1="8" y1="${GROUND}" x2="232" y2="${GROUND}" class="fx-ground" stroke-width="1.5"/>`];
  const hipY = 128;
  // torso leaning back, shoulders rotate (foreshortened line + shift toward the twist)
  const cx = 120 + e * 7;
  const shY = 88;
  const half = 15 * (1 - Math.abs(e) * 0.45);
  const lift = e * 4;
  const shL: Vec = [cx - half, shY + lift];
  const shR: Vec = [cx + half, shY - lift];
  out.push(`<polygon points="${pl([[114, hipY + 2], [126, hipY + 2], shR, shL])}" class="fx-torso" stroke="var(--chalk)" stroke-width="5" stroke-linejoin="round"/>`);
  out.push(limb([[cx, shY], [cx + e * 2, shY - 6]], 6, "fx-body"));
  out.push(`<circle cx="${f(cx + e * 4)}" cy="${shY - 15}" r="8.5" class="fx-head"/>`);
  // knees come up toward the viewer, in front of the torso; feet hover off the floor
  for (const [hx0, kx, fx] of [[113, 101, 96], [127, 139, 144]] as const) {
    const leg: Vec[] = [[hx0, hipY], [kx, 106], [fx, 122]];
    out.push(limb(leg, 12, "fx-outline"));
    out.push(limb(leg, 8.5, "fx-far"));
    out.push(`<line x1="${fx}" y1="122" x2="${fx + (fx < 120 ? -4 : 4)}" y2="129" stroke-width="7" stroke-linecap="round" class="fx-far"/>`);
  }
  // clasped hands sweep across, touching the floor beside the hip at each end
  const hx = 120 + e * 36;
  const hy = 134 - (1 - Math.abs(e)) * 28;
  const elbowOut = (a: Vec): Vec => [(a[0] + hx) / 2 + (a[0] < cx ? -4 : 4), (a[1] + hy) / 2 + 3];
  for (const sh of [shL, shR]) {
    out.push(limb([sh, elbowOut(sh), [hx, hy]], 10.5, "fx-outline"));
    out.push(limb([sh, elbowOut(sh), [hx, hy]], 7, "fx-body"));
  }
  out.push(`<circle cx="${f(hx)}" cy="${f(hy)}" r="4.2" class="fx-hand"/>`);
  return out.join("");
}

export function renderFrame(m: Motion, t: number): string {
  if (m.custom === "russian-twist") return russianTwist(t);
  const pose = lerpPose(m.a, m.b, t);
  const j = solve(pose);
  if (m.custom === "lateral-raise") {
    const a = pose.armN.a ?? [0, 0];
    return frontFigure(j, a[0], a[1]);
  }
  return sideFigure(j, m);
}
