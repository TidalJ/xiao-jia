// @ts-nocheck -- a few names are left unused; runs as is
/* How a person moves. Every pose is one row of numbers, so any pose can blend into any other;
   walking, breathing, looking and what the hands do are laid over it, then arms and legs are solved
   so that hands and feet really reach their points. No allocations while running.

   Spaces: "root" = the character's floor point, +Z ahead. "chest" / "head" = those joints. World only for `at`. */
import * as THREE from "three";
import { onFace, type Face } from "./head";
import { buildProp, type Prop, type PropId } from "./props";
import type { Dims, Joint, Rig } from "./skeleton";
import { bend, GRASP, LATER, laterAct, RELEASE, type Doer } from "./acts";
import { alive, habit, HABIT_LEN, habitsFor, LONG, type Habit } from "./idle";
import { furry, type Furry } from "./near";
import { CONTACT, type ActionOptions, type DrinkVariant, type Expression, type Held as Carried, type LimbTarget, type LimbTargets, type PersonAction, type PersonKind, type PersonPose, type PoseOptions, type Stroke, type WorldAnchor } from "./types";

type V = THREE.Vector3; type Q = THREE.Quaternion;
const { sin, cos, abs, min, max, PI, hypot, sqrt, acos, atan2, exp } = Math;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ease = (k: number) => { k = clamp(k, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const wrap = (a: number) => { a = (a + PI) % (PI * 2); return a < 0 ? a + PI : a - PI; };
/** goes up in `a`, stays, goes down again: 0..1 over a cycle position u 0..1 */
const hold = (u: number, a: number, b: number, c: number, d: number) => sm(a, b, u) * (1 - sm(c, d, u));
const SIDES = [1, -1] as const, LR = ["L", "R"] as const;
const v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion();

/* ---- one row of numbers per pose ---- */
const HP = 0, HQ = 3, SP = 7, CH = 10, NK = 13, HD = 16, FL = 19, FR = 31, ST = 43, HL = 44, HR = 58, EY = 72, LK = 73, N = 74;
/* foot: ankle xyz, turn (quat), knee direction xyz, toe bend, planted (1 = stays put on the floor) */
const F_Q = 3, F_K = 7, F_T = 10, F_P = 11;
/* hand: wrist xyz in chest space, turn (quat), elbow direction xyz, how far `turn` counts (0 = hand follows the forearm), finger curl, thumb curl, forearm twist */
const H_Q = 3, H_E = 7, H_O = 10, H_C = 11, H_T = 12, H_W = 13, HN = 14;
const QUATS = [HQ, FL + F_Q, FR + F_Q, HL + H_Q, HR + H_Q];
type Row = Float64Array;
const row = () => new Float64Array(N);

/* ---- scratch ---- */
const a1 = v3(), a2 = v3(), a3 = v3(), a4 = v3(), a5 = v3(), a6 = v3(), e0 = v3(), e1 = v3(), e2 = v3(), e3 = v3(), m1 = new THREE.Matrix4(), b1 = q4(), b2 = q4(), b3 = q4(), b4 = q4(), eu = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const basis = (q: Q, x: V, y: V, z: V) => q.setFromRotationMatrix(m1.makeBasis(x, y, z));
/** hand turn from where the fingers point and where the palm looks. Left palm rests facing -X, right palm +X */
function handTurn(q: Q, side: number, fx: number, fy: number, fz: number, nx: number, ny: number, nz: number): Q {
  const y = a4.set(-fx, -fy, -fz).normalize(), x = a5.set(nx, ny, nz).multiplyScalar(-side); x.addScaledVector(y, -x.dot(y)).normalize();
  return basis(q, x, y, a6.crossVectors(x, y));
}
function lerpRow(out: Row, a: Row, b: Row, k: number) {
  for (let i = 0; i < N; i++) out[i] = a[i]! + (b[i]! - a[i]!) * k;
  for (const i of QUATS) nlerp(out, a, b, i, i, i, k);
}
function nlerp(out: Row, a: Row, b: Row, o: number, i: number, j: number, k: number) {
  const s = a[i]! * b[j]! + a[i + 1]! * b[j + 1]! + a[i + 2]! * b[j + 2]! + a[i + 3]! * b[j + 3]! < 0 ? -1 : 1;
  let l = 0;
  for (let n = 0; n < 4; n++) { const v = a[i + n]! * (1 - k) + s * b[j + n]! * k; out[o + n] = v; l += v * v; }
  l = 1 / (sqrt(l) || 1); for (let n = 0; n < 4; n++) out[o + n]! *= l;
}
const putQ = (r: Row, i: number, q: Q) => { r[i] = q.x; r[i + 1] = q.y; r[i + 2] = q.z; r[i + 3] = q.w; };
const getQ = (q: Q, r: Row, i: number) => q.set(r[i]!, r[i + 1]!, r[i + 2]!, r[i + 3]!);
const put3 = (r: Row, i: number, x: number, y: number, z: number) => { r[i] = x; r[i + 1] = y; r[i + 2] = z; };

/* ---- poses ---- */
export type InnerPose = PersonPose | "longsit";
const LYING = new Set<InnerPose>(["sleep", "side", "prone"]);
/** habits that hardly move the hands: the next one comes sooner */
const SMALL = new Set<Habit>(["hum", "lookRound", "nod", "drum", "swing", "toes"]);
/** these move the whole body (see react): no habit on top. With any other face people go on as usual */
const STIRRED = new Set<Expression>(["laugh", "scared", "cry", "love", "moved", "excited"]);
/** how far one hop over a rim goes */
const HOP = 0.72;
/** done squatting when they start from standing: the thing is near the floor */
const LOW = new Map<PersonAction, number>([["petCat", 0.64], ["brushCat", 0.64], ["feedCat", 0.64], ["scoopLitter", 0.64], ["loadLaundry", 0.64], ["callCat", 0.64], ["pickUp", 0.46], ["putDown", 0.46], ["wipe", 0.42], ["wand", 0.3]]);
/** not low by themselves: without a point they are done standing */
const LOW_ASKED = new Set<PersonAction>(["pickUp", "putDown", "wipe", "wand"]);
const PET = new Set<PersonAction>(["petCat", "brushCat"]);
const SEATED = new Set<InnerPose>(["sit", "lounge", "tuck", "floor", "crouch", "spa", "longsit"]);
export const isLying = (p: InnerPose) => LYING.has(p);
export const defaultSurface = (p: InnerPose) => (p === "sit" || p === "lounge" || p === "tuck" ? 0.4 : LYING.has(p) || p === "longsit" ? 0.42 : p === "spa" ? 0.12 : 0);

export class PoseBook {
  stroke: Stroke = "free";
  constructor(private d: Dims, private kind: PersonKind) {}
  /** arm hanging from the shoulder: swing to the front, out to the side, elbow bend */
  arm(r: Row, h: number, side: number, swing: number, out: number, bend: number, twist = 0, inward = 0.05) {
    const d = this.d, ux = side * sin(out), uy = -cos(out) * cos(swing), uz = cos(out) * sin(swing), o2 = out - inward - bend * 0.12;
    const fx = side * sin(o2), fy = -cos(o2) * cos(swing + bend), fz = cos(o2) * sin(swing + bend);
    const sx = side * d.shoulderX, sy = d.shoulderY - d.chest, wx = sx + ux * d.upper + fx * d.fore, wy = sy + uy * d.upper + fy * d.fore, wz = uz * d.upper + fz * d.fore;
    put3(r, h, wx, wy, wz);
    put3(r, h + H_E, sx + ux * d.upper - (sx + wx) / 2 + side * 0.012, sy + uy * d.upper - (sy + wy) / 2, uz * d.upper - wz / 2 - 0.02);
    r[h + H_O] = 0; r[h + H_C] = 0.38; r[h + H_T] = 0.15; r[h + H_W] = twist;
    putQ(r, h + H_Q, b4.identity());
  }
  /** hand placed at a chest-space point */
  hand(r: Row, h: number, side: number, p: number[], fingers: number[], palm: number[], elbow: number[], curl = 0.35, thumb = 0.15) {
    put3(r, h, side * p[0]!, p[1]!, p[2]!);
    putQ(r, h + H_Q, handTurn(b4, side, side * fingers[0]!, fingers[1]!, fingers[2]!, side * palm[0]!, palm[1]!, palm[2]!));
    put3(r, h + H_E, side * elbow[0]!, elbow[1]!, elbow[2]!); r[h + H_O] = 1; r[h + H_C] = curl; r[h + H_T] = thumb; r[h + H_W] = 0;
  }
  /** foot: ankle in root space, pitch > 0 lifts the heel, yaw > 0 turns the toes outwards */
  foot(r: Row, f: number, side: number, x: number, y: number, z: number, pitch = 0, yaw = 0.12, knee: [number, number, number] = [0.1, 0, 1], plant = 1, toe = -pitch) {
    put3(r, f, side * x, y, z); eu.set(pitch, side * yaw, 0, "YXZ"); putQ(r, f + F_Q, b4.setFromEuler(eu)); put3(r, f + F_K, side * knee[0], knee[1], knee[2]); r[f + F_T] = toe; r[f + F_P] = plant;
  }
  /** foot given in the space of the hips (lying poses) */
  footH(r: Row, f: number, side: number, p: [number, number, number], point: number, out: number, knee: [number, number, number], q: Q) {
    a1.set(side * p[0], p[1], p[2]).applyQuaternion(q); put3(r, f, r[HP]! + a1.x, r[HP + 1]! + a1.y, r[HP + 2]! + a1.z);
    eu.set(point, side * out, 0, "YXZ"); putQ(r, f + F_Q, b4.setFromEuler(eu).premultiply(q)); a1.set(side * knee[0], knee[1], knee[2]).applyQuaternion(q); put3(r, f + F_K, a1.x, a1.y, a1.z); r[f + F_T] = point > 0.4 ? 0.15 : 0; r[f + F_P] = 0;
  }
  write(r: Row, pose: InnerPose, surface: number) {
    const d = this.d, shu = this.kind === "shu", hb = surface + d.seat, stand = d.hip - 0.002;
    r.fill(0); r[EY] = 1; r[LK] = 1; r[ST] = 0;
    const turn = (x: number, y = 0, z = 0) => { eu.set(x, y, z, "YXZ"); putQ(r, HQ, b3.setFromEuler(eu)); return b3; };
    turn(0);
    const both = (fn: (h: number, f: number, s: number) => void) => { fn(HL, FL, 1); fn(HR, FR, -1); };
    switch (pose) {
      case "stand":
        put3(r, HP, 0, stand, 0); r[SP] = -0.02; r[CH] = 0.03;
        both((h, f, s) => { this.arm(r, h, s, 0.02, shu ? 0.15 : 0.19, 0.24, 0.25); this.foot(r, f, s, shu ? 0.07 : 0.086, d.ankle, 0, 0, shu ? 0.06 : 0.2); });
        break;
      case "sit":
        put3(r, HP, 0, hb, 0); turn(-0.03); r[SP] = 0.05; r[CH] = 0.04; r[HD] = 0.0; r[ST] = 0.27;
        both((h, f, s) => {
          this.hand(r, h, s, [0.105, -0.145, 0.165], [-0.25, -0.22, 1], [-0.1, -1, -0.2], [0.75, -0.5, -0.7], 0.3, 0.1);
          this.foot(r, f, s, shu ? 0.072 : 0.088, d.ankle + (shu ? 0.03 : 0.012), shu ? 0.262 : 0.222, 0.3, shu ? 0.02 : 0.1, [shu ? 0.02 : 0.1, 0.3, 1]);
        });
        break;
      case "lounge":
        put3(r, HP, 0, hb, 0.02); turn(-0.46); r[SP] = 0.0; r[CH] = 0.1; r[NK] = 0.16; r[HD] = 0.12; r[ST] = 0.24;
        this.hand(r, HL, 1, [0.12, -0.17, 0.15], [-0.35, -0.35, 1], [-0.15, -1, -0.3], [0.9, -0.5, -0.5], 0.3, 0.1);
        this.hand(r, HR, -1, [0.05, -0.12, 0.17], [-1, -0.25, 0.25], [0, -0.35, -1], [0.95, -0.45, -0.2], 0.3, 0.1);
        both((_h, f, s) => this.foot(r, f, s, shu ? 0.09 : 0.086, d.ankle + 0.008, shu ? 0.34 : 0.295, 0.1, 0.14, [0.1, 0.55, 1]));
        break;
      case "tuck": case "floor": {
        put3(r, HP, 0, hb, 0); turn(-0.06); r[SP] = 0.08; r[CH] = 0.05; r[NK] = 0.02; r[ST] = 0.04;
        both((h, _f, s) => this.hand(r, h, s, [0.195, -0.055, 0.185], [0.12, -0.5, 0.85], [0, -0.85, -0.5], [0.95, -0.35, -0.35], 0.3, 0.1));
        // shins cross in front, knees out and low, soles turned to the sides
        const leg = (f: number, s: number, x: number, y: number, z: number) => {
          put3(r, f, s * x, surface + y, z);
          const toe = a1.set(-s * 0.72, -0.16, 0.68).normalize(), up = a2.set(s * 0.45, 0.55, 0.62); up.addScaledVector(toe, -up.dot(toe)).normalize();
          basis(b4, a3.crossVectors(up, toe), up, toe); putQ(r, f + F_Q, b4); put3(r, f + F_K, s * 1, 0.28, 0.42); r[f + F_T] = 0; r[f + F_P] = 0;
        };
        leg(FL, 1, -0.035, 0.062, 0.215); leg(FR, -1, -0.045, 0.058, 0.285);
        break;
      }
      case "crouch":
        put3(r, HP, 0, 0.275, -0.075); turn(0.3); r[SP] = 0.2; r[CH] = 0.12; r[NK] = -0.22; r[HD] = -0.22; r[ST] = 0;
        both((h, f, s) => { this.hand(r, h, s, [0.105, -0.025, 0.305], [-0.5, -0.62, 0.6], [-0.3, -0.8, -0.5], [1, -0.05, -0.2], 0.35, 0.15); this.foot(r, f, s, 0.095, d.ankle + 0.045, 0.0, 0.5, 0.3, [0.42, 0.2, 1]); });
        break;
      case "longsit":
        put3(r, HP, 0, hb, 0); turn(-0.3); r[SP] = 0.12; r[CH] = 0.12; r[NK] = 0.05; r[ST] = 0.02;
        both((h, f, s) => { this.hand(r, h, s, [0.2, -0.24, -0.02], [0.2, -0.3, 1], [0, -1, -0.2], [0.8, 0.1, -0.8], 0.2, 0.1); this.foot(r, f, s, 0.08, surface + 0.075, 0.4, -0.1, 0.1, [0.15, 1, 0.3], 0, 0); });
        break;
      case "sleep": {
        put3(r, HP, 0, surface + 0.108, 0); const q = turn(-PI / 2); r[SP] = 0.06; r[CH] = 0.1; r[NK] = 0.3; r[HD] = -0.12; r[HD + 1] = 0.12; r[EY] = 0; r[LK] = 0;
        this.hand(r, HL, 1, [0.035, -0.09, 0.165], [-1, -0.35, 0.05], [0, 0, -1], [0.9, -0.2, -0.55], 0.25, 0.1);
        this.arm(r, HR, -1, 0.06, 0.3, 0.35, 0.3);
        this.footH(r, FL, 1, [0.09, -0.513, -0.018], 0.3, 0.35, [0.25, 0, 1], q); this.footH(r, FR, -1, [0.12, -0.5, -0.02], 0.35, 0.45, [0.9, 0, 0.6], q);
        break;
      }
      case "side": {
        put3(r, HP, 0, surface + 0.138, 0); a1.set(0, -1, 0); a2.set(0, 0, -1); a3.set(1, 0, 0); const q = basis(b3, a1, a2, a3); putQ(r, HQ, q);
        r[SP] = 0.12; r[CH] = 0.1; r[SP + 2] = -0.12; r[CH + 2] = -0.06; r[NK] = 0.1; r[NK + 2] = 0.02; r[HD] = 0.1; r[HD + 2] = 0.05; r[EY] = 0; r[LK] = 0;
        this.hand(r, HL, 1, [-0.03, 0.12, 0.27], [-0.35, 0.75, -0.2], [-0.9, 0, -0.3], [0.2, -0.8, 0.5], 0.4, 0.15);
        this.hand(r, HR, -1, [0.01, -0.05, 0.24], [-0.6, 0.2, 0.7], [-0.7, 0, -0.5], [0.8, -0.5, 0.2], 0.4, 0.15);
        this.footH(r, FL, 1, [0.07, -0.4, 0.0], 0.45, 0, [0, 0.1, 1], q); this.footH(r, FR, -1, [0.05, -0.335, 0.075], 0.5, 0, [0, 0.1, 1], q);
        break;
      }
      case "prone": {
        put3(r, HP, 0, surface + 0.116, 0); a1.set(-1, 0, 0); a2.set(0, 0, -1); a3.set(0, -1, 0); const q = basis(b3, a1, a2, a3); putQ(r, HQ, q);
        r[SP] = -0.05; r[CH] = -0.08; r[NK] = -0.32; r[NK + 1] = 0.45; r[HD] = -0.1; r[HD + 1] = 0.75; r[HD + 2] = 0.05; r[EY] = 0; r[LK] = 0;
        both((h, _f, s) => this.hand(r, h, s, [0.185, 0.245, 0.06], [-0.75, 0.65, 0], [0, 0, 1], [1, -0.25, 0], 0.3, 0.1));
        this.footH(r, FL, 1, [0.09, -0.5, -0.04], 1.15, 0.05, [0.1, 0, 1], q); this.footH(r, FR, -1, [0.09, -0.5, -0.04], 1.15, 0.05, [0.1, 0, 1], q);
        break;
      }
      case "swim": writeSwim(this, r, d, this.stroke, 0, 1); break;
      case "spa":
        put3(r, HP, 0, hb, 0); turn(-0.3); r[SP] = 0.02; r[CH] = 0.04; r[NK] = 0.1; r[HD] = 0.02; r[ST] = 0.02; r[EY] = 1;
        both((h, f, s) => { this.hand(r, h, s, [0.36, 0.085, 0.09], [0.6, -0.15, 1], [0, -1, 0], [0.7, -0.6, -0.7], 0.25, 0.1); this.foot(r, f, s, 0.085, surface + 0.09, 0.36, -0.35, 0.15, [0.2, 1, 0.4], 0, 0); });
        break;
    }
  }
}

/* ---- swimming: the row is written anew every frame ---- */
/** soft bump on a loop, 1 at c, 0 beyond w */
const pulse = (p: number, c: number, w: number) => { let d = abs(((p - c) % 1 + 1.5) % 1 - 0.5); return d < w ? 0.5 + 0.5 * cos((PI * d) / w) : 0; };
const SA: [number, number, number] = [0, 0, 0], SB: [number, number, number] = [0, 0, 0], SC: [number, number, number] = [0, 0, 0], SD: [number, number, number] = [0, 0, 0];
const t3 = (o: [number, number, number], x: number, y: number, z: number) => { o[0] = x; o[1] = y; o[2] = z; return o; };
export function writeSwim(b: PoseBook, r: Row, d: Dims, stroke: Stroke, t: number, I: number) {
  r.fill(0); r[EY] = 1; r[LK] = 0.4; const sy = d.shoulderY - d.chest, L = d.upper + d.fore;
  if (stroke === "free") {
    const c = (t * 0.5 * I) % 1, w = 2 * PI * c, roll = 0.42 * sin(w), air = pulse(c, 0.62, 0.2);
    put3(r, HP, 0, -0.075, 0); eu.set(PI / 2 - 0.02, 0, 0); b3.setFromEuler(eu); b3.multiply(b2.setFromAxisAngle(Y, -roll * 0.6)); putQ(r, HQ, b3);
    r[SP + 1] = -roll * 0.35; r[CH + 1] = -roll * 0.5; r[SP] = -0.06; r[CH] = -0.06; r[NK] = -0.24; r[HD] = -0.16; r[NK + 1] = roll * 0.6 + air * 0.55; r[HD + 1] = roll * 0.4 + air * 0.6;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, h = i ? HR : HL, f = i ? FR : FL, p = (c + (i ? 0.5 : 0)) % 1;
      // 0 entry, 0.12 to 0.55 pull under the body, 0.55 to 1 recovery over the water with a high elbow
      const pull = sm(0.08, 0.56, p), rec = sm(0.56, 0.98, p), a = p < 0.56 ? PI * pull : PI + PI * rec, over = sin(PI * rec), under = sin(PI * pull), R = L * (0.985 - 0.2 * under - 0.3 * over);
      b.hand(r, h, s, t3(SA, d.shoulderX * (1 - 0.35 * under) + 0.1 * over, sy + R * cos(a), max(-0.13, R * sin(a) * 0.95)), t3(SB, 0.1 - 0.2 * under, cos(a - 0.35), sin(a - 0.35) + 0.15), t3(SC, -0.15, -0.3 - 0.4 * under, 0.6), t3(SD, 1, 0.25, p < 0.56 ? 0.1 : -0.95), 0.12, 0.05);
      const k = sin(w * 3 + (i ? PI : 0)); b.footH(r, f, s, t3(SA, 0.055, -0.5 + 0.012 * abs(k), -0.005 + 0.065 * k), 1.0 + 0.2 * k, -0.1, t3(SB, 0.05, 0, 1), b3);
    }
  } else if (stroke === "breast") {
    const c = (t * 0.46 * I) % 1, out = pulse(c, 0.3, 0.2), breath = pulse(c, 0.46, 0.2), tuck2 = pulse(c, 0.62, 0.2), kick = pulse(c, 0.78, 0.13), glide = 1 - max(out, breath, tuck2 * 0.8);
    put3(r, HP, 0, -0.085 - 0.03 * breath, 0); eu.set(PI / 2 - 0.08 - 0.17 * breath, 0, 0); b3.setFromEuler(eu); putQ(r, HQ, b3); r[SP] = -0.08 - 0.12 * breath; r[CH] = -0.05 - 0.1 * breath; r[NK] = -0.3 - 0.12 * breath; r[HD] = -0.18 - 0.14 * breath;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1; const x = 0.045 + 0.235 * out + 0.03 * breath, y = sy + L * (0.96 * glide + 0.72 * out * (1 - glide) + 0.32 * breath * (1 - out) * (1 - glide)), z = 0.03 + 0.12 * out + 0.17 * breath;
      b.hand(r, i ? HR : HL, s, t3(SA, x, y, z), t3(SB, -0.1 + 0.35 * out - 0.5 * breath, 1, 0.1 + 0.2 * out), t3(SC, 0.3 * out - 0.4 * breath, -0.2, 0.85), t3(SD, 1, -0.55 * breath, 0.25), 0.12, 0.05);
      b.footH(r, i ? FR : FL, s, t3(SA, 0.035 + 0.09 * tuck2 + 0.22 * kick, -0.51 + 0.24 * tuck2 + 0.07 * kick, -0.01 - 0.17 * tuck2 - 0.03 * kick), 1.15 - 1.1 * max(tuck2, kick), 0.9 * max(tuck2, kick), t3(SB, 0.15 + 0.85 * max(tuck2, kick), 0, 1 - 0.3 * tuck2), b3);
    }
  } else if (stroke === "float") {
    const q = sin(t * 0.9), k = t * 2.4;
    put3(r, HP, 0, -0.06 + 0.008 * q, 0); a1.set(-1, 0, 0); a2.set(0, 0.06, 1).normalize(); a3.crossVectors(a1, a2); basis(b3, a1, a2, a3); b3.multiply(b2.setFromAxisAngle(Y, 0.05 * sin(t * 0.5))); putQ(r, HQ, b3); r[SP] = -0.03; r[CH] = -0.04; r[NK] = 0.05; r[HD] = 0.02; r[HD + 1] = 0.12 * sin(t * 0.37); r[EY] = sin(t * 0.42) > 0.35 ? 0 : 1;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; b.hand(r, i ? HR : HL, s, t3(SA, 0.415 + 0.012 * cos(k), sy + 0.05 + 0.02 * sin(k + i), 0.0), t3(SB, 1, 0.25, 0.1 * sin(k)), t3(SC, 0, -0.35, -1), t3(SD, 0.1, -1, -0.6), 0.2, 0.05); b.footH(r, i ? FR : FL, s, t3(SA, 0.13, -0.49, -0.015 + 0.012 * sin(k * 0.8 + i * PI)), 0.85, 0.35, t3(SB, 0.35, 0, 1), b3); }
  } else {
    const w = t * 4.4 * I, up = 0.014 * sin(w * 2);
    put3(r, HP, 0, -0.475 + up, 0); eu.set(0.08, 0.05 * sin(w * 0.5), 0); b3.setFromEuler(eu); putQ(r, HQ, b3); r[SP] = 0.04; r[NK] = -0.1; r[HD] = -0.06; r[LK] = 1;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, k = w * 0.7 + (i ? 0.6 : 0), g = w + (i ? PI : 0); b.hand(r, i ? HR : HL, s, t3(SA, 0.27 + 0.07 * sin(k), 0.0, 0.2 + 0.02 * cos(k)), t3(SB, 0.75 + 0.2 * sin(k), 0.02, 0.8), t3(SC, 0.3 * cos(k), -1, 0.1), t3(SD, 0.75, -0.6, -0.6), 0.2, 0.05); b.footH(r, i ? FR : FL, s, t3(SA, 0.13 + 0.06 * cos(g), -0.39 + 0.05 * sin(g), 0.03 + 0.08 * cos(g)), 0.5 + 0.3 * sin(g), 0.4, t3(SB, 0.6, 0, 1), b3); }
  }
}

