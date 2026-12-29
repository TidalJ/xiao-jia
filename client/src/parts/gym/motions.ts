/* How a body moves on each gym machine: pure functions, time in, body targets out. No three.js objects needed.
   Everything is in the space of the spot: origin = the anchor's `at` (belt surface, floor or mat; for the bike the floor under the
   machine's centre), +Z = the way the character looks, +X = the character's left. Sizes fit parts/characters (hip .59, knee .325).
   `hands` = centre of the closed fist or palm, `feet` = middle of the sole. Index 0 = left (+X), 1 = right (-X). */
export type P3 = [number, number, number];
export interface Foot { at: P3; /** toes down = + */ pitch?: number; /** toes out */ yaw?: number }
export interface BodyTargets {
  hip: P3; /** forward lean of the trunk */ lean: number; /** bend to the side */ side: number; yaw: number; /** head pitch, + = looks down */ head: number;
  hands: [P3, P3]; feet: [Foot, Foot]; /** where elbows and knees point, 0 = down / forward, 1 = far outwards */ elbowOut?: number; kneeOut?: number;
}
const TAU = Math.PI * 2;
/** shoe: middle of the sole to the tip and to the heel */
export const SHOE = { toe: 0.14, heel: 0.1 } as const;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Belt speed in units per second and steps per second that go together, so that the shoes don't slide. */
export const RUN = { speed: 2.1, cadence: 1.7, stance: 0.33 } as const;
/** Running on the spot on a belt whose surface moves towards -Z. */
export function run(t: number, phase = 0): BodyTargets {
  const reach = (RUN.speed / RUN.cadence) * RUN.stance; // ground a foot covers while it is on the belt
  const foot = (off: number): Foot => {
    const c = (((t * RUN.cadence + phase / TAU + off) % 1) + 1) % 1;
    if (c < RUN.stance) { const k = c / RUN.stance; return { at: [0, 0, reach * (0.5 - k)], pitch: k > 0.7 ? ((k - 0.7) / 0.3) * 0.5 : k < 0.12 ? -0.15 * (1 - k / 0.12) : 0 }; }
    const k = (c - RUN.stance) / (1 - RUN.stance), s = smooth(k);
    return { at: [0, 0.24 * Math.sin(Math.PI * Math.pow(k, 0.75)), mix(-reach / 2, reach / 2, s)], pitch: mix(0.5, -0.15, s) + 0.75 * Math.sin(Math.PI * Math.min(1, k * 1.35)) };
  };
  const L = foot(0), R = foot(0.5); L.at[0] = 0.085; R.at[0] = -0.085;
  for (const f of [L, R]) f.at[1] = Math.max(f.at[1], (f.pitch ?? 0) > 0 ? SHOE.toe * Math.sin(f.pitch!) : SHOE.heel * Math.sin(-(f.pitch ?? 0))); // a tilted shoe stands on its edge, it doesn't sink
  const a = TAU * (t * RUN.cadence + phase / TAU), bob = 0.022 * Math.cos(2 * (a - TAU * RUN.stance * 0.5) + Math.PI);
  const arm = (s: number, sw: number): P3 => [s * (0.25 - 0.05 * Math.max(0, sw)), 0.73 + 0.09 * Math.max(0, sw) - 0.03 * Math.max(0, -sw), 0.1 + 0.17 * sw];
  const sw = Math.sin(a - 0.5); // arms swing against the legs
  return { hip: [0, 0.555 + bob, 0], lean: 0.13, side: 0.02 * Math.sin(a), yaw: 0.05 * Math.sin(a), head: 0.02, hands: [arm(1, sw), arm(-1, -sw)], feet: [L, R], elbowOut: 0.35 };
}

/** Pedalling. Give it the crank from spinbike.ts so that shoes stay on the pedals. `angle` = the crank's turn. */
export interface BikeFit { hip: P3; crank: [number, number]; /** crank length */ r: number; /** pedal centre from the middle */ pedalX: number; /** sole above the pedal axle */ sole: number; hands: [P3, P3] }
export function spin(angle: number, fit: BikeFit): BodyTargets {
  const foot = (s: number, a: number): Foot => ({ at: [s * fit.pedalX, fit.crank[0] + Math.cos(a) * fit.r + fit.sole, fit.crank[1] + Math.sin(a) * fit.r], pitch: 0.12 + 0.12 * Math.sin(a + 0.4) });
  return { hip: [fit.hip[0] + 0.012 * Math.sin(angle), fit.hip[1] + 0.006 * Math.cos(2 * angle), fit.hip[2]], lean: 0.42, side: 0.03 * Math.sin(angle), yaw: 0, head: 0.05, hands: fit.hands, feet: [foot(1, angle), foot(-1, angle + Math.PI)], elbowOut: 0.55 };
}

