// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* How people move in the pool. Motion only: no meshes, no state, every value is a pure function of t.

   Conventions, for any figure that stands upright along +Y and faces +Z at rest:
   · side 0 = the figure's left (+X), side 1 = its right (-X).
   · A limb hangs along -Y. Turn it with `limbEuler(limb, side)` (Euler order "XZY"), then bend the elbow with
     rotation.x = -bend and the knee with rotation.x = +bend.
   · The body turns around its hips: rotation.x = pitch, then rotation.y = roll (+ lifts the left shoulder when prone).
   · headYaw + looks to the left, headPitch + lifts the chin.
   · `phase` counts in cycles: 0, 0.25, 0.5, 0.75 spreads four people evenly. Give swimPose and lanePath the same one. */

export type Stroke = "free" | "breast" | "float" | "tread";
export interface Limb {
  /** around the left-right axis: 0 along the body to the feet, +PI overhead, passing the chest */ swing: number;
  /** away from the body */ spread: number;
  /** around the limb's own length, + turns the elbow pit / kneecap outwards */ twist: number;
  /** elbow or knee, 0 = straight */ bend: number;
  /** wrist (+ palm folds in) or ankle (0 = standing, 1.2 = toes pointed) */ end: number;
}
export interface SwimPose {
  /** from upright: +PI/2 face down, -PI/2 on the back */ pitch: number;
  /** roll of the shoulders */ roll: number;
  /** height of the hips against the water surface */ lift: number;
  headYaw: number; headPitch: number;
  arms: [Limb, Limb]; legs: [Limb, Limb];
  splash: { hands: [number, number]; feet: number };
  /** extras a figure with a spine can use: the hips' own roll (they follow the shoulders by half) and how far the back arches */
  hipRoll: number; arch: number;
}

/** Bone lengths the motion is worked out with (figure 1.41 tall). */
export const BODY = { hip: 0.645, hipX: 0.076, waist: 0.775, shoulder: 0.93, shoulderX: 0.146, upper: 0.21, fore: 0.205, thigh: 0.275, shin: 0.305, ankle: 0.065 } as const;
/** Seconds for one full cycle of both arms. */
export const CYCLE: Record<Stroke, number> = { free: 2.0, breast: 2.1, float: 5, tread: 1.5 };
/** Travel speeds at which hands and water match. */
export const PACE = { free: 0.72, breast: 0.52 } as const;
/** Seconds for the half turn at the wall. */
export const TURN_TIME = 1.3;

const PI = Math.PI, TAU = PI * 2;
const { sin, cos, atan2, acos, asin, hypot, exp, max, min } = Math;
const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v));
const frac = (v: number) => v - Math.floor(v);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** soft bump on a loop of length 1, 1 at `c`, 0 beyond `w` */
const pulse = (p: number, c: number, w: number) => { const d = Math.abs(frac(p - c + 0.5) - 0.5); return d < w ? 0.5 + 0.5 * cos((PI * d) / w) : 0; };

/* ---- keyframe tracks: smooth curves through rows of [time, ...values] ---- */
type Track = (p: number, out: number[]) => number[];
function track(rows: number[][], loop: boolean): Track {
  const n = rows.length, dim = rows[0].length - 1;
  const at = (i: number) => loop ? rows[((i % n) + n) % n] : rows[clamp(i, 0, n - 1)];
  const time = (i: number) => loop ? rows[((i % n) + n) % n][0] + Math.floor(i / n) : rows[clamp(i, 0, n - 1)][0];
  const slope = rows.map((r, i) => {
    const h0 = time(i) - time(i - 1), h1 = time(i + 1) - time(i);
    return r.slice(1).map((v, d) => {
      if (h0 <= 0 || h1 <= 0) return 0;
      const a = (v - at(i - 1)[d + 1]) / h0, b = (at(i + 1)[d + 1] - v) / h1;
      return (a * h1 + b * h0) / (h0 + h1);
    });
  });
  return (p, out) => {
    if (loop) p = frac(p);
    let i = n - 1;
    while (i >= 0 && rows[i][0] > p) i--;
    if (!loop) i = clamp(i, 0, n - 2);
    const t0 = time(i), h = time(i + 1) - t0, u = clamp((p - t0) / h), u2 = u * u, u3 = u2 * u;
    const A = at(i), B = at(i + 1), sa = slope[((i % n) + n) % n], sb = slope[(i + 1 + n) % n];
    for (let d = 0; d < dim; d++) out[d] = A[d + 1] * (2 * u3 - 3 * u2 + 1) + sa[d] * h * (u3 - 2 * u2 + u) + B[d + 1] * (3 * u2 - 2 * u3) + sb[d] * h * (u3 - u2);
    return out;
  };
}