/* ---- what an action asks for in one frame ---- */
const SIDEWAYS = [0, 4, 5, 7, 8, 10, 11, 13, 14];
class Ask {
  /* per hand: 0 left, 1 right */
  on = [false, false]; space = [0, 0]; // 0 chest, 1 head, 2 root
  p = [v3(), v3()]; tip = [v3(), v3()]; f = [v3(), v3()]; n = [v3(), v3()]; e = [v3(), v3()]; curl = [0, 0]; thumb = [0, 0]; follow = [false, false];
  /* laid over the pose: hips x y z, hips pitch yaw roll, spine 3, chest 3, neck+head 3 */ add = new Float64Array(15);
  look = 1; eyes = 1; smile = NaN; mouth = 0; brow = 0; ex = 0; ey = 0;
  /** how much each hand follows the action; how far the whole body steps, feet too (root space) */ w = [1, 1]; mx = 0; mz = 0;
  /* feet moved by the action: ankle and turn in root space, knee direction */ fOn = [false, false]; fp = [v3(), v3()]; fq = [q4(), q4()]; fk = [v3(), v3()]; leg = NaN;
  /** sole point, pitch (heel up > 0) and turn of a foot */
  sole(i: number, x: number, y: number, z: number, pitch: number, yaw: number, kx: number, ky: number, kz: number, ankle: number) {
    this.fOn[i] = true; eu.set(pitch, yaw, 0, "YXZ"); this.fq[i]!.setFromEuler(eu); this.fk[i]!.set(kx, ky, kz); this.fp[i]!.set(0, ankle, -0.055).applyQuaternion(this.fq[i]!).add(a6.set(x, y, z));
  }
  reset() { this.w[0] = this.w[1] = 1; this.mx = this.mz = 0; this.fOn[0] = this.fOn[1] = false; this.leg = NaN; this.on[0] = this.on[1] = false; this.follow[0] = this.follow[1] = false; this.add.fill(0); this.look = 1; this.eyes = 1; this.smile = NaN; this.mouth = 0; this.brow = 0; this.ex = this.ey = 0; }
  foot(i: number, x: number, y: number, z: number, pitch: number) { this.fOn[i] = true; eu.set(pitch, 0, 0, "YXZ"); this.fq[i]!.setFromEuler(eu); this.fk[i]!.set(i ? -0.05 : 0.05, 0.4, 1); this.fp[i]!.set(x, y, z); }
  /** the other hand does it: the working hand is full. Points in the world stay where they are */
  swap(world: boolean) {
    const i = this.on[1] ? 1 : 0, j = 1 - i, flip = (v: V) => { v.x = -v.x; }; this.on[j] = true; this.on[i] = false; this.space[j] = this.space[i]!; this.curl[j] = this.curl[i]!; this.thumb[j] = this.thumb[i]!; this.follow[j] = this.follow[i]!; this.w[j] = this.w[i]!; this.w[i] = 1;
    this.p[j]!.copy(this.p[i]!); if (!(world && this.space[i] === 2)) flip(this.p[j]!); this.tip[j]!.copy(this.tip[i]!); this.f[j]!.copy(this.f[i]!); this.n[j]!.copy(this.n[i]!); this.e[j]!.copy(this.e[i]!); flip(this.tip[j]!); flip(this.f[j]!); flip(this.n[j]!); flip(this.e[j]!);
    for (const k of SIDEWAYS) this.add[k] = -this.add[k]!;
  }
  /** side 1 = left, -1 = right; x values are given for the left side and mirrored. tip: the point of the hand (hand space) that has to be at p */
  hand(side: number, space: number, x: number, y: number, z: number, fx: number, fy: number, fz: number, nx: number, ny: number, nz: number, ex: number, ey: number, ez: number, curl: number, thumb = 0.3, tx = 0, ty = 0, tz = 0) {
    const i = side > 0 ? 0 : 1; this.on[i] = true; this.space[i] = space; this.p[i]!.set(side * x, y, z); this.f[i]!.set(side * fx, fy, fz); this.n[i]!.set(side * nx, ny, nz); this.e[i]!.set(side * ex, ey, ez); this.curl[i] = curl; this.thumb[i] = thumb; this.tip[i]!.set(-side * tx, ty, tz);
  }
}
type Mount = { id: PropId; on: "handL" | "handR" | "chest" | "head" | "hips" | "root"; at?: [number, number, number]; rot?: [number, number, number]; size?: number; /** only while standing / only while seated */ };
/** middle of the closed fist in hand space (left hand; the right one is mirrored) */
const GRIP: [number, number, number] = [0.024, -0.058, 0.004];
const ALONG = PI / 2; // tool runs on in the direction of the fingers instead of out past the thumb

const BOWL: Mount = { id: "bowl", on: "handL", at: [0.016, -0.062, 0.002], rot: [0, 0, -PI / 2] };
const MOUNTS: Partial<Record<PersonAction, Mount[]>> = {
  phone: [{ id: "phone", on: "chest", at: [0, 0.045, 0.262], rot: [0.5, 0, 0] }],
  read: [{ id: "book", on: "chest", at: [0, 0.03, 0.265], rot: [0.55, 0, 0] }],
  drink: [{ id: "cup", on: "handR", rot: [ALONG, 0, 0] }],
  eat: [{ id: "chopsticks", on: "handR", rot: [1.25, 0, 0] }, BOWL],
  breakfast: [{ id: "cup", on: "handR", rot: [ALONG, 0, 0] }],
  gamepad: [{ id: "gamepad", on: "chest", at: [0, -0.06, 0.262], rot: [-0.35, 0, 0] }],
  remote: [{ id: "remote", on: "handR", rot: [ALONG, 0, 0] }],
  chop: [{ id: "knife", on: "handR", rot: [1.05, 0, 0] }, { id: "veg", on: "root" }],
  washVeg: [{ id: "veg", on: "handL", rot: [0, 0, 0] }],
  stir: [{ id: "spatula", on: "handR", rot: [1.2, 0, 0] }],
  scoopRice: [{ id: "riceScoop", on: "handR", rot: [1.2, 0, 0] }, BOWL],
  serve: [{ id: "dish", on: "chest", at: [0, -0.045, 0.285] }],
  dishes: [{ id: "sponge", on: "handR", rot: [0, 0, -PI / 2] }, { id: "plate", on: "handL", rot: [ALONG, 0, 0] }],
  carry: [{ id: "laundry", on: "chest", at: [0, -0.05, 0.27] }],
  brushTeeth: [{ id: "toothbrush", on: "handR", rot: [ALONG, 0, -1.2], size: 1.3 }, { id: "mouthFoam", on: "head" }],
  washFace: [{ id: "handFoam", on: "handL", at: [0, 0, 0] }],
  toner: [], cream: [{ id: "cream", on: "handL", rot: [ALONG, 0, 0], size: 1.25 }],
  washHands: [{ id: "handFoam", on: "handL", at: [0, 0, 0] }],
  washHair: [{ id: "hairFoam", on: "head" }],
  scrubBody: [{ id: "loofah", on: "handR" }],
  scrubBack: [{ id: "handFoam", on: "handL", at: [0, 0, 0] }],
  towelDry: [{ id: "handTowel", on: "head" }],
  hangLaundry: [{ id: "shirt", on: "chest" }],
  loadLaundry: [{ id: "laundry", on: "chest", at: [0, -0.05, 0.27] }],
  tissue: [{ id: "roll", on: "handL", rot: [ALONG, 0, 0] }, { id: "paperSheet", on: "handR", rot: [0.9, 0, 0] }],
  tvTissue: [{ id: "paperSheet", on: "handR", rot: [0.9, 0, 0] }],
  callEar: [{ id: "phone", on: "handR", rot: [0.35, 0, 0.25] }],
  callVideo: [{ id: "phone", on: "chest", at: [0, 0.14, 0.3], rot: [0.28, 0, 0] }],
  callRing: [{ id: "phone", on: "chest", at: [0, 0.02, 0.27], rot: [0.5, 0, 0] }],
  dumbbell: [{ id: "dumbbell", on: "handL" }, { id: "dumbbell", on: "handR" }],
  hoop: [{ id: "hoop", on: "root" }],
  feedCat: [{ id: "catFood", on: "handR", rot: [ALONG, 0, 0] }],
  brushCat: [{ id: "catBrush", on: "handR", rot: [ALONG, 0, PI / 2] }],
  wand: [{ id: "wand", on: "handR", rot: [0.9, 0, 0] }],
  scoopLitter: [{ id: "litterScoop", on: "handR", rot: [1.25, 0, 0] }],
  applyCupping: [{ id: "cuppingCup", on: "handR", rot: [ALONG, 0, 0], size: 1.2 }],
  wipe: [{ id: "wipeCloth", on: "handR", at: [0.021, -0.066, 0] }],
  waterPlant: [{ id: "wateringCan", on: "handR" }],
  writeNote: [{ id: "clipboard", on: "chest", at: [0, -0.02, 0.222], rot: [1.0, 0, 0] }, { id: "pen", on: "handR", rot: [0.95, 0, 0] }],
  giveCup: [{ id: "cup", on: "handR", rot: [ALONG, 0, 0] }],
  checkTemp: [{ id: "thermometer", on: "handR", rot: [ALONG, 0, 0] }],
  stethoscope: [{ id: "scopeNeck", on: "chest" }, { id: "scopeDisc", on: "handR", at: [0.02, -0.092, 0.01] }],
  bandage: [{ id: "bandageRoll", on: "handR", rot: [ALONG, 0, 0] }],
};

/* ---- things carried about ---- */
type Hold = readonly [p: number[], fingers: number[], palm: number[], elbow: number[], curl: number, thumb: number];
interface Carry { m: Mount; L?: Hold; R?: Hold; /** arm hangs and swings a little */ hang?: boolean; /** actions that use this very thing */ own: readonly PersonAction[] }
const HUG_L: Hold = [[0.115, -0.1, 0.17], [-0.92, 0.1, 0.12], [-0.1, 0.25, -1], [0.9, -0.5, -0.35], 0.35, 0.2];
const HANG: Hold = [[0.215, -0.25, 0.015], [0.04, -1, 0.05], [-1, 0, 0], [0.55, 0.1, -0.8], 1.1, 0.75];
const LOAD: Hold = [[0.135, -0.105, 0.215], [-0.35, 0.05, 0.95], [-0.8, 0.55, 0], [0.6, -0.8, -0.35], 0.5, 0.1];
const CARRY: Record<Carried, Carry> = {
  cup: { m: { id: "cup", on: "handR", rot: [ALONG, 0, 0] }, R: [[0.13, -0.03, 0.2], [-0.32, 0.03, 0.95], [-0.95, 0, -0.2], [0.75, -0.7, -0.15], 0.95, 0.75], own: ["drink", "giveCup"] },
  plate: { m: { id: "dish", on: "chest", at: [0, -0.045, 0.285] }, L: [[0.1, -0.085, 0.225], [-0.3, 0.05, 0.95], [-0.35, 0.95, 0], [0.6, -0.8, -0.35], 0.25, 0.1], R: [[0.1, -0.085, 0.225], [-0.3, 0.05, 0.95], [-0.35, 0.95, 0], [0.6, -0.8, -0.35], 0.25, 0.1], own: ["serve"] },
  bowl: { m: BOWL, L: [[0.095, -0.03, 0.21], [-0.45, 0.08, 0.9], [0.05, 1, -0.1], [0.8, -0.7, -0.1], 0.45, 0.35], own: ["eat", "scoopRice"] },
  basket: { m: { id: "basket", on: "chest", at: [0, -0.075, 0.262] }, L: LOAD, R: LOAD, own: ["carry"] },
  laundry: { m: { id: "laundry", on: "chest", at: [0, -0.05, 0.27] }, L: LOAD, R: LOAD, own: ["carry", "loadLaundry"] },
  towel: { m: { id: "towelFold", on: "chest", at: [0.02, -0.052, 0.2], rot: [0.06, 0.1, 0] }, L: [[0.055, -0.108, 0.195], [-1, 0.02, 0.2], [0, 1, -0.05], [0.85, -0.5, -0.4], 0.12, 0.1], own: ["towelDry"] },
  book: { m: { id: "bookShut", on: "chest", at: [0.045, -0.055, 0.158], rot: [0.08, 0.12, 0.12] }, L: HUG_L, own: ["read"] },
  bag: { m: { id: "bag", on: "handR" }, R: HANG, hang: true, own: [] },
  phone: { m: { id: "phone", on: "handR", at: [0.021, -0.075, 0.002], rot: [PI, -PI / 2, 0] }, R: [[0.15, -0.095, 0.17], [-0.3, 0.45, 0.8], [-0.75, 0.5, -0.3], [0.8, -0.6, -0.35], 0.6, 0.4], own: ["phone", "callEar", "callVideo", "callRing"] },
  clipboard: { m: { id: "clipboard", on: "chest", at: [0.045, -0.045, 0.152], rot: [0.08, 0.12, 0.1] }, L: HUG_L, own: ["writeNote"] },
  medicine: { m: { id: "medicine", on: "handR", rot: [ALONG, 0, 0] }, R: [[0.13, -0.045, 0.2], [-0.35, 0.03, 0.95], [-0.95, 0, -0.2], [0.75, -0.7, -0.15], 0.85, 0.7], own: [] },
  catFood: { m: { id: "catFood", on: "handR", rot: [ALONG, 0, 0] }, R: [[0.125, -0.05, 0.19], [-0.25, 0.05, 0.95], [-0.95, 0, -0.1], [0.75, -0.7, -0.2], 0.9, 0.5], own: ["feedCat"] },
  catBrush: { m: { id: "catBrush", on: "handR", rot: [ALONG, 0, PI / 2] }, R: [[0.165, -0.135, 0.14], [-0.2, -0.25, 0.9], [-0.6, -0.8, 0], [0.75, -0.4, -0.5], 0.95, 0.4], own: ["brushCat"] },
  wateringCan: { m: { id: "wateringCan", on: "handR" }, R: [[0.235, -0.235, 0.02], [0.03, -1, 0.02], [-1, 0, 0], [0.6, 0.1, -0.75], 1.05, 0.75], hang: true, own: ["waterPlant"] },
};
/** everybody who moves: the two find each other here, the nurse finds the head end of a bed */
const folk = new Set<Motion>();

/** where a tool's working end is, in hand space of the left hand (x mirrored for the right): the grip plus the turned tool */
const end = (z: number, turn: number, toPalm = 0): [number, number, number] => [GRIP[0] + toPalm, GRIP[1] - z * sin(turn), GRIP[2] + z * cos(turn)];
const TIP = { chopsticks: end(0.15, 1.25), spatula: end(0.185, 1.2), riceScoop: end(0.165, 1.2), toothbrush: end(0.12, ALONG, 0.018), litterScoop: end(0.115, 1.25), catBrush: end(0.078, ALONG, 0.024) };

/** at the trouser pocket */
const PKH: [number[], number[], number[], number[]] = [[0.19, -0.225, -0.01], [-0.12, -1, 0.12], [-0.95, 0, -0.2], [0.8, 0.15, -0.65]], PK = row();
/** small things that come out of a pocket and go back there when nobody brought them along */
const POCKET = new Set<PersonAction>(["phone", "read", "gamepad", "remote", "drink", "callEar", "callRing", "callVideo", "tvTissue", "cream", "wand", "brushCat", "feedCat", "writeNote", "giveCup", "checkTemp", "stethoscope", "bandage", "wipe"]);
const PALM: [number, number, number] = [0.018, -0.07, 0], ZERO: [number, number, number] = [0, 0, 0];
interface Held { prop: Prop; m: Mount; k: number; want: number; p: V; q: Q }
interface Foot { x: number; z: number; yaw: number; u: number; dur: number; fx: number; fz: number; fyaw: number; tx: number; tz: number; tyaw: number; lift: number; rx: number; ry: number; rz: number; rp: number; rt: number; ox: number; oy: number; oz: number; op: number; ot: number }
const foot = (): Foot => ({ x: 0, z: 0, yaw: 0, u: 1, dur: 0.26, fx: 0, fz: 0, fyaw: 0, tx: 0, tz: 0, tyaw: 0, lift: 0.045, rx: 0, ry: 0, rz: 0, rp: 0, rt: 0, ox: 0, oy: 0, oz: 0, op: 0, ot: 0 });
interface Step { pose: InnerPose; surface: number; x: number; z: number; yaw: number; dur: number; kind: "turn" | "move" | "swing" | "hop" | "ease" }

export interface MotionOptions { phase?: number; scaleProps?: boolean; /** 小團 or 小鼠 themselves, not somebody in the background */ main?: boolean }

/** done once, then the eyes go on */
const ONCE = new Map<PersonAction, number>([["pickUp", 0.85], ["putDown", 0.9], ["pushDoor", 1.2], ["slideDoor", 1.3], ["openWindow", 1.5]]);
const PAIR = new Set<PersonAction>(["hug", "holdHands", "highFive", "giveCup"]);

export class Motion implements Doer {
  pose: PersonPose = "stand"; action: PersonAction | null = null; expression: Expression | null = null;
  /** seconds this character has lived; each has its own phase so that the two never move in step */ t = 0;
  yaw = 0; busy = false;
  /** joints in root space, valid after update */ headPos = v3(); headQ = q4(); chestPos = v3(); chestQ = q4(); hipsPos = v3(); hipsQ = q4();
  /** how wide the body is (weight), 1 = as modelled */ girth = 1; private girthGoal = 1;
  jump = 0; walking = false;
  private inner: InnerPose = "stand"; private surface = 0; private book: PoseBook;
  private P = row(); private seatWas = 0; private wasPose: InnerPose = "stand"; private from = row(); private to = row(); private k = 1; private dur = 0.7; private lean = 0;
  private ask = new Ask(); private hands = row(); private handsFrom = row(); private add = new Float64Array(23); private addFrom = new Float64Array(23); private addNow = new Float64Array(23); private ak = 1; private adur = 0.35;
  private at = v3(); private hasAt = false; private I = 1; private at0 = 0; private drink: DrinkVariant = "coffee"; private leanAt = 0;
  private held: Held[] = []; private cache = new Map<string, Prop>();
  private feet = [foot(), foot()]; private phase = 0; private w = 0; private v = 0; private wasWalking = false; private roll = 0; private yawRate = 0; private yv = 0; private lead = 0; private arc = 0; private px = 0; private pv = 0; private by = 0; private bv = 0; /** little hop after a tap: seconds since, -1 none */ hopT = -1; private settle = 0;
  private steps: Step[] = []; private sk = 0; private sx = 0; private sz = 0; private sy = 0; private last: WorldAnchor | null = null; private edgeX = 0; private edgeZ = 0; private outYaw = 0;
  private lookP = v3(); private hasLook = false; private lx = 0; private ly = 0; private wx = 0; private wy = 0; private wNext = 1; private eyeX = 0; private eyeY = 0;
  private blink = 2; private blinkK = 0; private ph: number; private noise = 1;
  private base = row(); private stood = 1; private loose = 1;
  private fresh = true; private autoLow = false; private targets: LimbTargets | null = null; private limbs = 0;
  /** little habits while nothing else is going on */ private fidget: Habit | null = null; private lastFidget: Habit | null = null; private fidgetT = 0; private nextFidget = 3; private glance = 0;

  /* things carried */
  carry: Carried | null = null; private hung: Carried | null = null; private ck = [0, 0]; private crow = row(); private stow = false; private late = false;
  /* asked for while still walking or turning: starts once they stand */ private waiting = false; private waited = 0; private blendIn = 0.35;
  mate = { on: false, x: 0, z: 0, d: 0, u: -1, sits: false }; readonly main: boolean; private gap = [0, 0];

  constructor(public rig: Rig, public root: THREE.Group, public kind: PersonKind, public face: Face | null, o: MotionOptions = {}) {
    this.main = !!o.main; folk.add(this);
    this.ph = o.phase ?? (kind === "shu" ? 1.7 : 0); this.t = this.ph * 3; this.noise = 7 + this.ph * 1000; this.blink = 0.8 + this.rnd() * 3.4;
    this.book = new PoseBook(rig.dims, kind); this.book.write(this.to, "stand", 0); this.from.set(this.to); this.P.set(this.to); this.base.set(this.to); this.hands.set(this.to); this.handsFrom.set(this.to);
  }
  private rnd() { this.noise = (this.noise * 16807) % 2147483647; return (this.noise % 10000) / 10000; }

