/* The later actions: doors and windows, picking up and putting down, housework, the two of them together, care at the bedside.
   Same rules as in motion.ts: one call per frame fills in what hands, back and face should do; nothing is allocated.
   Space 0 chest, 1 head, 2 root. Points for the right hand are given mirrored (x to the outside is positive). */
import type { Vector3 } from "three";
import type { PersonAction, PersonKind } from "./types";

const { sin, cos, abs, min, max, PI, hypot } = Math;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const hold = (u: number, a: number, b: number, c: number, d: number) => sm(a, b, u) * (1 - sm(c, d, u));
const CHEST = 0, HEAD = 1, ROOT = 2;

export interface HandAsk {
  add: Float64Array; look: number; eyes: number; smile: number; mouth: number; brow: number; ex: number; ey: number;
  /** how much a hand follows the action, 0 = hangs as the pose has it */ w: number[];
  /** the whole body, feet included, steps this far (root space) */ mx: number; mz: number;
  p?: Vector3[]; curl?: number[]; /** ankle point and pitch of one foot, 0 left, 1 right */ foot?(i: number, x: number, y: number, z: number, pitch: number): void;
  hand(side: number, space: number, x: number, y: number, z: number, fx: number, fy: number, fz: number, nx: number, ny: number, nz: number, ex: number, ey: number, ez: number, curl: number, thumb?: number, tx?: number, ty?: number, tz?: number): void;
}
/** what an action may know about the body that does it */
export interface Doer {
  kind: PersonKind; ph: number;
  /** the other one, seen from here: floor point in root space, distance, seconds they have both been at it (-1: they do something else) */
  mate: { on: boolean; x: number; z: number; d: number; u: number; sits: boolean };
  /** +1 when the head of whoever lies at `at` is on the left, -1 on the right */ headSide(): number;
  /** the working hand carries this two-handed */ bothHands: boolean;
}

/** bends from the hips towards a point lower or further away than the hands hang */
export function bend(A: HandAsk, y: number, z: number, seated: boolean, k = 1) {
  const ad = A.add, q = clamp((0.84 - y) * 0.95 + max(0, z - 0.33) * 1.1, 0, 0.72) * k; if (seated) { ad[6]! += q * 0.3; ad[9]! += q * 0.2; return; }
  const knee = clamp((0.64 - y) * 1.15, 0, 0.17) * k; // low things: the knees give way too, instead of a round back
  const far = clamp(z - 0.5, 0, 0.25) * k; ad[2]! += far * 0.6; ad[6]! += far * 0.6; ad[12]! -= far * 0.95; // a long reach: the weight goes forward
  ad[3]! += q * 0.72; ad[6]! += q * 0.34; ad[9]! += q * 0.16; ad[2]! -= q * 0.15 + knee * 0.35; ad[1]! -= q * 0.05 + knee; ad[12]! -= q * 0.62;
}
/** a flat palm on a face in front, fingers up */
const palmOn = (A: HandAsk, s: number, x: number, y: number, z: number, curl = 0.06) => A.hand(s, ROOT, s * x, y, z, -0.14, 0.96, 0.12, 0, 0, 1, 0.75, -0.75, -0.25, curl, 0.05, 0.02, -0.062, 0);

export const LATER = new Set<PersonAction>(["pushDoor", "slideDoor", "openWindow", "pickUp", "putDown", "wipe", "waterPlant", "mirror", "writeNote", "callCat", "hug", "holdHands", "highFive", "giveCup", "cradleBelly", "holdBaby", "tuckIn", "checkTemp", "stethoscope", "bandage", "takePulse"]);
/** seconds of the grasp in pickUp and of letting go in putDown */
export const GRASP = 0.5, RELEASE = 0.55;