/** Standing curls, one arm after the other. The dumbbell axis is X at the bottom and at the top. */
export function curl(t: number, phase = 0): BodyTargets {
  const lift = (o: number) => smooth(0.5 - 0.5 * Math.cos(TAU * (t * 0.42 + phase / TAU + o)));
  const hand = (s: number, k: number): P3 => { const a = mix(0.6, 2.2, k); return [s * 0.3, 0.63 - Math.cos(a) * 0.235 + 0.02 * k, 0.03 + Math.sin(a) * 0.235 + 0.03 * k]; };
  const l = lift(0), r = lift(0.5);
  return { hip: [0, 0.575, 0], lean: -0.02, side: 0.02 * (r - l), yaw: 0, head: 0.04, hands: [hand(1, l), hand(-1, r)], feet: [{ at: [0.14, 0, 0.02], yaw: 0.2 }, { at: [-0.14, 0, 0.02], yaw: -0.2 }], elbowOut: 0.15 };
}

/** Slow squat with a dumbbell held at the chest, for a visitor. */
export function squat(t: number, phase = 0): BodyTargets {
  const k = smooth(0.5 - 0.5 * Math.cos(TAU * (t * 0.3) + phase)), y = mix(0.575, 0.36, k), z = mix(0, -0.14, k), lean = mix(0.02, 0.5, k);
  const c: P3 = [0, y + 0.24 * Math.cos(lean), z + 0.24 * Math.sin(lean) + 0.2];
  return { hip: [0, y, z], lean, side: 0, yaw: 0, head: mix(0.02, 0.12, k), hands: [[0.05, c[1], c[2]], [-0.05, c[1], c[2]]], feet: [{ at: [0.17, 0, 0.04], yaw: 0.35 }, { at: [-0.17, 0, 0.04], yaw: -0.35 }], elbowOut: 0.6, kneeOut: 0.5 };
}

/* ---- yoga ----
   Every movement is a list of key poses. Between them each value follows a smooth curve that never overshoots, and hands travel on
   arcs around the shoulder instead of straight lines, so arms sweep and never cut through the head. */
/** Arm sizes the targets are made for, measured from the hip joint in the trunk's own space. */
export interface ArmFit { /** shoulder: half distance, height */ sx: number; sy: number; /** shoulder to centre of the palm */ reach: number; /** hand when the arms frame the head (out, up, forward): clear of the big head */ over: P3; /** the same for the arm that reaches over in a side bend */ arch: P3; /** half the thickness of a hand: palms meet at the heart */ palm: number }
/** the test figure (arm .50) */ export const FIT_FIGURE: ArmFit = { sx: 0.2, sy: 0.27, reach: 0.5, over: [0.42, 0.7, 0.04], arch: [0.35, 0.69, 0.07], palm: 0.054 };
/** parts/characters (arm .42): for a head of radius .23 with its hair */ export const FIT_CHARACTER: ArmFit = { sx: 0.15, sy: 0.3, reach: 0.415, over: [0.365, 0.645, 0.04], arch: [0.335, 0.615, 0.07], palm: 0.024 };