  /* ---- commands ---- */
  setPose(pose: PersonPose, o: PoseOptions = {}) {
    if (this.busy && pose === this.pose) return;
    this.autoLow = false; if (o.stroke) this.book.stroke = o.stroke;
    this.steps.length = 0; this.busy = false; this.pose = pose; this.go(pose, o.surface ?? defaultSurface(pose), o.blend ?? 0.7);
  }
  private go(pose: InnerPose, surface: number, blend: number) {
    const was = this.inner; this.from.set(this.base); this.inner = pose; this.seatWas = was === "stand" ? surface : this.surface; this.wasPose = was; this.surface = surface; this.book.write(this.to, pose, surface); this.k = blend <= 0 ? 1 : 0; this.dur = max(0.01, blend);
    if (blend <= 0) { this.P.set(this.to); this.base.set(this.to); }
    if (blend > 0 && !this.fresh && this.lastP) { this.reblend(clamp(blend * 0.6, 0.25, 0.55)); this.wasOn[0] = this.wasOn[1] = false; } // an action may look different in the new pose
    const up = (p: InnerPose) => p === "stand"; this.lean = up(was) !== up(pose) && (SEATED.has(was) || SEATED.has(pose)) ? 1 : 0;
  }
  setAction(a: PersonAction | null, o: ActionOptions = {}) {
    const had = this.hasAt; this.hasAt = !!o.at; if (a && a === this.action && !this.fresh && (o.blend ?? 1) > 0 && (had !== this.hasAt || (o.at && this.at.distanceToSquared(o.at) > 0.02))) this.reblend(0.35); // the same thing somewhere else
    if (o.at) this.at.copy(o.at);
    this.I = o.intensity ?? 1; const drink = o.drink ?? (this.carry === "cup" || a !== "drink" ? this.drink : "coffee"); this.targets = o.targets ?? null;
    const T = o.targets, limbs = T ? (T.handL ? 1 : 0) + (T.handR ? 2 : 0) : 0; if (limbs !== this.limbs && a === this.action && !this.fresh && (o.blend ?? 1) > 0) this.reblend(0.4); this.limbs = limbs; // takes hold of something, or lets go
    if (a === this.action && drink === this.drink) return;
    this.action = a; this.drink = drink; this.at0 = this.t; this.fidget = null; this.nextFidget = 2 + this.rnd() * 4; this.blendIn = o.blend ?? 0.35; this.stow = this.late = false;
    this.waiting = !!a && this.blendIn > 0 && !this.fresh && this.inner === "stand" && !this.busy && (this.v > 0.35 || abs(this.yawRate) > 1.2); this.waited = 0;
    const old = this.equipped; this.lateOwn = a === "putDown" && old === "dumbbell" && this.blendIn > 0; this.reblend(this.blendIn); this.outT = 0; this.inT = 0;
    if (this.blendIn > 0 && old && POCKET.has(old) && !this.carry && !this.busy) { this.outT = this.t; this.pocketI = old === "cream" ? 0 : 1; }
    this.equip(this.blendIn === 0);
  }
  private equipped: PersonAction | null = null;
  /** The dumbbells go back to the rack in the hands. */
  private lateOwn = false;
  /** Something in the hands besides the action's own things. Stays there while walking, standing and sitting. */
  setCarry(h: Carried | null) {
    if (h === this.carry) return; const u = this.t - this.at0; this.carry = h;
    if (h === null && this.action === "putDown" && u < RELEASE) { this.late = true; return; } // it leaves the hand when it stands on the table
    this.late = false; this.stow = false; if (h) { if (this.hung !== h && this.ck[0]! + this.ck[1]! < 0.02) this.crow.set(this.P); this.hung = h; } this.equip(false);
  }
  /** is the working hand full, and with something for two hands? */
  get bothHands() { const c = this.hung && (this.carry || this.late) ? CARRY[this.hung] : null; return !!c && !!c.L && !!c.R; }
  private ownThing() { return !!this.carry && !!this.action && !this.waiting && CARRY[this.carry].own.includes(this.action); }
  /** puts the right things into the hands and lets go of the others */
  private equip(now: boolean) {
    for (const h of this.held) h.want = 0;
    const a = this.waiting ? null : this.action, own = this.ownThing(), full = a === "carry" && this.bothHands, was = this.equipped; this.equipped = a;
    if (a && a !== was && !now && POCKET.has(a) && !own && !this.carry && !(MOUNTS[a] ?? []).some((m) => this.held.some((h) => h.m.id === m.id && h.k > 0.5))) { this.inT = this.t + (this.outT === this.t ? 0.24 : 0); this.pocketI = a === "cream" ? 0 : 1; } else if (a && a !== was && this.outT === this.t && POCKET.has(a)) this.outT = 0;
    if (a && !full) for (const m of MOUNTS[a] ?? []) this.take(m, now);
    if (this.lateOwn) for (const m of MOUNTS.dumbbell!) this.take(m, now);
    const c = this.carry ?? (this.late ? this.hung : null); if (c && !this.stow && (!own || full)) this.take(CARRY[c].m, now);
  }
  private take(m: Mount, now: boolean) {
    const drink = this.drink, key = `${m.id}|${m.on}|${m.id === "cup" ? drink : ""}`; let p = this.cache.get(key);
    if (!p) { p = buildProp(m.id, this.kind, { drink }); this.cache.set(key, p); }
    let h = this.held.find((q) => q.prop === p); const fresh = !h;
    if (!h) { h = { prop: p, m, k: m.on === "handL" || m.on === "handR" ? -0.2 : -0.85, want: 1, p: v3(), q: q4() }; this.held.push(h);
      for (const o of this.held) if (o !== h && o.m.id === m.id && o.m.on === m.on && !o.want) { h.k = o.k; o.k = 0; } } // the same cup with something else in it
    h.m = m; h.want = 1; if (now) h.k = 1;
    const R = m.on === "handR", hand = R || m.on === "handL", g = m.at ?? (hand ? GRIP : ZERO), r = m.rot ?? ZERO;
    h.p.set(hand ? (R ? g[0] : -g[0]) : g[0], g[1], g[2]); h.q.setFromEuler(eu.set(r[0], r[1], R ? r[2] : -r[2], "XYZ"));
    if (fresh || now || h.k <= 0) { p.obj.position.copy(h.p); p.obj.quaternion.copy(h.q); }
    (m.on === "root" ? this.root : this.rig.bones[m.on as Joint]).add(p.obj);
  }
  /** hands, back and feet of the action glide from where they are now */
  private reblend(blend: number) { this.fit = blend > 0.02; this.wasOn[0] = this.ask.on[0]!; this.wasOn[1] = this.ask.on[1]!; this.handsFrom.set(this.hands); this.addFrom.set(this.addNow); for (let i = 0; i < 2; i++) { this.ffrom[i] = this.fw[i]!; this.fromP[i]!.copy(this.lastP[i]!); this.fromQ[i]!.copy(this.lastQ[i]!); } this.ak = blend <= 0 ? 1 : 0; this.adur = max(0.01, blend); }
  private fw = [0, 0]; private ffrom = [0, 0]; private fromP = [v3(), v3()]; private fromQ = [q4(), q4()]; private lastP = [v3(), v3()]; private lastQ = [q4(), q4()]; private lastK = [v3(), v3()]; private legNow = NaN;
  setLookAt(p: V | null) { this.hasLook = !!p; if (p) this.lookP.copy(p); }
  setGirth(f: number, now = false) { this.girthGoal = f; if (now) this.girth = f; }
  /** walk on or off furniture */
  enter(a: WorldAnchor, blend = 0.9) {
    this.autoLow = false; this.last = { at: a.at.clone(), approach: a.approach.clone(), facing: a.facing, pose: a.pose };
    this.steps.length = 0; const y = a.at.y - this.root.position.y, s = this.steps, dx = a.approach.x - a.at.x, dz = a.approach.z - a.at.z, D = hypot(dx, dz) || 1e-6;
    this.pose = a.pose;
    if (LYING.has(a.pose)) {
      // back to the bed, sit on its edge, legs up, lie down
      this.outYaw = atan2(dx, dz); const t = min(D - 0.02, 0.44) / D; this.edgeX = a.approach.x - dx * t; this.edgeZ = a.approach.z - dz * t;
      s.push({ pose: "stand", surface: 0, x: a.approach.x, z: a.approach.z, yaw: this.outYaw, dur: 0, kind: "turn" });
      s.push({ pose: "sit", surface: y, x: this.edgeX, z: this.edgeZ, yaw: this.outYaw, dur: blend, kind: "move" });
      s.push({ pose: "longsit", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: blend * 1.05, kind: "swing" });
      if (a.pose === "prone") s.push({ pose: "side", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: blend * 0.85, kind: "move" });
      s.push({ pose: a.pose, surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: blend * (a.pose === "prone" ? 0.8 : 1.1), kind: "move" });
    } else if (a.pose === "spa") { // faces the tub, one hop over the rim, turns round in the air
      s.push({ pose: "stand", surface: 0, x: a.approach.x, z: a.approach.z, yaw: atan2(-dx, -dz), dur: 0, kind: "turn" });
      const far = D > HOP + 0.12, r = far ? HOP / D : 1; // a wide tub: over the rim, then through the water to the place
      s.push({ pose: "spa", surface: y, x: a.approach.x - dx * r, z: a.approach.z - dz * r, yaw: far ? atan2(-dx, -dz) : a.facing, dur: blend * 1.15, kind: "hop" });
      if (far) s.push({ pose: "spa", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: 0.25 + (D - HOP) / 0.9, kind: "move" });
    } else {
      s.push({ pose: "stand", surface: 0, x: a.approach.x, z: a.approach.z, yaw: a.facing, dur: 0, kind: "turn" });
      const k = min(0.14, D * 0.5) / D; this.edgeX = a.at.x + dx * k; this.edgeZ = a.at.z + dz * k;
      if (a.pose === "lounge") { // down on the seat first, then back against the cushions
        s.push({ pose: "sit", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: blend, kind: "move" }); s.push({ pose: "lounge", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: 0.75, kind: "ease" });
      } else if (a.pose === "tuck") { // on the edge, then the legs come up
        s.push({ pose: "sit", surface: y, x: this.edgeX, z: this.edgeZ, yaw: a.facing, dur: blend, kind: "move" }); s.push({ pose: "tuck", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: 0.8, kind: "swing" });
      } else if (a.pose === "floor") {
        s.push({ pose: "crouch", surface: 0, x: mix(a.approach.x, a.at.x, 0.6), z: mix(a.approach.z, a.at.z, 0.6), yaw: a.facing, dur: blend * 0.7, kind: "move" }); s.push({ pose: "floor", surface: y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: blend * 0.8, kind: "move" });
      } else s.push({ pose: a.pose, surface: a.pose === "stand" ? 0 : y, x: a.at.x, z: a.at.z, yaw: a.facing, dur: max(blend, D / 1.45), kind: "move" });
    }
    this.busy = true; this.begin();
  }
  /** Where leave() will step to, corrected to the open floor in front of the seat. */
  retargetApproach(x: number, z: number) { if (this.last) this.last.approach.set(x, this.last.approach.y, z); }
  leave(blend = 0.8) {
    const a = this.last; this.steps.length = 0; this.autoLow = false;
    if (!a || this.inner === "stand") { if (this.inner !== "stand") this.setPose("stand", { blend }); this.pose = "stand"; if (!a) return; }
    const y = this.surface, s = this.steps; this.pose = "stand";
    if (LYING.has(a!.pose)) {
      if (this.inner === "prone") s.push({ pose: "side", surface: y, x: a!.at.x, z: a!.at.z, yaw: a!.facing, dur: blend * 0.9, kind: "move" });
      s.push({ pose: "longsit", surface: y, x: a!.at.x, z: a!.at.z, yaw: a!.facing, dur: blend * 1.15, kind: "move" });
      s.push({ pose: "sit", surface: y, x: this.edgeX, z: this.edgeZ, yaw: this.outYaw, dur: blend * 1.2, kind: "swing" });
      s.push({ pose: "stand", surface: 0, x: a!.approach.x, z: a!.approach.z, yaw: this.outYaw, dur: blend, kind: "move" });
    } else {
      const ax = a!.approach.x, az = a!.approach.z, f = a!.facing;
      if (this.inner === "spa") {
        const ox = ax - a!.at.x, oz = az - a!.at.z, D = hypot(ox, oz) || 1e-6, out = atan2(ox, oz);
        if (D > HOP + 0.12) s.push({ pose: "spa", surface: y, x: ax - (ox * HOP) / D, z: az - (oz * HOP) / D, yaw: out, dur: 0.2 + (D - HOP) / 1.1, kind: "move" });
        s.push({ pose: "stand", surface: 0, x: ax, z: az, yaw: out, dur: blend * 1.35, kind: "hop" });
      } else {
        if (this.inner === "lounge") s.push({ pose: "sit", surface: y, x: a!.at.x, z: a!.at.z, yaw: f, dur: 0.42, kind: "move" });
        else if (this.inner === "tuck") s.push({ pose: "sit", surface: y, x: this.edgeX, z: this.edgeZ, yaw: f, dur: 0.7, kind: "swing" });
        else if (this.inner === "floor") s.push({ pose: "crouch", surface: 0, x: mix(a!.at.x, ax, 0.3), z: mix(a!.at.z, az, 0.3), yaw: f, dur: blend * 0.75, kind: "move" });
        s.push({ pose: "stand", surface: 0, x: ax, z: az, yaw: f, dur: max(blend, hypot(ax - a!.at.x, az - a!.at.z) / 1.45), kind: "move" });
      }
    }
    this.last = null; this.busy = true; this.begin();
  }
  private begin() {
    const s = this.steps[0]; if (!s) { this.busy = false; return; }
    this.sk = 0; this.sx = this.root.position.x; this.sz = this.root.position.z; this.sy = this.yaw;
    if (s.kind === "ease") { this.steps.length = 0; this.busy = false; this.go(s.pose, s.surface, s.dur); return; } // no need to wait for it
    if (s.kind === "turn") s.dur = max(0.02, abs(wrap(s.yaw - this.yaw)) * 0.27 + min(0.5, hypot(s.x - this.sx, s.z - this.sz) * 0.8), this.inner !== s.pose ? 0.45 : 0);
    if (s.pose !== this.inner) this.go(s.pose, s.surface, s.dur);
  }
  snap(yaw: number) {
    this.autoLow = false; this.yaw = yaw; this.steps.length = 0; this.busy = false; this.go(this.pose, this.pose === this.inner ? this.surface : defaultSurface(this.pose), 0); this.w = 0; this.v = 0; this.wasWalking = false; this.ak = 1; this.fresh = true; this.lx = this.ly = 0;
    for (const h of this.held) h.k = h.want;
  }

  /* ---- every frame ---- */
  update(dt: number, speed: number, heading: number) {
    dt = min(dt, 0.1); this.t += dt; const t = this.t, d = this.rig.dims, P = this.P, B = this.rig.bones;
    if (this.fresh) { this.root.rotation.y = this.yaw; }
    // 1 where the body goes
    if (this.busy) {
      const s = this.steps[0]!; this.sk = min(1, this.sk + dt / s.dur); const e = s.kind === "turn" ? this.sk * this.sk * (3 - 2 * this.sk) : s.kind === "hop" ? sm(0.2, 0.82, this.sk) : ease(min(1, this.sk * (s.kind === "swing" ? 1 : 1.12)));
      this.arc = s.kind === "hop" ? (s.pose === "stand" ? 0.2 : 0.36) * sin(PI * clamp((this.sk - 0.2) / 0.62, 0, 1)) : 0; const turnLeft = wrap(s.yaw - this.yaw); this.lead += (clamp(turnLeft, -1, 1) - this.lead) * min(1, dt * 9);
      this.root.position.x = mix(this.sx, s.x, e); this.root.position.z = mix(this.sz, s.z, e); const y0 = this.yaw; this.yaw = this.sy + wrap(s.yaw - this.sy) * e; this.yawRate = (this.yaw - y0) / max(dt, 1e-4);
      speed = 0; if (this.sk >= 1 && this.k >= 1) { this.yaw = s.yaw; this.steps.shift(); if (this.steps.length) this.begin(); else this.busy = false; }
    } else {
      // turning has weight: it speeds up and slows down, the head goes first
      const df = wrap(heading - this.yaw), moving = speed > 0.05, r = moving ? clamp(df * 9, -8.5, 8.5) : clamp(df * 5.5, -4.4, 4.4), most = dt * (moving ? 90 : 30); this.arc = 0;
      this.lead += ((this.fresh ? 0 : clamp(df, -1, 1)) - this.lead) * min(1, dt * 10);
      this.yv = this.fresh ? 0 : this.yv + clamp(r - this.yv, -most, most); const go = this.yv * dt;
      if (this.fresh || (abs(go) >= abs(df) && go * df >= 0)) { this.yaw = heading; this.yv = 0; } else this.yaw += go;
      this.yawRate = this.yv;
    }
    this.yaw = wrap(this.yaw); this.root.rotation.y = this.yaw;

    if (this.action === "treadmill" && !this.busy) speed = max(speed, 1.35 * this.I);
    if (this.waiting) { this.waited += dt; if (speed > 0.05 || this.inner !== "stand" || this.waited > 0.9 || (abs(wrap(heading - this.yaw)) < 0.3 && this.v < 0.3)) { this.waiting = false; this.at0 = t; this.reblend(this.blendIn); this.equip(false); } }
    const doing = this.waiting ? null : this.action, low = doing ? LOW.get(doing) : undefined;
    const wantLow = low !== undefined && this.pose === "stand" && !this.busy && speed <= 0.05 && (this.hasAt ? this.at.y - this.root.position.y < low : !LOW_ASKED.has(doing!)) && !((doing === "pickUp" || doing === "putDown") && t - this.at0 > GRASP + 0.2);
    if (wantLow && this.inner === "stand") { this.autoLow = true; this.go("crouch", 0, 0.6); this.lean = 0; } else if (!wantLow && this.autoLow) { this.autoLow = false; if (this.inner === "crouch") { this.go("stand", 0, 0.45); this.lean = 0; } }
    if (this.inner === "swim") writeSwim(this.book, this.to, d, this.book.stroke, t, this.action === null ? 1 : this.I);

    // 2 the pose, blended
    if (this.k < 1) {
      this.k = min(1, this.k + dt / this.dur); const k = this.k, e = ease(k); lerpRow(P, this.from, this.to, e);
      const down = this.inner !== "stand", side = this.kind === "tuan" ? -1 : 1, hs = side > 0 ? HL : HR, st = this.busy ? this.steps[0] : undefined;
      if (this.lean && st?.kind !== "hop") { // sitting down and getting up: lean forward, hips travel back before they drop
        const b = sin(PI * k), late = ease(down ? (k - 0.14) / 0.86 : k * 1.02), squat = this.inner === "crouch" || this.wasPose === "crouch", f = squat ? 0.55 : 1; P[HP + 1] = mix(this.from[HP + 1]!, this.to[HP + 1]!, late); P[SP]! += b * 0.3 * f; P[CH]! += b * 0.14 * f; P[NK]! -= b * 0.18 * f; P[HD]! -= b * 0.16 * f; P[HP + 2]! -= b * (down ? 0.05 : -0.03);
        eu.set(b * (down ? 0.32 : 0.4) * f, 0, 0); getQ(b1, P, HQ).multiply(b2.setFromEuler(eu)); putQ(P, HQ, b1); P[HL + 2]! += b * 0.05; P[HR + 2]! += b * 0.05;
        if (!squat) {
          if (down) { // a look over the shoulder, one hand finds the seat
            const l = hold(k, 0.02, 0.2, 0.42, 0.66), z = st ? a1.set(st.x - this.root.position.x, 0, st.z - this.root.position.z).applyAxisAngle(Y, -this.yaw).z : 0;
            P[CH + 1]! += side * 0.22 * l; P[NK + 1]! += side * 0.38 * l; P[HD + 1]! += side * 0.5 * l; P[HD]! += 0.26 * l; this.toSeat(hs, side, hold(k, 0.14, 0.44, 0.74, 0.98), 0.2, this.surface, max(-0.24, z - 0.02));
          } else { // both hands push off
            const h = hold(k, 0, 0.15, 0.3, 0.56); this.toSeat(HL, 1, h, 0.2, this.seatWas, 0.05); this.toSeat(HR, -1, h, 0.2, this.seatWas, 0.05);
          }
        }
        if (down && !squat && k > 0.88 && k - dt / this.dur <= 0.88) { this.bv -= 0.22; this.pv += 0.5; } // the seat gives a little
      } else if (st?.kind === "hop") { // gathers itself, over the rim, down
        const g = hold(this.sk, 0, 0.14, 0.2, 0.3), u = hold(this.sk, 0.2, 0.42, 0.6, 0.85); P[HP + 1]! -= 0.09 * g * (down ? 1 : 0.3); P[SP]! += 0.2 * g; P[FL + 1]! += 0.12 * u; P[FR + 1]! += 0.15 * u; P[HL + 1]! += 0.22 * u; P[HR + 1]! += 0.22 * u; P[HL]! += 0.07 * u; P[HR]! -= 0.07 * u;
      } else if ((this.inner === "floor" && this.wasPose === "crouch") || (this.inner === "crouch" && this.wasPose === "floor")) this.toSeat(hs, side, hold(k, 0, 0.3, 0.55, 0.95), 0.25, 0, -0.05);
      if (this.busy && this.steps[0]?.kind === "swing") { const b = sin(PI * this.k); P[FL + 1]! += b * 0.2; P[FR + 1]! += b * 0.24; P[HP + 1]! += b * 0.015; P[FL + 2]! -= b * 0.06; P[FR + 2]! -= b * 0.06; }
    } else P.set(this.to);
    this.base.set(P); // the pose alone: everything below is laid over it afresh each frame

    // 3 walking
    const walk = speed > 0.05 && this.inner === "stand"; this.walking = walk; this.v += (speed - this.v) * min(1, dt * 10); if (walk && !this.wasWalking) this.v = max(speed * 0.6, 0.25);
    this.w += ((walk ? 1 : 0) - this.w) * min(1, dt * (walk ? 9 : 7)); const w = this.w, v = max(this.v, 0.2);
    const step = 0.17 + 0.2 * v, T = (2 * step) / v, jog = sm(1.45, 2.3, v), duty = mix(0.62, 0.42, jog), rel = this.relS += (clamp(wrap(heading - this.yaw), -0.7, 0.7) * (walk ? 1 : 0) - this.relS) * min(1, dt * 9);
    if (walk && !this.wasWalking) this.phase = this.feet[0]!.z * cos(this.yaw) + this.feet[0]!.x * sin(this.yaw) < this.feet[1]!.z * cos(this.yaw) + this.feet[1]!.x * sin(this.yaw) ? 0.5 + 0.36 * duty : 0.36 * duty;
    if (walk) this.phase = (this.phase + (max(speed, 0.12) * dt) / (2 * step)) % 1;
    const c = cos(2 * PI * this.phase), mid = cos(2 * PI * (this.phase - 0.3)), bob = cos(4 * PI * (this.phase - mix(0.05, 0.2, jog)));
    this.roll += (clamp(this.yawRate * min(v, 2) * 0.045, -0.16, 0.16) * w - this.roll) * min(1, dt * 7);
    if (w > 0.002) {
      const sp = clamp(v / 1.2, 0.35, 1.3), low = mix(0.006, 0.045, jog) * sp;
      P[HP]! += w * 0.014 * mid; P[HP + 1]! += w * (-low - bob * mix(0.011, 0.024, jog) * sp); P[HP + 2]! += w * 0.012 * v;
      eu.set(w * (0.03 + 0.05 * v * mix(0.5, 1, jog)), -w * 0.15 * sp * c, w * 0.045 * mid - this.roll, "YXZ"); getQ(b1, P, HQ).multiply(b2.setFromEuler(eu)); putQ(P, HQ, b1);
      P[SP + 1]! += w * 0.15 * sp * c; P[CH + 1]! += w * 0.14 * sp * c; P[SP + 2]! -= w * 0.05 * mid; P[CH + 2]! -= w * 0.015 * mid; P[SP]! += w * 0.02 * v;
      P[NK + 1]! -= w * 0.1 * sp * c; P[HD + 1]! -= w * 0.04 * sp * c; P[HD]! -= w * (0.04 + 0.06 * v * mix(0.5, 1, jog)); P[HD + 2]! += w * 0.01 * mid + this.roll * 0.6;
      for (let i = 0; i < 2; i++) { // arms swing against the legs
        const s = i ? -1 : 1, q = -s * c * sp, sw = q * (q > 0 ? 0.56 : 0.44) + mix(0.05, 0.12, jog), h = i ? HR : HL, R = this.tmp; this.book.arm(R, 0, s, sw, 0.17 + 0.05 * jog, mix(0.44, 1.3, jog) + max(0, sw) * 0.5 - max(0, -sw) * 0.12, 0.3, 0.1);
        for (let n = 0; n < HN; n++) if (n < H_Q || n >= H_E) P[h + n] = mix(P[h + n]!, R[n]!, w);
      }
    }
    // the body has weight: leans into a start, swings on after a stop, the head leads into a turn
    const acc = (this.v * (walk ? 1 : 0) - this.vWas) / max(dt, 1e-3); this.vWas = this.v * (walk ? 1 : 0); if (this.fresh) { this.px = this.pv = this.by = this.bv = 0; this.vWas = 0; }
    for (let left = dt; left > 1e-6; left -= 0.02) { const q = min(left, 0.02); this.pv += ((clamp(abs(acc) * 0.011, 0, 0.085) - this.px) * 90 - this.pv * 7) * q; this.px += this.pv * q; this.bv += (-this.by * 210 - this.bv * 15) * q; this.by += this.bv * q; }
    P[SP]! += this.px * 0.8; P[CH]! += this.px * 0.5; P[HD]! -= this.px * 0.6; P[HP + 1]! += this.by;
    if (abs(this.lead) > 0.002 && P[LK]! > 0.3) { P[SP + 1]! += this.lead * 0.07; P[CH + 1]! += this.lead * 0.1; P[NK + 1]! += this.lead * 0.2; P[HD + 1]! += this.lead * 0.32; this.eyeLead = this.lead; } else this.eyeLead = 0;
    if (this.hopT >= 0) this.hopping(dt, P);
    this.carryHands(dt, w, c);
    // 4 standing still is never quite still
    this.stood += ((this.inner === "stand" ? 1 : 0) - this.stood) * (this.fresh ? 1 : min(1, dt * 6)); const calm = 1 - w, br = sin(t * 1.9), up = this.stood * calm, sway = sin(t * 0.55 + this.ph) + 0.4 * sin(t * 0.23);
    P[HP]! += up * 0.011 * sway; P[SP + 2]! -= up * 0.018 * sway; P[CH + 2]! -= up * 0.006 * sway; P[HD + 2]! += up * 0.014 * sin(t * 0.4 + this.ph); P[CH]! -= 0.012 * br * calm; P[HD]! += 0.008 * br * calm;
    if (!LYING.has(this.inner)) { P[HL + 1]! += 0.0025 * br * calm; P[HR + 1]! += 0.0025 * br * calm; }

    // 5 what the hands are doing: first the body parts of it
    const A = this.ask, ad = this.add; A.reset(); this.habits(dt, walk); let glance = 0;
    if (doing) { this.act(doing, t - this.at0, t, A); if (LONG.has(doing)) glance = alive(doing, t - this.at0, t, this.ph, A, this.inner !== "stand"); this.makeRoom(A, doing); }
    { // whoever walks off or stands far away does not keep an arm stretched towards it
      let off = 0; if (doing && this.hasAt && doing !== "push") { this.toRoot(a1.copy(this.at)); if (walk || a1.z < -0.3 || hypot(a1.x, a1.z) > 1.2) off = 1; }
      this.off += (off - this.off) * min(1, dt * 9); if (this.off > 0.002) for (let i = 0; i < 2; i++) if (A.space[i] === 2) A.w[i] = A.w[i]! * (1 - this.off);
    }
    if (this.fidget) habit(this.fidget, this.fidgetT, t, A, this.kind, this.inner !== "stand", this.surface); if (this.fidget === "feetUp") this.feetUp(P, this.fidgetT); this.glance = glance; if (this.targets) this.follow(A, dt); this.led();
    this.ak = min(1, this.ak + dt / this.adur); const ek = ease(this.ak);
    for (let i = 0; i < 15; i++) ad[i] = A.add[i]!; ad[15] = 1 - A.look; ad[16] = 1 - A.eyes; ad[17] = A.mouth; ad[18] = A.brow; ad[19] = A.ex; ad[20] = A.ey; ad[21] = A.mx; ad[22] = A.mz;
    const an = this.addNow; for (let i = 0; i < 23; i++) an[i] = mix(this.addFrom[i]!, ad[i]!, ek);
    this.loose += ((this.k >= 1 || !this.lean ? 1 : 0) - this.loose) * (this.fresh ? 1 : min(1, dt * 9)); P[HP]! += an[0]! * this.loose; P[HP + 2]! += an[2]! * this.loose; P[HP + 1]! += an[1]!;
    if (an[21] || an[22]) { const x = an[21]!, z = an[22]!; P[HP]! += x; P[HP + 2]! += z; P[FL]! += x; P[FL + 2]! += z; P[FR]! += x; P[FR + 2]! += z; } // the whole body steps closer
    if (an[3] || an[4] || an[5]) { eu.set(an[3]!, an[4]!, an[5]!, "YXZ"); getQ(b1, P, HQ).multiply(b2.setFromEuler(eu)); putQ(P, HQ, b1); }
    for (let i = 0; i < 6; i++) P[SP + i]! += an[6 + i]!;
    for (let i = 0; i < 3; i++) { P[NK + i]! += an[12 + i]! * 0.45; P[HD + i]! += an[12 + i]! * 0.55; }
    P[SP]! += this.leanAt * 0.5; P[CH]! += this.leanAt * 0.35; P[NK]! -= this.leanAt * 0.2;
    this.apart(dt, P); this.react(P, t);

    this.moveFeet(A, ek);

    // 6 spine, neck and head, with looking around
    getQ(this.hipsQ, P, HQ); this.hipsPos.set(P[HP]!, P[HP + 1]! + this.jump + this.arc, P[HP + 2]!);
    B.hips.position.copy(this.hipsPos); B.hips.quaternion.copy(this.hipsQ);
    this.joint(B.spine, SP); this.joint(B.chest, CH);
    const spineQ = b1.copy(this.hipsQ).multiply(B.spine.quaternion); this.chestPos.copy(B.spine.position).applyQuaternion(this.hipsQ).add(this.hipsPos); this.chestPos.add(a1.copy(B.chest.position).applyQuaternion(spineQ)); this.chestQ.copy(spineQ).multiply(B.chest.quaternion);
    this.look(dt, (1 - an[15]!) * P[LK]!);
    P[NK + 1]! += this.lx * 0.42; P[HD + 1]! += this.lx * 0.58; P[NK]! += this.ly * 0.4; P[HD]! += this.ly * 0.6;
    this.joint(B.neck, NK); this.joint(B.head, HD);
    const neckQ = b1.copy(this.chestQ).multiply(B.neck.quaternion); this.headPos.copy(B.neck.position).applyQuaternion(this.chestQ).add(this.chestPos).add(a1.copy(B.head.position).applyQuaternion(neckQ)); this.headQ.copy(neckQ).multiply(B.head.quaternion);

    // 7 hands: the action's points, or the pose's own
    //   (legs first: hands keep out of them)
    this.stepFeet(dt, walk, w, v, T, duty, jog, rel); this.solveLeg(0); this.solveLeg(1);
    this.reach(ek, dt); this.legsSeen(); this.solveArm(0, dt); this.solveArm(1, dt);

    // 9 weight and breath
    this.girth += (this.girthGoal - this.girth) * min(1, dt * 2.2); const g = this.girth, b = 1 + 0.011 * br; B.chestD.scale.set(mix(1, g, 0.8) * (1 + 0.004 * br), 1, mix(1, g, 0.85) * b); B.spineD.scale.set(g, 1, g * (1 + 0.006 * br)); B.hipsD.scale.set(mix(1, g, 0.75), 1, mix(1, g, 0.75));
    for (const s of LR) B[`arm${s}`].position.x = (s === "L" ? 1 : -1) * d.shoulderX * (1 + (g - 1) * 0.42);

    // 10 things in the hands, face
    for (let i = this.held.length - 1; i >= 0; i--) { const h = this.held[i]!; if (h.want || this.outT <= 0 || t - this.outT > 0.26) h.k = clamp(h.k + (h.want ? dt : -dt) * 5, -1, 1); if (h.want && this.inT > 0 && t - this.inT < 0.24 && !this.carry) h.k = min(h.k, 0); if (h.want && doing === "pickUp" && t - this.at0 < GRASP && h.m === (this.carry && CARRY[this.carry].m)) h.k = min(h.k, 0); const s = ease(h.k), qk = min(1, dt * 11); h.prop.obj.position.lerp(h.p, qk); h.prop.obj.quaternion.slerp(h.q, qk); h.prop.obj.visible = s > 0.02; h.prop.obj.scale.setScalar(max(0.02, s) * (h.m.size ?? 1)); h.prop.tick?.(t, s); if (!h.want && h.k <= 0) { h.prop.obj.removeFromParent(); this.held.splice(i, 1); } }
    this.placeProps(t); this.showFace(dt, an, P[EY]!);
    if ((this.late || this.lateOwn) && !(doing === "putDown" && t - this.at0 < RELEASE)) { this.late = this.lateOwn = false; this.equip(false); }
    this.fresh = false; this.wasWalking = walk;
  }