/* ---- a body as goals: where wrists and ankles are, before joints are worked out ----
   Vectors are for the left side; the right side is the mirror image, so x always counts outwards.
   hand and elbow: water axes (x out, y up, z ahead) from the middle between the shoulders.
   foot and knee: the body's own axes from the hip joint (y down the leg is negative, z = the belly side). */
interface Side { hand: number[]; elbow: number[]; wrist: number; foot: number[]; knee: number[]; toe: number }
interface Goal { pitch: number; roll: number; hipRoll: number; arch: number; lift: number; headYaw: number; headPitch: number; side: [Side, Side] }
const newSide = (): Side => ({ hand: [0, 0, 0], elbow: [1, 0, 0], wrist: 0, foot: [0, -0.5, 0], knee: [0, 0, 1], toe: 1 });
const newGoal = (): Goal => ({ pitch: 0, roll: 0, hipRoll: 0, arch: 0, lift: 0, headYaw: 0, headPitch: 0, side: [newSide(), newSide()] });
const newLimb = (): Limb => ({ swing: 0, spread: 0, twist: 0, bend: 0, end: 0 });

/** Two-bone solver. T = goal from the joint, P = where elbow / knee points, both in the parent's axes (left side). */
function solve(T: number[], P: number[], l1: number, l2: number, arm: boolean, o: Limb) {
  const full = l1 + l2, raw = hypot(T[0], T[1], T[2]) || 1e-6, knee = 0.96 * full;
  const d = clamp(raw < knee ? raw : full - 0.04 * full * exp(-(raw - knee) / (0.04 * full)), 0.05, full * 0.9995); // straightens softly
  const tx = T[0] / raw, ty = T[1] / raw, tz = T[2] / raw;
  o.bend = PI - acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  const a = acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), ca = cos(a), sa = sin(a);
  let k = P[0] * tx + P[1] * ty + P[2] * tz, px = P[0] - k * tx, py = P[1] - k * ty, pz = P[2] - k * tz;
  let l = hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
  const ux = tx * ca + px * sa, uy = ty * ca + py * sa, uz = tz * ca + pz * sa;
  k = px * ux + py * uy + pz * uz; px -= k * ux; py -= k * uy; pz -= k * uz; l = (hypot(px, py, pz) || 1) * (arm ? -1 : 1);
  o.swing = atan2(uz, -uy); o.spread = asin(clamp(ux, -1, 1));
  const cs = cos(o.swing), ss = sin(o.swing), y1 = (py * cs - pz * ss) / l, z1 = (py * ss + pz * cs) / l, x1 = px / l;
  o.twist = atan2(x1 * cos(o.spread) + y1 * sin(o.spread), z1);
}

const tA = [0, 0, 0, 0], tB = [0, 0, 0, 0], tC = [0, 0, 0, 0];

/* ---- front crawl ----
   one arm: 0 the hand slides in, .16 stretched, .24 catch, .62 past the hip, .64 to .99 elbow first over the water */