/* ---- key poses ---- */
type Arm = { /** in the trunk's space from the hip: [out, up, forward] */ t: P3 } | { /** on the ground, in the space of the spot; x = out */ w: P3 };
interface Key { at: number; hip?: P3; lean?: number; side?: number; head?: number; L: Arm; R?: Arm; elbow?: number; knee?: number; feet?: [number, number, number, number, number][] /* x, y, z, pitch, yaw for left, right */ }
type Track = { times: number[]; rows: number[][]; len: number };
/** trunk space to spot space: side bend first, then the lean */
const place = (p: P3, hip: P3, lean: number, side: number): P3 => { const x = p[0] * Math.cos(side) - p[1] * Math.sin(side), y = p[0] * Math.sin(side) + p[1] * Math.cos(side); return [hip[0] + x, hip[1] + y * Math.cos(lean) - p[2] * Math.sin(lean), hip[2] + y * Math.sin(lean) + p[2] * Math.cos(lean)]; };
const unplace = (q: P3, hip: P3, lean: number, side: number): P3 => { const X = q[0] - hip[0], Y = q[1] - hip[1], Z = q[2] - hip[2], y = Y * Math.cos(lean) + Z * Math.sin(lean), z = -Y * Math.sin(lean) + Z * Math.cos(lean); return [X * Math.cos(side) + y * Math.sin(side), -X * Math.sin(side) + y * Math.cos(side), z]; };
/** hand as swing around the shoulder: angle up from hanging, angle to the front, distance */
function swing(p: P3, s: number, fit: ArmFit): number[] { const o = p[0] * s - fit.sx, u = p[1] - fit.sy, f = p[2], r = Math.hypot(o, u, f); return [Math.acos(-u / r), Math.atan2(f, o), Math.min(r, fit.reach * 0.995)]; }
function track(keys: Key[], len: number, fit: ArmFit): Track {
  const rows = keys.map((k) => {
    const hip = k.hip ?? [0, 0, 0], lean = k.lean ?? 0, side = k.side ?? 0;
    const arm = (a: Arm, s: number) => swing("t" in a ? [a.t[0] * s, a.t[1], a.t[2]] : unplace([a.w[0] * s, a.w[1], a.w[2]], hip, lean, side), s, fit);
    return [...hip, lean, side, k.head ?? 0, k.elbow ?? 0.6, k.knee ?? 0.08, ...arm(k.L, 1), ...arm(k.R ?? k.L, -1), ...(k.feet ?? []).flat()];
  });
  return { times: keys.map((k) => k.at), rows, len };
}
/** smooth curve through all keys, looping; flat at turning points and during holds (monotone cubic) */
function sample({ times, rows, len }: Track, t: number): number[] {
  const n = times.length, c = ((t % len) + len) % len; let i = n - 1; while (i > 0 && times[i]! > c) i--;
  const T = (k: number) => times[((k % n) + n) % n]! + Math.floor(k / n) * len, v = (k: number, j: number) => rows[((k % n) + n) % n]![j]!;
  const h = T(i + 1) - T(i), u = (c - T(i)) / h, u2 = u * u, u3 = u2 * u;
  const slope = (k: number, j: number) => { const h0 = T(k) - T(k - 1), h1 = T(k + 1) - T(k), a = (v(k, j) - v(k - 1, j)) / h0, b = (v(k + 1, j) - v(k, j)) / h1; return a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b); };
  return rows[0]!.map((_, j) => (2 * u3 - 3 * u2 + 1) * v(i, j) + (u3 - 2 * u2 + u) * h * slope(i, j) + (3 * u2 - 2 * u3) * v(i + 1, j) + (u3 - u2) * h * slope(i + 1, j));
}
/** a hand that comes near the ground lands on it softly instead of diving in */
const BAND = 0.05, soft = (y: number) => (y >= BAND ? y : y <= -BAND ? 0 : ((y + BAND) * (y + BAND)) / (4 * BAND));
function targets(q: number[], fit: ArmFit, breath: number, sway = 0, floor = -1): BodyTargets {
  const hip: P3 = [q[0]!, q[1]!, q[2]!], lean = q[3]!, side = q[4]! + sway;
  const hand = (k: number, s: number) => { const a = q[k]!, f = q[k + 1]!, r = q[k + 2]!; const p = place([s * (fit.sx + Math.sin(a) * Math.cos(f) * r), fit.sy - Math.cos(a) * r, Math.sin(a) * Math.sin(f) * r], hip, lean, side); p[1] = floor + soft(p[1] - floor); return p; };
  const foot = (k: number) => ({ at: [q[k]!, q[k + 1]!, q[k + 2]!] as P3, pitch: q[k + 3]!, yaw: q[k + 4]! });
  return { hip: [hip[0], hip[1] + breath, hip[2]], lean, side, yaw: 0, head: q[5]!, elbowOut: q[6]!, kneeOut: q[7]!, hands: [hand(8, 1), hand(11, -1)], feet: [foot(14), foot(19)] };
}
const mirror = (b: BodyTargets): BodyTargets => ({
  ...b, hip: [-b.hip[0], b.hip[1], b.hip[2]], side: -b.side, yaw: -b.yaw, hands: [[-b.hands[1][0], b.hands[1][1], b.hands[1][2]], [-b.hands[0][0], b.hands[0][1], b.hands[0][2]]],
  feet: [b.feet[1], b.feet[0]].map((f) => ({ ...f, at: [-f.at[0], f.at[1], f.at[2]] as P3, yaw: -(f.yaw ?? 0) })) as BodyTargets["feet"],
});
const memo = <K extends object, T>(make: (k: K) => T) => { const m = new Map<K, T>(); return (k: K) => { let v = m.get(k); if (!v) m.set(k, (v = make(k))); return v; }; };

