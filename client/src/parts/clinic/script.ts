/* What the people and vehicles of the clinic do, as pure functions of time. No three.js scene work in here.
   Two loops run side by side, both taken over from the old game and given walking time in the bigger house:
   - blood pressure, 48 s: normal reading, low reading (the patient faints, lies on the couch with legs up, recovers), high reading (dizzy, medicine, better)
   - incident, 100 s: a visitor loses his temper and pushes a patient; reception calls police and ambulance; the officers take him away,
     the nurse bandages the patient, the ambulance (always driving forwards) takes the patient to hospital; both come back as new visitors. */
import type * as THREE from "three";
import type { Expression, Held, LimbTargets, PersonAction, PersonPose } from "../characters/types";
import type { ClinicRole, Mood } from "./people";

export type P2 = [number, number];
export const LOOP_INCIDENT = 100, LOOP_BP = 48;
const PI = Math.PI;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const smooth = (k: number) => k * k * (3 - 2 * k);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** constant speed with a soft start and stop */
const glide = (u: number, a = 0.1) => (u < a ? (u * u) / (2 * a * (1 - a)) : u > 1 - a ? 1 - ((1 - u) * (1 - u)) / (2 * a * (1 - a)) : (u - a / 2) / (1 - a));

export interface Step {
  /** second in the loop at which this step starts; it lasts until the next one */ t: number;
  /** go to this floor point within `blend` seconds (sitting down, lying down) */ at?: P2;
  /** walk along these points for the whole step */ path?: P2[];
  y?: number; h?: number; pose?: PersonPose; surface?: number; blend?: number;
  action?: PersonAction | null; /** world point for the working hand */ hand?: [number, number, number] | null; mood?: Mood | null; face?: Expression | null;
  hidden?: boolean; bandage?: boolean; wound?: boolean;
  /** lies on the stretcher and moves with it */ ride?: boolean;
  /** walks behind the stretcher: 1 at its foot end, -1 at its head end */ push?: 0 | 1 | -1;
}
type State = Required<Pick<Step, "h" | "pose" | "surface" | "blend" | "hidden" | "bandage" | "wound" | "ride" | "push">> & { action: PersonAction | null; hand: [number, number, number] | null; mood: Mood | null; face: Expression | null };
export interface Leg extends State { i: number; t0: number; t1: number; from: P2; to: P2; y0: number; y1: number; line: Line | null }
export interface Sample { leg: Leg; x: number; y: number; z: number; h: number; moving: boolean }

export class Line {
  private d: number[] = [0]; total = 0;
  constructor(public pts: P2[]) { for (let i = 1; i < pts.length; i++) { this.total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); this.d.push(this.total); } }
  at(s: number): P2 {
    const v = clamp(s, 0, this.total); let i = 1; while (i < this.d.length - 1 && this.d[i]! < v) i++;
    const a = this.pts[i - 1]!, b = this.pts[i] ?? a, w = (this.d[i] ?? 0) - this.d[i - 1]!, k = w > 1e-6 ? (v - this.d[i - 1]!) / w : 0;
    return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  }
  /** direction of travel, looking a little ahead and behind so that corners are round */
  dir(s: number, r = 0.22): P2 { const a = this.at(Math.max(0, Math.min(s - r, this.total - 0.02))), b = this.at(Math.min(this.total, Math.max(s + r, 0.02))), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
}