const crawlHand = track([
  [0.0, 0.135, 0.03, 0.37], [0.09, 0.135, -0.035, 0.41], [0.18, 0.15, -0.09, 0.40], [0.27, 0.19, -0.20, 0.31],
  [0.37, 0.16, -0.32, 0.12], [0.47, 0.10, -0.31, -0.08], [0.56, 0.15, -0.2, -0.27], [0.63, 0.215, -0.02, -0.33],
  [0.71, 0.285, 0.115, -0.21], [0.80, 0.34, 0.16, 0.0], [0.90, 0.255, 0.15, 0.24], [0.96, 0.165, 0.085, 0.345],
], true);
const crawlElbow = track([[0, 0.8, 0.75, 0], [0.2, 1, 0.55, 0], [0.37, 1, 0.45, 0.25], [0.52, 0.9, 0.7, -0.3], [0.64, 0.55, 1, -0.35], [0.8, 0.35, 1, 0], [0.92, 0.55, 1, 0.1]], true);
function crawl(t: number, phase: number, g: Goal, s: SwimPose["splash"]) {
  const c = t / CYCLE.free + phase;
  const w = sin(TAU * (c + 0.01)); // + while the left arm is stretched and the right one recovers
  g.pitch = 1.47 + 0.02 * cos(TAU * 2 * c); g.roll = -0.46 * w; g.hipRoll = -0.2 * w; g.arch = 0.1;
  g.lift = -0.062 + 0.008 * cos(TAU * 2 * c + 0.6);
  const breath = pulse(c, 0.27, 0.27); // once a cycle, under the recovering right arm
  g.headYaw = -1.2 * breath * (0.7 + 0.3 * breath) - 0.35 * g.roll * (1 - breath); g.headPitch = 0.42 - 0.2 * breath;
  for (let i = 0; i < 2; i++) {
    const q = g.side[i], p = frac(c + i * 0.5);
    crawlHand(p, q.hand); crawlElbow(p, q.elbow);
    q.wrist = 0.5 * pulse(p, 0.78, 0.17) + 0.25 * pulse(p, 0.27, 0.12);
    const k = TAU * 3 * c + i * PI + 0.4, th = 0.045 + 0.135 * sin(k), kb = 0.17 + 0.15 * cos(k + PI / 2 - 0.55);
    legByAngles(q, th, 0.05, kb); q.toe = 1.1 + 0.2 * cos(k + PI / 2 - 1.1);
    s.hands[i] = max(pulse(p, 0.03, 0.09), 0.55 * pulse(p, 0.645, 0.07));
  }
  s.feet = 0.55 + 0.45 * max(0, sin(TAU * 6 * c));
}
/** thigh angle to the belly side, spread, knee: turned into ankle and knee goals */
function legByAngles(q: Side, th: number, sp: number, kb: number) {
  const { thigh: a, shin: b } = BODY;
  const y = -(a * cos(th) + b * cos(th - kb)), z = a * sin(th) + b * sin(th - kb);
  q.foot[0] = -y * sin(sp); q.foot[1] = y * cos(sp); q.foot[2] = z; q.knee[0] = 0.12; q.knee[1] = 0; q.knee[2] = 1;
}

/* ---- breaststroke ----
   0 long glide · .24 hands part · .42 catch · .52 hands meet under the chin, breath · .56 to .72 reach forward while the heels come up · .74 to .88 kick */
