/* What somebody does with nothing to do, and the small life under anything that takes long.
   Same rules as acts.ts. Every habit fades in and out by itself (see Motion.habits). */
import type { HandAsk } from "./acts";
import type { PersonAction, PersonKind } from "./types";

const { sin, cos, abs, min, max } = Math;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const hold = (u: number, a: number, b: number, c: number, d: number) => sm(a, b, u) * (1 - sm(c, d, u));
const SIDES = [1, -1] as const, CHEST = 0, HEAD = 1, ROOT = 2;

export type Habit = "scratchHead" | "chin" | "handsBack" | "hips" | "reachUp" | "yawn" | "lookRound" | "toes" | "belly" | "clasp" | "hair" | "swing" | "drum" | "lean" | "hum" | "behindHead"
  | "rock" | "poke" | "cheeks" | "pour" | "sink" | "wipeFace" | "swirl" | "shoulders" | "nod" | "longArms" | "feetUp";
/** seconds each */
export const HABIT_LEN: Record<Habit, number> = { scratchHead: 2.6, chin: 3.8, handsBack: 5, hips: 4.4, reachUp: 3.4, yawn: 2.8, lookRound: 3.6, toes: 2.6, belly: 3, clasp: 5, hair: 3, swing: 4.6, drum: 3.2, lean: 4.6, hum: 4.2, behindHead: 6, rock: 4.4, poke: 4.6, cheeks: 4.6, pour: 4.2, sink: 4.4, wipeFace: 2.8, swirl: 4, shoulders: 3, nod: 1.2, longArms: 3.6, feetUp: 4.4 };
type Way = "stand" | "sit" | "lounge" | "low" | "crouch" | "spa" | "prone";
/** each has their own manner: 小團 easy-going and big, 小鼠 light and neat */
const LISTS: Record<PersonKind, Record<Way, readonly Habit[]>> = {
  tuan: { stand: ["scratchHead", "hips", "lookRound", "belly", "reachUp", "handsBack", "toes", "yawn", "chin"], sit: ["drum", "lean", "scratchHead", "reachUp", "lookRound", "belly", "yawn", "chin"], lounge: ["behindHead", "belly", "yawn", "lookRound", "scratchHead", "reachUp", "drum"], low: ["rock", "drum", "scratchHead", "reachUp", "lookRound", "chin"], crouch: ["poke", "lookRound", "scratchHead", "poke", "cheeks"], spa: ["pour", "sink", "wipeFace", "reachUp", "swirl"], prone: ["shoulders", "longArms", "feetUp"] },
  shu: { stand: ["clasp", "hair", "toes", "lookRound", "hum", "handsBack", "chin", "reachUp"], sit: ["swing", "hair", "hum", "lookRound", "clasp", "chin", "reachUp", "swing"], lounge: ["hum", "hair", "lookRound", "clasp", "reachUp", "yawn"], low: ["rock", "hum", "hair", "cheeks", "lookRound", "clasp"], crouch: ["poke", "cheeks", "poke", "lookRound", "hair"], spa: ["swirl", "pour", "sink", "wipeFace", "hum"], prone: ["shoulders", "longArms", "feetUp"] },
};
export const habitsFor = (k: PersonKind, pose: string): readonly Habit[] | null => LISTS[k][pose === "stand" || pose === "sit" || pose === "lounge" || pose === "crouch" || pose === "spa" || pose === "prone" ? pose : pose === "tuck" || pose === "floor" ? "low" : "stand"] ?? null;