  /* ---- things carried ---- */
  /** the arms that hold something, laid over standing, walking and sitting; the action comes on top */
  private carryHands(dt: number, w: number, c: number) {
    const H = this.hung; if (!H) return; const C = CARRY[H], on = (this.carry || this.late) && !this.stow ? 1 : 0, P = this.P, G = this.crow, q = this.fresh ? 1 : 1 - exp(-dt * 10);
    for (let i = 0; i < 2; i++) {
      const o = i ? C.R : C.L, h = i ? HR : HL, s = i ? -1 : 1; this.ck[i] = clamp(this.ck[i]! + (on && o ? dt : -dt) * 3.2, 0, 1); if (this.fresh && on) this.ck[i] = o ? 1 : 0;
      if (o) { const T = this.tmp; this.book.hand(T, h, s, o[0], o[1], o[2], o[3], o[4], o[5]); if (C.hang) { T[h + 2]! += w * s * c * -0.05 + 0.005 * sin(this.t * 1.3); } else { T[h + 1]! += w * 0.008 * cos(4 * PI * this.phase); }
        for (let n = 0; n < HN; n++) G[h + n] = G[h + n]! + (T[h + n]! - G[h + n]!) * q; nlerp(G, G, T, h + H_Q, h + H_Q, h + H_Q, q); }
      const k = ease(this.ck[i]!); if (k > 0.001) { for (let n = 0; n < HN; n++) if (n < H_Q || n >= H_E) P[h + n] = mix(P[h + n]!, G[h + n]!, k); nlerp(P, P, G, h + H_Q, h + H_Q, h + H_Q, k); }
    }
    const both = C.L && C.R ? ease(min(this.ck[0]!, this.ck[1]!)) : 0; if (both) { P[SP]! -= 0.035 * both; P[CH]! -= 0.02 * both; }
    if (!on && this.ck[0]! + this.ck[1]! <= 0) this.hung = this.carry;
  }
  /** the action needs a hand that is full: the other hand does it, or the thing goes away for the moment */
  private makeRoom(A: Ask, a: PersonAction) {
    const c = this.carry && !CARRY[this.carry].own.includes(a) ? CARRY[this.carry] : null; let stow = false, sw = false;
    if (c && a !== "pickUp" && a !== "putDown") {
      const l = !!c.L, r = !!c.R, tool = !!MOUNTS[a]?.some((m) => m.on !== "head" && m.on !== "root");
      if (l && r) stow = A.on[0]! && A.on[1]!; else if (r ? A.on[1] : A.on[0]) { if (!(r ? A.on[0] : A.on[1]) && !tool) { A.swap(this.hasAt); sw = true; } else stow = true; }
    }
    if ((a === "pickUp" || a === "putDown") && !this.bothHands && this.hung && CARRY[this.hung].L && (this.carry || this.late) && A.on[1]) { const support = A.on[0]!; A.swap(this.hasAt); sw = true; if (support) A.on[1] = false; }
    if (stow !== this.stow) { this.stow = stow; this.equip(false); }
    if (sw !== this.swapped) { this.swapped = sw; if (this.ak > 0) { this.reblend(0.32); this.wasOn[0] = this.wasOn[1] = false; } } // the other hand takes over
  }
  private mateWas = 0; private swapped = false; private off = 0; private relS = 0; private wMate = false; private mhead = v3();
  /** the other one's face, when they are near enough to be worth a glance */
  private mateHead() { for (const o of folk) if (o !== this && o.main && o.root.visible && o.root.parent === this.root.parent && abs(o.root.position.distanceToSquared(this.root.position) - 3.6) < 3.4) return this.mhead.copy(o.headPos).applyAxisAngle(Y, o.yaw).add(o.root.position); return null; }
  /** where the other one is, seen from here */
  private findMate() {
    const m = this.mate; m.on = false; m.u = -1; if (!this.main) return m;
    for (const o of folk) { if (o === this || !o.main || !o.root.visible || o.root.parent !== this.root.parent) continue; a1.copy(o.root.position); a1.y = this.root.position.y; this.toRoot(a1); const d = hypot(a1.x, a1.z); if (d > 1.5 || d < 0.05) continue; m.on = true; m.x = a1.x; m.z = a1.z; m.d = d; m.sits = o.inner !== "stand"; if (o.action === this.action && !o.waiting) m.u = min(this.t - this.at0, o.t - o.at0); }
    const now = (m.on ? 1 : 0) + (m.u >= 0 ? 2 : 0); if (now !== this.mateWas) { this.mateWas = now; if (this.ak > 0 && this.action && PAIR.has(this.action)) { this.reblend(0.35); this.wasOn[0] = this.wasOn[1] = false; } } // they come near, join in or walk off
    return m;
  }
  /** where somebody stands, in the numbers this one uses: the people of a place hang in a group of their own */
  private place(o: Motion, out: V) { if (o.root.parent === this.root.parent) return out.copy(o.root.position); return out.setFromMatrixPosition(o.root.matrixWorld); }
  headSide() {
    if (this.hasAt) for (const o of folk) { if (o === this || !LYING.has(o.inner) || (!o.root.parent && !!this.root.parent) || !o.root.visible) continue; this.place(o, a1); if (hypot(a1.x - this.at.x, a1.z - this.at.z) > 0.9) continue; a2.copy(o.headPos).applyAxisAngle(Y, o.yaw).add(a1); this.toRoot(a2); this.toRoot(a3.copy(this.at)); return a2.x > a3.x ? 1 : -1; }
    return this.kind === "tuan" ? 1 : -1;
  }
  /** the hand lies on its object (or on the other one) */
  get touching() { const a = this.action; if (!a || this.waiting || this.busy) return false; const u = this.t - this.at0, A = this.ask, i = A.on[1] ? 1 : 0; return u >= (CONTACT[a] ?? 0.45) && (this.hasAt || PAIR.has(a) || (PET.has(a) && !!this.cat)) && A.on[i]! && A.w[i]! > 0.5 && this.gap[i]! < 0.05; }