const breastHand = track([
  [0.0, 0.05, -0.07, 0.42], [0.2, 0.05, -0.06, 0.42], [0.30, 0.17, -0.07, 0.385], [0.40, 0.31, -0.12, 0.245], [0.48, 0.25, -0.24, 0.115],
  [0.55, 0.085, -0.205, 0.165], [0.63, 0.05, -0.13, 0.27], [0.74, 0.05, -0.085, 0.395], [0.86, 0.05, -0.075, 0.42],
], true);
const breastElbow = track([[0, 1, 0.1, 0], [0.2, 1, 0.15, 0], [0.34, 1, 0.5, 0.1], [0.44, 1, 0.55, 0.1], [0.52, 0.9, -0.5, -0.3], [0.6, 0.7, -0.8, -0.2], [0.72, 0.9, -0.35, 0]], true);
const breastFoot = track([
  [0.0, -0.01, -0.62, 0.0], [0.42, 0.0, -0.61, -0.01], [0.52, 0.03, -0.5, -0.09], [0.62, 0.08, -0.31, -0.145], [0.70, 0.17, -0.22, -0.115],
  [0.755, 0.28, -0.28, -0.07], [0.81, 0.31, -0.44, -0.04], [0.87, 0.14, -0.57, -0.01], [0.92, 0.01, -0.62, 0.0],
], true);
const breastKnee = track([[0, 0.15, 0, 1], [0.45, 0.2, 0, 1], [0.62, 0.65, 0, 0.8], [0.72, 0.7, 0, 0.75], [0.82, 0.6, 0, 0.8], [0.92, 0.2, 0, 1]], true);
/** the body: pitch, lift, arch, head */
const breastBody = track([[0.0, 1.55, -0.06, 0.0, 0.36], [0.24, 1.53, -0.065, 0.04, 0.42], [0.38, 1.43, -0.08, 0.15, 0.6], [0.50, 1.25, -0.105, 0.3, 0.74], [0.60, 1.27, -0.105, 0.25, 0.62], [0.72, 1.43, -0.085, 0.1, 0.42], [0.86, 1.55, -0.065, 0.0, 0.34]], true);
function breast(t: number, phase: number, g: Goal, s: SwimPose["splash"]) {
  const c = frac(t / CYCLE.breast + phase);
  breastBody(c, tA); g.pitch = tA[0]; g.lift = tA[1]; g.arch = tA[2]; g.headPitch = tA[3]; g.headYaw = 0; g.roll = 0.02 * sin(TAU * c); g.hipRoll = g.roll;
  const point = 1.15 - 1.05 * (ease(0.52, 0.66, c) - ease(0.76, 0.88, c));
  for (let i = 0; i < 2; i++) {
    const q = g.side[i];
    breastHand(c, q.hand); breastElbow(c, q.elbow); breastFoot(c, q.foot); breastKnee(c, q.knee); q.toe = point;
    q.wrist = 0.35 * pulse(c, 0.44, 0.12); s.hands[i] = 0.35 * pulse(c, 0.36, 0.12) + 0.5 * pulse(c, 0.72, 0.09);
  }
  s.feet = 0.8 * pulse(c, 0.84, 0.09);
}
/** how fast the body runs against its average: the kick drives, the breath brakes */
const breastSurge = (c: number) => cos(TAU * (c - 0.93));

/* ---- on the back, doing nothing ---- */
function float(t: number, phase: number, g: Goal, s: SwimPose["splash"]) {
  const c = t / CYCLE.float + phase, b = sin(TAU * c);
  g.pitch = -1.46 + 0.02 * b; g.roll = 0.05 * sin(TAU * c * 0.5 + 1); g.hipRoll = g.roll * 0.6; g.arch = 0.06; g.lift = -0.055 + 0.012 * b;
  g.headPitch = -0.12 + 0.03 * b; g.headYaw = 0.16 * sin(TAU * c * 0.37);
  for (let i = 0; i < 2; i++) {
    const q = g.side[i], k = TAU * (c * 3 + i * 0.08), sc = sin(k);
    q.hand[0] = 0.525 + 0.012 * cos(k); q.hand[1] = -0.015 + 0.018 * sc; q.hand[2] = 0.13 + 0.05 * cos(k);
    q.elbow[0] = 0; q.elbow[1] = -1; q.elbow[2] = -0.8; q.wrist = 0.12 * sc;
    legByAngles(q, 0.07 + 0.05 * sin(TAU * (c * 2 + i * 0.5)), 0.17, 0.13 + 0.06 * sin(TAU * (c * 2 + i * 0.5) - 1)); q.toe = 0.9; q.knee[0] = 0.35;
    s.hands[i] = 0.08 + 0.06 * max(0, sc);
  }
  s.feet = 0.06;
}

/* ---- treading water: eggbeater legs, flat sculling hands ---- */
function tread(t: number, phase: number, g: Goal, s: SwimPose["splash"]) {
  const c = t / CYCLE.tread + phase;
  g.pitch = 0.16 + 0.02 * sin(TAU * c); g.roll = 0.06 * sin(TAU * c); g.hipRoll = -0.05 * sin(TAU * c); g.arch = 0.08; g.lift = -0.275 + 0.014 * sin(TAU * 2 * c);
  g.headPitch = 0.1; g.headYaw = 0.25 * sin(TAU * c * 0.21);
  for (let i = 0; i < 2; i++) {
    const q = g.side[i], a = TAU * (c + i * 0.5), k = TAU * c * 0.9 + i * 0.35;
    q.foot[0] = 0.1 + 0.105 * cos(a); q.foot[1] = -0.35 + 0.045 * sin(a * 1); q.foot[2] = 0.07 - 0.11 * sin(a);
    q.knee[0] = 0.62; q.knee[1] = 0; q.knee[2] = 1; q.toe = 0.45 - 0.4 * sin(a);
    q.hand[0] = 0.32 + 0.085 * cos(k); q.hand[1] = -0.135 + 0.018 * sin(k * 2); q.hand[2] = 0.2 + 0.05 * sin(k);
    q.elbow[0] = 0.9; q.elbow[1] = -0.55; q.elbow[2] = -0.5; q.wrist = -0.25 * sin(k);
    s.hands[i] = 0.12 + 0.12 * max(0, cos(k));
  }
  s.feet = 0;
}