/** u seconds into it, s = seated, seat = height of the seat over the floor */
export function habit(h: Habit, u: number, t: number, A: HandAsk, kind: PersonKind, s: boolean, seat: number): void {
  const ad = A.add, bz = kind === "tuan" ? 0.152 : 0.138; A.look = 0.4;
  switch (h) {
    case "scratchHead": { const q = sin(t * 13); ad[14] = -0.1; ad[12] = 0.05; A.ex = 0.4; A.ey = 0.35; A.brow = 0.35; A.smile = 0.4; A.hand(-1, HEAD, 0.196 + 0.004 * q, 0.142 + 0.014 * q, -0.01, -0.5, 0.8, -0.12, -0.85, -0.5, 0, 1, -0.1, 0.25, 0.22 + 0.16 * q, 0.15, 0.017, -0.074, 0); break; }
    case "chin": ad[12] = 0.06; ad[14] = 0.07; A.ex = -0.5; A.ey = 0.3; A.brow = 0.25 + 0.2 * sin(t * 1.3); A.smile = 0.2; A.hand(-1, HEAD, 0.034, -0.205, 0.145, -0.5, 0.85, 0.05, -0.35, 0.2, -0.9, 0.6, -0.9, 0.1, 0.75, 0.25, 0.012, -0.075, 0); if (!s) A.hand(1, CHEST, 0.02, -0.075, bz + 0.012, -1, 0.05, -0.1, 0, 0.3, -1, 0.9, -0.6, 0.2, 0.5, 0.2); break;
    case "handsBack": ad[6] = -0.03; ad[9] = -0.03; ad[8] = 0.03 * sin(t * 0.9); A.smile = 0.9; for (const i of SIDES) A.hand(i, CHEST, i > 0 ? 0.045 : 0.03, -0.2 - (i > 0 ? 0 : 0.015), i > 0 ? -0.16 : -0.18, -1, -0.25, -0.05, 0, 0.15, 1, 0.75, 0.1, -0.9, 0.4, 0.2); break;
    case "hips": ad[5] = 0.06; ad[8] = -0.06; ad[0] = 0.018; A.smile = 0.9; A.look = 0.9; for (const i of SIDES) A.hand(i, CHEST, 0.165, -0.175, 0.045, -0.75, -0.35, 0.45, -0.8, 0.1, -0.5, 1, 0.15, -0.65, 0.35, 0.1); break;
    case "reachUp": { const k = sm(0.3, 1.1, u), b = 0.5 * sin(u * 1.5) * k; ad[9] = -0.1 * k; ad[8] = 0.12 * b; ad[11] = 0.08 * b; ad[12] = -0.1 * k; if (!s) ad[1] = 0.012 * k; A.eyes = 1 - k; A.smile = 0.8; for (const i of SIDES) A.hand(i, CHEST, mix(0.3, 0.215, k), mix(0.1, 0.385, k) + i * b * 0.02, 0.02, mix(0.2, -0.35, k), 0.95, 0, 0, 0.2, 1, 0.95, -0.3, -0.35, 0.9, 0.6); break; }
    case "yawn": { const k = hold(u, 0.4, 1, 1.8, 2.3); A.mouth = 0.95 * k; A.eyes = 1 - k; ad[12] = -0.12 * k; ad[9] = -0.05 * k; A.smile = 0.6 - 0.4 * k; A.hand(-1, HEAD, 0.03, -0.125, 0.225, -0.75, 0.65, -0.1, -0.2, 0, -1, 0.75, -0.8, 0.1, 0.15, 0.1, 0.016, -0.07, 0); if (!s) A.hand(1, CHEST, 0.31, 0.2 * k, 0.03, 0.5, 0.75, 0, 0, 0.1, 1, 0.8, -0.6, -0.3, 0.9, 0.5); break; }
    case "lookRound": { const a = sin(((u - 0.2) / 3.2) * Math.PI * 2); ad[13] = 0.75 * a; ad[10] = 0.16 * a; ad[7] = 0.12 * a; ad[12] = -0.05; A.ex = 0.6 * a; A.look = 0.1; A.brow = 0.35; A.smile = 0.8; break; }
    case "toes": { const q = max(0, sin(u * 5)); if (s) { ad[12] = 0.06 * q; ad[8] = 0.05 * sin(u * 2.5); } else { ad[1] = 0.02 * q; ad[3] = -0.03 * q; ad[9] = -0.05 * q; } A.smile = 1; A.look = 0.8; for (const i of SIDES) A.hand(i, CHEST, 0.225, -0.215, -0.02 + 0.02 * q, 0.45, -0.75, 0.35, 0.1, -1, 0, 0.6, 0.1, -0.8, 0.1, 0.1); break; }
    case "belly": { const q = u * 5; ad[12] = 0.1; A.smile = 1; A.eyes = 1 - 0.9 * hold(u, 0.8, 1, 2, 2.2); A.hand(-1, CHEST, 0.0 + 0.035 * cos(q), -0.115 + 0.022 * sin(q), bz, -0.95, -0.05, 0.1, 0, 0, -1, 0.9, -0.35, 0.15, 0.12, 0.1, 0.012, -0.055, 0); A.hand(1, CHEST, 0.045, -0.075, bz + 0.004, -0.95, 0.05, 0.1, 0, 0, -1, 0.9, -0.35, 0.15, 0.15, 0.1, 0.012, -0.055, 0); break; }
    case "clasp": { const w = sin(u * 2.1); ad[8] = 0.05 * w; ad[5] = -0.03 * w; ad[7] = 0.1 * w; ad[14] = 0.06 * w; if (!s) ad[0] = 0.012 * w; A.smile = 1; A.look = 0.85; for (const i of SIDES) A.hand(i, CHEST, 0.022, -0.165 + (i > 0 ? 0.008 : -0.004), bz + 0.022 + 0.012 * w + (i > 0 ? 0.012 : 0), -0.72, -0.55, 0.3, -0.25, 0.2, -0.9, 0.9, -0.1, -0.35, 0.5, 0.3, 0.008, -0.05, 0); break; }
    case "hair": { const q = u * 3.4; ad[14] = -0.12; ad[13] = -0.15; A.ex = -0.3; A.smile = 0.9; A.look = 0.5; A.hand(-1, HEAD, 0.205, 0.0 - 0.035 * sm(0.8, 2, u) + 0.012 * sin(q), 0.06, -0.35, 0.9, -0.25, -0.85, -0.3, -0.35, 0.95, -0.4, 0.15, 0.3 + 0.12 * sin(q), 0.2, 0.017, -0.074, 0); break; }
    case "swing": { const w = u * 4.2; ad[6] = -0.05; ad[8] = 0.03 * sin(w * 0.5); ad[14] = 0.06 * sin(w * 0.5); A.smile = 1; A.look = 0.85; for (let i = 0; i < 2; i++) { const k = i ? -1 : 1, g = sin(w + (i ? Math.PI : 0)); A.foot!(i, k * 0.075, 0.075 + 0.035 * max(0, g), 0.3 + 0.075 * g, -0.12 * g + 0.1); } for (const i of SIDES) A.hand(i, ROOT, 0.205, seat + 0.05, 0.0, 0.15, -0.5, 0.85, 0, -1, 0, 0.8, 0.1, -0.8, 0.15, 0.1); break; }
    case "drum": { ad[12] = 0.08 + 0.04 * sin(u * 6.2); A.smile = 0.9; A.look = 0.8; for (const i of SIDES) { const k = max(0, sin(u * 12.4 + (i > 0 ? 0 : Math.PI))); A.hand(i, CHEST, 0.108, -0.13 + 0.028 * k, 0.185, -0.2, -0.25 + 0.4 * k, 1, 0, -1, -0.2, 0.75, -0.5, -0.7, 0.2, 0.1); } break; }
    case "lean": { const w = sin(u * 0.9); ad[6] = 0.16; ad[9] = 0.12; ad[12] = -0.2; ad[7] = 0.06 * w; A.smile = 0.85; A.look = 0.9; for (const i of SIDES) A.hand(i, CHEST, 0.02, -0.13 + (i > 0 ? 0.01 : 0), 0.24, -0.8, -0.25, 0.5, -0.4, 0.15, -0.85, 0.95, -0.35, -0.3, 0.7, 0.4, 0.008, -0.05, 0); break; }
    case "hum": { const w = u * 3.1; ad[14] = 0.11 * sin(w); ad[8] = 0.05 * sin(w); ad[5] = -0.02 * sin(w); if (!s) { ad[0] = 0.016 * sin(w); ad[1] = 0.006 * abs(sin(w)); } A.eyes = 1 - 0.95 * hold(u, 0.8, 1.1, 2.6, 3); A.smile = 1; A.mouth = 0.12 * max(0, sin(w * 2)); A.look = 0.6; if (!s) for (const i of SIDES) A.hand(i, CHEST, 0.215, -0.225, 0.03 + 0.045 * sin(w) * i, 0.12, -1, 0.15, -1, 0, 0, 0.6, 0, -0.8, 0.3, 0.1); break; }
    case "behindHead": { ad[6] = -0.03; A.smile = 1; A.look = 0.7; A.eyes = 1 - 0.9 * hold(u, 1.6, 2.1, 4, 4.5); for (const i of SIDES) A.hand(i, HEAD, 0.075, 0.03 + (i > 0 ? 0.03 : 0), -0.215, -0.95, 0.15, -0.05, 0, 0, 1, 1, 0.25, 0.2, 0.3, 0.1, 0.01, -0.05, 0); break; }
    case "rock": { const w = u * 2.6; ad[3] = 0.05 * sin(w); ad[8] = 0.07 * sin(w * 0.5); ad[14] = -0.05 * sin(w * 0.5); ad[12] = -0.04 * sin(w); A.smile = 1; A.look = 0.85; for (const i of SIDES) A.hand(i, ROOT, 0.07, seat + 0.135, 0.285, -0.35, -0.55, 0.6, -0.2, -0.85, -0.2, 0.95, -0.1, -0.4, 0.5, 0.2); break; }
    case "poke": { const w = u * 2.4; ad[12] = 0.24; A.ey = -0.5; A.look = 0.05; A.smile = 0.9; ad[6] = 0.06; A.hand(-1, ROOT, 0.03 + 0.055 * cos(w), seat + 0.075 + 0.006 * sin(u * 9), 0.39 + 0.045 * sin(w), -0.15, -0.8, 0.5, -0.5, -0.5, -0.5, 0.85, -0.2, -0.3, 0.55, 0.5, 0, -0.1, 0); break; }
    case "cheeks": { const w = u * 1.9; ad[14] = 0.1 * sin(w); ad[12] = 0.02; A.smile = 1; A.look = 0.7; for (const i of SIDES) A.hand(i, HEAD, 0.125, -0.135, 0.145, 0.1, 0.95, -0.2, -0.8, 0, -0.6, 0.55, -0.9, 0.3, 0.2, 0.15, 0.017, -0.06, 0); break; }
    case "pour": { // scoops water over the shoulder
      const k = hold(u, 0.5, 1.3, 2.6, 3.5), tip = hold(u, 1.4, 1.9, 2.5, 2.9); ad[13] = 0.35 * k; ad[14] = 0.12 * k; ad[7] = 0.08 * k; A.eyes = 1 - 0.9 * tip; A.smile = 1; A.look = 0.3;
      A.hand(-1, CHEST, mix(0.16, -0.12, k), mix(-0.06, 0.16, k), mix(0.28, 0.17, k), mix(-0.3, -0.8, k), mix(0.1, -0.15, tip), 0.6, mix(-0.1, 0.1, tip), mix(0.95, -0.95, tip), -0.1, 0.8, -0.5, 0.1, 0.55 - 0.3 * tip, 0.2); break; }
    case "sink": { const k = sm(0, 1.2, u) * (1 - sm(3.2, 4.2, u)); ad[1] = -0.055 * k; ad[3] = -0.07 * k; ad[12] = -0.08 * k; A.eyes = 1 - k; A.smile = 1; A.mouth = 0.12 * k * max(0, sin(u * 5)); for (const i of SIDES) A.hand(i, CHEST, 0.25, -0.02 + 0.02 * sin(u * 2 + i), 0.22 + 0.03 * cos(u * 1.6 + i), 0.5, 0.05, 0.85, 0, -1, 0.1, 0.8, -0.5, -0.4, 0.2, 0.1); break; }
    case "wipeFace": { const q = u * 6; ad[12] = 0.1; A.eyes = 0; A.look = 0; A.smile = 0.9; for (const i of SIDES) A.hand(i, HEAD, 0.09, -0.02 + 0.045 * sin(q), 0.205, -0.25, 0.9, -0.2, -0.35, 0, -0.95, 0.85, -0.7, 0, 0.15, 0.1, 0.017, -0.066, 0); break; }
    case "swirl": { const w = u * 2.8; A.smile = 1; A.look = 0.6; ad[7] = 0.06 * sin(w); for (const i of SIDES) A.hand(i, CHEST, 0.2 + 0.08 * sin(w), -0.05 + 0.012 * sin(w * 2 + i), 0.25 + 0.05 * cos(w), 0.2 + 0.35 * cos(w), 0, 0.9, 0.25 * i * cos(w), -1, 0, 0.8, -0.5, -0.4, 0.15, 0.1); break; }
    case "shoulders": { const q = sin(u * 4) * hold(u, 0.2, 0.6, 2.2, 2.8); ad[9] = -0.05 * abs(q); ad[11] = 0.05 * q; ad[14] = 0.1 * q; ad[5] = 0.02 * q; A.smile = 1; for (const i of SIDES) A.hand(i, CHEST, 0.2 + 0.02 * q * i, 0.255 + 0.04 * abs(q), 0.06, -0.75, 0.65, 0, 0, 0, 1, 1, -0.25, 0, 0.3, 0.1); break; }
    case "longArms": { const k = hold(u, 0.2, 1.2, 2.3, 3.4); ad[9] = -0.06 * k; ad[12] = -0.08 * k; A.eyes = 1 - k; A.smile = 1; for (const i of SIDES) A.hand(i, CHEST, mix(0.2, 0.17, k), mix(0.22, 0.36, k), mix(0.08, 0.05, k), mix(-0.7, -0.15, k), mix(0.65, 1, k), 0, 0, 0.1, 1, 1, -0.25, 0, 0.25 - 0.15 * k, 0.1); break; }
    case "feetUp": { // face down, the lower legs swing up behind, one after the other
      const w = u * 3, k = hold(u, 0.1, 0.8, 3.5, 4.3); ad[14] = 0.07 * sin(w * 0.5); A.smile = 1; A.look = 0.6; ad[9] = -0.03 * k; for (const i of SIDES) A.hand(i, CHEST, 0.15 + 0.03 * sin(w) * i, 0.235, 0.09, -0.85, 0.45, 0, 0, 0, 1, 1, -0.3, 0, 0.25, 0.1); break; }
    case "nod": { const q = hold(u, 0.05, 0.2, 0.3, 0.45) + 0.7 * hold(u, 0.5, 0.65, 0.72, 0.9); ad[12] = 0.22 * q; ad[9] = 0.04 * q; A.smile = 1; A.look = 1; break; }
  }
  void min;
}