  private sepX = 0; private sepZ = 0;
  /** two heads over the same thing: each gives way a little, by leaning back or to the side. Not while they mean to be close */
  private apart(dt: number, P: Row) {
    let x = 0, z = 0; const near = (m: Motion) => m.action === "hug" || m.action === "tvLean" || m.busy;
    if (this.main && !LYING.has(this.inner) && !near(this)) for (const o of folk) {
      if (o === this || !o.root.visible || (o.main ? o.root.parent !== this.root.parent : !o.root.parent) || near(o)) continue;
      this.place(o, a2); if (abs(a2.x - this.root.position.x) + abs(a2.z - this.root.position.z) > 2) continue; a1.copy(o.headPos).applyAxisAngle(Y, o.yaw).add(a2); this.toRoot(a1); a1.sub(this.headPos); const D = a1.length(), gap = 0.5 - D; if (gap <= 0 || D < 1e-3) continue;
      let fx = a1.x, fz = a1.z, f = hypot(fx, fz); if (f < 0.04) { this.toRoot(a2); fx = a2.x; fz = a2.z; f = hypot(fx, fz) || 1; } const share = LYING.has(o.inner) || !o.main ? 1 : 0.6; x -= (fx / f) * gap * share; z -= (fz / f) * gap * share;
    }
    const q = this.fresh ? 0 : min(1, dt * 11), leak = max(0, 1 - dt * 0.9); this.sepX = clamp((this.sepX + x * q) * leak, -0.26, 0.26); this.sepZ = clamp((this.sepZ + z * q) * leak, -0.3, 0.2);
    const sx = this.sepX, sz = this.sepZ; if (abs(sx) + abs(sz) < 1e-4) return;
    P[SP]! += sz * 1.35; P[CH]! += sz * 0.95; P[NK]! -= sz * 0.7; P[HD]! -= sz * 0.8; P[SP + 2]! -= sx * 1.35; P[CH + 2]! -= sx * 0.95; P[HD + 2]! += sx * 0.9; P[HP + 2]! += sz * 0.12; P[HP]! += sx * 0.12;
  }
  /** The body joins in while watching: laughing bounces, fear trembles and
      shrinks back, crying bows and shakes with sobs, love sways. */
  private react(P: Row, t: number) {
    switch (this.expression) {
      case "laugh": {
        const burst = hold((t * 0.21 + this.ph * 0.37) % 1, 0, 0.08, 0.44, 0.58);
        const bounce = abs(sin(t * 7.2 + this.ph));
        // big laugh: head thrown back, shoulders shaking, whole body bouncing
        P[CH]! += 0.11 * burst * bounce; P[HD]! -= 0.16 * burst;
        P[CH + 2]! += sin(t * 13 + this.ph) * 0.045 * burst;
        P[SP + 2]! += sin(t * 13 + this.ph) * 0.03 * burst;
        P[HP + 1]! += 0.013 * burst * bounce;
        break;
      }
      case "scared": {
        const jump = hold((t * 0.17 + this.ph * 0.53) % 1, 0, 0.015, 0.06, 0.14);
        P[HP]! += sin(t * 31 + this.ph * 9) * 0.0045; P[SP]! -= 0.1 + 0.09 * jump; P[CH]! -= 0.07;
        P[HD]! += 0.1; P[HP + 1]! += 0.03 * jump; P[HP + 2]! -= 0.02 + 0.03 * jump;
        P[CH + 2]! += sin(t * 27 + this.ph * 7) * 0.02;
        break;
      }
      case "cry": {
        const sob = 0.65 + 0.35 * sin(t * 2.3 + this.ph * 4);
        P[SP]! += 0.08 * sob; P[CH]! += 0.05 * sob + 0.028 * sin(t * 9.5) * sob; P[HD]! += 0.24 * sob;
        P[CH + 2]! += sin(t * 9.5 + this.ph) * 0.022 * sob;
        break;
      }
      case "love": {
        const sway = sin(t * 1.6 + this.ph * 2);
        P[CH + 2]! += 0.08 * sway; P[HD + 2]! += 0.14 * sway; P[CH]! += 0.045; P[HD]! -= 0.06;
        P[HP + 1]! += 0.004 * abs(sin(t * 3.2 + this.ph));
        break;
      }
      case "moved": {
        const sway = sin(t * 1.2 + this.ph * 2);
        P[CH + 2]! += 0.03 * sway; P[HD + 2]! += 0.06 * sway; P[HD]! += 0.05;
        break;
      }
      case "excited": {
        const bounce = abs(sin(t * 6.2 + this.ph));
        P[HP + 1]! += 0.011 * bounce; P[CH]! += 0.04 * bounce; P[HD]! -= 0.05 * bounce;
        break;
      }
      default: break;
    }
  }
  private vWas = 0; private eyeLead = 0;
  /** a point on the seat or the floor beside the hips, reached with a flat hand: laid into the pose's own row */
  private toSeat(h: number, side: number, w: number, x: number, y: number, z: number) {
    if (w < 0.002 || (this.carry && (side > 0 ? CARRY[this.carry].L : CARRY[this.carry].R))) return; const P = this.P, G = this.tmp; b2.copy(this.chestQ).invert();
    a1.set(side * x, y + 0.035, z).sub(this.chestPos).applyQuaternion(b2); a2.set(side * 0.2, -0.4, 0.85).applyQuaternion(b2); a3.set(0, -1, 0).applyQuaternion(b2); handTurn(b3, side, a2.x, a2.y, a2.z, a3.x, a3.y, a3.z); putQ(G, 0, b3);
    P[h] = mix(P[h]!, a1.x, w); P[h + 1] = mix(P[h + 1]!, a1.y, w); P[h + 2] = mix(P[h + 2]!, a1.z, w); nlerp(P, P, G, h + H_Q, h + H_Q, 0, w); P[h + H_O] = mix(P[h + H_O]!, 1, w); P[h + H_E] = mix(P[h + H_E]!, side * 0.75, w); P[h + H_E + 1] = mix(P[h + H_E + 1]!, 0.1, w); P[h + H_E + 2] = mix(P[h + H_E + 2]!, -0.75, w); P[h + H_C] = mix(P[h + H_C]!, 0.12, w);
  }
  /** tapped: wide eyes, down, up with the arms out, a soft landing, a happy face */
  private hopping(dt: number, P: Row) {
    const u = (this.hopT += dt), stand = this.inner === "stand" ? 1 : 0.35, low = hold(u, 0, 0.1, 0.12, 0.2) + 0.8 * hold(u, 0.5, 0.57, 0.6, 0.8), air = clamp((u - 0.13) / 0.4, 0, 1), up = sin(PI * air); if (u > 1.5) { this.hopT = -1; return; }
    this.arc += up * 0.15 * (LYING.has(this.inner) ? 0.3 : 1); P[HP + 1]! -= 0.05 * low * stand; P[SP]! += 0.16 * low; P[HD]! -= 0.12 * low;
    if (!this.carry && stand === 1) for (let i = 0; i < 2; i++) { const h = i ? HR : HL, k = hold(u, 0.1, 0.24, 0.42, 0.75), R = this.tmp; this.book.arm(R, 0, i ? -1 : 1, 0.25, 1.15, 0.7, 0.2); for (let n = 0; n < HN; n++) if (n < H_Q || n >= H_E) P[h + n] = mix(P[h + n]!, R[n]!, k); }
  }
  private tmp = row();
  /** feet that an action moves itself (pedals, tree pose): laid over the pose's own, let go smoothly */
  private moveFeet(A: Ask, ek: number) {
    const P = this.P;
    for (let i = 0; i < 2; i++) {
      const f = i ? FR : FL, on = A.fOn[i]!, w = mix(this.ffrom[i]!, on ? 1 : 0, ek); this.fw[i] = w;
      if (on) { this.lastP[i]!.copy(A.fp[i]!); this.lastQ[i]!.copy(A.fq[i]!); this.lastK[i]!.copy(A.fk[i]!); if (this.ffrom[i]! > 0.01 && ek < 1) { this.lastP[i]!.lerpVectors(this.fromP[i]!, A.fp[i]!, ek); this.lastQ[i]!.copy(this.fromQ[i]!).slerp(A.fq[i]!, ek); } }
      if (w < 0.002) continue; const p = this.lastP[i]!, k = this.lastK[i]!;
      P[f] = mix(P[f]!, p.x, w); P[f + 1] = mix(P[f + 1]!, p.y, w); P[f + 2] = mix(P[f + 2]!, p.z, w); P[f + F_K] = mix(P[f + F_K]!, k.x, w); P[f + F_K + 1] = mix(P[f + F_K + 1]!, k.y, w); P[f + F_K + 2] = mix(P[f + F_K + 2]!, k.z, w);
      getQ(b1, P, f + F_Q); b1.slerp(this.lastQ[i]!, w); putQ(P, f + F_Q, b1); P[f + F_P] = P[f + F_P]! * (1 - w); P[f + F_T] = P[f + F_T]! * (1 - w);
    }
    if (!isNaN(A.leg)) this.legNow = A.leg; if (!isNaN(this.legNow)) P[ST] = mix(P[ST]!, this.legNow, max(this.fw[0]!, this.fw[1]!));
  }
  /** world point of a machine in root space */
  private point(o: LimbTarget, out: V) { if ((o as THREE.Object3D).isObject3D) { const q = o as THREE.Object3D; q.updateWorldMatrix(true, false); out.setFromMatrixPosition(q.matrixWorld); } else out.copy(o as V); return this.toRoot(out); }
  private ledMask = 0; private tp = [v3(), v3()];
  /** a hand or foot is taken over by a point, or let go again: it glides there and back */
  private led() {
    const T = this.targets, now = T ? (this.inReach(T.handL) ? 1 : 0) + (this.inReach(T.handR) ? 2 : 0) + (this.inReach(T.footL) ? 4 : 0) + (this.inReach(T.footR) ? 8 : 0) : 0; if (now === this.ledMask) return;
    this.ledMask = now; if (this.ak > 0 && !this.fresh) { this.reblend(0.32); this.wasOn[0] = this.wasOn[1] = false; }
  }
  /** a point left behind in another place is nobody's to hold */
  private inReach(o: LimbTarget | null | undefined) { return !!o && this.point(o, a2).lengthSq() < 4; }
  private follow(A: Ask, dt: number) {
    const T = this.targets!;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, h = i ? T.handR : T.handL, f = i ? T.footR : T.footL;
      if (h && this.inReach(h)) { const q = this.tp[i]!, far = q.distanceTo(a2), most = dt * 4.5; if (this.fresh || !(this.ledMask & (i ? 2 : 1)) || far <= most) q.copy(a2); else q.lerp(a2, most / far); a2.copy(q); A.hand(s, 2, s * a2.x, a2.y, a2.z, -0.12, 0.02, 1, -0.25, -1, 0, 0.75, -0.7, -0.3, 1.15, 0.8, GRIP[0], GRIP[1], GRIP[2]); }
      if (f && this.inReach(f)) { let pitch = 0; if ((f as THREE.Object3D).isObject3D) { b4.setFromRotationMatrix(m1.extractRotation((f as THREE.Object3D).matrixWorld)); b4.premultiply(b2.setFromAxisAngle(Y, -this.yaw)); a3.set(0, 0, 1).applyQuaternion(b4); pitch = -atan2(a3.y, hypot(a3.x, a3.z)); } A.sole(i, a2.x, a2.y, a2.z, clamp(pitch, -0.7, 0.9), s * 0.04, s * 0.06, 0.5, 1, this.rig.dims.ankle); }
    }
    if (T.footL || T.footR) A.leg = 0.02;
  }
  private habits(dt: number, walk: boolean) {
    const inner = this.inner, free = !this.action || this.waiting || this.action === "footSoak", idle = free && !this.carry && !(this.targets && ((this.targets.handL && this.targets.handR) || this.targets.footL || this.targets.footR)) && !walk && !this.busy && this.k >= 1 && !(this.expression && STIRRED.has(this.expression)) && inner !== "sleep" && inner !== "side" && inner !== "longsit" && inner !== "swim";
    if (!idle) { if (this.fidget) { this.fidget = null; if (free) this.reblend(0.3); } this.nextFidget = max(this.nextFidget, 1.6); return; }
    if (this.fidget) { this.fidgetT += dt; if (this.fidgetT > HABIT_LEN[this.fidget]) { this.fidget = null; this.nextFidget = SMALL.has(this.lastFidget!) ? 0.5 + this.rnd() * 1.1 : 1.6 + this.rnd() * 2.8; this.reblend(0.55); } return; }
    this.nextFidget -= dt; if (this.nextFidget < 0) { const list = habitsFor(this.kind, inner)!; let i = Math.floor(this.rnd() * list.length); if (list[i] === this.lastFidget) i = (i + 1) % list.length; this.fidget = this.lastFidget = list[i]!; this.fidgetT = 0; this.reblend(0.5); }
  }
  /** face down with nothing to do: the lower legs swing up behind, one after the other */
  private feetUp(P: Row, u: number) {
    const d = this.rig.dims, L1 = d.hip - d.knee, L2 = d.knee - d.ankle, k = hold(u, 0, 1, 3.3, 4.4);
    for (let i = 0; i < 2; i++) { const f = i ? FR : FL, a = k * (0.95 + 0.55 * sin(u * 3 + (i ? PI : 0))); P[f + 1]! += L2 * sin(a); P[f + 2] = mix(P[f + 2]!, P[HP + 2]! + (L1 + L2 * cos(a)) * 0.985, sm(0, 0.25, a)); getQ(b1, P, f + F_Q); b1.premultiply(b2.setFromAxisAngle(X, -a)); putQ(P, f + F_Q, b1); }
  }
  private joint(b: THREE.Bone, i: number) { const P = this.P; eu.set(P[i]!, P[i + 1]!, P[i + 2]!, "YXZ"); b.quaternion.setFromEuler(eu); }

  /* ---- looking ---- */
  private look(dt: number, free: number) {
    let gx = 0, gy = 0; const own = !this.hasLook && this.hasAt && !!this.action && !this.waiting && LATER.has(this.action) && this.t - this.at0 < (ONCE.get(this.action) ?? 1e9);
    const other = !own && this.main && (this.glance > 0.3 ? !this.hasLook : !this.hasLook && this.wMate) ? this.mateHead() : null;
    if ((this.hasLook || own || other) && free > 0.05) {
      const p = a1.copy(own ? this.at : other ?? this.lookP); this.toRoot(p); a2.copy(B_NECK).set(0, this.rig.dims.head - this.rig.dims.chest, 0).applyQuaternion(this.chestQ).add(this.chestPos); p.sub(a2).applyQuaternion(b2.copy(this.chestQ).invert());
      gx = atan2(p.x, p.z); gy = -atan2(p.y, hypot(p.x, p.z)); if (abs(gx) > 2.3) gx = 0; gx = clamp(gx, -1.15, 1.15) * free; gy = clamp(gy, -0.6, 0.65) * free - (this.P[NK]! + this.P[HD]!) * 0.7 * free;
    } else {
      this.wNext -= dt; if (this.wNext < 0) { this.wNext = 1.6 + this.rnd() * 3.6; const home = this.rnd() < 0.4; this.wMate = this.rnd() < 0.4; this.wx = home ? 0 : (this.rnd() - 0.5) * 1.1; this.wy = home ? 0 : (this.rnd() - 0.45) * 0.28; }
      const f = free * (this.walking ? 0.35 : 1); gx = this.wx * f; gy = this.wy * f;
    }
    const q = 1 - exp(-dt * 5.5); this.eyeX = clamp((gx - this.lx) * 1.6, -1, 1); this.eyeY = clamp(-(gy - this.ly) * 1.8, -1, 1); this.lx += (gx - this.lx) * q; this.ly += (gy - this.ly) * q;
    if (this.fresh) { this.lx = gx; this.ly = gy; }
  }
  private toRoot(p: V) { p.sub(this.root.position); return p.applyAxisAngle(Y, -this.yaw); }

  /* ---- hands ---- */
  private reach(ek: number, dt: number) {
    const A = this.ask, H = this.hands, P = this.P, G = this.tmp; let want = 0;
    if (this.ak > 0 && (A.on[0] !== this.onWas[0] || A.on[1] !== this.onWas[1])) { const l = A.on[0]!, r = A.on[1]!; this.reblend(clamp(this.adur, 0.28, 0.4)); this.wasOn[0] = this.onWas[0] && l; this.wasOn[1] = this.onWas[1] && r; ek = 0; } // halfway through an action a hand joins in or lets go
    this.onWas[0] = A.on[0]!; this.onWas[1] = A.on[1]!; b2.copy(this.chestQ).invert();
    for (let i = 0; i < 2; i++) {
      const h = i ? HR : HL, s = i ? -1 : 1;
      if (A.on[i]) {
        const sp = A.space[i]!, q = sp === 1 ? this.headQ : sp === 2 ? null : this.chestQ, p = a1.copy(A.p[i]!), f = a2.copy(A.f[i]!), n = a3.copy(A.n[i]!);
        if (sp === 1) p.applyQuaternion(this.headQ).add(this.headPos).sub(this.chestPos).applyQuaternion(b2); else if (sp === 2) p.sub(this.chestPos).applyQuaternion(b2);
        if (q !== this.chestQ) { if (q) { f.applyQuaternion(q); n.applyQuaternion(q); } f.applyQuaternion(b2); n.applyQuaternion(b2); }
        handTurn(b3, s, f.x, f.y, f.z, n.x, n.y, n.z); p.sub(a4.copy(A.tip[i]!).applyQuaternion(b3));
        put3(G, h, p.x, p.y, p.z); putQ(G, h + H_Q, b3); const e = A.e[i]!; put3(G, h + H_E, e.x, e.y, e.z); G[h + H_O] = A.follow[i] ? 0 : 1; G[h + H_C] = A.curl[i]!; G[h + H_T] = A.thumb[i]!; G[h + H_W] = 0; const wk = A.w[i]!;
        if (wk < 1) { for (let n = 0; n < HN; n++) if (n < H_Q || n >= H_E) G[h + n] = mix(P[h + n]!, G[h + n]!, wk); nlerp(G, P, G, h + H_Q, h + H_Q, h + H_Q, wk); }
        if (this.hasAt || sp === 2) { const far = hypot(p.x - s * this.rig.dims.shoulderX, p.y - (this.rig.dims.shoulderY - this.rig.dims.chest), p.z) - (this.rig.dims.upper + this.rig.dims.fore) * 0.97; if (p.z > 0.02) want = max(want, clamp(far * 2.4, 0, 0.75) * wk); }
      } else for (let n = 0; n < HN; n++) G[h + n] = P[h + n]!;
      if (i === this.pocketI && !this.targets) { const k = this.pocket(); if (k > 0.002) { this.book.hand(PK, 0, s, PKH[0], PKH[1], PKH[2], PKH[3], 0.55, 0.3); for (let n = 0; n < HN; n++) if (n < H_Q || n >= H_E) G[h + n] = mix(G[h + n]!, PK[n]!, k); nlerp(G, G, PK, h + H_Q, h + H_Q, H_Q, k); } }
      const F = this.handsFrom; if (ek < 1) {
        if (this.fit && !(this.action && LATER.has(this.action))) this.adur = clamp(0.14 + 1.1 * hypot(F[h]! - G[h]!, F[h + 1]! - G[h + 1]!, F[h + 2]! - G[h + 2]!), this.adur, 0.8); // far takes longer
        const eo = ek + (ek > 0.6 ? 0.045 * sin((PI * (ek - 0.6)) / 0.4) : 0); for (let n = 0; n < HN; n++) H[h + n] = mix(F[h + n]!, G[h + n]!, n < H_Q ? eo : ek); nlerp(H, F, G, h + H_Q, h + H_Q, h + H_Q, ek);
        const dip = this.wasOn[i] && A.on[i] ? 0.5 * sin(PI * ek) : 0; if (dip > 0.002) { for (let n = 0; n < H_Q; n++) H[h + n] = mix(H[h + n]!, P[h + n]!, dip); nlerp(H, H, P, h + H_Q, h + H_Q, h + H_Q, dip * 0.6); } // through a short rest between two actions
      } else for (let n = 0; n < HN; n++) H[h + n] = G[h + n]!;
      if (!this.targets && this.action !== "tissue") this.keepOut(i, h, dt); else this.ko[i]!.multiplyScalar(max(0, 1 - dt * 8));
    }
    this.fit = false;
    // lean in when a point is out of reach
    this.leanAt = clamp(this.leanAt + (want > 0.001 ? want * dt * 6 : -this.leanAt * dt * 1.2), 0, 0.85) * (this.action ? 1 : max(0, 1 - dt * 5));
  }
  private ko = [v3(), v3()]; private ho = [v3(), v3()];
  /** hands rest on thighs and belly, never inside them */
  private keepOut(i: number, h: number, dt: number) {
    const x0 = this.hands[h]!, y0 = this.hands[h + 1]!, z0 = this.hands[h + 2]!, ko = this.ko[i]!, H = this.hands, g = this.girth; b2.copy(this.chestQ).invert(); getQ(b3, H, h + H_Q); const palm = clamp(H[h + H_O]!, 0, 1) * 0.05;
    const tip = palm + 0.052 * clamp(H[h + H_O]!, 0, 1) * (1 - 0.7 * clamp(H[h + H_C]!, 0, 1));
    for (let pass = 0; pass < 3; pass++) { const W = a1.set(0, pass === 2 ? -tip : pass ? -palm : 0, 0).applyQuaternion(b3).add(a2.set(H[h]!, H[h + 1]!, H[h + 2]!)), rr = pass === 2 ? 0.004 : pass ? 0.0165 : 0.021; let mx = 0, my = 0, mz = 0;
      // belly and chest: an upright oval
      const top = 0.1, X1 = 0.135 * g + rr, Z1 = 0.11 * g + rr; if (W.y < top && W.y > -0.3) { const q = hypot(W.x / X1, W.z / Z1); if (q < 1) { const f = (1 / max(q, 0.15) - 1) * (1 - sm(top - 0.06, top, W.y)); mx += W.x * f; mz += W.z * f; } }
      if (this.inner !== "stand" || this.w > 0.1 || W.y < -0.24) for (let l = 0; l < 2; l++) for (let j = 0; j < 2; j++) {
        a3.copy(j ? this.kneeP[l]! : this.hipP[l]!).sub(this.chestPos).applyQuaternion(b2); a4.copy(j ? this.fp[l]! : this.kneeP[l]!).sub(this.chestPos).applyQuaternion(b2).sub(a3); const t = clamp(a5.subVectors(W, a3).dot(a4) / (a4.lengthSq() || 1), 0, 1); a5.addScaledVector(a4, -t); const D = a5.length(), r = (j ? mix(0.05, 0.036, t) : mix(0.072, 0.052, t)) + 0.012 + rr; if (D < r && D > 1e-4) { const f = (r - D) / D; mx += a5.x * f; my += a5.y * f; mz += a5.z * f; } }
      H[h]! += mx; H[h + 1]! += my; H[h + 2]! += mz; }
    // gives way over a few frames: a hand on its way across the belly goes round, it does not jump from one side to the other
    const q = this.fresh ? 1 : 1 - exp(-dt * 17); ko.x += (H[h]! - x0 - ko.x) * q; ko.y += (H[h + 1]! - y0 - ko.y) * q; ko.z += (H[h + 2]! - z0 - ko.z) * q; H[h] = x0 + ko.x; H[h + 1] = y0 + ko.y; H[h + 2] = z0 + ko.z;
  }
  /** 1 while a hand is at the pocket: taking something out, putting it back */
  private pocket() { const t = this.t; return max(this.inT > 0 ? 1 - sm(0.26, 0.62, t - this.inT) : 0, this.outT > 0 ? 1 - sm(0.3, 0.6, t - this.outT) : 0); }
  private inT = 0; private outT = 0; private pocketI = 1; private fit = false; private wasOn = [false, false]; private onWas = [false, false];
  /** the legs as the chest sees them: hip, knee, ankle, twice. Only looked at when they are near the arms */
  private legSeen = [v3(), v3(), v3(), v3(), v3(), v3()]; private legNear = false; private ev = [v3(), v3()];
  private pole = [v3(), v3()];
  private legsSeen() {
    const d = this.rig.dims; this.legNear = !this.targets && !LYING.has(this.inner) && (this.inner !== "stand" || this.hipP[0]!.y < d.hip - 0.05); if (!this.legNear) return;
    b2.copy(this.chestQ).invert(); for (let l = 0; l < 2; l++) { const o = l * 3; this.legSeen[o]!.copy(this.hipP[l]!); this.legSeen[o + 1]!.copy(this.kneeP[l]!); this.legSeen[o + 2]!.copy(this.fp[l]!); for (let j = 0; j < 3; j++) this.legSeen[o + j]!.sub(this.chestPos).applyQuaternion(b2); }
  }
  /** where the elbow has to give way so that the forearm passes beside a thigh and not through it; p = its direction, r = how far out it is */
  private elbow(i: number, S: V, dir: V, a: number, r: number, W: V, p: V, dt: number) {
    const v = this.ev[i]!, rounds = this.fresh ? 10 : 1; if (!this.legNear) { v.multiplyScalar(max(0, 1 - dt * 6)); if (v.lengthSq() < 1e-7) return; }
    for (let n = 0; n < rounds; n++) {
      let px = 0, py = 0, pz = 0; e0.copy(p).multiplyScalar(r).add(v); e0.addScaledVector(dir, -e0.dot(dir)); const rl = e0.length() || 1e-6; e0.multiplyScalar(r / rl).addScaledVector(dir, a).add(S);
      if (this.legNear) for (let k = 0; k < 3; k++) { e1.copy(e0).lerp(W, k * 0.3); for (let j = 0; j < 4; j++) { const o = (j >> 1) * 3 + (j & 1), A = this.legSeen[o]!, C = this.legSeen[o + 1]!; e2.subVectors(C, A); const t = clamp(e3.subVectors(e1, A).dot(e2) / (e2.lengthSq() || 1), 0, 1); e3.addScaledVector(e2, -t); const D = e3.length() || 1e-6, R0 = (j & 1 ? mix(0.05, 0.036, t) : mix(0.072, 0.052, t)) + 0.034; if (D < R0) { const f = ((R0 - D) / D) * 0.6; px += e3.x * f; py += e3.y * f; pz += e3.z * f; } } if (e1.y < 0.06 && e1.y > -0.3) { const g = this.girth, qx = e1.x / (0.13 * g + 0.02), qz = e1.z / (0.105 * g + 0.02), qq = hypot(qx, qz); if (qq < 1) { const f = min(1.5, 1 / max(qq, 0.2) - 1) * 0.6; px += e1.x * f; pz += e1.z * f; } } }
      const q = this.fresh ? 0.6 : min(1, dt * 12); v.x += px * q; v.y += py * q; v.z += pz * q; v.addScaledVector(dir, -v.dot(dir)); v.multiplyScalar(max(0, 1 - (this.fresh ? 0.1 : dt * 1.6))); if (v.length() > r * 2.2 + 0.02) v.setLength(r * 2.2 + 0.02);
    }
    p.multiplyScalar(r).add(v); p.addScaledVector(dir, -p.dot(dir)); if (p.lengthSq() < 1e-8) p.set(0, 1, 0); p.normalize();
  }
  private solveArm(i: number, dt: number) {
    const s = i ? "R" : "L", sd = i ? -1 : 1, h = i ? HR : HL, H = this.hands, B = this.rig.bones, d = this.rig.dims, L1 = d.upper, L2 = d.fore, arm = B[`arm${s}`], fore = B[`fore${s}`], hand = B[`hand${s}`];
    const S = a1.set(arm.position.x, d.shoulderY - d.chest, 0), W = a2.set(H[h]!, H[h + 1]!, H[h + 2]!), dir = a3.subVectors(W, S); let D = dir.length() || 1e-6; dir.multiplyScalar(1 / D);
    { // never through the head: slide the wrist around it
      const c0 = min(D, (L1 + L2) * 1.06), hx = S.x + dir.x * c0, hy = S.y + dir.y * c0 - (d.head - d.chest), hz = dir.z * c0, q = hypot(hx, hy, hz);
      const ho = this.ho[i]!; e0.set(0, 0, 0); if (q < 0.225 && hy > -0.2) { const m = 0.225 / (q || 1); e0.set(hx * m, hy * m + (d.head - d.chest), hz * m).sub(W); }
      ho.lerp(e0, this.fresh ? 1 : 1 - exp(-dt * 17)); if (ho.lengthSq() > 1e-8) { W.add(ho); dir.subVectors(W, S); D = dir.length() || 1e-6; dir.multiplyScalar(1 / D); }
    }
    const full = L1 + L2, st = clamp(D / (full * 0.985), 1, 1.025), l1 = L1 * st, l2 = L2 * st; this.gap[i] = max(0, D - (l1 + l2)); D = clamp(D, abs(l1 - l2) + 0.05, (l1 + l2) * 0.9995);
    const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), r = sqrt(max(0, l1 * l1 - a * a)), p = a4.set(H[h + H_E]!, H[h + H_E + 1]!, H[h + H_E + 2]!); p.addScaledVector(dir, -p.dot(dir)); if (p.lengthSq() < 1e-8) p.set(sd * 0.5, -0.3, -1).addScaledVector(dir, 0); p.normalize(); this.elbow(i, S, dir, a, r, W, p, dt);
    { // the elbow swings round, it never flips over
      const q = this.pole[i]!; if (!this.fresh) { e0.copy(q).addScaledVector(dir, -q.dot(dir)); if (e0.lengthSq() > 1e-4) { e0.normalize(); const an = atan2(e1.crossVectors(e0, p).dot(dir), clamp(e0.dot(p), -1, 1)), go = clamp(an * min(1, dt * 18), -dt * 9, dt * 9); e2.crossVectors(dir, e0); p.copy(e0).multiplyScalar(cos(go)).addScaledVector(e2, sin(go)).normalize(); } } q.copy(p);
    }
    const E = a5.copy(dir).multiplyScalar(a).addScaledVector(p, r), u = a2.copy(E).normalize(), z = a6.copy(p).multiplyScalar(-1); z.addScaledVector(u, -z.dot(u)).normalize(); const y = u.multiplyScalar(-1);
    basis(b1, a5.crossVectors(y, z), y, z); arm.quaternion.copy(b1); const bend = PI - acos(clamp((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1));
    fore.position.y = -l1; hand.position.y = -l2;
    b2.setFromAxisAngle(X, -bend); b1.multiply(b2); // forearm in chest space
    // hand: free (follows the forearm, turned by twist) or held at a given turn
    b3.setFromAxisAngle(Y, sd * -H[h + H_W]!); getQ(b4, H, h + H_Q); b4.premultiply(b1.invert()); if (b3.dot(b4) < 0) b4.set(-b4.x, -b4.y, -b4.z, -b4.w); b3.slerp(b4, clamp(H[h + H_O]!, 0, 1));
    // the forearm takes over half of the twist
    let tw = 2 * atan2(b3.y, b3.w); tw = wrap(tw) * 0.55; b4.setFromAxisAngle(Y, tw); fore.quaternion.copy(b2).multiply(b4); hand.quaternion.copy(b4.invert()).multiply(b3);
    const c = H[h + H_C]!, th = H[h + H_T]!; B[`fing1${s}`].rotation.set(0, 0, -sd * c); B[`fing2${s}`].rotation.set(0, 0, -sd * c * 1.15); B[`thumb${s}`].rotation.set(th * 0.55, 0, -sd * th * 1.1);
  }

  /* ---- feet ---- */
  /** ankle for a foot whose sole sits at z, pivoting on the ball (heel up) or on the heel (toes up) */
  private ankle(z: number, pitch: number, o: V) { const a = this.rig.dims.ankle, s = sin(pitch), c1 = cos(pitch); if (pitch >= 0) o.set(0, 0.018 + 0.085 * s + (a - 0.018) * c1, z + 0.085 - 0.085 * c1 + (a - 0.018) * s); else o.set(0, a * c1 - 0.045 * s, z - 0.045 + 0.045 * c1 + a * s); return o; }
  private stepFeet(dt: number, walk: boolean, w: number, v: number, T: number, duty: number, jog: number, rel: number) {
    const P = this.P, cy = cos(this.yaw), sy = sin(this.yaw), rx = this.root.position.x, rz = this.root.position.z, start = walk !== this.wasWalking && !this.fresh;
    const travel = v * T * duty, front = travel * mix(0.46, 0.38, jog), back = front - travel; this.settle = walk ? 0 : this.settle + dt;
    for (let i = 0; i < 2; i++) {
      const F = this.feet[i]!, f = i ? FR : FL, s = i ? -1 : 1, o = this.feet[1 - i]!, px = F.ox, py = F.oy, pz = F.oz, pp = F.op, pt = F.ot; let x = 0, y = 0, z = 0, pitch = 0, toe = 0;
      const nx = P[f]!, nz = P[f + 2]!, wx = rx + nx * cy + nz * sy, wz = rz - nx * sy + nz * cy, neutralPitch = 2 * atan2(P[f + F_Q]!, P[f + F_Q + 3]!);
      if (walk) {
        const p = (this.phase + (i ? 0.5 : 0)) % 1; let along = 0, lift = 0;
        if (p < duty) { const q = p / duty; along = front - travel * q; pitch = q < 0.16 ? mix(-0.32 * (1 - jog * 0.7), 0, sm(0, 0.16, q)) : mix(0.55, 0.95, sm(1, 2, v)) * Math.pow(clamp((q - 0.52) / 0.48, 0, 1), 1.7); toe = -max(0, pitch); }
        else { const q = (p - duty) / (1 - duty), q2 = q * q, q3 = q2 * q, m = -v * T * (1 - duty) * 0.8; along = (2 * q3 - 3 * q2 + 1) * back + (q3 - 2 * q2 + q) * m + (3 * q2 - 2 * q3) * front + (q3 - q2) * m; lift = mix(0.042, 0.1, jog) * clamp(v, 0.5, 1.3) * sin(PI * Math.pow(q, 0.85)); const top = mix(0.55, 0.95, sm(1, 2, v)); pitch = mix(top, -0.32 * (1 - jog * 0.7), sm(0, 0.82, q)); toe = -max(0, pitch) * (1 - sm(0, 0.35, q)); }
        this.ankle(along, pitch, a1); y = a1.y + lift; x = nx * (1 - 0.25 * min(1, v)) + a1.z * sin(rel); z = a1.z * cos(rel) + 0.006;
        F.x = rx + x * cy + z * sy; F.z = rz - x * sy + z * cy; F.yaw = this.yaw + rel * 0.5; F.u = 1;
      } else {
        const free = 1 - P[f + F_P]!, err = hypot(wx - F.x, wz - F.z), ey = abs(wrap(this.yaw - F.yaw));
        if (this.fresh || err > 0.75 || free > 0.98) { F.x = wx; F.z = wz; F.yaw = this.yaw; F.u = 1; }
        if (start && !this.fresh) { const airborne = py > this.rig.dims.ankle + 0.03; if (airborne || i === 1 && this.feet[0]!.u >= 1 && err > 0.03) this.lift(F, wx, wz, this.yaw, 0.2); }
        if (F.u >= 1 && (o.u >= 1 || o.u > 0.7 && err > 0.2) && (err > 0.075 || ey > 0.42 || (this.settle > 0.35 && (err > 0.022 || ey > 0.12)))) this.lift(F, wx, wz, this.yaw, clamp(0.3 - err * 0.25 - abs(this.yawRate) * 0.02, 0.17, 0.3));
        let up2 = 0;
        if (F.u < 1) { F.u = min(1, F.u + dt / F.dur); const q = F.u, e = q * q * (3 - 2 * q); F.tx += (wx - F.tx) * min(1, dt * 14); F.tz += (wz - F.tz) * min(1, dt * 14); F.tyaw = this.yaw; F.x = mix(F.fx, F.tx, e); F.z = mix(F.fz, F.tz, e); F.yaw = F.fyaw + wrap(F.tyaw - F.fyaw) * e; up2 = sin(PI * q) * F.lift; pitch = sin(PI * q) * 0.22; }
        const dx = F.x - rx, dz = F.z - rz, lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; x = mix(lx, nx, free); z = mix(lz, nz, free); y = P[f + 1]! + up2; toe = P[f + F_T]! - pitch * 0.6;
      }
      if (start) { F.rx = px - x; F.ry = py - y; F.rz = pz - z; F.rp = pp - pitch; F.rt = pt - toe; }
      const q = exp(-dt * 13); F.rx *= q; F.ry *= q; F.rz *= q; F.rp *= q; F.rt *= q;
      x += F.rx; y = this.inner === "swim" || this.surface < 0 || (i ? this.targets?.footR : this.targets?.footL) ? y + F.ry : max(0.03, y + F.ry); z += F.rz; pitch += F.rp; toe += F.rt; F.ox = x; F.oy = y; F.oz = z; F.op = pitch; F.ot = toe;
      if (this.jump + this.arc > 0) y += this.jump + this.arc;
      this.fp[i]!.set(x, y, z); this.ft[i] = toe;
      // turn of the foot: the pose's own, plus how far the planted foot lags behind the body, plus the roll over heel and ball
      const lag = walk ? rel * 0.5 : wrap(F.yaw - this.yaw) * P[f + F_P]!; b1.setFromAxisAngle(Y, lag); b2.setFromAxisAngle(X, pitch); this.fq[i]!.copy(b1).multiply(getQ(b3, P, f + F_Q)).multiply(b2);
      void s; void w; void neutralPitch;
    }
  }
  private lift(F: Foot, x: number, z: number, yaw: number, dur: number) { F.fx = F.x; F.fz = F.z; F.fyaw = F.yaw; F.tx = x; F.tz = z; F.tyaw = yaw; F.u = 0; F.dur = dur; F.lift = 0.028 + min(0.03, hypot(x - F.x, z - F.z) * 0.2); }
  private hipP = [v3(), v3()]; private kneeP = [v3(), v3()];
  private fp = [v3(), v3()]; private fq = [q4(), q4()]; private ft = [0, 0];
  private solveLeg(i: number) {
    const s = i ? "R" : "L", B = this.rig.bones, d = this.rig.dims, P = this.P, f = i ? FR : FL, L1 = d.hip - d.knee, L2 = d.knee - d.ankle, leg = B[`leg${s}`], shin = B[`shin${s}`], ft = B[`foot${s}`];
    const S = a1.copy(leg.position).applyQuaternion(this.hipsQ).add(this.hipsPos), dir = a3.subVectors(this.fp[i]!, S); let D = dir.length() || 1e-6; dir.multiplyScalar(1 / D);
    // seated legs are a little longer than standing ones, so that feet meet the floor from a normal chair
    const given = P[ST]!, l1 = L1 * (1 + given * 0.3), l2b = L2 * (1 + given), need = D / ((l1 + l2b) * 0.99), st = clamp(need, 1, 1.025), k1 = l1 * st, k2 = l2b * st; D = clamp(D, abs(k1 - k2) + 0.07, (k1 + k2) * 0.9995);
    const a = (k1 * k1 - k2 * k2 + D * D) / (2 * D), r = sqrt(max(0, k1 * k1 - a * a)), p = a4.set(P[f + F_K]!, P[f + F_K + 1]!, P[f + F_K + 2]!); p.addScaledVector(dir, -p.dot(dir)); if (p.lengthSq() < 1e-8) p.set(0, 0, 1); p.normalize();
    this.hipP[i]!.copy(S); this.kneeP[i]!.copy(S).addScaledVector(dir, a).addScaledVector(p, r); const u = a5.copy(dir).multiplyScalar(a).addScaledVector(p, r).normalize(), z = a6.copy(p); z.addScaledVector(u, -z.dot(u)).normalize(); const y = u.multiplyScalar(-1);
    basis(b1, a2.crossVectors(y, z), y, z); leg.quaternion.copy(b2.copy(this.hipsQ).invert()).multiply(b1); const bend = PI - acos(clamp((k1 * k1 + k2 * k2 - D * D) / (2 * k1 * k2), -1, 1));
    shin.quaternion.setFromAxisAngle(X, bend); shin.position.y = -k1; ft.position.y = -k2; b1.multiply(shin.quaternion).invert(); ft.quaternion.copy(b1).multiply(this.fq[i]!); B[`toe${s}`].rotation.x = this.ft[i]!;
  }

  /* ---- face ---- */
  private smileNow = 0.8; private openNow = 1; private mouthNow = 0; private browNow = 0;
  private showFace(dt: number, an: Float64Array, eyes: number) {
    this.blink -= dt; if (this.blink < 0) { this.blinkK = 1; this.blink = 1.8 + this.rnd() * 3.8; if (this.rnd() < 0.15) this.blink = 0.28; } this.blinkK = max(0, this.blinkK - dt / 0.17); const bl = 1 - sin(PI * this.blinkK); const hop = this.hopT;
    let open = eyes * (1 - an[16]!), smile = isNaN(this.ask.smile) ? 0.8 : this.ask.smile, mouth = an[17]!, brow = an[18]!; const t = this.t;
    switch (this.expression) { case "neutral": smile = 0.1; break; case "smile": smile = 1; break; case "happy": smile = 1; open = min(open, 0.0); mouth = max(mouth, 0.5); brow += 0.4; break; case "sleep": open = 0; smile = 0.3; break; case "focus": smile = 0.1; brow -= 0.5; open *= 0.88; break; case "surprised": open = 1.12; mouth = max(mouth, 0.55); brow = 1; smile = 0; break; case "chew": mouth = max(mouth, 0.12 + 0.12 * sin(t * 9)); break;
      // watching something: the face comes in waves, never frozen at full strength
      case "cry": { const sob = 0.65 + 0.35 * sin(t * 2.3 + this.ph * 4); smile = -0.85; open = min(open, 0.38); brow = 0.95 * sob; mouth = max(mouth, 0.3 + 0.3 * sob * (0.5 + 0.5 * sin(t * 12))); break; }
      case "laugh": { const burst = hold((t * 0.21 + this.ph * 0.37) % 1, 0, 0.08, 0.44, 0.58); smile = 1; open = min(open, 1 - 0.98 * burst); brow = 0.75; mouth = max(mouth, 0.45 + burst * (0.55 + 0.22 * sin(t * 10.5))); break; }
      case "scared": { const jump = hold((t * 0.17 + this.ph * 0.53) % 1, 0, 0.015, 0.06, 0.14); smile = -0.45; open = 1.18 + 0.12 * jump; brow = 1; mouth = max(mouth, 0.5 + 0.4 * jump + 0.08 * sin(t * 17)); break; }
      case "love": smile = 1; open = min(open, 0.42); brow = 0.8; mouth = max(mouth, 0.34 + 0.08 * sin(t * 2.6)); break;
      case "moved": { const swell = 0.6 + 0.4 * sin(t * 1.7 + this.ph * 3); smile = 0.35; open = min(open, 0.45); brow = 0.95 * swell; mouth = max(mouth, 0.24 + 0.14 * swell * (0.5 + 0.5 * sin(t * 8))); break; }
      case "excited": smile = 1; open = 1.05; brow = 0.8; mouth = max(mouth, 0.5 + 0.16 * sin(t * 6.5)); break; }
    if (hop >= 0) { if (hop < 0.26) { open = 1.15; brow = 1; mouth = max(mouth, 0.45); } else { const k = 1 - sm(1.1, 1.45, hop); smile = 1; open = min(open, 1 - k); mouth = max(mouth, 0.5 * k); brow += 0.5 * k; } }
    const q = min(1, dt * 12); this.smileNow += (smile - this.smileNow) * q; this.openNow += (open - this.openNow) * min(1, dt * 14); this.mouthNow += (mouth - this.mouthNow) * min(1, dt * 22); this.browNow += (brow - this.browNow) * q;
    this.face?.set(this.openNow * (this.openNow > 0.3 ? bl : 1), this.smileNow, this.mouthNow, this.browNow, clamp(this.eyeX + an[19]! + this.eyeLead * 0.7, -1, 1), clamp(this.eyeY + an[20]!, -1, 1));
  }
  mouthPoint(out: V) { return this.face?.mouth ? out.copy(this.face.mouth) : out.set(0, -0.097, 0.178); }

  /* ---- props that follow more than one hand ---- */
  private placeProps(t: number) {
    const pk = this.pocketI === 1 ? this.pocket() : 0;
    for (const h of this.held) {
      const o = h.prop.obj, id = h.m.id;
      if (pk > 0.01 && h.m.on === "chest" && id !== "scopeNeck" && !this.carry) { // still in the one hand that fetched it
        const A = this.hands; a1.set(0.02, -0.075, 0).applyQuaternion(getQ(b1, A, HR + H_Q)); o.position.lerpVectors(h.p, a2.set(A[HR]!, A[HR + 1]!, A[HR + 2]!).add(a1), pk); continue;
      }
      if (h.m.on === "chest" && this.hung && h.m === CARRY[this.hung].m && this.bothHands) { // between the hands that hold it
        const C = CARRY[this.hung], A = this.hands, act2 = this.action, free = act2 === "pickUp" || act2 === "putDown" || act2 === "carry" || act2 === "serve"; let n = 0; a1.set(0, 0, 0);
        for (let i = 0; i < 2; i++) { if (this.ask.on[i] && !free && !this.waiting) continue; const k = i ? HR : HL, p = (i ? C.R : C.L)![0]; a1.x += A[k]! - (i ? -1 : 1) * p[0]!; a1.y += A[k + 1]! - p[1]!; a1.z += A[k + 2]! - p[2]!; n++; }
        if (n) o.position.copy(h.p).addScaledVector(a1, 1 / n);
      }
      else if (h.m.on === "chest" && this.hung && h.m === CARRY[this.hung].m && CARRY[this.hung].L) {
        const [p, f, g] = CARRY[this.hung].L!, A = this.hands; handTurn(b1, 1, f[0]!, f[1]!, f[2]!, g[0]!, g[1]!, g[2]!); getQ(b2, A, HL + H_Q).multiply(b1.invert());
        const k = ease(this.ck[0]!); b1.identity().slerp(b2, k); a1.set(h.p.x - p[0]!, h.p.y - p[1]!, h.p.z - p[2]!).applyQuaternion(b1); a2.set(A[HL]!, A[HL + 1]!, A[HL + 2]!).add(a1); o.position.copy(a2); o.quaternion.copy(b1).multiply(h.q);
      }
      else if (id === "scopeNeck") { const tube = o.children[o.children.length - 1]!, A = this.hands; a1.set(0, 0, 0.138); a2.set(0.012, -0.075, 0).applyQuaternion(getQ(b1, A, HR + H_Q)).add(a3.set(A[HR]!, A[HR + 1]!, A[HR + 2]!)); a3.subVectors(a2, a1); const l = a3.length() || 1; tube.position.addVectors(a1, a2).multiplyScalar(0.5); tube.scale.set(1, l, 1); tube.quaternion.setFromUnitVectors(Y, a3.multiplyScalar(1 / l)); }
      else if (id === "wateringCan") { a1.set(0, 0, 1).applyQuaternion(getQ(b1, this.hands, HR + H_Q)).applyQuaternion(this.chestQ); o.userData.pour = this.action === "waterPlant" ? clamp(-a1.y * 1.7, 0, 1) : 0; }
      else if (id === "hoop") { const w = 5.6 * this.I; o.position.set(this.hipsPos.x - 0.1 * cos(t * w), this.hipsPos.y + 0.085 + 0.012 * sin(t * w * 2), this.hipsPos.z - 0.1 * sin(t * w)); o.rotation.set(0.09 * sin(t * w), 0, -0.09 * cos(t * w)); }
      else if (id === "shirt") { const A = this.hands; o.position.set((A[HL]! + A[HR]!) / 2, (A[HL + 1]! + A[HR + 1]!) / 2 + 0.06, (A[HL + 2]! + A[HR + 2]!) / 2 + 0.02); o.rotation.z = (A[HL + 1]! - A[HR + 1]!) * 1.5; }
      else if (id === "laundry" && this.action === "loadLaundry") { const A = this.hands; o.position.set((A[HL]! + A[HR]!) / 2, (A[HL + 1]! + A[HR + 1]!) / 2 + 0.02, (A[HL + 2]! + A[HR + 2]!) / 2 + 0.04); }
      else if (id === "handTowel") { o.position.set(0.012 * sin(t * 9), 0.17, -0.03); o.rotation.set(0, 0.12 * sin(t * 9), 0); }
      else if (id === "veg" && h.m.on === "root") { if (this.hasAt) { this.toRoot(a1.copy(this.at)); o.position.copy(a1); } else o.position.set(0.035, 0.8, 0.3); }
    }
  }

  /* ---- actions ---- */
  private act(a: PersonAction, u: number, t: number, A: Ask) {
    const I = this.I, seated = this.inner !== "stand", ad = A.add, tw = t * I; let at = false; const R = a1b;
    if (this.hasAt) { this.toRoot(R.copy(this.at)); at = true; }
    const CHEST = 0, HEAD = 1, ROOT = 2;
    if (LATER.has(a)) { if (PAIR.has(a)) this.findMate(); laterAct(this, a, u, t, I, A, R, at, seated, this.surface); return; }
    switch (a) {
      case "phone": {
        const sw = hold((t * 0.42 + this.ph) % 1, 0, 0.12, 0.2, 0.34); ad[12] = 0.42; ad[9] = 0.05; A.look = 0; A.ey = -0.5; A.smile = 0.6;
        A.hand(1, CHEST, 0.06, -0.03, 0.222, -0.12, 0.92, 0.42, -0.85, 0.1, -0.1, 0.75, -0.75, -0.3, 0.75, 0.35);
        A.hand(-1, CHEST, 0.06, -0.03, 0.222, -0.12, 0.92, 0.42, -0.85, 0.1, -0.1, 0.75, -0.75, -0.3, 0.75, 0.25 + sw * 0.6); break;
      }
      case "read": {
        ad[12] = 0.36; ad[9] = 0.04; A.look = 0; A.ey = -0.4; A.ex = sin(t * 0.9) * 0.5; A.smile = 0.5; const turn = hold((t * 0.13) % 1, 0, 0.05, 0.07, 0.13);
        A.hand(1, CHEST, 0.118, -0.045, 0.222, -0.2, 0.85, 0.5, -0.75, 0.15, 0.2, 0.8, -0.7, -0.3, 0.8, 0.5);
        A.hand(-1, CHEST, 0.118 - turn * 0.1, -0.045 + turn * 0.05, 0.222 - turn * 0.02, -0.2, 0.85, 0.5, -0.75, 0.15, 0.2, 0.8, -0.7, -0.3, 0.8, 0.5); break;
      }
      case "drink": {
        const c = (u * 0.2 * I) % 1, s = hold(c, 0.16, 0.3, 0.5, 0.64), tip = hold(c, 0.27, 0.36, 0.46, 0.54), straw = this.drink === "milktea" || this.drink === "pearl"; ad[12] = -0.05 * tip + (straw ? 0.12 * s : 0); A.look = 1 - s; A.eyes = straw ? 1 : 1 - tip; A.mouth = straw ? 0.12 * s : 0.16 * tip; A.smile = 0.7;
        // low hold and drinking hold, blended; the cup's rim comes to the lips
        const px = mix(0.12, 0.052, s), py = mix(0.0, straw ? 0.105 : 0.17, s), pz = mix(0.2, straw ? 0.17 : 0.158, s), l = straw ? 0.1 : 0.75 * tip;
        A.hand(-1, CHEST, px, py, pz, mix(-0.35, -0.75, s), mix(0.05, 0.15 + l * 0.5, s), mix(0.95, 0.55, s), mix(-0.95, -0.5, s), 0, mix(-0.2, -0.7, s), 0.75, -0.7, -0.15 + s * 0.2, 0.95, 0.75); break;
      }
      case "eat":
      case "breakfast": {
        const c = (u * 0.34 * I) % 1, s = hold(c, 0.22, 0.42, 0.5, 0.68), bite = hold(c, 0.38, 0.43, 0.49, 0.54), chew = hold(c, 0.55, 0.6, 0.92, 1); ad[12] = 0.24 - 0.12 * s; ad[9] = 0.06; A.look = 0.25; A.ey = -0.35 * (1 - s); A.mouth = 0.75 * bite + chew * (0.1 + 0.1 * sin(t * 11)); A.smile = 0.75;
        A.hand(1, CHEST, 0.085, 0.0, 0.215, -0.45, 0.1, 0.9, 0.05, 1, -0.1, 0.8, -0.7, -0.1, 0.45, 0.35);
        const dip = sin(t * 7) * 0.008 * (1 - s); // tips from the bowl to the mouth
        a2.set(0.03, 0.055 + dip, 0.235); a3.copy(this.mouthPoint(a4)).add(a5.set(0, 0, 0.012)).applyQuaternion(this.headQ).add(this.headPos).sub(this.chestPos).applyQuaternion(b2.copy(this.chestQ).invert()); a2.lerp(a3, s);
        A.hand(-1, CHEST, -a2.x, a2.y, a2.z, -0.72, mix(-0.5, 0.12, s), mix(0.35, -0.42, s), -0.35, mix(-0.75, -0.6, s), mix(-0.35, -0.6, s), 0.7, -0.8, -0.05, 0.75, 0.6, ...TIP.chopsticks); break;
      }
      case "type": {
        const b = (k: number) => max(0, sin(t * 13 + k)) * 0.22; ad[12] = 0.1; A.look = 0.35; A.smile = 0.35; A.ex = sin(t * 0.7) * 0.4; ad[9] = 0.05; const ty = at ? R.y + 0.045 : 0, tz = at ? R.z - 0.06 : 0;
        for (const s of SIDES) { const k = s > 0 ? 0 : 2.1, dx = 0.012 * sin(t * 1.7 + k); if (at) A.hand(s, ROOT, 0.07 + s * R.x + dx, ty + 0.006 * sin(t * 9 + k), tz, -0.18, -0.12, 1, 0, -1, -0.1, 0.85, -0.6, -0.4, 0.25 + b(k), 0.2); else A.hand(s, CHEST, 0.072 + dx, 0.0 + 0.006 * sin(t * 9 + k), 0.22, -0.18, -0.12, 1, 0, -1, -0.1, 0.85, -0.6, -0.4, 0.25 + b(k), 0.2); } break;
      }
      case "gamepad": {
        const j = sin(t * 2.1) * 0.02; ad[12] = 0.14; A.look = 0.2; A.smile = 0.4; A.brow = -0.3 + 0.3 * sin(t * 0.8); ad[11] = j; ad[6] = 0.07;
        for (const s of SIDES) A.hand(s, CHEST, 0.066, -0.085 + s * j * 0.4, 0.205, -0.28, 0.12, 0.95, -0.95, 0.05, -0.25, 0.8, -0.6, -0.4, 0.95, 0.35 + 0.35 * max(0, sin(t * 7 + s))); break;
      }
      case "remote": { const p = hold((t * 0.5) % 1, 0, 0.1, 0.2, 0.3); A.look = 0.4; A.hand(-1, CHEST, 0.12, -0.02 + p * 0.01, 0.27, -0.15, 0.12, 1, -0.95, -0.1, 0.1, 0.55, -0.85, -0.3, 0.9, 0.3 + p * 0.5); break; }
      case "talk": {
        const g = sm(-0.2, 0.7, sin(t * 0.9 + this.ph)), q = sin(t * 3.1); A.mouth = max(0, sin(t * 10.5) * 0.5 + sin(t * 6.7) * 0.35) * 0.55; A.smile = 0.85; ad[13] = 0.05 * sin(t * 1.3); ad[14] = 0.05 * sin(t * 0.8); ad[12] = 0.03 * sin(t * 2.6); A.brow = 0.35 * sin(t * 1.1); A.look = 0.7;
        A.hand(-1, CHEST, 0.14 + 0.02 * q, mix(-0.09, 0.02, g) + 0.012 * q, 0.2, -0.25, mix(0.1, 0.55, g), 0.8, -0.35, 0.75, -0.3, 0.75, -0.7, -0.35, 0.28, 0.1); if (!seated) A.hand(1, CHEST, 0.15 - 0.015 * q, mix(0.0, -0.09, g) + 0.01 * sin(t * 2.7), 0.185, -0.2, 0.35, 0.85, -0.4, 0.7, -0.3, 0.75, -0.7, -0.35, 0.3, 0.1); break;
      }
      case "wave": { const q = sin(t * 9.5 * I); A.smile = 1; A.mouth = 0.35; ad[14] = -0.07; ad[8] = 0.05; A.brow = 0.5; A.hand(-1, CHEST, 0.3 + 0.045 * q, 0.255, 0.09, 0.32 * q + 0.1, 1, 0.05, 0, 0, 1, 0.85, -0.75, -0.25, 0.08, 0.0); break; }
      case "cheer": { const q = abs(sin(t * 6 * I)); A.smile = 1; A.mouth = 0.5; A.eyes = 0; A.brow = 0.6; ad[1] = seated ? 0 : q * 0.035 - 0.02; ad[12] = -0.12; for (const s of SIDES) A.hand(s, CHEST, 0.31, 0.32 + q * 0.065, 0.04, 0.25, 1, 0.1, -0.3, 0, 1, 0.9, -0.5, -0.3, 1.2, 0.8); break; }
      case "chop": {
        const k = abs(sin(t * 6.2 * I)), slide = ((t * 0.3) % 1) * 0.05, bx = at ? R.x : 0.0, by = at ? R.y : 0.8, bz = at ? R.z : 0.3; ad[12] = 0.5; ad[6] = 0.1; ad[9] = 0.06; A.look = 0; A.ey = -0.5; A.smile = 0.5;
        A.hand(-1, ROOT, -(bx - 0.085 + slide * 0.5), by + 0.062 + k * 0.045, bz - 0.055, -0.55, -0.42 + k * 0.3, 0.72, -0.72, -0.55, -0.35, 0.9, -0.5, -0.35, 1.25, 0.8);
        A.hand(1, ROOT, bx + 0.095 + slide * 0.5, by + 0.085, bz - 0.03, -0.6, -0.68, 0.42, -0.45, -0.75, -0.3, 0.9, -0.45, -0.35, 0.85, 0.4); break;
      }
      case "washVeg": case "dishes": {
        const c = t * 5.5 * I, dish = a === "dishes", x = at ? R.x : 0, y = at ? R.y : 0.7, z = at ? R.z : 0.3; ad[12] = 0.48; ad[6] = 0.13; ad[9] = 0.06; A.look = 0; A.ey = -0.5; A.smile = 0.6;
        A.hand(1, ROOT, x + 0.075, y + 0.03 + 0.006 * sin(c * 0.5), z - 0.02, -0.5, dish ? 0.25 : -0.3, 0.75, -0.75, dish ? 0.1 : 0.3, -0.4, 0.95, -0.35, -0.3, 0.7, 0.4);
        A.hand(-1, ROOT, -(x - 0.045 + 0.028 * cos(c)), y + 0.045 + 0.02 * sin(c), z - 0.015, -0.6, -0.35, 0.65, -0.6, -0.55, -0.4, 0.95, -0.3, -0.3, 0.8, 0.4); break;
      }
      case "stir": {
        const c = t * 3.6 * I, x = at ? R.x : -0.02, y = at ? R.y : 0.86, z = at ? R.z : 0.33; ad[12] = 0.4; ad[6] = 0.06; A.look = 0.1; A.ey = -0.4; A.smile = 0.7; ad[7] = 0.04 * cos(c);
        A.hand(-1, ROOT, -(x + 0.035 * cos(c)), y - 0.045, z + 0.03 * sin(c), -0.4, -0.6, 0.72, -0.85, -0.2, -0.3, 0.7, -0.85, -0.2, 1.05, 0.7, ...TIP.spatula);
        A.hand(1, ROOT, x + 0.15, y - 0.03, z - 0.13, -0.3, -0.1, 0.9, 0, -1, 0, 0.8, -0.8, -0.4, 1.1, 0.7); break;
      }
      case "scoopRice": {
        const c = (t * 0.38 * I) % 1, s = hold(c, 0.3, 0.48, 0.62, 0.85), x = at ? R.x : -0.06, y = at ? R.y : 0.88, z = at ? R.z : 0.31; ad[12] = 0.4; ad[6] = 0.08; A.look = 0.1; A.ey = -0.4;
        A.hand(1, CHEST, 0.105, 0.0, 0.205, -0.45, 0.1, 0.9, 0.05, 1, -0.1, 0.8, -0.7, -0.1, 0.45, 0.35);
        a2.set(x, y - 0.03 + 0.05 * sin(c * 12) * (1 - s), z); a3.set(0.06, 0.055, 0.225).applyQuaternion(this.chestQ).add(this.chestPos); a2.lerp(a3, s); a2.y += 0.05 * sin(PI * s);
        A.hand(-1, ROOT, -a2.x, a2.y, a2.z, mix(-0.3, -0.9, s), mix(-0.6, -0.38, s), mix(0.65, 0.22, s), mix(-0.7, -0.25, s), -0.5, mix(-0.3, -0.75, s), 0.85, -0.6, -0.3, 1.0, 0.7, ...TIP.riceScoop); break;
      }
      case "serve": case "carry": {
        const b = a === "carry", y = b ? -0.105 : -0.085, x = b ? 0.135 : 0.1; ad[6] = -0.03; A.look = 0.7; A.smile = 0.9;
        for (const s of SIDES) A.hand(s, CHEST, x, y, b ? 0.215 : 0.225, b ? -0.35 : -0.3, 0.05, 0.95, b ? -0.8 : -0.35, b ? 0.55 : 0.95, 0, 0.6, -0.8, -0.35, b ? 0.5 : 0.25, 0.1); break;
      }
      case "brushTeeth": {
        const q = sin(t * 13 * I), l = sin(t * 0.9) * 0.03; ad[12] = 0.1; ad[14] = 0.05 * sin(t * 0.9); A.look = 0.15; A.mouth = 0.28; A.smile = 0.6;
        A.hand(-1, HEAD, -(0.0 + l + 0.012 * q), -0.1 + 0.006 * cos(t * 9), 0.205, -0.86, 0.12, -0.42, 0.2, -0.35, -0.85, 0.85, -0.6, 0.15, 0.95, 0.5, ...TIP.toothbrush); break;
      }
      case "washFace": { // both hands make a cup under the water, bring it up, rub the face, and again
        const c = u % 4.6, f = hold(c, 1.15, 1.7, 3.6, 4.2), x = at ? clamp(R.x, -0.2, 0.2) : 0, y = at ? R.y : 0.82, z = at ? clamp(R.z, 0.2, 0.46) : 0.33, rub = f * sin(t * 8 * I); if (!seated) bend(A, y, z, false, 1 - f);
        ad[6]! += 0.07 + 0.05 * f; ad[12]! += mix(0.26, 0.3, f); A.look = 0.08; A.ey = -0.45 * (1 - f); A.eyes = 1 - sm(0.35, 0.8, f); A.smile = 0.8;
        for (const s of SIDES) {
          a5.set(s * 0.148, -0.075 + 0.024 * rub * s, 0.142).applyQuaternion(this.headQ).add(this.headPos); a6.set(s * 0.02, 0.92, -0.3).applyQuaternion(this.headQ); e0.set(-s * 0.74, 0, -0.67).applyQuaternion(this.headQ);
          const wx = x + s * 0.03, wy = y - 0.012 + 0.006 * sin(t * 5 + s), wz = z - 0.01;
          A.hand(s, ROOT, s * mix(wx, a5.x, f), mix(wy, a5.y, f), mix(wz, a5.z, f), s * mix(-s * 0.25, a6.x, f), mix(0.12, a6.y, f), mix(0.95, a6.z, f), s * mix(-s * 0.35, e0.x, f), mix(0.95, e0.y, f), mix(-0.1, e0.z, f), 0.85, -0.65, -0.15 * (1 - f), mix(0.5, 0.15, f), mix(0.3, 0.1, f), mix(0.012, 0.017, f), mix(-0.055, -0.066, f), 0);
        }
        break;
      }
      case "toner": case "cream": case "mask": {
        const c = t * 5 * I, stay = a === "mask" ? 0 : 1; ad[12] = 0.02; A.look = 0.1; A.eyes = a === "mask" ? 0 : 1 - sm(0.2, 0.6, sin(t * 0.8)); A.smile = 0.9;
        for (const s of SIDES) { const cream = a === "cream" && s > 0, p = max(0, sin(c + (s > 0 ? 0 : PI))) * 0.03 * stay;
          if (cream) A.hand(1, CHEST, 0.09, 0.02, 0.2, -0.45, 0.1, 0.9, 0.05, 1, -0.1, 0.8, -0.7, -0.1, 0.7, 0.4); else { if (!stay) A.w[s > 0 ? 0 : 1] = hold(u % 6, 0, 0.5, 2, 2.6); A.hand(s, HEAD, 0.142 + p * 0.8, -0.078, 0.138 + p * 0.8, 0.02, 0.92, -0.3, -0.74, 0, -0.67, 0.85, -0.7, 0.0, 0.15, 0.1, 0.017, -0.066, 0); } } break;
      }
      case "washHands": {
        const c = t * 6.5 * I, x = at ? R.x : 0, y = at ? R.y : 0.8, z = at ? R.z : 0.31, q = sin(c) * 0.02; ad[12] = 0.42; ad[6] = 0.1; ad[9] = 0.05; A.look = 0.05; A.ey = -0.5;
        for (const s of SIDES) A.hand(s, ROOT, 0.034 + s * x, y + 0.012 * cos(c) * s, z - 0.035 + s * q, -0.35, -0.12, 0.95, -0.95, s * 0.35, -0.2, 0.9, -0.45, -0.3, 0.5 + 0.2 * sin(c + s), 0.3); break;
      }
      case "washHair": case "towelDry": {
        const c = t * 7.5 * I, big = a === "towelDry" ? 0.025 : 0; ad[12] = 0.16; ad[14] = 0.06 * sin(t * 1.6); A.eyes = 0; A.look = 0; A.smile = 0.9;
        for (const s of SIDES) { const q = c + (s > 0 ? 0 : PI); A.hand(s, HEAD, 0.168 + big + 0.012 * sin(q), 0.135 + 0.028 * cos(q), 0.01 + 0.035 * sin(q), -0.62, 0.72, -0.12, -0.8, -0.55, 0, 1, 0.05, 0.25, 0.35 + 0.25 * sin(c * 1.4 + s), 0.2, 0.017, -0.074, 0); } break;
      }
      case "scrubBody": {
        const c = t * 4.4 * I; ad[12] = 0.14; A.look = 0.2; A.smile = 1; ad[7] = 0.06 * sin(c); ad[8] = 0.03 * sin(t * 1.4);
        A.hand(-1, CHEST, 0.0 + 0.075 * cos(c), -0.02 + 0.07 * sin(c * 0.5), 0.195, -0.8, 0.12, 0.05, 0, 0, -1, 0.9, -0.5, 0.35, 0.95, 0.6, 0.03, -0.06, 0);
        A.hand(1, CHEST, 0.035, 0.05 + 0.025 * sin(c * 0.8), 0.19, -0.95, 0.12, 0.05, 0, -0.1, -1, 0.85, -0.7, 0.3, 0.3, 0.1); break;
      }
      case "guasha": case "acupuncture": {
        // 刮痧: long firm strokes down the back, board angled, other hand steadying.
        // 針灸: precise insert, then gentle twirling of the needle.
        const x = at ? R.x : 0, y = at ? R.y : 0.62, z = at ? R.z : 0.33;
        ad[12] = 0.42; ad[6] = 0.14; A.look = 0.1; A.ey = -0.35; A.smile = 0.7; A.brow = 0.35;
        if (a === "guasha") {
          const stroke = (t * 0.55) % 1;
          const press = Math.sin(stroke * Math.PI);
          A.hand(-1, ROOT, 0.02 - x + 0.03 * Math.sin(t * 0.55 * Math.PI * 2), y + 0.13 - stroke * 0.17, z - 0.01 * press,
            -0.35, -0.7, 0.6, -0.55, -0.6, -0.3, 0.95, -0.2, -0.3, 0.9, 0.55, 0.02, -0.07, 0);
          A.hand(1, ROOT, 0.09 + x, y + 0.03, z - 0.02, -0.4, -0.25, 0.85, 0, -1, -0.2, 0.95, -0.3, -0.3, 0.25, 0.15, 0.015, -0.06, 0);
        } else {
          const cycle = (t * 0.28) % 1;
          const insert = hold(cycle, 0, 0.12, 0.3, 0.45);
          const twirl = cycle > 0.45 ? Math.sin(t * 7) * 0.008 : 0;
          A.hand(-1, ROOT, 0.03 - x + twirl, y + 0.12 - insert * 0.045, z,
            -0.2, -0.9, 0.35, -0.7, -0.5, -0.3, 0.9, -0.25, -0.3, 0.95, 0.7, 0.01, -0.08, 0);
          A.hand(1, ROOT, 0.085 + x, y + 0.035, z - 0.02, -0.4, -0.25, 0.85, 0, -1, -0.2, 0.95, -0.3, -0.3, 0.3, 0.15, 0.015, -0.06, 0);
        }
        break;
      }
      case "pulse": {
        // 中醫師把脈: seated at the desk, leaning in a little, head bowed to the
        // patient's wrist. Three fingers rest on the pulse and press in turn
        // (浮取、中取、沉取), shifting slowly along 寸、關、尺; the other hand
        // steadies on the desk, ready to write the prescription.
        const press = 0.5 + 0.5 * sin(t * 2.1), shift = sin(t * 0.32) * 0.016;
        ad[12] = 0.32; ad[6] = 0.2; ad[9] = 0.1; ad[3] = 0.05; A.look = 0.12; A.ey = -0.52; A.smile = 0.45; A.brow = 0.45;
        A.mouth = max(0, sin(t * 0.9)) > 0.92 ? 0.25 : 0.04;
        A.hand(-1, CHEST, 0.035, -0.115 - press * 0.007, 0.49 + shift,
          -0.08, -1, 0.38, 0.15, -0.3, -1, 0.75, -0.55, -0.45, 0.5 + press * 0.18, 0.3, 0.012, -0.06, 0);
        A.hand(1, CHEST, 0.17, -0.125, 0.3 + 0.008 * sin(t * 5.5),
          -0.3, -0.25, 0.92, -0.2, -0.95, -0.15, 0.85, -0.65, -0.35, 0.42, 0.25, 0.015, -0.07, 0);
        break;
      }
      case "pulseArm": {
        // 病人把脈: seated across the desk, forearm laid flat on the desk on the
        // pulse pillow, palm up and relaxed, fingers loose; the other hand rests
        // on the lap. Looks at the doctor, nods now and then while answering.
        ad[12] = 0.1; ad[6] = 0.04; ad[13] = 0.035 * sin(t * 1.15); A.look = 0.55; A.ey = -0.18; A.smile = 0.55;
        A.mouth = max(0, sin(t * 7.3 + 1.2)) * max(0, sin(t * 0.55)) * 0.3;
        // left forearm flat on the pulse pillow, wrist up under the
        // doctor's three fingers; right hand rests on the lap
        A.hand(1, CHEST, 0.035, -0.125, 0.45,
          0.02, -0.1, 1, 0, 1, -0.08, 0.7, -0.5, -0.4, 0.14, 0.1, 0.01, -0.05, 0);
        A.hand(-1, CHEST, 0.15, -0.23, 0.17,
          -0.25, -0.35, 0.9, -0.15, -0.95, -0.1, 0.8, -0.7, -0.35, 0.3, 0.18);
        break;
      }
      case "scrubBack": case "applyCupping": {
        const cup = a === "applyCupping", cy2 = cup ? u % 3.4 : 0, get = cup && u > 1.4 ? hold(cy2, 1.7, 2.3, 2.6, 3.3) : 0, spot = cup ? 0.034 * sin(Math.floor((u + 0.8) / 3.4) * 2.4) : 0, c = t * (cup ? 2.2 : 5.2) * I, x = at ? R.x : 0, y = at ? R.y : cup ? 0.62 : 0.84, z = at ? R.z : 0.33; ad[12] = cup ? 0.42 : 0.15; ad[6] = cup ? 0.14 : 0.03; A.look = 0.15; A.ey = -0.3; A.smile = 0.9; const pr = cup ? 0.034 * hold(cy2, 0.3, 0.6, 1.2, 1.6) : 0;
        if (cup) { // press one on, see that it holds, turn to the tray for the next
          ad[7] = -0.22 * get; ad[13] = -0.2 * get; ad[12]! -= 0.12 * get; A.hand(-1, ROOT, 0.03 - x - spot + 0.13 * get, y + 0.1 - pr + 0.03 * get, z - 0.1 * get, -0.3, -0.75, 0.55, -0.55, -0.6, -0.3, 0.95, -0.2, -0.3, 0.85, 0.6, 0.02, -0.07, 0); A.hand(1, ROOT, 0.085 + x, y + 0.035, z - 0.02, -0.4, -0.25, 0.85, 0, -1, -0.2, 0.95, -0.3, -0.3, 0.12, 0.1, 0.015, -0.06, 0); }
        else for (const s of SIDES) { const q = c + (s > 0 ? 0 : PI); A.hand(s, ROOT, 0.06 + s * x + 0.022 * cos(q), y + 0.028 * sin(q), z, -0.2, 0.78, 0.35, 0, 0, 1, 0.8, -0.7, -0.35, 0.15, 0.1, 0.012, -0.05, 0); } break;
      }
      case "hangLaundry": {
        // up in front of the face, as high as these arms go; the head leans back to look at the line
        const c = (t * 0.22 * I) % 1, s = hold(c, 0.05, 0.25, 0.8, 1), q = 0.008 * sin(t * 5) * s, y = at ? clamp(R.y, 0.9, 1.13) : 1.115, z = at ? clamp(R.z, 0.27, 0.31) : 0.285; ad[12] = -0.34 * s + 0.12 * (1 - s); ad[6] = 0.04; ad[9] = -0.06 * s; ad[1] = 0.022 * s; ad[2] = 0.015 * s; A.look = 0.15; A.ey = 0.7 * s - 0.2; A.smile = 0.8;
        for (const h of SIDES) A.hand(h, ROOT, 0.105 + (at ? h * clamp(R.x, -0.1, 0.1) * s : 0), mix(0.8, y, s) + q * h, mix(0.29, z, s), -0.2, mix(0.3, 0.85, s), mix(0.9, 0.45, s), -0.85, 0.05, mix(0.1, 0.3, s), 0.9, -0.75, 0.1, 1.0, 0.7); break;
      }
      case "loadLaundry": {
        const c = (t * 0.3 * I) % 1, s = hold(c, 0.15, 0.42, 0.6, 0.85), y = at ? R.y : 0.48, z = at ? R.z : 0.42, low = this.inner === "crouch"; ad[12] = 0.25; ad[6] = low ? 0.05 : 0.1 + 0.22 * s; ad[3] = low ? 0 : 0.12 + 0.18 * s; ad[1] = low ? 0 : -0.03 - 0.03 * s; ad[2] = low ? 0 : -0.05 * s; A.look = 0.1;
        for (const h of SIDES) A.hand(h, ROOT, 0.12 + (at ? h * R.x * s : 0), mix(low ? 0.4 : 0.66, y, s), mix(0.26, z, s), -0.35, -0.15, 0.95, -0.85, 0.3, 0, 0.9, -0.45, -0.3, 0.6, 0.3); break;
      }
      case "openDoor": { // takes the handle and pulls; whoever stays longer looks inside, reaches in, looks again
        const c = sm(0, 0.45, u), p = sm(0.45, 1.1, u), k = u > 1.7 ? (u - 1.7) % 4.4 : 0, down = sm(1.5, 2.1, u), into = hold(k, 0.7, 1.4, 2.3, 3), far = 0.07 * into; A.look = 0.4 * (1 - 0.6 * into); A.w[1] = 1 - down * (1 - into);
        if (at && R.y < 0.66) bend(A, R.y, R.z, seated, sm(0, 0.45, u)); ad[13] = 0.12 * down * sin(k * 1.4); ad[7] = 0.1 * into; if (!(at && R.y < 0.66)) { ad[6] = 0.05 * into; ad[12]! += 0.1 * down; }
        if (at) A.hand(-1, ROOT, -(R.x + 0.05 * into), R.y - 0.02 * into, R.z - p * 0.05 * (1 - into) + far, -0.2, 0.05, 1, -0.7, -0.5, 0, 0.6, -0.8, -0.3, mix(0.3 + 0.7 * c, 0.35, into), 0.5, 0.02, -0.07, 0); else A.hand(-1, CHEST, 0.1 - 0.05 * into, 0.0, mix(0.31, 0.24, p) + far, -0.2, 0.05, 1, -0.7, -0.5, 0, 0.6, -0.8, -0.3, mix(0.3 + 0.7 * c, 0.35, into), 0.5); break; }
      case "press": { const pc = (u * 0.4 * I) % 1, p = hold(pc, 0.12, 0.2, 0.27, 0.36), off = u < 1.2 ? 0 : hold(pc, 0.42, 0.56, 0.86, 1); A.look = 0.4 + 0.3 * off; A.w[1] = 1 - 0.55 * off; ad[7] = 0.06 * p; ad[12] = 0.05 * off; if (at && R.y < 0.66) bend(A, R.y, R.z, seated, sm(0, 0.4, u)); if (at) A.hand(-1, ROOT, -R.x, R.y, R.z - 0.035 * (1 - p), -0.12, 0.08, 1, -0.3, -0.95, 0, 0.65, -0.75, -0.25, 0.22, 0.5, 0, -0.103, 0); else A.hand(-1, CHEST, 0.1, 0.03, 0.245 + 0.025 * p, -0.12, 0.08, 1, -0.3, -0.95, 0, 0.65, -0.75, -0.25, 0.22, 0.5); break; }
      case "tissue": {
        // Tear a sheet off the roll, fold it, then lean forward, twist and
        // lift one hip to reach behind: three back-to-front wipes, drop the
        // sheet in the bowl, sit back up. The other hand braces on its knee.
        const T = this.kind === "tuan" ? 5.4 : 4.9, c = (u / T) % 1, seat = seated ? this.surface : 0.415;
        const pull = sm(0.03, 0.15, c), fold = hold(c, 0.15, 0.2, 0.24, 0.3);
        const reach = sm(0.26, 0.38, c) * (1 - sm(0.76, 0.87, c));
        const deep = sm(0.32, 0.42, c) * (1 - sm(0.72, 0.83, c));
        const drop = hold(c, 0.85, 0.9, 0.94, 0.99);
        const p = (clamp((c - 0.42) / 0.3, 0, 1) * 3) % 1; // three strokes
        const wipe = deep * (sm(0, 0.5, p) - sm(0.6, 0.95, p));
        const lift = deep * sm(0.55, 0.75, p) * (1 - sm(0.85, 1, p)); // hand lifts clear on the way back
        const tug = sin(u * 42) * 0.004 * hold(c, 0.13, 0.15, 0.17, 0.21);
        ad[3] = 0.1 * reach; ad[6] = 0.08 + 0.2 * reach; ad[9] = 0.05 + 0.14 * reach;
        ad[7] = -0.17 * reach; ad[10] = -0.13 * reach; ad[13] = -0.16 * reach;
        ad[0] = 0.018 * reach; ad[1] = 0.012 * reach + 0.004 * wipe; ad[5] = -0.07 * reach - 0.018 * wipe;
        ad[12] = 0.36 - 0.16 * reach; A.look = 0.1; A.ey = -0.45; A.smile = 0.3; A.brow = 0.15 * reach;
        // left hand holds the roll up to tear from, then braces on the left knee
        A.hand(1, ROOT, 0.115, seat + mix(0.25, 0.135, reach), mix(0.21, 0.27, reach),
          -0.25, mix(0.15, -0.3, reach), 0.95, mix(-0.85, 0, reach), mix(0.1, -1, reach), -0.2,
          0.85, -0.6, -0.45, mix(0.8, 0.3, reach), 0.45);
        // right hand pulls the sheet off, folds it, slips down beside the thigh and behind
        const tx = mix(0.045, 0.105, pull) - fold * 0.055 + tug;
        const ty = seat + mix(0.245, 0.175, pull) + fold * 0.04;
        const tz = mix(0.235, 0.265, pull) - fold * 0.02;
        let x = mix(tx, 0.175, reach), y = mix(ty, seat + 0.1, reach), z = mix(tz, 0.09, reach);
        x = mix(x, 0.055, deep); y = mix(y, seat + 0.045 + 0.028 * lift, deep); z = mix(z, -0.055 + 0.075 * wipe, deep);
        x = mix(x, 0.035, drop); y = mix(y, seat + 0.1, drop); z = mix(z, 0.085, drop);
        A.hand(-1, ROOT, x, y, z,
          mix(-0.5, 0.3, deep), mix(-0.45, -0.55, deep), mix(0.65, -0.8, deep),
          mix(-0.3, 0.25, deep), mix(-0.85, 0.85, deep), mix(-0.35, -0.3, deep),
          mix(0.8, 0.95, deep), mix(-0.65, -0.2, deep), mix(-0.3, -0.6, deep),
          mix(0.85, 0.15, drop), mix(0.6, 0.2, drop), 0.015, -0.065, 0.01);
        break;
      }
      case "dumbbell": {
        A.look = 0.5; A.smile = 0.5; A.brow = -0.25; ad[6] = -0.02;
        for (const s of SIDES) { const k = ease(0.5 - 0.5 * cos(t * 2.9 * I + (s > 0 ? 0 : PI))), b = mix(0.3, 2.35, k), d = this.rig.dims, o = 0.17, sw = 0.05 + 0.12 * k, ox = d.shoulderX + d.upper * sin(o), oy = d.shoulderY - d.chest - d.upper * cos(sw), oz = d.upper * sin(sw), an = sw + b;
          ad[8]! += s * 0.03 * k; A.hand(s, CHEST, ox + 0.02, oy - d.fore * cos(an), oz + d.fore * sin(an), 0.06, -cos(an), sin(an), 0, sin(an), cos(an), 0.25, -0.4, -1, 1.35, 0.95); } break;
      }
      case "hoop": { const c = t * 5.6 * I; ad[0] = 0.034 * cos(c); ad[2] = 0.03 * sin(c); ad[5] = -0.09 * cos(c); ad[3] = 0.08 * sin(c); ad[8] = 0.11 * cos(c); ad[6] = -0.09 * sin(c); A.smile = 1; A.look = 0.6; for (const s of SIDES) A.hand(s, CHEST, 0.345, 0.075 + 0.02 * sin(c + s), 0.1, 0.8, 0.45, 0.3, 0, -0.95, 0.2, 0.5, -0.8, -0.4, 0.2, 0.05); break; }
      case "scale": { // down at the number, a hand on the belly, up on the toes to weigh less, a look around
        const k = u % 9, pat = hold(k, 1.6, 2.3, 4.4, 5), toe = hold(k, 5.4, 5.8, 6.5, 6.9); ad[12] = 0.5 - 0.35 * toe; A.look = 0.3 * toe; A.ey = -0.6; A.brow = 0.4 * sin(t * 0.9) + 0.3 * toe; A.smile = 0.6 + 0.4 * toe; ad[1] = 0.018 * toe; ad[9] = -0.05 * toe;
        A.hand(-1, CHEST, 0.02 + 0.03 * cos(t * 5), -0.115 + 0.02 * sin(t * 5), (this.kind === "tuan" ? 0.15 : 0.137) * this.girth, -0.95, -0.05, 0.1, 0, 0, -1, 0.9, -0.35, 0.15, 0.12, 0.1, 0.012, -0.055, 0); A.w[1] = pat; break; }
      case "stretch": { const c = t * 0.8 * I, b = sin(c); ad[8] = 0.2 * b; ad[11] = 0.13 * b; ad[14] = 0.1 * b; ad[0] = -0.03 * b; const yawn = hold(u % 9, 0.3, 1.0, 1.9, 2.6); A.eyes = b * b > 0.6 || yawn > 0.3 ? 0 : 1; A.mouth = 0.95 * yawn; ad[12] = -0.1 * yawn; A.smile = 0.9 - 0.6 * yawn; A.look = 0.2; for (const s of SIDES) A.hand(s, CHEST, 0.325 - s * b * 0.03, 0.37 + s * b * 0.02, 0.015, 0.25, 0.95, 0, 0, 0, 1, 0.9, -0.5, -0.35, 1.25, 0.8); break; }
      case "petCat": case "brushCat": this.stroke(a === "brushCat", u, t, A, at ? R : null, seated); break;
      case "feedCat": case "scoopLitter": {
        const c = (t * 0.55 * I) % 1, s = sm(0, 0.65, c) - sm(0.72, 1, c), up2 = hold(c, 0.66, 0.78, 0.86, 0.99), feed = a === "feedCat";
        if (at) a2.copy(R); else a2.set(0, seated ? (this.inner === "crouch" || this.inner === "floor" ? 0.1 : this.surface + 0.1) : 0.42, 0.42);
        A.look = 0; A.ey = -0.4; A.smile = 1; ad[12] = 0.22; if (!seated) { ad[3] = 0.26; ad[6] = 0.24; ad[9] = 0.1; ad[1] = -0.12; ad[2] = -0.1; ad[12] = -0.05; }
        if (feed) { // over the bowl, the scoop tips and shakes empty, then a happy look
          const over = sm(0.1, 0.6, u), pour = hold(u, 0.6, 1.0, 1.9, 2.4), done = sm(2.3, 3, u), sh = sin(t * 17) * 0.008 * pour; A.look = 0.8 * done; ad[12] = mix(ad[12]!, 0.05, done);
          A.hand(-1, ROOT, mix(0.12, 0.03 - a2.x, over) + 0.03 * done, a2.y + mix(0.26, 0.13, over) + sh + 0.08 * done, a2.z - 0.07 - 0.05 * done, -0.25, mix(0.02, -0.5, pour), 0.9, mix(-0.95, -0.35, pour), mix(0, 0.85, pour), mix(-0.1, 0.35, pour), 0.9, -0.3, -0.3, 0.9, 0.5);
        } else A.hand(-1, ROOT, 0.02 - a2.x, a2.y + (at && a2.y < 0.2 ? 0.06 : -0.12) + up2 * 0.08, a2.z + mix(-0.05, 0.07, s), -0.1, -0.5, 0.8, -0.8, -0.35, -0.2, 0.9, -0.2, -0.35, 1.05, 0.7, ...TIP.litterScoop);
        if (!seated) A.hand(1, ROOT, 0.105, 0.445, 0.11, -0.3, -0.45, 0.85, 0, -0.85, -0.5, 0.9, 0.2, -0.5, 0.35, 0.1); break;
      }
      case "wand": { const q = sin(t * 3.2 * I), r = cos(t * 2.1 * I); A.smile = 1; A.look = 0.3; ad[12] = 0.16; if (at) ad[7] = clamp(R.x * 0.4, -0.3, 0.3); A.hand(-1, CHEST, 0.12 - 0.05 * q, -0.02 + 0.045 * r, 0.25, -0.12 + 0.35 * q, -0.1 + 0.25 * r, 0.95, -0.95, -0.15, 0, 0.7, -0.75, -0.3, 1.1, 0.7); break; }
      case "treadmill": { A.look = 0.35; A.smile = 0.6; A.mouth = I > 1.25 ? 0.12 + 0.1 * sin(t * 6) : 0; A.brow = I > 1.25 ? -0.2 : 0.1; break; }
      case "spinBike": {
        // saddle height comes from the pose's surface; without `targets` the pedals circle where they usually are
        const an = -t * 2 * PI * 1.25 * I, hy = this.surface + this.rig.dims.seat; ad[3] = 0.42; ad[6] = 0.16; ad[9] = 0.1; ad[12] = -0.5; ad[5] = 0.035 * cos(an); ad[1] = 0.004 * sin(an * 2); A.look = 0.35; A.smile = 0.6; A.mouth = 0.1 + 0.08 * sin(t * 5); A.brow = -0.2; A.leg = 0.02;
        for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, k = an + (i ? PI : 0); A.hand(s, ROOT, 0.165, hy + 0.135, 0.42, -0.12, 0.0, 1, -0.25, -1, 0, 0.75, -0.7, -0.3, 1.15, 0.8, GRIP[0], GRIP[1], GRIP[2]); A.sole(i, s * 0.115, hy - 0.43 + 0.1 * cos(k), 0.16 - 0.1 * sin(k), 0.14 + 0.12 * sin(k + 0.4), s * 0.03, s * 0.05, 0.5, 1, this.rig.dims.ankle); }
        break;
      }
      case "yoga": this.yoga(u * I, t, A, seated); break;
      case "footSoak": { A.smile = 1; A.eyes = 1 - 0.95 * sm(0.3, 0.7, sin(t * 0.5)); A.look = 0.5; ad[6] = -0.03; if ((this.inner === "sit" || this.inner === "lounge") && !this.targets) for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, w = max(0, sin(t * 1.7 + i * PI)); A.sole(i, s * 0.07, 0.035 + 0.02 * w, 0.31, 0.16 * w - 0.05, s * 0.08, s * 0.1, 0.35, 1, this.rig.dims.ankle); } break; }
      case "callEar": case "callVideo": case "callRing": {
        // Talking on the phone: mouth moves in ordinary Mandarin chat rhythm,
        // head nods and tilts; video holds the phone up and looks at the screen.
        const chat = Math.max(0, Math.sin(t * 9.5 + this.ph) * 0.55 + Math.sin(t * 6.1) * 0.35);
        A.mouth = 0.15 + chat * 0.5; A.smile = 0.85; A.brow = 0.3 * Math.sin(t * 1.4 + this.ph);
        ad[12] = 0.05 + 0.035 * Math.sin(t * 2.4 + this.ph); ad[13] = 0.06 * Math.sin(t * 1.2 + this.ph);
        if (a === "callEar") {
          // phone pressed to the right ear, head tilted into it, free hand gesturing
          ad[14] = -0.16; A.look = 0.4;
          A.hand(-1, HEAD, 0.145, 0.03, 0.03, -0.25, 0.9, 0.35, -0.85, 0.15, -0.4, 0.7, -0.5, -0.4, 0.85, 0.4);
          const g = Math.sin(t * 3.3 + this.ph);
          A.hand(1, CHEST, 0.15 + 0.02 * g, -0.02 + 0.03 * Math.abs(g), 0.2, -0.25, 0.45, 0.85, -0.35, 0.75, -0.3, 0.75, -0.7, -0.35, 0.3, 0.12);
        } else if (a === "callVideo") {
          // phone held up in both hands, eyes on the screen, waving now and then
          ad[12] = 0.16; A.look = 0; A.ey = -0.25;
          A.hand(1, CHEST, 0.075, 0.1, 0.27, -0.15, 0.85, 0.5, -0.85, 0.1, -0.1, 0.75, -0.75, -0.3, 0.8, 0.35);
          const waveNow = hold((t * 0.11 + this.ph * 0.3) % 1, 0, 0.05, 0.16, 0.24);
          A.hand(-1, CHEST, mix(0.075, 0.27, waveNow), mix(0.1, 0.27, waveNow), mix(0.27, 0.14, waveNow), mix(-0.15, 0.35 * Math.sin(t * 9), waveNow), mix(0.85, 1, waveNow), mix(0.5, 0.1, waveNow), mix(-0.85, -0.2, waveNow), mix(0.1, 0, waveNow), mix(-0.1, 1, waveNow), 0.8, -0.75, -0.28, mix(0.8, 0.08, waveNow), mix(0.35, 0, waveNow));
        } else {
          // phone ringing in the hand: look down at it, it buzzes, reach to pick up
          const buzz = Math.sin(t * 34) * 0.006 * (sin(t * 2.6) > -0.3 ? 1 : 0), ans = u > 1.5 ? hold((u - 1.5) % 3.6, 0, 0.5, 1.5, 2.1) : 0; ad[14] = 0.06 * sin(t * 1.3); ad[8] = 0.03 * sin(t * 1.3);
          ad[12] = 0.4; A.look = 0; A.ey = -0.55; A.mouth = 0.08; A.smile = 0.4; A.brow = 0.6;
          A.hand(1, CHEST, 0.07 + buzz, -0.01, 0.24, -0.12, 0.9, 0.42, -0.85, 0.1, -0.1, 0.75, -0.75, -0.3, 0.8, 0.35);
          A.hand(-1, CHEST, mix(0.07 - buzz, 0.045 - 0.05 * sin(u * 6), ans), mix(-0.01, 0.035, ans), mix(0.24, 0.275, ans), mix(-0.12, -0.55, ans), mix(0.9, 0.55, ans), mix(0.42, 0.3, ans), mix(-0.85, -0.2, ans), mix(0.1, -0.2, ans), mix(-0.1, -0.95, ans), 0.75, -0.75, -0.3, mix(0.8, 0.45, ans), 0.35);
        }
        break;
      }
      case "tvHug": case "tvCover": case "tvHands": case "tvLean": case "tvLaugh": case "tvTissue": {
        // On the sofa tuan sits on shu's left, so the partner is on tuan's
        // right (-1) and shu's left (+1). Arms reach across to each other.
        const partner = this.kind === "tuan" ? -1 : 1;
        const lean = partner * 0.14; // roll towards each other
        if (a === "tvHug") {
          // arm right around the partner's shoulders, other hand holding theirs
          ad[8] = lean; ad[11] = lean * 0.8; ad[14] = lean * 0.5; A.look = 0.85;
          A.hand(partner, CHEST, 0.36, 0.17 + 0.012 * sin(t * 2.2), -0.04, 0.9, -0.15, -0.35, -0.4, -0.8, 0.3, 0.2, -0.9, -0.3, 0.45, 0.25);
          A.hand(-partner, CHEST, 0.3, -0.16, 0.14, -0.7, -0.3, 0.6, 0.2, -0.9, -0.2, 0.7, -0.6, -0.4, 0.7, 0.4);
        } else if (a === "tvCover") {
          // both hands over the eyes, leaning into the partner, peeking
          ad[8] = lean * 1.3; ad[11] = lean; ad[12] = 0.12; A.eyes = 0.25; A.look = 0.3;
          for (const s of SIDES) A.hand(s, HEAD, 0.055, 0.015, 0.155, -0.3, 0.85, 0.4, -0.85, 0.1, -0.45, 0.7, -0.5, -0.4, 0.25, 0.1);
        } else if (a === "tvHands") {
          // hands clasped between them, squeezing with the tension
          const squeeze = 0.5 + 0.5 * sin(t * 3.4);
          ad[8] = lean * 0.7; ad[11] = lean * 0.6; ad[14] = lean * 0.8; A.look = 0.9;
          A.hand(partner, CHEST, 0.32, -0.17 + 0.01 * squeeze, 0.15, -0.75, -0.25, 0.55, 0.15, -0.95, -0.15, 0.65, -0.65, -0.4, 0.55 + 0.4 * squeeze, 0.45);
        } else if (a === "tvLean") {
          // head on the partner's shoulder, one hand holding theirs, one wiping tears / on chest
          ad[8] = lean * 1.25; ad[11] = lean; ad[14] = lean * 1.5; ad[12] = 0.06; A.look = 0.55;
          A.hand(partner, CHEST, 0.31, -0.15, 0.14, -0.7, -0.3, 0.6, 0.2, -0.9, -0.2, 0.7, -0.6, -0.4, 0.75, 0.4);
          A.hand(-partner, HEAD, 0.05, -0.06 + 0.012 * sin(t * 4.2), 0.15, -0.4, 0.7, 0.5, -0.8, 0.2, -0.4, 0.7, -0.5, -0.4, 0.4, 0.2);
        } else if (a === "tvLaugh") {
          // slap the thigh, hold the belly, head back, shoulders shaking
          const burst = hold((t * 0.21 + this.ph * 0.37) % 1, 0, 0.08, 0.44, 0.58);
          const slap = abs(sin(t * 6.4 + this.ph));
          ad[12] = -0.14 * burst; ad[9] = 0.06 * burst; ad[1] = 0.008 * slap * burst;
          A.hand(-1, CHEST, 0.15, -0.2 + 0.07 * slap * burst, 0.19, -0.3, -0.6, 0.75, 0.1, -0.95, -0.2, 0.8, -0.5, -0.4, 0.3, 0.15);
          A.hand(1, CHEST, 0.03, -0.13, 0.19, -0.85, -0.2, 0.45, -0.3, -0.85, -0.35, 0.75, -0.55, -0.4, 0.5, 0.3);
        } else {
          // tvTissue: offer a tissue to the partner, arm ready to hug
          const dab = 0.5 + 0.5 * sin(t * 2.6);
          ad[8] = lean; ad[11] = lean * 0.8; ad[14] = lean * 0.6; A.look = 0.7;
          A.hand(partner, CHEST, 0.34, 0.1 + 0.02 * dab, 0.1, 0.75, 0.25, 0.55, -0.5, -0.7, 0.35, 0.25, -0.85, -0.3, 0.8, 0.5);
          A.hand(-partner, CHEST, 0.28, -0.14, 0.13, -0.7, -0.3, 0.6, 0.2, -0.9, -0.2, 0.7, -0.6, -0.4, 0.7, 0.4);
        }
        break;
      }
      case "browseClothes": {
        // At the rail: slide the hangers along one by one, then lift one
        // garment out with both hands and look it over, head tilted.
        const c = (u % 5.2) / 5.2;
        const slide = hold(c, 0.02, 0.1, 0.42, 0.52);
        const lift = hold(c, 0.55, 0.68, 0.9, 1);
        const flick = Math.sin(u * 7) * 0.018 * slide;
        ad[12] = mix(0.16, 0.02, lift); ad[14] = 0.09 * lift; ad[7] = 0.06 * Math.sin(u * 1.4);
        A.look = 0.25; A.ey = mix(-0.25, 0.05, lift); A.smile = 0.75; A.brow = 0.25;
        // right hand works along the rail, pushing hangers aside
        A.hand(-1, CHEST, mix(0.05 + flick + 0.07 * Math.sin(u * 2.2), 0.13, lift), mix(0.1, 0.16, lift), mix(0.34, 0.3, lift),
          -0.25, mix(0.55, 0.8, lift), 0.8, -0.6, 0.45, -0.55, 0.75, -0.6, -0.35, mix(0.55, 0.85, lift), 0.4);
        // left hand steadies, then holds the other shoulder of the piece
        A.hand(1, CHEST, mix(0.16, 0.13, lift), mix(-0.04, 0.16, lift), mix(0.26, 0.3, lift),
          -0.3, mix(0.1, 0.8, lift), 0.9, -0.55, mix(-0.6, 0.45, lift), -0.4, 0.8, -0.6, -0.35, mix(0.3, 0.85, lift), 0.4);
        break;
      }
      case "changeClothes": {
        // In the fitting room: pull the top over the head, smooth it down
        // the sides, settle the shoulders, turn and check the back.
        const c = (u % 6.4) / 6.4;
        const over = hold(c, 0.04, 0.2, 0.34, 0.48);
        const smooth = hold(c, 0.5, 0.6, 0.78, 0.88);
        const turn = hold(c, 0.84, 0.92, 0.97, 1);
        ad[12] = -0.22 * over + 0.18 * smooth; ad[6] = -0.06 * over + 0.08 * smooth;
        ad[4] = 0.5 * turn; ad[7] = 0.3 * turn; ad[13] = -0.35 * turn;
        ad[1] = 0.02 * over; A.look = 0.3; A.eyes = 1 - 0.7 * over; A.smile = 0.85;
        for (const sd of SIDES) {
          const x = mix(0.17, 0.07, over) + 0.1 * smooth;
          const y = mix(-0.16, 0.42, over) - 0.42 * smooth + 0.05 * Math.sin(u * 6 + sd) * smooth;
          const z = mix(0.14, 0.06, over) + 0.1 * smooth;
          A.hand(sd, CHEST, x, y, z, -0.35, mix(-0.4, 0.95, over) - 0.9 * smooth, 0.75,
            -0.8, mix(-0.3, 0.25, over), -0.35, 0.8, -0.55, -0.3, mix(0.35, 0.8, over), 0.4);
        }
        break;
      }
      case "mirrorPose": {
        // Before the full-length mirror: hands on hips, turn to one side,
        // smooth the front down, turn the other way, look over a shoulder.
        const c = (u % 6) / 6;
        const side = Math.sin(c * PI * 2);
        const smooth = hold(c, 0.42, 0.52, 0.66, 0.78);
        ad[4] = 0.42 * side * (1 - smooth); ad[7] = 0.22 * side; ad[10] = 0.14 * side;
        ad[13] = -0.3 * side * (1 - smooth); ad[14] = 0.07 * Math.sin(u * 1.1);
        ad[12] = 0.1 * smooth - 0.04; ad[5] = 0.05 * side; ad[0] = 0.02 * side;
        A.look = 0.9; A.smile = 1; A.brow = 0.35; A.mouth = 0.18 * hold(c, 0.1, 0.2, 0.35, 0.5);
        for (const sd of SIDES) {
          A.hand(sd, CHEST, mix(0.165, 0.06, smooth), mix(-0.175, -0.1 - 0.09 * Math.sin(u * 5), smooth), mix(0.045, 0.185, smooth),
            -0.75, -0.35, 0.45, -0.8, 0.1, -0.5, 1, 0.15, -0.65, mix(0.35, 0.15, smooth), 0.1);
        }
        break;
      }
      case "tryShoe": {
        // Seated on the try-on bench: bend right down, pull the old shoe
        // off, ease the new one on, tap the heel home, lift the foot and
        // turn the ankle to see how it looks. Then the other foot.
        const c = (u % 7) / 7;
        const which = c < 0.5 ? 1 : -1; // foot being tried: left, then right
        const q = (c % 0.5) * 2;
        const bend = hold(q, 0.02, 0.16, 0.62, 0.8);
        const pull = hold(q, 0.18, 0.3, 0.42, 0.54);
        const tap = Math.max(0, Math.sin(u * 11)) * hold(q, 0.56, 0.62, 0.72, 0.8);
        const admire = hold(q, 0.8, 0.88, 0.96, 1);
        ad[6] = 0.52 * bend; ad[3] = 0.14 * bend; ad[9] = 0.12 * bend; ad[12] = 0.3 * bend - 0.05 * admire;
        ad[7] = 0.12 * which * bend; ad[1] = -0.015 * bend;
        A.look = 0.05; A.ey = -0.55 * bend - 0.3 * admire; A.smile = 0.8; A.brow = 0.3 * bend;
        const seat = seated ? this.surface : 0.42;
        for (const sd of SIDES) {
          const mine = sd === which;
          A.hand(sd, ROOT, mine ? 0.1 : 0.13, seat - 0.28 + 0.1 * pull - 0.05 * tap + 0.22 * admire, 0.36 - 0.05 * pull,
            -0.4, -0.75, 0.55, -0.55, -0.55, -0.35, 0.85, -0.35, -0.3, 0.75, 0.45);
        }
        if (seated) {
          const i = which > 0 ? 0 : 1;
          A.sole(i, which * 0.085, 0.02 + 0.1 * admire + 0.012 * tap, 0.34 + 0.05 * admire,
            -0.25 * admire + 0.2 * tap, which * (0.15 + 0.35 * admire), which * 0.25, 0.35, 1, this.rig.dims.ankle);
        }
        break;
      }
      case "shoeWalk": {
        // Standing in the new shoes: a few careful steps on the spot,
        // looking down at the feet, turning a little to check the fit.
        const step = u * 2.4;
        ad[12] = 0.42; ad[6] = 0.1; ad[4] = 0.16 * Math.sin(u * 0.8); ad[7] = 0.08 * Math.sin(u * 0.8);
        ad[1] = 0.012 * Math.abs(Math.sin(step)); ad[0] = 0.018 * Math.sin(step);
        A.look = 0.1; A.ey = -0.6; A.smile = 0.85; A.brow = 0.3;
        for (let i = 0; i < 2; i++) {
          const sd = i ? -1 : 1, ph = step + (i ? PI : 0);
          const lift = Math.max(0, Math.sin(ph));
          A.sole(i, sd * 0.085, 0.045 * lift, 0.1 * Math.cos(ph), 0.35 * lift - 0.1, sd * 0.06,
            sd * 0.22, 0.3, 1, this.rig.dims.ankle);
          A.hand(sd, CHEST, 0.19, -0.14 + 0.03 * Math.sin(ph), 0.08 + 0.05 * Math.cos(ph),
            -0.3, -0.55, 0.8, -0.75, -0.35, -0.3, 0.85, -0.45, -0.3, 0.3, 0.15);
        }
        break;
      }
      case "tryJewelry": {
        // At the counter mirror: fasten a necklace, touch an earring,
        // then hold the wrist up and turn it so the piece catches light.
        const c = (u % 6.6) / 6.6;
        const neck = hold(c, 0.02, 0.12, 0.3, 0.42);
        const ear = hold(c, 0.44, 0.54, 0.66, 0.76);
        const wrist = hold(c, 0.78, 0.86, 0.95, 1);
        ad[12] = -0.14 * neck + 0.1 * wrist; ad[14] = 0.16 * ear; ad[13] = 0.2 * ear;
        A.look = 0.85; A.smile = 1; A.brow = 0.4; A.eyes = 1 - 0.45 * neck;
        A.hand(1, CHEST, mix(0.15, 0.045, neck) + 0.1 * wrist, mix(-0.08, 0.14, neck) + 0.12 * wrist, mix(0.16, 0.1, neck) + 0.16 * wrist,
          -0.55, 0.55, 0.6, -0.7, 0.35, -0.5, 0.8, -0.55, -0.3, 0.45, 0.25);
        A.hand(-1, HEAD, mix(0.14, 0.165, ear), mix(-0.32, -0.02, ear), mix(0.1, 0.03, ear),
          -0.5, 0.8, 0.3, -0.8, -0.3, -0.45, 0.85, -0.6, -0.25, 0.4, 0.2);
        break;
      }
      case "push": { ad[6] = 0.08; ad[3] = 0.03; A.look = 0.8; const y = at ? R.y : 0.8, z = at ? R.z : 0.29; for (const s of SIDES) A.hand(s, ROOT, 0.115, y + 0.02, z, -0.1, -0.05, 1, 0, -1, 0, 0.6, -0.8, -0.35, 0.95, 0.7, 0.02, -0.055, 0); break; }
    }
  }
  private cat: Furry | null = null; private petN = -1; private petSide = -1; private petP = v3(); private petD = v3(); private petFresh = true;
  /** Stroking and brushing: finds libie, lays the hand on her fur and follows her back from the neck to the rump, or scratches her crown.
      She may lie on the floor, on a sofa or up on her tree; without her the hand strokes the air at `at`, low in front. */
  private stroke(brush: boolean, u: number, t: number, A: Ask, R: V | null, seated: boolean) {
    const ad = A.add, low = this.inner === "floor" || this.inner === "crouch", tuan = this.kind === "tuan";
    if (this.at0 !== this.petN) { this.petN = this.at0; this.petFresh = true; }
    let c: Furry | null = null, best = 0.85; for (const f of furry) { if ((!f.root.parent && !!this.root.parent) || !f.root.visible) continue; a1.copy(f.root.position).sub(this.root.position); a1.y = 0; const d = a1.length(); if (d < best) { best = d; c = f; } } this.cat = c;
    // eight strokes: back, back, back, then the head, and so on; the two of them take turns so that their hands do not meet
    const rate = (brush ? 0.62 : 0.5) * this.I, w = max(0, u - (seated ? 0.4 : 0.75)) * rate, n = Math.floor(w), q = w - n, head = !brush && (Math.floor(n / 3) + (tuan ? 0 : 1)) % 2 === 1;
    let along: number, lift: number;
    if (head) { along = -0.62 + 0.05 * sin(w * 9); lift = 0.004 + 0.004 * sin(w * 18); } else { along = mix(0.02, 1.02, sm(0.02, 0.64, q)) - sm(0.7, 0.98, q); lift = 0.055 * hold(q, 0.62, 0.74, 0.86, 1) + 0.12 * (1 - sm(0, 0.5, u - (seated ? 0 : 0.35))); }
    const T = a2, D = a3;
    if (c) { c.along(along, T); this.toRoot(T); c.along(0, D); this.toRoot(D); a4.copy(D); c.along(1, D); this.toRoot(D); D.sub(a4); D.y = 0; if (D.lengthSq() < 1e-6) D.set(1, 0, 0); D.normalize(); c.touch(along, this.root.position); }
    else { if (R) T.copy(R); else if (low) T.set(0, 0.26, 0.4); else if (seated) T.set(-0.02, this.surface + 0.2, 0.25); else T.set(0, 0.42, 0.44); T.x += mix(0.08, -0.08, clamp(along, 0, 1)); D.set(-1, 0, 0); }
    if (this.petFresh) { this.petFresh = false; this.petP.copy(T); this.petD.copy(D); this.petSide = T.x > 0.09 ? 1 : -1; } else { this.petP.lerp(T, 0.35); this.petD.lerp(D, 0.12).normalize(); }
    const P = this.petP, s = this.petSide, far = hypot(P.x, P.z), y = P.y + 0.012 + lift, cx = P.x - s * this.rig.dims.shoulderX * 0.7, cl = hypot(cx, P.z) || 1, turn = clamp(atan2(P.x, max(0.12, P.z)), -1, 1), press = 1 - clamp(lift * 14, 0, 1);
    // the body goes there: a half step closer, turned to her, bent from the hips when she is high up
    if (!seated || this.inner === "crouch") { const k = sm(0, 0.6, u), step = clamp(far - (seated ? 0.36 : 0.4), -0.14, 0.24); A.mx = (P.x / (far || 1)) * step * k; A.mz = (P.z / (far || 1)) * step * k; }
    if (!seated) { const b = clamp((0.88 - y) * 0.85 + max(0, far - 0.36) * 0.8, 0, 0.72); ad[3] = b * 0.72; ad[6] = b * 0.36; ad[9] = b * 0.16; ad[2] = -b * 0.15; ad[1] = -b * 0.05 - clamp((0.66 - y) * 0.9, 0, 0.14); ad[12] = -b * 0.6; }
    else { ad[6] = this.inner === "crouch" ? 0.04 : 0.1 + clamp(far - 0.3, 0, 0.3) * 0.7; ad[8] = -clamp(P.x, -0.4, 0.4) * 0.3; ad[12] = -0.02; }
    ad[7] = turn * 0.3; ad[10] = turn * 0.12; ad[14] = 0.07 * sin(t * 0.8 + this.ph); ad[12]! += 0.1 * press; A.look = 0.75; A.ey = -0.2; A.smile = 1; A.eyes = brush ? 1 : 1 - 0.92 * sm(0.78, 0.95, sin(t * 0.6 + this.ph));
    // fingers across her back, a little along the stroke; the palm lies flat
    const fx = cx / cl + this.petD.x * 0.45, fz = P.z / cl + this.petD.z * 0.45, tp = brush ? TIP.catBrush : PALM;
    A.hand(s, 2, s * P.x, y, P.z, s * fx, -0.16 - 0.1 * (low ? 1 : 0), fz, 0, -1, -0.12, 0.9, -0.1, -0.35, brush ? 0.95 : head ? 0.3 + 0.22 * sin(w * 18) : 0.14, 0.12, tp[0], tp[1], tp[2]);
    if (!seated) A.hand(-s, 2, 0.108, 0.47, 0.085, -0.25, -0.55, 0.8, 0, -0.75, -0.6, 0.9, 0.2, -0.5, 0.35, 0.1);
  }
  /** one calm round of poses, 8 seconds each. Sitting: breath, arms up, side bend, twist. Standing: mountain, arms up, side bend, tree */
  private yoga(u: number, t: number, A: Ask, seated: boolean) {
    const ad = A.add, n = u / 8, i = Math.floor(n) % 4, side = Math.floor(n / 4) % 2 ? -1 : 1, q = u % 8, k = sm(0, 1.7, q) * (1 - sm(6.6, 8, q)), br = sin(t * 1.25), d = this.rig.dims, top = d.shoulderY - d.chest;
    A.smile = 0.9; A.eyes = i === 0 ? 0 : 1; A.look = 0.15;
    // the resting place between two poses: palms together before the chest
    const px = 0.026, py = 0.025, pz = 0.185; let lx = px, ly = py, lz = pz, rx = px, ry = py, rz = pz, fy = 0.95, out = 0;
    if (i === 0) { if (seated) { lx = rx = mix(px, 0.2, k); ly = ry = mix(py, -0.052, k); lz = rz = mix(pz, 0.15, k); fy = mix(0.95, -0.12, k); out = k; const over = sin(PI * k); ly += 0.05 * over; ry += 0.05 * over; lz += 0.05 * over; rz += 0.05 * over; } ad[9] = -0.03 * br; ad[12] = 0.04; }
    else if (i === 1) { lx = rx = mix(px, 0.255, sin(PI * k * 0.5)) - 0.0 * k; ly = ry = mix(py, top + 0.29, k); lz = rz = mix(pz, 0.03, k); ad[12] = -0.12 * k; ad[9] = -0.08 * k; ad[1] = seated ? 0 : 0.006 * k; }
    else if (i === 2) { const b = k * side; ad[8] = -0.3 * b; ad[11] = -0.22 * b; ad[14] = 0.12 * b; if (side > 0) { ly = mix(py, top + 0.3, k); lx = mix(px, 0.215, k); lz = mix(pz, 0.03, k); rx = mix(px, seated ? 0.27 : 0.17, k); ry = mix(py, seated ? -0.17 : -0.19, k); rz = mix(pz, 0.06, k); } else { ry = mix(py, top + 0.3, k); rx = mix(px, 0.215, k); rz = mix(pz, 0.03, k); lx = mix(px, seated ? 0.27 : 0.17, k); ly = mix(py, seated ? -0.17 : -0.19, k); lz = mix(pz, 0.06, k); } }
    else if (seated) { ad[7] = 0.42 * k * side; ad[10] = 0.42 * k * side; ad[13] = 0.45 * k * side; }
    else { // tree: one sole against the other leg, palms over the head side
      ad[0] = -0.055 * k * side; ad[5] = 0.03 * k * side; lx = rx = mix(px, 0.05, k); ly = ry = mix(py, 0.06, k);
      const f = side > 0 ? 0 : 1, s = side, h = sm(0.05, 1, k); eu.set(0.95 * h, s * 0.55 * h, 0, "YXZ"); A.fOn[f] = h > 0.002; A.fq[f]!.setFromEuler(eu); A.fp[f]!.set(s * mix(0.08, 0.05, h), mix(d.ankle, 0.33, h), mix(0, 0.015, h) + 0.05 * sin(PI * h)); A.fk[f]!.set(s * mix(0.2, 1.6, h), 0.2, mix(1, 0.55, h));
    }
    const hand = (s: number, x: number, y: number, z: number) => { const up = sm(0.1, 0.3, y); A.hand(s, 0, x, y, z, mix(-0.12, -0.1, up), fy, mix(0.35 + out * 0.65, 0.05, up), mix(-1, -0.95, up), out * 0.4, 0.1 * (1 - out), 0.95, mix(-0.55, -0.1, up), mix(0.05, -0.3, up), 0.1 + 0.25 * out, 0.05); };
    hand(1, lx, ly, lz); hand(-1, rx, ry, rz);
  }
  dispose() { folk.delete(this); for (const p of this.cache.values()) { p.obj.removeFromParent(); p.obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.userData.own) m.geometry.dispose(); }); } this.held.length = 0; this.cache.clear(); }
}
const B_NECK = v3(), a1b = v3();
void Z; void onFace;