export class Track {
  legs: Leg[] = [];
  constructor(steps: Step[], public loop: number) {
    let s: State = { h: 0, pose: "stand", surface: 0, blend: 0.7, hidden: false, bandage: false, wound: false, ride: false, push: 0, action: null, hand: null, mood: null, face: null }, at: P2 = steps[0]!.at ?? [0, 0], y = steps[0]!.y ?? 0;
    steps.forEach((q, i) => {
      const { t, at: to, path, y: ny, blend, ...rest } = q; const given = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Partial<State>;
      s = { ...s, ...given, blend: blend ?? 0.7 };
      const end: P2 = path ? path[path.length - 1]! : to ?? at, y1 = ny ?? (path ? 0 : y);
      this.legs.push({ ...s, i, t0: t, t1: steps[i + 1]?.t ?? loop, from: at, to: end, y0: y, y1, line: path ? new Line([at, ...path]) : null }); at = end; y = y1;
    });
  }
  sample(time: number): Sample {
    const t = ((time % this.loop) + this.loop) % this.loop; let leg = this.legs[0]!; for (const l of this.legs) if (l.t0 <= t) leg = l;
    if (leg.line) {
      const s = glide(seg(t, leg.t0, leg.t1)) * leg.line.total, p = leg.line.at(s), d = leg.line.dir(s);
      return { leg, x: p[0], z: p[1], y: 0, h: Math.atan2(d[0], d[1]), moving: true };
    }
    const k = smooth(seg(t, leg.t0, leg.t0 + leg.blend)); return { leg, x: lerp(leg.from[0], leg.to[0], k), z: lerp(leg.from[1], leg.to[1], k), y: lerp(leg.y0, leg.y1, k), h: leg.h, moving: false };
  }
}

/* ------------------------------------------------------------------ what somebody does because one of the two is with them just now; it lies over the script until it is taken away */
export interface Cue { action?: PersonAction | null; mood?: Mood | null; face?: Expression | null; look?: THREE.Vector3 | null; hand?: THREE.Vector3 | null; carry?: Held | null; targets?: LimbTargets | null; h?: number }

/* ------------------------------------------------------------------ vehicles and stretcher */
/** the end of the road: vehicles grow out of nothing beyond the edge of the place, so that nothing pops */
export const ROAD_END = 15.5;
export interface VehicleState { visible: boolean; x: number; scale: number; doors: number; siren: boolean }
const outOf = (u: number) => 1 - (1 - u) * (1 - u), into = (u: number) => u * u;
const vehicle = (c: number, stop: number, a0: number, a1: number, b0: number, b1: number, doors: number): VehicleState => {
  const x = c < b0 ? lerp(ROAD_END, stop, outOf(seg(c, a0, a1))) : lerp(stop, -ROAD_END, into(seg(c, b0, b1)));
  return { visible: c > a0 && c < b1, x, scale: smooth(clamp((ROAD_END - Math.abs(x)) / 3)), doors, siren: c > a0 && c < b1 };
};
export const POLICE_X = -8.5, AMBULANCE_X = -3;
export const policeAt = (t: number) => { const c = t % LOOP_INCIDENT; return vehicle(c, POLICE_X, 29, 35.5, 53.4, 59.5, smooth(seg(c, 35.6, 36.2) * (1 - seg(c, 38.4, 39)) + seg(c, 49, 49.7) * (1 - seg(c, 51.8, 52.6)))); };
export const ambulanceAt = (t: number) => { const c = t % LOOP_INCIDENT; return vehicle(c, AMBULANCE_X, 34, 41.5, 74.6, 81, smooth(seg(c, 41.9, 42.9) * (1 - seg(c, 73.4, 74.2)))); };