/* ---- on the mat ---- */
/** height of a palm that rests on the mat (it lands at + 0.0125) */
const FLOOR = 0.04;
export const SEAT_ROUND = 27;
const seat = memo((fit: ArmFit) => {
  const hip: P3 = [0, 0.095, 0], legs = { hip, knee: 2.2, feet: [[-0.03, 0, 0.15, 0, -1.42], [0.03, 0, 0.275, 0, 1.42]] as Key["feet"] };
  const rest: Arm = { t: [0.265, 0.115, 0.205] }, wide: Arm = { t: [fit.sx + fit.reach * 0.97, fit.sy - 0.02, 0.05] }, over: Arm = { t: fit.over }, arch: Arm = { t: fit.arch };
  const prop: Arm = { w: [0.37, FLOOR, -0.13] }, reach: Arm = { w: [0.13, FLOOR, fit === FIT_FIGURE ? 0.47 : 0.42] }, heart: Arm = { t: [fit.palm, 0.225, 0.2] }, bend = 0.44;
  const near: Arm = { w: [0.66, 0.1, -0.08] }; // on its way to the mat
  return track([
    { at: 0, ...legs, L: rest, head: 0.05 }, { at: 0.8, ...legs, L: rest, head: 0.05 },
    { at: 2.3, ...legs, L: wide, elbow: 0.3, head: -0.03 }, { at: 3.8, ...legs, L: over, elbow: 8, head: -0.08 }, { at: 4.4, ...legs, L: over, elbow: 8, head: -0.08 },
    { at: 5.8, ...legs, side: -0.22, L: wide, R: arch, elbow: 8, head: -0.03 },
    { at: 6.7, ...legs, side: -0.36, L: near, R: arch, elbow: 8 },
    { at: 7.6, ...legs, side: -bend, L: prop, R: arch, elbow: 8, head: 0 }, { at: 8.7, ...legs, side: -bend, L: prop, R: arch, elbow: 8, head: 0 },
    { at: 9.4, ...legs, side: -0.36, L: near, R: arch, elbow: 8 }, { at: 10.2, ...legs, side: -0.2, L: wide, R: arch, elbow: 8, head: -0.03 }, { at: 11.4, ...legs, L: over, elbow: 8, head: -0.06 }, { at: 12.6, ...legs, side: 0.2, L: arch, R: wide, elbow: 8, head: -0.03 },
    { at: 13.5, ...legs, side: 0.36, L: arch, R: near, elbow: 8 }, { at: 14.4, ...legs, side: bend, L: arch, R: prop, elbow: 8, head: 0 }, { at: 15.5, ...legs, side: bend, L: arch, R: prop, elbow: 8, head: 0 }, { at: 16.2, ...legs, side: 0.36, L: arch, R: near, elbow: 8 },
    { at: 17, ...legs, side: 0.22, L: arch, R: wide, elbow: 8, head: -0.03 }, { at: 18.3, ...legs, L: over, elbow: 8, head: -0.08 },
    { at: 20.4, ...legs, lean: 0.66, L: reach, elbow: 0.9, head: 0.62 }, { at: 21.8, ...legs, lean: 0.66, L: reach, elbow: 0.9, head: 0.62 },
    { at: 24, ...legs, L: heart, elbow: 1.1, head: 0.12 }, { at: 25.2, ...legs, L: heart, elbow: 1.1, head: 0.12 },
  ], SEAT_ROUND, fit);
});
/** Cross-legged on the mat, 27 s a round: arms float up over the sides, bend to the left and to the right with one hand on the mat, a forward fold, palms at the heart. */
export function yogaSeat(t: number, phase = 0, fit: ArmFit = FIT_FIGURE): BodyTargets {
  return targets(sample(seat(fit), t + (phase / TAU) * SEAT_ROUND), fit, 0.005 * Math.sin(t * 1.3 + phase), 0, FLOOR);
}