/* ---- half turn at the wall: touch, tuck and swing round, push off long ---- */
const turnBody = track([[0, 1.5, -0.06, 0.05, 0.45], [0.16, 1.3, -0.09, 0.1, 0.5], [0.42, 0.55, -0.2, -0.05, 0.25], [0.58, 0.75, -0.2, -0.05, 0.35], [0.76, 1.4, -0.12, 0.0, 0.4], [1, 1.5, -0.065, 0.02, 0.38]], false);
const turnHand = track([[0, 0.12, 0.0, 0.41], [0.12, 0.13, 0.0, 0.40], [0.26, 0.2, -0.05, 0.25], [0.44, 0.33, -0.12, 0.2], [0.58, 0.2, -0.13, 0.22], [0.72, 0.06, -0.06, 0.36], [0.84, 0.05, -0.05, 0.42], [1, 0.05, -0.05, 0.42]], false);
const turnFoot = track([[0, 0.02, -0.57, 0], [0.12, 0.03, -0.52, -0.02], [0.36, 0.06, -0.24, 0.1], [0.56, 0.06, -0.2, 0.09], [0.68, 0.05, -0.3, 0.04], [0.82, 0.0, -0.61, 0], [1, 0.0, -0.61, 0]], false);
function turnGoal(k: number, g: Goal, s: SwimPose["splash"]) {
  const w = ease(0, 0.2, k) * (1 - ease(0.84, 1, k)); // hands the stroke over and back
  turnBody(k, tA); const bank = 0.3 * sin(PI * ease(0.15, 0.8, k));
  const m = (a: number, b: number) => mix(a, b, w);
  g.pitch = m(g.pitch, tA[0]); g.lift = m(g.lift, tA[1]); g.arch = m(g.arch, tA[2]); g.headPitch = m(g.headPitch, tA[3]);
  g.headYaw = m(g.headYaw, 0.45 * sin(PI * ease(0.05, 0.6, k)) * 0.8); g.roll = m(g.roll, bank * 0.4); g.hipRoll = m(g.hipRoll, bank * 0.2);
  turnHand(k, tB); turnFoot(k, tC);
  for (let i = 0; i < 2; i++) {
    const q = g.side[i];
    for (let d = 0; d < 3; d++) { q.hand[d] = m(q.hand[d], tB[d]); q.foot[d] = m(q.foot[d], tC[d]); }
    q.elbow[0] = m(q.elbow[0], 1); q.elbow[1] = m(q.elbow[1], -0.1); q.elbow[2] = m(q.elbow[2], -0.2);
    q.knee[0] = m(q.knee[0], 0.25); q.knee[1] = m(q.knee[1], 0); q.knee[2] = m(q.knee[2], 1);
    q.toe = m(q.toe, 0.4 + 0.75 * ease(0.62, 0.82, k)); q.wrist = m(q.wrist, 0);
    s.hands[i] = m(s.hands[i], 0.5 * pulse(k, 0.4, 0.2)); 
  }
  s.feet = m(s.feet, pulse(k, 0.72, 0.12));
}

const G = newGoal(), T3 = [0, 0, 0], P3 = [0, 0, 0];
const KIND = { free: crawl, breast, float, tread };
export const emptyPose = (): SwimPose => ({ pitch: 0, roll: 0, lift: 0, headYaw: 0, headPitch: 0, arms: [newLimb(), newLimb()], legs: [newLimb(), newLimb()], splash: { hands: [0, 0], feet: 0 }, hipRoll: 0, arch: 0 });