const IN: P2[] = [[1.15, 5.3], [-7.4, 5.3], [-8, 4.7], [-8, 1.0], [-8.6, 0.35], [-9.9, 0.35]];
const inLine = new Line(IN), outLine = new Line([...IN].reverse());
const SLOT_X = -1.81, SLOT_Y = 0.55, LANE = 7.5, OUT_X = 1.15;
export interface StretcherState { visible: boolean; x: number; y: number; z: number; /** rotation.y; its head end points to (-sin, -cos) */ turn: number; /** 0 standing .. 1 folded */ fold: number }
export function stretcherAt(t: number): StretcherState {
  const c = t % LOOP_INCIDENT, visible = c > 41.9 && c < 74.2; let x = SLOT_X, z = LANE, y = SLOT_Y, turn = PI / 2, fold = 1;
  if (c < 45.6) { x = lerp(SLOT_X, OUT_X, smooth(seg(c, 43, 44.8))); const k = smooth(seg(c, 44.8, 45.6)); y = SLOT_Y * (1 - k); fold = 1 - k; }
  else if (c < 46.8) { x = OUT_X; z = lerp(LANE, 5.3, smooth(seg(c, 45.6, 46.8))); y = 0; fold = 0; }
  else if (c < 57.8) { const s = glide(seg(c, 46.8, 54.4), 0.08) * inLine.total, p = inLine.at(s), d = inLine.dir(s, 0.55); [x, z] = p; y = 0; fold = 0; turn = Math.atan2(-d[0], -d[1]); }
  else if (c < 68.4) { const s = glide(seg(c, 57.8, 65.6), 0.08) * outLine.total, p = outLine.at(s), d = outLine.dir(s, 0.55); [x, z] = p; y = 0; fold = 0; turn = Math.atan2(d[0], d[1]); }
  else if (c < 69.8) { x = OUT_X; z = lerp(5.3, LANE, smooth(seg(c, 68.4, 69.8))); y = 0; fold = 0; }
  else { const k = smooth(seg(c, 69.8, 70.8)); fold = k; y = SLOT_Y * k; x = lerp(OUT_X, SLOT_X, smooth(seg(c, 70.8, 72.8))); }
  return { visible, x, y, z, turn, fold };
}

/* ------------------------------------------------------------------ the people */
export interface Spot { x: number; y: number; z: number; facing: number }
export type Spots = (name: string) => Spot;
const p = (s: Spot, dx = 0, dz = 0): P2 => [s.x + dx, s.z + dz];