/** R = `at` in root space, only valid when `at` is true */
export function laterAct(M: Doer, a: PersonAction, u: number, t: number, I: number, A: HandAsk, R: Vector3, at: boolean, seated: boolean, seat: number): void {
  const ad = A.add, q = u * I, sd = seated ? seat + 0.085 - 0.585 : 0; // heights without `at` count from the hips
  switch (a) {
    case "cradleBelly": {
      // late pregnancy: both hands cradle under the bump, one strokes
      // it slowly, weight back a little; seated, hands rest on the belly
      const r = sm(0, 0.5, u), stroke = sin(t * 0.9) * 0.02;
      ad[6] = -0.06 * r; ad[9] = -0.04 * r; ad[12] = 0.16 * r; A.look = 0.25; A.ey = -0.35; A.smile = 1;
      for (const s of [1, -1]) {
        A.w[s > 0 ? 0 : 1] = min(1, r * 3);
        A.hand(s, ROOT, 0.085, 0.56 + sd + (s > 0 ? stroke : -stroke * 0.6), 0.26,
          -0.55, -0.25, 0.8, -0.75, 0.45, -0.3, 0.75, -0.55, -0.35, 0.28, 0.1);
      }
      break;
    }
    case "holdBaby": {
      // holding the newborn properly: one forearm under the head, the
      // other under the bottom, baby close to the chest, gentle sway,
      // eyes down on the baby's face
      const r = sm(0, 0.5, u), sway = sin(t * 1.6) * 0.012;
      ad[6] = -0.1 * r; ad[9] = -0.05 * r; ad[12] = 0.22 * r; A.look = 0.55; A.ey = -0.55; A.smile = 1;
      for (const s of [1, -1]) {
        A.w[s > 0 ? 0 : 1] = min(1, r * 3);
        A.hand(s, ROOT, s * 0.15, 0.66 + sd + (s < 0 ? 0.08 : -0.02) + sway * (s > 0 ? 1 : -1), 0.33,
          -0.7, -0.35, 0.55, -0.65, 0.5, -0.4, 0.7, -0.6, -0.3, 0.32, 0.12);
      }
      break;
    }
    case "pushDoor": {
      // look at it, palm flat on the leaf, the weight goes in, arm follows the door, down again
      const x = at ? clamp(R.x, -0.26, 0.12) : -0.07, y = at ? clamp(R.y, 0.62, 1.02) : 0.86, z = at ? R.z : 0.36, r = sm(0, 0.4, q), p = sm(0.44, 1.0, q), e = 1 - sm(1.15, 1.6, q);
      ad[2] = (-0.02 * hold(q, 0.1, 0.36, 0.42, 0.6) + 0.055 * p) * e; ad[3] = 0.12 * p * e; ad[7] = (0.1 * r + 0.16 * p) * e; ad[12] = 0.06 * r * e; A.look = 0.5; A.smile = 0.8; A.w[1] = min(1, r * 4) * e;
      palmOn(A, -1, x, y, z - 0.02 - 0.1 * (1 - r) + 0.12 * p); break;
    }
    case "slideDoor": {
      // fingers behind the handle, the arm and the weight go sideways; the leaf runs away from its handle, across the opening
      const x = at ? R.x : -0.1, y = at ? clamp(R.y, 0.6, 1.0) : 0.8, z = at ? R.z : 0.34, r = sm(0, 0.4, q), p = sm(0.46, 1.1, q), e = 1 - sm(1.2, 1.65, q), to = x > 0.04 ? -1 : x < -0.14 ? 1 : -1, d = to * 0.2 * p;
      ad[0] = to * 0.045 * p * e; ad[5] = -to * 0.05 * p * e; ad[7] = (0.12 * r + to * 0.16 * p) * e; ad[8] = -to * 0.07 * p * e; ad[12] = 0.06 * r; A.look = 0.5; A.smile = 0.7; A.w[1] = min(1, r * 4) * e;
      A.hand(-1, ROOT, -(x + d), y, z - 0.01 - 0.08 * (1 - r), -0.1, 0.22, 1, to > 0 ? -1 : 1, 0, 0.05, 0.7, -0.75, -0.3, 0.35 + 0.55 * sm(0.3, 0.45, q), 0.4, 0.02, -0.07, 0); break;
    }
    case "openWindow": {
      // both hands on the wings, push them apart and out, then a deep breath of fresh air
      const x = at ? R.x : 0, y = at ? clamp(R.y, 0.6, 1.08) : 0.92, z = at ? R.z : 0.34, r = sm(0, 0.46, q), p = sm(0.52, 1.15, q), e = 1 - sm(1.35, 1.9, q), air = hold(q, 1.7, 2.6, 3.2, 4.2);
      ad[2] = 0.05 * p * e; ad[3] = 0.13 * p * e; ad[9] = -0.13 * air; ad[6] = -0.05 * air; ad[12] = -0.1 * air; ad[1] = 0.012 * air; A.eyes = 1 - air; A.look = 0.6; A.smile = 1; A.mouth = 0.1 * hold(q, 3.0, 3.3, 3.7, 4.1);
      for (const s of [1, -1]) { A.w[s > 0 ? 0 : 1] = min(1, r * 4) * e; palmOn(A, s, x + s * (0.065 + 0.1 * p), y, z - 0.02 - 0.08 * (1 - r) + 0.1 * p, 0.15); } break;
    }
    case "pickUp": case "putDown": {
      const down = a === "putDown", c = down ? RELEASE : GRASP, two = M.bothHands, x = at ? R.x : two ? 0 : -0.1, y = at ? R.y : 0.74 + sd, z = at ? R.z : 0.32, r = sm(0, c - 0.06, q), e = 1 - sm(c + 0.1, c + 0.62, q), g = down ? 1 - sm(c - 0.04, c + 0.1, q) : sm(c - 0.12, c + 0.02, q);
      bend(A, y, z, seated, r * (1 - sm(c + 0.05, c + 0.6, q))); ad[12]! += 0.24 * r * e; ad[7] = two ? 0 : 0.12 * r * e; A.look = 1 - 0.9 * e; A.ey = -0.5 * e; A.smile = 0.6 + 0.4 * (1 - e);
      const w = min(1, r * 3) * e, over = 0.05 * (1 - r);
      if (two) for (const s of [1, -1]) { A.w[s > 0 ? 0 : 1] = w; A.hand(s, ROOT, 0.115 + s * x, y + 0.03 + over, z - 0.05, -0.35, -0.1, 0.95, -0.85, 0.35, 0, 0.8, -0.6, -0.35, 0.2 + 0.35 * g, 0.2); }
      else { A.w[1] = w; A.hand(-1, ROOT, -x, y + 0.045 + over, z - 0.02, -0.22, -0.04 - 0.4 * (y < 0.4 ? 1 : 0), 0.95, -0.95, 0, -0.2, 0.8, -0.55, -0.35, 0.15 + 0.75 * g, 0.15 + 0.5 * g, 0.02, -0.066, 0.004); if (!seated && y < 0.6) { A.w[0] = w * 0.8; A.hand(1, ROOT, 0.1, 0.44, 0.14, -0.3, -0.5, 0.85, 0, -0.85, -0.5, 0.9, 0.2, -0.5, 0.35, 0.1); } } break;
    }
    case "wipe": {
      // circles on a table, up and down on something upright
      const x = at ? R.x : -0.04, y = at ? R.y : 0.76 + sd * 0.6, z = at ? R.z : 0.34, wall = at && y > 0.95, c = t * 4.6 * I, r = sm(0, 0.36, u), sw = 0.035 * sin(t * 0.7), dx = (0.055 * cos(c) + sw) * r, dy = 0.045 * sin(c) * r;
      A.look = 0.1; A.ey = wall ? 0 : -0.5; A.smile = 0.8; ad[7] = 0.05 * cos(c) + 0.05; ad[0] = 0.008 * cos(c); ad[12] = wall ? 0 : 0.3; A.w[1] = min(1, r * 4);
      if (wall) { palmOn(A, -1, clamp(x, -0.24, 0.1) + dx, min(y, 1.06) + dy * 1.4, z - 0.03 - 0.06 * (1 - r)); break; }
      bend(A, y, z, seated, r); A.hand(-1, ROOT, -(x + dx), y + 0.03 + 0.05 * (1 - r), z + dy * 0.8, -0.28, -0.05, 0.95, 0, -1, 0, 0.9, -0.35, -0.3, 0.06, 0.05, 0.022, -0.062, 0);
      if (!seated && y > 0.56) A.hand(1, ROOT, 0.15 + max(0, x), y + 0.03, z - 0.09, -0.2, -0.05, 0.95, 0, -1, 0, 0.85, -0.45, -0.35, 0.15, 0.05, 0.015, -0.06, 0); break;
    }
    case "waterPlant": {
      // the rose of the can comes over the pot, tips, moves on a little, comes up again
      const x = at ? R.x : -0.05, y = at ? R.y : 0.55, z = at ? R.z : 0.42, c = u < 0.75 ? 0 : ((u - 0.75) * 0.24 * I) % 1, r = sm(0, 0.7, u), p = hold(c, 0.02, 0.14, 0.7, 0.84), tip = 0.08 + 0.62 * p, fy = clamp(y + 0.2, 0.5, 1.02), dx = 0.03 * sin(t * 1.5) * p;
      A.look = 0.05; A.ey = -0.45; A.smile = 0.9; bend(A, fy, z - 0.13, seated, r * 0.8); ad[12]! += 0.3; ad[8] = 0.04 * p; ad[7] = 0.08;
      A.w[1] = min(1, r * 2.5); A.hand(-1, ROOT, -(x + dx), mix(0.62, fy, r), mix(0.2, max(0.2, z - 0.15), r), 0, -cos(tip), -sin(tip), -1, 0, 0, 0.85, -0.2, -0.45, 1.05, 0.75, 0.024, -0.058, 0.004);
      if (!seated) { A.w[0] = r; A.hand(1, CHEST, 0.045, -0.2, -0.15, -1, -0.25, -0.05, 0, 0.15, 1, 0.75, 0.1, -0.9, 0.4, 0.2); } break;
    }
    case "mirror": {
      // turns the head from side to side, a hand through the hair, collar straight, a smile
      const c = (u * 0.13 * I) % 1, hair = hold(c, 0.05, 0.14, 0.34, 0.42), col = hold(c, 0.5, 0.58, 0.74, 0.82), side = sin(u * 1.15), s = M.kind === "shu" ? 1 : 0;
      ad[13] = 0.3 * side * (1 - col); ad[14] = 0.1 * sin(u * 0.8); ad[3] = 0.05; ad[2] = 0.015; ad[12] = 0.04; A.look = 0.15; A.ex = -0.6 * side * (1 - col); A.smile = 0.55 + 0.45 * hold(c, 0.78, 0.86, 0.97, 1); A.brow = 0.3 * hair;
      const k = u * 5; A.w[1] = max(hair, col); A.w[0] = max(hair * s, col);
      if (hair >= col) { A.hand(-1, HEAD, 0.198, 0.1 + 0.035 * sin(k), 0.05 + 0.03 * cos(k), -0.5, 0.82, -0.15, -0.85, -0.45, 0, 0.95, -0.4, 0.2, 0.18, 0.15, 0.017, -0.074, 0); A.hand(1, HEAD, 0.198, 0.1 + 0.035 * cos(k), 0.05 + 0.03 * sin(k), -0.5, 0.82, -0.15, -0.85, -0.45, 0, 0.95, -0.4, 0.2, 0.18, 0.15, 0.017, -0.074, 0); }
      else for (const h of [1, -1]) A.hand(h, CHEST, 0.05, 0.07 + 0.006 * sin(k + h), 0.165, -0.55, 0.75, 0.05, -0.3, 0.1, -0.95, 0.85, -0.7, 0.05, 0.75, 0.5, 0.012, -0.075, 0); break;
    }
    case "writeNote": {
      // the board rests on the left forearm; three lines, then a look at whoever it is about
      const c = (u * 0.17 * I + 0.02) % 1, up = hold(c, 0.68, 0.76, 0.93, 1), ln = (c / 0.68) * 3, x = ln % 1, on = 1 - up;
      ad[12] = 0.38 * on; ad[9] = 0.05; A.look = up; A.ey = -0.45 * on; A.ex = (0.5 - x) * 0.5 * on; A.smile = 0.5 + 0.4 * up; A.brow = 0.35 * up; ad[14] = 0.05 * sin(u * 0.9);
      A.hand(1, CHEST, 0.06, -0.095, 0.175, -0.62, 0.12, 0.72, -0.1, 0.95, -0.3, 0.85, -0.6, -0.3, 0.45, 0.6);
      // the pen's tip on the sheet, which lies tilted by 1 radian
      const px = mix(0.035, -0.035, x) * on - 0.01, b = 0.032 - 0.021 * Math.floor(ln % 3) * on + 0.003 * sin(u * 26) * on, lift = 0.008 + 0.03 * up;
      A.hand(-1, CHEST, -px, -0.02 + 0.54 * b + 0.84 * lift, 0.222 + 0.84 * b - 0.54 * lift + 0.003 * sin(u * 21) * on, -0.5, -0.35, 0.62, -0.5, -0.72, -0.35, 0.85, -0.65, -0.2, 0.95, 0.7, 0.024, -0.108, 0.04); break;
    }
    case "callCat": {
      // down low, hand held out, fingers wriggle, "libie~"
      const c = (u * 0.3 * I) % 1, call = hold(c, 0.02, 0.1, 0.3, 0.4), wr = hold(c, 0.42, 0.5, 0.9, 0.98); ad[12] = -0.1; ad[14] = 0.12 * sin(u * 1.1); A.look = 0.75; A.smile = 1; A.brow = 0.6; A.mouth = call * (0.35 + 0.3 * abs(sin(u * 7)));
      const low = seated && seat < 0.2, y = low ? 0.27 : 0.6; if (!seated) { ad[3] = 0.3; ad[6] = 0.25; ad[2] = -0.06; ad[1] = -0.06; }
      A.hand(-1, ROOT, 0.09, y + 0.012 * sin(u * 6) * wr, 0.42, -0.1, -0.05, 1, -0.25, 0.95, 0, 0.7, -0.6, -0.3, 0.3 + 0.45 * wr * (0.5 + 0.5 * sin(u * 13)), 0.3 + 0.4 * wr * (0.5 + 0.5 * cos(u * 13)));
      A.hand(1, ROOT, 0.12, low ? 0.4 : 0.46, 0.16, -0.3, -0.45, 0.85, 0, -0.9, -0.4, 0.9, 0.1, -0.5, 0.3, 0.1); break;
    }
    /* ---- the two of them ---- */
    case "hug": {
      /* A real hug, face to face: step in until the chests touch (centres
         0.24 apart) with the centres aligned — no sideways step, because
         each shifting to their own left shifts them opposite ways in the
         world and they end up 错位, hugging past each other. The heads
         pass on each one's own left (cheek to cheek, 小團's chin over
         小鼠's shoulder, her face turned into his chest), both arms wrap
         round the sides and the palms land flat on the other's back:
         小團's on her waist/lower back, 小鼠's on his mid/upper back.
         Hand points are chest-space; at 0.24 apart the other's back
         surface sits near z 0.335, so palms at z 0.32 press on it, and
         the wrist stays inside arm reach (no hovering short of the back). */
      const m = M.mate, d = m.on ? m.d : at ? hypot(R.x, R.z) : 0.55, v = m.u >= 0 ? m.u : u, k = sm(0.05, 0.75, v), fx = m.on ? m.x / d : 0, fz = m.on ? m.z / d : 1, s = clamp((d - 0.24) / 2, 0, 0.42) * k, tall = M.kind === "tuan", sway = sin(v * 1.7) * 0.03 * sm(0.8, 1.6, v);
      A.mx = fx * s; A.mz = fz * s;
      ad[3] = 0.04 * k; ad[6] = 0.07 * k; ad[9] = 0.05 * k; // lean in from hips, spine and chest
      ad[8] = sway * (tall ? 1 : -1); // sway together: opposite root signs, same world tilt
      ad[12] = (tall ? 0.12 : 0.2) * k; ad[13] = 0.42 * k; ad[14] = 0.18 * k; // head turned and tipped to own left, cheek close
      if (!tall) ad[1] = 0.012 * k; // 小鼠 rises a little onto her toes into him
      A.look = 1 - k; A.eyes = 1 - sm(0.6, 0.85, v) * (0.75 + 0.25 * sm(-0.3, 0.2, sin(v * 0.8))); A.smile = 1; const pat = max(0, sin(v * 5.2)) * 0.01 * hold((v * 0.16) % 1, 0.3, 0.4, 0.7, 0.8), r = sm(0, 0.5, v), c = sm(0.35, 0.85, v);
      for (const h of [1, -1]) A.hand(h, CHEST,
        mix(0.27, tall ? 0.075 : 0.06, c),
        tall ? mix(-0.02, h > 0 ? -0.07 : -0.01, c) : mix(0.06, h > 0 ? 0.03 : 0.09, c),
        mix(0.16, 0.325, r) + (h < 0 ? pat : 0),
        mix(-0.05, -0.85, c), mix(0.05, 0.3, c), mix(0.95, -0.25, c), // fingers reach across the back towards the spine
        mix(-0.9, -0.1, c), 0, mix(-0.2, -1, c), // palm flat on the back
        0.95, -0.5, -0.3, // elbows out, down and back: the upper arm wraps the side
        0.14, 0.08, 0.012, -0.055, 0); break;
    }
    case "holdHands": {
      const m = M.mate, side = m.on && abs(m.x) > abs(m.z) * 0.9; A.smile = 1; A.look = 0.85; ad[14] = 0.05 * sin(t * 1.1 + M.ph); const swing = sin(t * 2.1);
      if (side || (!m.on && at && abs(R.x) > 0.2)) { // next to each other: the near hands meet half way
        const s = (m.on ? m.x : R.x) > 0 ? 1 : -1, x = m.on ? m.x / 2 : R.x, z = (m.on ? m.z / 2 : R.z) + 0.03, y = seated ? seat + 0.115 : 0.56; ad[8] = -s * 0.04;
        A.w[s > 0 ? 0 : 1] = sm(0, 0.5, u); A.hand(s, ROOT, s * x + 0.004, y, z + (seated ? 0.12 : 0), seated ? 0.5 : 0.35, seated ? -0.25 : -0.9, seated ? 0.8 : 0.25, seated ? 0.1 : M.kind === "tuan" ? -0.4 : 0.4, seated ? (M.kind === "tuan" ? 1 : -1) : 0, seated ? 0 : M.kind === "tuan" ? -0.8 : 0.8, 0.8, -0.3, -0.6, 0.55, 0.4, 0.015, -0.055, 0); break;
      }
      const d = m.on ? m.d : 0.62, fx = m.on ? m.x / d : 0, fz = m.on ? m.z / d : 1, k = sm(0, 0.55, u), s = clamp((d - 0.6) / 2, 0, 0.35) * k, y = seated ? seat + 0.26 : 0.7; A.mx = fx * s; A.mz = fz * s; ad[8] = 0.02 * swing;
      for (const h of [1, -1]) { A.w[h > 0 ? 0 : 1] = k; A.hand(h, ROOT, 0.115 + h * (fx * d / 2) + 0.012 * swing * h, y + 0.012 * sin(t * 2.1 + 1) + (M.kind === "tuan" ? -0.014 : 0.014), fz * d / 2, -0.12, 0.05, 1, -0.2, M.kind === "tuan" ? 1 : -1, 0, 0.75, -0.7, -0.35, 0.7, 0.45, 0.012, -0.072, 0); } break;
    }
    case "highFive": {
      const m = M.mate, d = m.on ? m.d : 0.62, v = m.u >= 0 ? m.u : u, c = v % 5,  up = sm(0, 0.34, c), hit = sm(0.46, 0.62, c), back = sm(0.72, 1.15, c), joy = hold(c, 0.8, 1.05, 2.4, 3.1), fz = m.on ? m.z / d : 1, fx = m.on ? m.x / d : 0;
      const s = clamp((d - 0.6) / 2, 0, 0.3) * sm(0, 0.4, c) * (1 - back); A.mx = fx * s; A.mz = fz * s; ad[7] = mix(-0.22 * up, 0.3, hit) * (1 - back); ad[2] = mix(-0.03 * up, 0.03, hit) * (1 - back); ad[1] = 0.014 * hit * (1 - back) - 0.012 * hold(c, 0.05, 0.25, 0.4, 0.5) + 0.02 * abs(sin(c * 8)) * joy; ad[14] = 0.06 * joy * sin(c * 4);
      A.smile = 1; A.mouth = 0.45 * max(hit * (1 - back), joy * 0.8); A.eyes = 1 - 0.95 * joy; A.brow = 0.7 * up; A.look = 0.8; A.w[1] = up * (1 - back) + joy * back; const y = mix(1.02, 1.04, hit) - 0.02 * hold(c, 0.62, 0.68, 0.7, 0.8), z = mix(0.13, d / 2 - 0.012, hit);
      const hop = 0.02 * abs(sin(c * 8)) * joy; A.hand(-1, ROOT, mix(mix(0.2, -(fx * d) / 2, hit), 0.24, back), mix(y, 0.86, back) + hop, mix(z, 0.19, back), -0.2 * back, 1, mix(mix(-0.25, 0.05, hit), 0.1, back), -0.8 * back, 0, mix(1, 0.3, back), 0.8, -0.7, -0.35, 1.25 * back + 0.03, 0.8 * back, 0.012 * (1 - back), -0.062 * (1 - back), 0);
      A.w[0] = joy * 0.95; A.hand(1, CHEST, 0.24, 0.06 + 0.02 * abs(sin(c * 8)), 0.17, -0.2, 0.95, 0.1, -0.8, 0, 0.3, 0.8, -0.8, -0.2, 1.25, 0.8); break;
    }
    case "giveCup": {
      const m = M.mate, d = m.on ? m.d : 0.7, r = sm(0.05, 0.6, u), x = at ? R.x : m.on ? m.x * 0.5 : 0, y = at ? clamp(R.y, 0.6 + sd, 1 + sd) : 0.8 + sd, z = at ? min(R.z, 0.46) : min(0.44, d * 0.55), nod = hold(u % 2.6, 0.7, 0.85, 0.95, 1.15);
      A.look = 0.9; A.smile = 1; A.mouth = 0.3 * hold(u % 2.6, 0.6, 0.75, 1.3, 1.5) * (0.6 + 0.4 * sin(u * 12)); A.brow = 0.4; ad[3] = 0.1 * r; ad[6] = 0.06 * r; ad[12] = 0.14 * nod - 0.05; ad[14] = 0.07;
      A.hand(-1, ROOT, mix(0.1, -x + 0.035, r), mix(0.76 + sd, y, r), mix(0.2, z, r), -0.3, 0.05, 0.95, -0.95, 0, -0.2, 0.75, -0.7, -0.2, 0.95, 0.75, 0.024, -0.058, 0.004);
      A.hand(1, ROOT, mix(0.06, x + 0.012, r), mix(0.68 + sd, y - 0.062, r), mix(0.18, z, r), -0.45, 0.02, 0.9, 0.05, 1, -0.05, 0.75, -0.75, -0.25, 0.2, 0.1, 0.012, -0.062, 0); break;
    }
    /* ---- at the bedside: `at` is a point on the one who lies or sits there ---- */
    case "tuckIn": {
      // takes the edge of the blanket, draws it up towards the shoulders, smooths it flat, two soft pats
      const x = at ? R.x : 0, y = at ? R.y : 0.54 + max(sd, -0.3), z = at ? R.z : 0.38, c = (u * 0.2 * I) % 1, hs = M.headSide(), r = u < 0.6 ? sm(0, 0.5, u) : 1, pull = sm(0.1, 0.32, c) * (1 - sm(0.88, 1, c)), lift = hold(c, 0.08, 0.14, 0.24, 0.34), flat = hold(c, 0.36, 0.42, 0.62, 0.68), pat = hold(c, 0.68, 0.72, 0.86, 0.9);
      bend(A, y, z, seated, r); A.look = 0.35 + 0.5 * pat; A.ey = -0.4; A.smile = 0.95; ad[12]! += 0.28 - 0.12 * pat; ad[7] = 0.06 * hs * pull;
      for (const s of [1, -1]) { const g = 1 - max(flat, pat), px = x + s * 0.085 + hs * 0.07 * pull + s * 0.03 * flat * sin(u * 3.2), py = y + 0.03 + 0.045 * lift + (s < 0 ? 0.035 * abs(sin(u * 5.5)) * pat : 0) + 0.06 * (1 - r); A.w[s > 0 ? 0 : 1] = r; A.hand(s, ROOT, s * px, py, z + 0.02 * flat * cos(u * 3.2), -0.12, -0.25, 0.92, mix(0, -0.3, g), -1, 0, 0.85, -0.3, -0.45, 0.08 + 0.75 * g, 0.1 + 0.5 * g, 0.018, -0.062, 0); } break;
    }
    case "checkTemp": {
      // thermometer to the forehead, wait for the beep, read it, a hand to feel, and a nod
      const x = at ? R.x : 0, y = at ? R.y : 0.62 + max(sd, -0.3), z = at ? R.z : 0.4, c = u * 0.2 * I % 1, r = hold(c, 0.02, 0.13, 0.4, 0.48), read = hold(c, 0.46, 0.52, 0.6, 0.66), feel = hold(c, 0.62, 0.71, 0.9, 0.97);
      bend(A, y + 0.05, z - 0.08, seated, max(r, feel)); A.look = 0.1; A.ey = -0.4 * (1 - read); A.smile = 0.5 + 0.4 * feel; A.brow = 0.4 * read; ad[12]! += 0.24 + 0.1 * read + 0.06 * read * sin(u * 6);
      A.hand(-1, ROOT, mix(0.13, -x + 0.0, r), mix(0.78 + sd + 0.02 * read, y + 0.01, r), mix(0.24, z - 0.1, r), mix(-0.25, -0.05, r), mix(0.05, -0.5, r), mix(0.95, 0.85, r), -0.98, 0, -0.1, 0.8, -0.55, -0.3, 1.0, 0.6, 0.024, -0.058, 0.004);
      A.w[0] = feel; A.hand(1, ROOT, x + 0.03, y + 0.035, z - 0.01, -0.35, -0.25, 0.85, 0, -1, -0.2, 0.85, -0.4, -0.35, 0.12, 0.05, 0.018, -0.062, 0); break;
    }
    case "stethoscope": {
      // three places, listening with the head turned, then a nod
      const x = at ? R.x : -0.02, y = at ? R.y : 0.6 + max(sd, -0.3), z = at ? R.z : 0.38, n = u * 0.55 * I, i = Math.floor(n) % 4, f = n % 1, r = sm(0, 0.6, u), up = hold(f, 0.78, 0.9, 0.98, 1) + 1 - sm(0, 0.16, f), px = [0, 0.045, 0.02, -0.03][i]!, pz = [0, 0.01, -0.03, 0.02][i]!;
      const lie = !at || y < 0.75; bend(A, y, z, seated, r); A.look = 0.05; A.eyes = 0.55 - 0.45 * hold(f, 0.3, 0.45, 0.65, 0.75); A.smile = 0.5; ad[12]! += 0.2; ad[13] = 0.22; ad[14] = 0.12; ad[12]! += 0.05 * max(0, sin(u * 5)) * hold(f, 0.35, 0.45, 0.6, 0.7);
      A.w[1] = min(1, r * 3); if (lie) A.hand(-1, ROOT, -(x + px), y + 0.018 + 0.03 * up, z + pz, -0.3, -0.5, 0.75, -0.2, -0.9, -0.25, 0.9, -0.4, -0.3, 0.55, 0.55, 0.026, -0.082, 0.01); else A.hand(-1, ROOT, -(x + px), y + pz * 1.5, z - 0.012 - 0.03 * up, -0.35, 0.3, 0.85, -0.55, -0.1, 0.8, 0.85, -0.6, -0.25, 0.5, 0.55, 0.026, -0.082, 0.01);
      A.w[0] = r * 0.95; if (lie) A.hand(1, ROOT, x + 0.13, y + 0.025, z - 0.04, -0.2, -0.15, 0.95, 0, -1, 0, 0.85, -0.45, -0.35, 0.12, 0.05, 0.015, -0.06, 0); else A.hand(1, CHEST, 0.105, -0.145, 0.15, -0.6, -0.2, 0.7, -0.2, -0.8, -0.5, 0.85, -0.45, -0.45, 0.35, 0.1); break;
    }
    case "bandage": {
      // the roll goes round and round, the left hand holds the end, then it is pressed down
      const x = at ? R.x : -0.01, y = at ? R.y : 0.66 + max(sd, -0.35), z = at ? R.z : 0.35, c = (u * 0.16 * I) % 1, wrap = 1 - sm(0.72, 0.78, c) * (1 - sm(0.94, 1, c)), an = u * 5.4, r = sm(0, 0.5, u);
      bend(A, y, z, seated, r); A.look = 0.1; A.ey = -0.4; A.smile = 0.7; ad[12]! += 0.3; ad[14] = 0.05 * sin(u * 1.3); const pr = (1 - wrap) * 0.006 * sin(u * 8);
      A.hand(-1, ROOT, -(x - 0.03 + 0.012 * cos(an) * wrap), y + 0.03 + (0.05 * sin(an) + 0.012) * wrap + pr, z - 0.01 + 0.045 * cos(an) * wrap, -0.55, -0.25, 0.65, -0.35, -0.8 + 0.4 * sin(an) * wrap, -0.35, 0.9, -0.45, -0.25, mix(0.25, 0.95, wrap), 0.55, 0.02, -0.066, 0.004);
      A.hand(1, ROOT, x + 0.07, y + 0.02 + pr, z - 0.015, -0.55, -0.15, 0.75, -0.1, -0.95, -0.2, 0.9, -0.45, -0.3, 0.3, 0.3, 0.015, -0.066, 0); break;
    }
    case "takePulse": {
      // three fingers on the wrist, the other hand under it, eyes to the side, counting
      const x = at ? R.x : -0.02, y = at ? R.y : 0.56 + max(sd, -0.25), z = at ? R.z : 0.36, r = sm(0, 0.6, u), beat = max(0, sin(u * 6.6)) ** 6, think = sm(0.8, 1.8, u);
      bend(A, y, z, seated, r); A.look = 0.05; A.eyes = 1 - 0.92 * hold((u * 0.12) % 1, 0.25, 0.32, 0.62, 0.7); A.ex = 0.5 * think * sin(u * 0.45); A.ey = -0.3 + 0.3 * think; A.smile = 0.4; A.brow = 0.25 * sin(u * 0.7); ad[12]! += 0.16 + 0.03 * beat; ad[14] = 0.1 * think; ad[13] = -0.12 * think;
      A.w[1] = A.w[0] = min(1, r * 3); A.hand(-1, ROOT, -x, y + 0.022 + 0.05 * (1 - r) - 0.003 * beat, z, -0.45, -0.42, 0.75, -0.1, -0.95, -0.2, 0.88, -0.45, -0.3, 0.42, 0.55, 0.012, -0.098, 0);
      A.hand(1, ROOT, x + 0.055, y - 0.032 - 0.04 * (1 - r), z - 0.01, -0.6, 0.02, 0.8, 0.05, 1, 0, 0.88, -0.5, -0.3, 0.2, 0.15, 0.012, -0.062, 0); break;
    }
    default: break;
  }
  void PI;
}