/* ---- the instructor ---- */
export const LEAD_ROUND = 31;
const lead = memo((fit: ArmFit) => {
  const hang: Arm = { t: [fit.sx + 0.07, fit.sy - fit.reach * 0.93, 0.05] }, wide: Arm = { t: [fit.sx + fit.reach * 0.95, fit.sy - 0.01, 0.03] }, over: Arm = { t: fit.over }, heart: Arm = { t: [fit.palm, 0.225, 0.2] };
  const stand: Pick<Key, "hip" | "feet"> = { hip: [0, 0.578, 0], feet: [[0.1, 0, 0, 0, 0.2], [-0.1, 0, 0, 0, -0.2]] };
  // tree: weight on the left leg, the right sole against the calf, knee to the side
  const tree: Pick<Key, "hip" | "feet" | "knee"> = { hip: [-0.035, 0.583, 0], knee: 3, feet: [[0.075, 0, 0, 0, 0.15], [0.004, 0.235, 0.015, 1.35, -1.35]] };
  const lift: Pick<Key, "hip" | "feet" | "knee"> = { hip: [-0.02, 0.582, 0], knee: 1.2, feet: [[0.085, 0, 0, 0, 0.17], [-0.075, 0.11, 0.0, 0.9, -0.8]] };
  // warrior: a long, low stance, the left knee over the foot; the feet step out and back one after the other
  type Legs = Pick<Key, "hip" | "feet" | "knee">; type F = [number, number, number, number, number];
  const L0: F = [0.1, 0, 0, 0, 0.2], L1: F = [0.34, 0, 0, 0, 1.45], Lup: F = [0.22, 0.05, 0.01, 0.12, 0.8], R1: F = [-0.398, 0, 0, 0, -0.15], Rup: F = [-0.25, 0.05, 0.01, 0.12, -0.18];
  const outR: Legs = { hip: [0.035, 0.56, 0], knee: 0.4, feet: [L0, Rup] }, onR: Legs = { hip: [-0.05, 0.505, 0], knee: 0.6, feet: [L0, R1] }, outL: Legs = { hip: [-0.07, 0.49, 0], knee: 1.2, feet: [Lup, R1] };
  const tall: Legs = { hip: [0, 0.48, 0], knee: 1.6, feet: [L1, R1] }, low: Legs = { hip: [0.07, 0.428, 0], knee: 3, feet: [L1, R1] };
  const open: Arm = { t: [fit.sx + fit.reach * 0.55, fit.sy - 0.05, fit.reach * 0.62] }, half: Arm = { t: [fit.sx + fit.reach * 0.68, fit.sy - fit.reach * 0.64, 0.05] };
  return track([
    { at: 0, ...stand, L: hang, elbow: 0.4 }, { at: 0.6, ...stand, L: hang, elbow: 0.4 },
    { at: 2.2, ...stand, L: wide, elbow: 0.3, head: -0.03 }, { at: 3.8, ...stand, L: over, elbow: 4, head: -0.08 },
    { at: 6, ...stand, L: heart, elbow: 1.1, head: 0.05 }, { at: 6.6, ...stand, L: heart, elbow: 1.1, head: 0.05 },
    { at: 7.6, ...lift, L: heart, elbow: 1.1, head: 0.03 }, { at: 8.6, ...tree, L: heart, elbow: 1.1 }, { at: 9.2, ...tree, L: heart, elbow: 1.1 },
    { at: 11, ...tree, L: over, elbow: 4, head: -0.06 }, { at: 13, ...tree, L: over, elbow: 4, head: -0.06 },
    { at: 14.4, ...lift, L: wide, elbow: 0.4 }, { at: 15.8, ...stand, L: heart, elbow: 1.1, head: 0.04 },
    { at: 16.7, ...outR, L: heart, elbow: 1.1, head: 0.04 }, { at: 17.5, ...onR, L: heart, elbow: 1.1, head: 0.02 }, { at: 18.3, ...outL, L: open, elbow: 0.7 }, { at: 19.2, ...tall, L: wide, elbow: 0.4 },
    { at: 21, ...low, L: wide, elbow: 0.3 }, { at: 24, ...low, L: wide, elbow: 0.3 },
    { at: 26, ...tall, L: over, elbow: 4, head: -0.06 }, { at: 27, ...outL, L: over, elbow: 4, head: -0.05 }, { at: 27.9, ...onR, L: wide, elbow: 0.4 }, { at: 28.8, ...outR, L: half, elbow: 0.4 }, { at: 29.7, ...stand, L: hang, elbow: 0.4 },
  ], LEAD_ROUND, fit);
});
/** The instructor stands: arms sweep up, tree, then a long warrior stance with open arms. The next round does the other side. */
export function yogaLead(t: number, fit: ArmFit = FIT_FIGURE): BodyTargets {
  const b = targets(sample(lead(fit), t), fit, 0.003 * Math.sin(t * 1.4), 0.012 * Math.sin(t * 0.9));
  return Math.floor(t / LEAD_ROUND) % 2 ? mirror(b) : b;
}