export function makeTracks(spot: Spots): Record<ClinicRole, Track> {
  const E = -PI / 2, W = PI / 2; // looking to -X, +X
  const seatA = spot("waiting-4"), seatB = spot("waiting-3"), seatV = spot("waiting-1"), desk = spot("staff"), ward = spot("ward-desk"), lieA = spot("bed-a-lie");
  const doc = spot("doctor"), pat = spot("consult-patient"), lie = spot("couch-lie"), edge = spot("couch-sit");
  const I = (s: Step[]) => new Track(s, LOOP_INCIDENT), B = (s: Step[]) => new Track(s, LOOP_BP);
  return {
    receptionist: I([
      { t: 0, at: p(desk), h: 0, action: "type" }, { t: 22, action: null, mood: "scared" }, { t: 25, mood: "call", face: "surprised" }, { t: 37, mood: null, face: null }, { t: 41, action: "type" },
    ]),
    visitor: I([
      { t: 0, at: [-6.6, -1.9], h: E, action: "phone" },
      { t: 18, action: null, mood: "shout" },
      { t: 19, path: [[-8, -1.0], [-10.5, -1.25]] }, { t: 21, h: E },
      { t: 22.4, path: [[-8.9, -1.2], [-7.4, -1.5]] }, { t: 24.4, h: E },
      { t: 40.6, mood: "cuffed", h: 0 },
      { t: 44, path: [[-7.9, 0.6], [-8, 2.4], [-8, 5], [-7.95, 8.15]] }, { t: 50.4, hidden: true },
      { t: 88, hidden: false, mood: null, at: [-11.2, 5.4], blend: 0.01, h: W }, { t: 88.2, path: [[-8.4, 5.2], [-8, 4.4], [-8, 1], [-6.6, -1.9]] }, { t: 96, h: E, action: "phone" },
    ]),
    "patient-c": I([
      { t: 0, at: p(seatV), h: W, pose: "sit", surface: seatV.y, action: "phone" },
      { t: 20.3, action: null, mood: "scared" },
      { t: 21.4, at: [-10.15, -0.38], h: W, pose: "sleep", surface: 0.02, blend: 1.1, mood: null, wound: true, face: "surprised" },
      { t: 26, face: "neutral" }, { t: 32, bandage: true, wound: false }, { t: 40, face: "smile" },
      { t: 55.4, at: [-9.9, 0.35], surface: 0.62, blend: 1.3 }, { t: 57.6, ride: true }, { t: 74.2, ride: false, hidden: true },
      { t: 82, hidden: false, bandage: false, pose: "stand", surface: 0, at: [-11.2, 5.4], h: W, blend: 0.01, face: null }, { t: 82.2, path: [[-8.4, 5.1], [-8, 4.4], [-8, 1], [seatV.x + 0.75, seatV.z]] },
      { t: 91, at: p(seatV), h: W, pose: "sit", surface: seatV.y }, { t: 92, action: "phone" },
    ]),
    "patient-a": I([{ t: 0, at: p(seatA), h: W, pose: "sit", surface: seatA.y, action: "read" }, { t: 21, action: null, mood: "scared", face: "surprised" }, { t: 42, mood: null, face: null }, { t: 58, action: "read" }]),
    "patient-b": I([{ t: 0, at: p(seatB), h: W, pose: "sit", surface: seatB.y, action: "phone" }, { t: 21.2, action: null, mood: "scared", face: "surprised" }, { t: 42.5, mood: null, face: null }, { t: 61, action: "phone" }]),
    /* she keeps the desk in the ward (the rounds at the beds are 小鼠's) and runs when somebody is hurt */
    nurse: I([
      { t: 0, at: p(ward), h: ward.facing, pose: "sit", surface: ward.y, action: "type" },
      { t: 21.6, action: null, face: "surprised" },
      { t: 23, pose: "stand", surface: 0, face: null, path: [[-0.78, -1.22], [-2.6, -1.1], [-3.1, 0.15], [-4.9, 0.15], [-8.6, 0.35], [-8.8, -0.6], [-9.3, -1.2], [-10.4, -1.15]] },
      { t: 28.8, at: [-10.5, -1.1], h: 0.1, pose: "crouch", mood: "treat" },
      { t: 54.6, pose: "stand", mood: "grip" }, { t: 55.4, at: [-9.9, -0.38], blend: 1.3 },
      { t: 57.8, mood: null, path: [[-8.6, -0.5], [-7.25, 0.9], [-7.2, 2.5]] }, { t: 60.6, h: 0, mood: "wave" },
      { t: 62.8, mood: null, path: [[-6.2, 0.2], [-3.2, 0.15], [-2.6, -1.1], [-0.78, -1.22], [ward.x - 0.62, ward.z - 0.1]] }, { t: 70.4, at: p(ward), h: ward.facing, pose: "sit", surface: ward.y }, { t: 71.4, action: "type" },
    ]),
    "patient-e": I([{ t: 0, at: p(lieA), h: 0, pose: "sleep", surface: lieA.y, face: "smile" }]),
    "officer-a": I([
      { t: 0, at: [-8.9, 8.25], hidden: true }, { t: 36.2, hidden: false, h: PI }, { t: 36.4, path: [[-8.6, 6], [-8.4, 4.4], [-8.35, 0.5], [-7.85, -1.42]] },
      { t: 40.4, h: W, mood: "grip" }, { t: 44, path: [[-8.32, 0.62], [-8.44, 2.42], [-8.44, 5], [-8.75, 8.2]] }, { t: 50.4, h: 0, mood: null }, { t: 51, hidden: true },
    ]),
    "officer-b": I([
      { t: 0, at: [-7.85, 8.25], hidden: true }, { t: 36.3, hidden: false, h: PI }, { t: 36.6, path: [[-7.65, 6], [-7.55, 4.4], [-7.2, 0.5], [-6.95, -1.42]] },
      { t: 40.6, h: E, mood: "grip" }, { t: 44, path: [[-7.46, 0.58], [-7.55, 2.4], [-7.55, 5], [-7.2, 8.2]] }, { t: 50.4, h: 0, mood: null }, { t: 51.4, hidden: true },
    ]),
    paramedic: I([
      { t: 0, at: [2.45, 7.5], hidden: true }, { t: 43.4, hidden: false, h: E, mood: "grip" }, { t: 44.8, push: 1 },
      { t: 54.4, push: 0, mood: null, at: [-8.6, 0.35], blend: 0.01, h: E }, { t: 54.5, path: [[-9, 1.1], [-9.9, 1.12]] }, { t: 55.4, h: PI, mood: "grip" },
      { t: 56.7, mood: null, path: [[-11, 1.05], [-11.2, 0.35]] }, { t: 57.7, push: -1, mood: "grip" },
      { t: 65.6, push: 0, mood: null, at: [-0.15, 5.3], blend: 0.01 }, { t: 65.7, path: [[0, 4.5], [1.9, 4.45], [2.45, 5.3]] }, { t: 68.4, push: 1, mood: "grip" }, { t: 73.3, push: 0, hidden: true, at: [2.45, 7.5], blend: 0.01 },
    ]),
    /* blood pressure loop */
    "patient-d": B([
      { t: 0, at: p(pat), h: pat.facing, pose: "sit", surface: pat.y, mood: "armOut" },
      { t: 12.4, mood: "dizzy", face: "surprised" },
      { t: 14.2, pose: "stand", surface: 0, path: [[0.86, -8.15], [1.0, -8.95], [2.6, -8.95], [3.18, -7.75]] },
      { t: 17.4, at: p(lie), h: lie.facing, pose: "sleep", surface: lie.y, blend: 1.3, mood: null, face: "sleep" }, { t: 18.7, mood: "legsUp" }, { t: 24.5, face: "smile" }, { t: 26.4, mood: null },
      { t: 27.4, at: p(edge), h: edge.facing, pose: "sit", surface: edge.y, blend: 1.2, face: null }, { t: 28.4, action: "drink" },
      { t: 30.8, action: null, pose: "stand", surface: 0, path: [[3.12, -7.8], [2.6, -8.95], [1.0, -8.95], [0.86, -8.15]] },
      { t: 34, at: p(pat), h: pat.facing, pose: "sit", surface: pat.y }, { t: 34.8, mood: "armOut" },
      { t: 37.6, mood: "dizzy", face: "surprised" }, { t: 40.2, mood: null, action: "drink", face: null }, { t: 43, action: null, mood: "armOut", face: "smile" }, { t: 47.4, face: null },
    ]),
    doctor: B([
      { t: 0, at: p(doc), h: 0, pose: "sit", surface: doc.y, action: "type" },
      { t: 12.6, action: null, pose: "stand", surface: 0, path: [[0.02, -8.95], [0.45, -9.4]] },
      { t: 14.2, path: [[1.6, -9.4], [2.45, -9.35], [2.95, -8.5]] }, { t: 17.4, h: W, mood: "treat" }, { t: 26.4, mood: null },
      { t: 27.2, h: 0.9 }, { t: 30.8, path: [[2.45, -9.4], [0.5, -9.45], [0.04, -8.95], [doc.x + 0.1, doc.z]] }, { t: 34.2, at: p(doc), h: 0, pose: "sit", surface: doc.y }, { t: 34.9, action: "type" },
      { t: 37.4, action: null, mood: "grip", pose: "stand", surface: 0, path: [[0.02, -8.95], [0.72, -8.75]] }, { t: 39.3, h: 1.1 },
      { t: 40.8, mood: null, path: [[0.04, -8.95], [doc.x + 0.1, doc.z]] }, { t: 42.4, at: p(doc), h: 0, pose: "sit", surface: doc.y }, { t: 43.2, action: "type" },
    ]),
  };
}