/** The whole body at time t. turn = lanePath().turn while someone turns at the wall. Pass `out` to reuse one object every frame. */
export function swimPose(stroke: Stroke, t: number, phase = 0, turn = 0, out: SwimPose = emptyPose()): SwimPose {
  const g = G;
  KIND[stroke](t, phase, g, out.splash);
  if (turn > 0) turnGoal(clamp(turn), g, out.splash);
  out.pitch = g.pitch; out.roll = g.roll; out.hipRoll = g.hipRoll; out.arch = g.arch; out.lift = g.lift; out.headYaw = g.headYaw; out.headPitch = g.headPitch;
  const cp = cos(g.pitch - g.arch), sp = sin(g.pitch - g.arch);
  for (let i = 0; i < 2; i++) {
    const q = g.side[i], r = i ? -g.roll : g.roll, cr = cos(r), sr = sin(r);
    // water axes -> chest axes: undo the pitch, then the roll
    const into = (v: number[], o: number[]) => { const y = v[1] * cp + v[2] * sp, z = -v[1] * sp + v[2] * cp; o[0] = v[0] * cr - z * sr; o[1] = y; o[2] = v[0] * sr + z * cr; };
    into(q.hand, T3); T3[0] -= BODY.shoulderX; into(q.elbow, P3);
    solve(T3, P3, BODY.upper, BODY.fore, true, out.arms[i]); out.arms[i].end = q.wrist;
    solve(q.foot, q.knee, BODY.thigh, BODY.shin, false, out.legs[i]); out.legs[i].end = q.toe;
  }
  return out;
}

/** Bends an arm or leg to a point. `to` and `pole` (where the elbow or knee points) in the parent bone's axes from the joint, mirrored so that +x is outwards. */
export function reach(to: [number, number, number], pole: [number, number, number], arm: boolean, out: Limb = newLimb()): Limb {
  solve(to, pole, arm ? BODY.upper : BODY.thigh, arm ? BODY.fore : BODY.shin, arm, out); return out;
}

/** Euler angles for a shoulder or hip pivot; its rotation order must be "XZY". */
export function limbEuler(l: Limb, side: 0 | 1): [number, number, number, "XZY"] {
  const s = side ? -1 : 1;
  return [-l.swing, s * l.twist, s * l.spread, "XZY"];
}

export interface LaneState {
  x: number;
  /** direction of this length; it changes when the turn is over */ dir: 1 | -1;
  /** 0 while swimming, then 0..1 through the half turn */ turn: number;
  speedNow: number;
  /** ready for root.rotation.y; the turn passes 0, so the swimmer faces the camera (+Z) half way */ yaw: number;
}
/** Up and down a lane. x0 and x1 are the two ENDS OF THE LANE (wall, rope), x is where the hips are.
    `margin` keeps the stretched hands off the ends; one loop starts at x0 and phase 0..1 is one full loop. */
export function lanePath(t: number, phase: number, x0: number, x1: number, speed: number, stroke: Stroke, margin = 0.9): LaneState {
  const a = x0 + margin, b = max(a + 0.01, x1 - margin), leg = (b - a) / speed, half = leg + TURN_TIME;
  const u = frac(t / (2 * half) + phase) * 2, back = u >= 1, tau = (back ? u - 1 : u) * half, dir = back ? -1 : 1;
  let s: number, v: number, turn = 0;
  if (tau < leg) {
    s = speed * tau; v = speed;
    if (stroke === "breast") { // kick and glide: the speed swells and drops with the stroke, calm near the walls
      const T = CYCLE.breast, amp = 0.42 * ease(0, 0.6, tau) * ease(0, 0.6, leg - tau), c = t / T + phase;
      s += (amp * speed * T / TAU) * sin(TAU * (c - 0.93)); v = speed * (1 + amp * breastSurge(c));
    }
  } else {
    const k = turn = (tau - leg) / TURN_TIME, h = k * (1 - k);
    s = b - a + speed * TURN_TIME * h + 2.2 * h * h * 0.9; // drifts in on the bent arms, leaves at the same speed
    v = Math.abs(speed * (1 - 2 * k) + 2 * 2.2 * 0.9 * h * (1 - 2 * k) / TURN_TIME);
  }
  return { x: back ? b - s : a + s, dir, turn, speedNow: v, yaw: dir * (PI / 2) * (1 - 2 * ease(0.16, 0.7, turn)) };
}