/** things people do for minutes: they shift their weight, look up at each other, use a hand for something else */
export const LONG = new Set<PersonAction>(["phone", "read", "type", "gamepad", "remote", "eat", "drink", "footSoak", "writeNote", "callEar", "callVideo", "callRing", "talk", "serve", "scale", "push", "carry", "tvHug", "tvHands", "tvTissue", "tvLean", "tvCover", "stir", "washVeg", "dishes", "chop", "scoopRice"]);
/** laid over the action. Returns how much they look at the other one right now, 0..1 */
export function alive(a: PersonAction, u: number, t: number, ph: number, A: HandAsk, seated: boolean): number {
  const ad = A.add, s1 = 0.6 * sin(t * 0.37 + ph * 2.3) + 0.4 * sin(t * 0.21 + ph * 5), s2 = sin(t * 0.27 + ph), T = 8.5 + ph * 1.3, c = (u + ph * 2) % T, g = u < 3 ? 0 : hold(c, T - 2.6, T - 2.2, T - 0.9, T - 0.4), cook = !seated && a !== "talk" && a !== "phone" && a !== "read";
  ad[8]! += (cook ? 0.02 : 0.045) * s1; ad[5]! += (cook ? 0.01 : 0.022) * s1; ad[6]! += 0.022 * s2; ad[0]! += (seated ? 0.006 : 0.012) * s1; ad[14]! -= 0.04 * s1; ad[13]! += 0.05 * s2;
  if (a === "talk" || a === "callVideo" || a === "tvCover") return 0;
  // a glance up, with a smile
  ad[12]! *= 1 - 0.75 * g; A.look = mix(A.look, 0.95, g); A.ey *= 1 - g; A.ex *= 1 - g; A.smile = mix(Number.isNaN(A.smile) ? 0.8 : A.smile, 1, g);
  if (a === "phone") { // now both thumbs, now one hand rests on the leg, now something funny
    const k = (u + ph * 3) % 13, one = hold(k, 5, 5.7, 9, 9.7), fun = hold(k, 10.6, 10.9, 12, 12.4); A.w[0] = 1 - one; A.curl![1] = mix(A.curl![1]!, 0.45 + 0.35 * max(0, sin(t * 9)), 1 - one); A.mouth = 0.45 * fun * (0.6 + 0.4 * sin(t * 11)); ad[9]! += 0.03 * fun * abs(sin(t * 8)); A.smile = mix(A.smile, 1, fun); const near = 0.022 * sin(t * 0.5 + ph); A.p![0]!.y += near; A.p![1]!.y += near;
  } else if (a === "remote") { const k = (u + ph * 2) % 9, rest = hold(k, 3, 3.7, 7.4, 8.1); A.w[1] = 1 - 0.95 * rest; A.look = mix(A.look, 1, rest); }
  else if (a === "type") { const k = (u + ph * 3) % 12, think = hold(k, 8, 8.6, 10.4, 11); if (think > 0.01) { A.w[0] = 1 - think * 0.7; A.w[1] = abs(1 - 2 * think); ad[12]! -= 0.12 * think; A.ey = mix(A.ey, 0.3, think); A.ex = mix(A.ex, -0.4, think); if (think > 0.5) A.hand(-1, HEAD, 0.034, -0.205, 0.145, -0.5, 0.85, 0.05, -0.35, 0.2, -0.9, 0.6, -0.9, 0.1, 0.75, 0.25, 0.012, -0.075, 0); } }
  else if (a === "gamepad") { const k = (u + ph * 3) % 11, win = hold(k, 8.8, 9.1, 10, 10.5), turn = 0.09 * sin(t * 1.7 + ph) * (1 - win); ad[8]! += turn; ad[14]! += turn; ad[1]! += seated ? 0.008 * abs(sin(t * 9)) * win : 0; A.mouth = 0.5 * win; A.brow = mix(A.brow, 0.6, win); const up = 0.12 * win; A.p![0]!.y += up; A.p![1]!.y += up; A.smile = mix(A.smile, 1, win); }
  else if (a === "tvHug" || a === "tvHands" || a === "tvTissue") { const sq = 0.016 * sin(t * 1.9 + ph); A.p![0]!.y += sq; A.p![1]!.y += sq; A.p![0]!.z += 0.012 * s2; A.p![1]!.z += 0.012 * s2; }
  return g;
}