/* ------------------------------------------------------------------ what the blood pressure monitor shows (numbers and words as in the old game) */
export interface BpState { sys: number; dia: number; pulse: number; status: string; tone: "ok" | "wait" | "alarm"; inflate: number; alarm: boolean; worn: boolean; tag: null | "normal" | "low" | "recover" | "high" | "better" }
export function bloodPressureAt(t: number): BpState {
  const b = t % LOOP_BP, n = Math.floor(t / LOOP_BP), r = (v: number) => Math.round(v), jit = Math.round(Math.sin(t * 17) * 2);
  const ns = 116 + ((n * 7) % 9), nd = 74 + ((n * 5) % 7), ls = 84 + ((n * 3) % 6), ld = 52 + ((n * 2) % 5), hs = 164 + ((n * 5) % 10), hd = 99 + ((n * 3) % 7), gs = 128 + ((n * 3) % 8), gd = 80 + ((n * 2) % 6);
  const up = (a: number) => seg(b, a, a + 2.5) * (1 - seg(b, a + 3.5, a + 4.5)), inflate = up(0.6) + up(9) + up(35) + up(43.2), worn = b < 13.8 || b > 34.6;
  const base = { inflate, worn, alarm: (b > 11.7 && b < 17) || (b > 37.6 && b < 39.4), tag: null as BpState["tag"] };
  const reading = (k: number, s: number, d: number, pulse: number, status: string, tone: BpState["tone"]) => ({ ...base, sys: r(lerp(42, s, k)) + (k < 1 ? jit : 0), dia: r(lerp(28, d, k)), pulse, status: k < 1 ? "量緊…" : status, tone: k < 1 ? ("wait" as const) : tone });
  if (b < 9) return { ...reading(seg(b, 0.6, 3.1), ns, nd, 68 + ((n * 3) % 8), "正常", "ok"), tag: b > 3.4 && b < 7.6 ? "normal" : null };
  if (b < 17) return { ...reading(seg(b, 9, 11.5), ls, ld, 94 + ((n * 4) % 10), "低血壓！", "alarm"), tag: b > 12 && b < 17 ? "low" : null };
  if (b < 35) { const k = seg(b, 18, 26); return { ...base, sys: r(lerp(ls, 104 + ((n * 4) % 7), k)), dia: r(lerp(ld, 66 + ((n * 3) % 6), k)), pulse: r(lerp(96, 78, k)), status: "恢復中", tone: "wait", tag: b > 18.4 && b < 26.4 ? "recover" : null }; }
  if (b < 43.2) { const k = seg(b, 35, 37.5), rest = seg(b, 40.2, 43); return { ...base, sys: r(lerp(lerp(42, hs, k), gs + 14, rest)) + (k < 1 ? jit : 0), dia: r(lerp(lerp(28, hd, k), gd + 9, rest)), pulse: 86 + ((n * 3) % 8), status: k < 1 ? "量緊…" : rest > 0 ? "休息中" : "高血壓！", tone: k < 1 || rest > 0 ? "wait" : "alarm", tag: b > 37.7 && b < 40.6 ? "high" : null }; }
  return { ...reading(seg(b, 43.2, 45.7), gs, gd, 74 + ((n * 2) % 7), "降下來了", "ok"), tag: b > 45.9 ? "better" : null };
}
export const BP_TAGS = { normal: ["血壓正常 ✓", "pine"], low: ["低血壓！暈倒了", "rose"], recover: ["平躺抬腳，慢慢恢復", "denim"], high: ["高血壓！頭好暈", "rose"], better: ["吃藥休息，降下來了", "pine"] } as const;

/** small props of the incident */
export const incidentAt = (t: number) => {
  const c = t % LOOP_INCIDENT;
  return {
    c, puddle: smooth(seg(c, 22.4, 25)) * (1 - smooth(seg(c, 60, 64))), calling: c > 25 && c < 37,
    shout: c > 18.3 && c < 40.4, police: c > 39.4 && c < 43.4, callPolice: c > 25 && c < 31, callAmbulance: c >= 31 && c < 37,
  };
};
