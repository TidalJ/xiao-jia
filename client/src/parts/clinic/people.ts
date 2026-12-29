// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* The clinic's staff and visitors on the skeleton of the characters module: twelve people, each with an own face, hair and clothes
   (peoplewear.ts), and ten moods laid over whatever pose they are in. Use them like 小團: snap(), setPose(), setAction(), update(). */
import * as THREE from "three";
import { Person } from "../characters/people";
import { grow, blend, egg, join, ramp, type Part, type Sdf, type Skin, type V3 } from "../characters/sdf";
import { skull } from "../characters/head";
import { J } from "../characters/skeleton";
import { C, mat } from "../shared/kit";
import { bandage, beard, capHair, ctx, curlyHair, glasses, hairBand, hands, headSkin, makeClinicFace, nurseCap, officerCap, roundCap, tail, tie, tress, tuft, WARDROBE, wound, type ClinicFace, type FaceLook, type Hair, type Hat, type Lock, inTurns, once } from "./peoplewear";

export type ClinicRole = "receptionist" | "doctor" | "nurse" | "paramedic" | "officer-a" | "officer-b" | "visitor" | "patient-a" | "patient-b" | "patient-c" | "patient-d" | "patient-e";
export type Mood = "shout" | "cuffed" | "scared" | "dizzy" | "call" | "treat" | "grip" | "armOut" | "armOutR" | "legsUp" | "wave" | "greetR" | "greetFoot" | "chatR" | "armR";

/* ------------------------------------------------------------------ hairdos */
const both = (l: Lock[]): Lock[] => l.flatMap((q) => [q, { ...q, az: -q.az, lean: -(q.lean ?? 0), tone: -(q.tone ?? 0) }]);
const CROP: Sdf = grow(blend(0.06, skull, egg([0, 0.052, -0.03], [0.188, 0.166, 0.184])), 0.017), SLEEK: Sdf = grow(skull, 0.015);
const BOB: Sdf = blend(0.05, egg([0, 0.008, -0.018], [0.208, 0.206, 0.202]), egg([0, -0.07, -0.032], [0.217, 0.142, 0.19]));
const LONG: Sdf = blend(0.05, egg([0, 0.008, -0.018], [0.207, 0.205, 0.201]), egg([0, -0.11, -0.05], [0.202, 0.17, 0.17]));
/** sideburns, the hair over and behind the ears and the nape of a short cut */
const SIDES = both([{ az: 77, w: 9, tip: -19, tone: 0.03 }, { az: 98, w: 12, tip: 7, tone: -0.05 }, { az: 122, w: 12, tip: -31, tone: 0.02 }, { az: 151, w: 16, tip: -43, tone: -0.04 }]).concat({ az: 180, w: 14, tip: -46, tone: 0.03 });
interface HeadDress { hair: Hair; /** glasses, beard, tails, bands */ extra?: Part[]; hat?: Hat }

const braidSkin: Skin = (_x, y) => { const k = ramp(-0.13, -0.25, y); return [[J.head, 1 - k], [J.chestD, k]]; };
const HEADS: Record<ClinicRole, (hair: string) => HeadDress> = {
  receptionist(h) {
    const root: V3 = [0, 0.128, -0.182], hair = capHair({ vol: SLEEK, color: h, pole: [180, 36], straight: true, depth: 0.0075, rim: 0.012, locks: [{ az: 0, w: 14, tip: 37 }, ...both([{ az: 27, w: 13, tip: 35, tone: 0.04 }, { az: 52, w: 12, tip: 24, tone: -0.04 }, { az: 74, w: 10, tip: 4, tone: 0.03 }, { az: 96, w: 12, tip: 6, tone: -0.03 }, { az: 122, w: 14, tip: -26, tone: 0.03 }, { az: 152, w: 16, tip: -41, tone: -0.03 }]), { az: 180, w: 12, tip: -43 }] });
    return { hair, extra: [tail([[0, 0.12, -0.17], [0.035, 0.15, -0.236], [0.14, 0.09, -0.255], [0.215, -0.05, -0.175], [0.22, -0.18, -0.04], [0.172, -0.29, 0.082], [0.128, -0.395, 0.128]], [0.03, 0.05, 0.062, 0.06, 0.054, 0.046, 0.007], h, { n: 13, seg: 9, lobes: 3, groove: 0.17, wind: 1.6, skin: braidSkin }), tie([root[0] + 0.003, root[1] + 0.002, root[2] - 0.012], [0, 0.45, -1], 0.034, 0.0125, C.sky),
      tress(skull, [[14, 74, 0.014, 0.018], [-14, 56, 0.036, 0.034], [-40, 38, 0.036, 0.031], [-62, 14, 0.026, 0.022], [-70, -14, 0.004, 0.006]], h, { n: 8, tone: 0.04 }), tress(skull, [[12, 66, 0.012, 0.016], [-8, 48, 0.032, 0.029], [-30, 30, 0.026, 0.024], [-48, 15, 0.003, 0.006]], h, { n: 6, tone: -0.05 }), tress(skull, [[16, 74, 0.014, 0.018], [38, 54, 0.034, 0.032], [58, 32, 0.03, 0.028], [70, 8, 0.02, 0.02], [70, -20, 0.003, 0.005]], h, { n: 7, tone: -0.02 })] };
  },
  doctor: (h) => ({ hair: capHair({ vol: CROP, rows: 6, color: h, pole: [42, 60], locks: [{ az: -56, w: 15, tip: 13, lean: -8, tone: 0.05 }, { az: -28, w: 14, tip: 22, lean: -12, tone: -0.04 }, { az: 0, w: 14, tip: 27, lean: -12, tone: 0.06 }, { az: 27, w: 13, tip: 31, lean: -8, tone: -0.03 }, { az: 54, w: 13, tip: 20, lean: 4, tone: 0.03 }, ...SIDES] }), extra: glasses("#3a3f55") }),
  nurse: (h) => ({ hair: capHair({ vol: BOB, color: h, pole: [-24, 70], tuck: 0.25, rim: 0.03, depth: 0.014, locks: [{ az: -30, w: 12, tip: 21, lean: -10, tone: -0.04 }, { az: -6, w: 13, tip: 20, lean: 6, tone: 0.05 }, { az: 19, w: 12, tip: 17, lean: 10, tone: -0.02 }, { az: 41, w: 10, tip: 12, lean: 8, tone: 0.04 }, ...both([{ az: 65, w: 13, tip: -43, lean: -6, off: 0.006, tone: 0.03 }, { az: 92, w: 14, tip: -41, off: 0.014, tone: -0.05 }, { az: 120, w: 14, tip: -42, off: 0.016, tone: 0.04 }, { az: 149, w: 15, tip: -43, off: 0.016, tone: -0.03 }]), { az: 180, w: 16, tip: -44, off: 0.016, tone: 0.02 }].concat({ az: -51, w: 9, tip: 2, lean: -4, tone: 0.0 }) }), extra: nurseCap(0.226, "#fdfcfa", C.rose) }),
  paramedic: (h) => ({ hair: capHair({ vol: SLEEK, color: h, pole: [180, 72], depth: 0.008, locks: [{ az: 0, w: 28, tip: 38 }, ...both([{ az: 48, w: 20, tip: 24 }]), ...SIDES] }), hat: roundCap("#e08040", C.charcoal, "#fdfcfa") }),
  "officer-a": (h) => ({ hair: capHair({ vol: SLEEK, color: h, pole: [180, 72], depth: 0.01, rows: 6, locks: [...both([{ az: 14, w: 14, tip: 22, lean: 8 }, { az: 42, w: 14, tip: 17, lean: 8 }]), ...SIDES] }), hat: officerCap("#4a6684", "#33465e", C.butter) }),
  "officer-b": (h) => ({ hair: capHair({ vol: SLEEK, color: h, pole: [180, -8], straight: true, rows: 6, depth: 0.007, rim: 0.011, locks: [{ az: 0, w: 14, tip: 30 }, ...both([{ az: 30, w: 15, tip: 28 }, { az: 58, w: 13, tip: 12 }, { az: 78, w: 9, tip: -9 }, { az: 98, w: 12, tip: 4 }, { az: 124, w: 14, tip: -28 }, { az: 152, w: 14, tip: -41 }]), { az: 180, w: 14, tip: -43 }] }), hat: officerCap("#4a6684", "#33465e", C.butter),
    extra: [tail([[0, -0.045, -0.165], [0, -0.052, -0.2], [0, -0.062, -0.25], [0, -0.07, -0.282]], [0.038, 0.066, 0.06, 0.012], h, { n: 7, seg: 14, lobes: 5, groove: 0.13, wind: 2.6 }), tie([0, -0.048, -0.19], [0, 0.2, 1], 0.05, 0.009, "#33465e"), ...[1, -1].map((s) => tress(skull, [[s * 34, 34, 0.012, 0.012], [s * 56, 20, 0.022, 0.02], [s * 70, -4, 0.013, 0.014], [s * 70, -26, 0.002, 0.004]], h, { n: 5 }))] }),
  visitor(h) {
    const wild = grow(CROP, 0.008), hair = capHair({ vol: wild, color: h, pole: [160, 74], depth: 0.021, notch: 17, tuck: 0.5, rim: 0.02, locks: [{ az: -46, w: 13, tip: 7, lean: 9, off: 0.012, tone: 0.06 }, { az: -20, w: 12, tip: 13, lean: -7, off: 0.016, tone: -0.05 }, { az: 4, w: 12, tip: 9, lean: 6, off: 0.012, tone: 0.07 }, { az: 27, w: 11, tip: 18, lean: -6, off: 0.02, tone: -0.04 }, { az: 50, w: 12, tip: 4, lean: 7, off: 0.012, tone: 0.04 }, ...both([{ az: 76, w: 12, tip: -20, lean: -4, off: 0.016, tone: 0.04 }, { az: 101, w: 12, tip: -9, lean: 7, off: 0.034, tone: -0.06 }, { az: 126, w: 13, tip: -36, lean: 6, off: 0.03, tone: 0.05 }, { az: 153, w: 14, tip: -44, lean: -5, off: 0.024, tone: -0.04 }]), { az: 180, w: 13, tip: -48, off: 0.026, tone: 0.04 }] });
    return { hair, extra: [tuft(wild, [150, 72], [178, 58, 0.052], 0.034, h), tuft(wild, [-120, 70], [-112, 48, 0.05], 0.034, h), tuft(wild, [70, 70], [88, 48, 0.046], 0.032, h), tuft(wild, [10, 80], [24, 62, 0.045], 0.026, h)] };
  },
  "patient-a"(h) {
    const g = "#b9b4b0", hair = capHair({ vol: CROP, color: h, pole: [180, 58], depth: 0.012, notch: 5, locks: [{ az: -48, w: 13, tip: 25, tone: 0.04 }, { az: -24, w: 12, tip: 36, tone: -0.04 }, { az: 0, w: 12, tip: 38, tone: 0.03 }, { az: 23, w: 11, tip: 37, color: g }, { az: 46, w: 12, tip: 26, tone: 0.02 }, ...both([{ az: 76, w: 10, tip: -20 }]).map((q) => ({ ...q, color: "#6b5f59" })), ...both([{ az: 98, w: 12, tip: 7, tone: -0.05 }, { az: 122, w: 12, tip: -30, tone: 0.02 }, { az: 151, w: 16, tip: -41, tone: -0.04 }]), { az: 180, w: 14, tip: -44, tone: 0.03 }] });
    return { hair, extra: beard(h, g) };
  },
  "patient-b"(h) {
    const hair = capHair({ vol: SLEEK, color: h, pole: [0, 74], depth: 0.0105, notch: 6, rim: 0.013, locks: [...both([{ az: 9, w: 9, tip: 33, lean: 12, tone: 0.05 }, { az: 28, w: 10, tip: 24, lean: 12, tone: -0.05 }, { az: 48, w: 10, tip: 11, lean: 10, tone: 0.05 }, { az: 68, w: 10, tip: -10, lean: 6, tone: -0.03 }, { az: 92, w: 14, tip: -23, lean: 4, tone: -0.04 }, { az: 120, w: 14, tip: -33, lean: -8, tone: 0.03 }, { az: 151, w: 16, tip: -36, lean: -10, tone: -0.03 }]), { az: 180, w: 12, tip: -34 }] });
    return { hair, extra: [1, -1].flatMap((s) => [tail([[s * 0.165, -0.075, -0.085], [s * 0.196, -0.135, -0.045], [s * 0.2, -0.21, 0.035], [s * 0.168, -0.29, 0.108], [s * 0.136, -0.368, 0.137]], [0.034, 0.043, 0.042, 0.038, 0.034], h, { n: 15, seg: 6, lobes: 2, groove: 0.2, beads: 5, wind: 0, skin: braidSkin }), tie([s * 0.1375, -0.363, 0.1365], [-s * 0.3, -1, 0.15], 0.021, 0.0105, C.butter, braidSkin), tail([[s * 0.137, -0.363, 0.137], [s * 0.131, -0.39, 0.141], [s * 0.127, -0.418, 0.141]], [0.017, 0.026, 0.006], h, { n: 4, seg: 7, lobes: 3, groove: 0.2, skin: braidSkin })]) };
  },
  "patient-c"(h) {
    const hair = capHair({ vol: LONG, color: h, pole: [180, 80], tuck: 0.1, rim: 0.034, depth: 0.014, notch: 8, rows: 8, locks: [{ az: 0, w: 13, tip: 37, tone: 0.03 }, ...both([{ az: 25, w: 12, tip: 35, lean: 2, tone: -0.03 }, { az: 46, w: 10, tip: 23, lean: 3, tone: 0.03 }, { az: 68, w: 12, tip: -46, lean: -2, off: 0.004, tone: 0.03 }, { az: 94, w: 14, tip: -53, off: 0.012, tone: -0.05 }, { az: 122, w: 14, tip: -55, off: 0.014, tone: 0.04 }, { az: 151, w: 15, tip: -56, off: 0.014, tone: -0.03 }]), { az: 180, w: 14, tip: -57, off: 0.014, tone: 0.03 }] });
    return { hair, extra: hairBand(LONG, "#d4707c", "#d4707c") };
  },
  "patient-d": (h) => ({ hair: curlyHair(h, (a) => { const b = Math.abs(a); return b < 56 ? 27 - (b / 56) ** 2 * 5 : b < 74 ? -8 : b < 104 ? 0 : -34; }) }),
  "patient-e": (h) => ({ hair: capHair({ vol: grow(CROP, 0.004), color: h, pole: [180, 76], tuck: 0.6, rim: 0.018, depth: 0.012, notch: 5, locks: [{ az: 0, w: 11, tip: 16, tone: 0.05 }, ...both([{ az: 22, w: 11, tip: 16.5, tone: -0.03 }, { az: 44, w: 11, tip: 13, tone: 0.04 }, { az: 67, w: 12, tip: -15, tone: -0.04 }, { az: 95, w: 14, tip: 7, tone: 0.04 }, { az: 122, w: 13, tip: -31, tone: -0.03 }, { az: 151, w: 15, tip: -42, tone: 0.04 }]), { az: 180, w: 14, tip: -45, tone: -0.03 }] }) }),
};

interface Look { build: "tuan" | "shu"; hair: string; face: FaceLook; kg: number; phase: number }
const FAIR = "#fcc096", WARM = "#f3b081", TAN = "#d6935f", DEEP = "#9c5f3a";
const LOOKS: Record<ClinicRole, Look> = {
  receptionist: { build: "shu", hair: "#6e4128", kg: 46, phase: 0.4, face: { skin: FAIR, brow: "#5a3420", iris: "#8a5a36", lash: true, heavy: 0.8 } },
  doctor: { build: "tuan", hair: "#2f2624", kg: 52, phase: 2.3, face: { skin: WARM, brow: "#2c2220", iris: "#6b4630", heavy: 1.1 } },
  nurse: { build: "shu", hair: "#74371f", kg: 45, phase: 1.1, face: { skin: FAIR, brow: "#7a3b22", iris: "#5f8a6a", lash: true, heavy: 0.8 } },
  paramedic: { build: "tuan", hair: "#241b1a", kg: 54, phase: 3.2, face: { skin: DEEP, brow: "#1f1614", iris: "#5e3a24", heavy: 1.15, eye: 0.98 } },
  "officer-a": { build: "tuan", hair: "#8a5c2e", kg: 55, phase: 0.9, face: { skin: FAIR, brow: "#7d5229", iris: "#5f86a8", heavy: 1.1, eye: 0.97 } },
  "officer-b": { build: "tuan", hair: "#2a2020", kg: 38, phase: 2.8, face: { skin: TAN, brow: "#2a1f1d", iris: "#6b4630", lash: true, heavy: 0.9 } },
  visitor: { build: "tuan", hair: "#262330", kg: 46, phase: 1.6, face: { skin: WARM, brow: "#231f28", iris: "#6e5a4e", heavy: 1.35, eye: 0.97 } },
  "patient-a": { build: "tuan", hair: "#4a3c36", kg: 66, phase: 2.0, face: { skin: TAN, brow: "#5d524c", iris: "#6b4630", heavy: 1.25, eye: 0.92, old: true } },
  "patient-b": { build: "shu", hair: "#94411f", kg: 46, phase: 3.7, face: { skin: FAIR, brow: "#964620", iris: "#5f8f7a", lash: true, heavy: 0.8, freckles: true } },
  "patient-c": { build: "shu", hair: "#5d3a26", kg: 44, phase: 0.2, face: { skin: WARM, brow: "#4d2f1f", iris: "#7a4f30", lash: true, heavy: 0.85 } },
  "patient-d": { build: "tuan", hair: "#4b2c1f", kg: 50, phase: 1.9, face: { skin: DEEP, brow: "#38211a", iris: "#6b4226", lash: false, heavy: 1.0 } },
  "patient-e": { build: "shu", hair: "#25222b", kg: 47, phase: 2.6, face: { skin: FAIR, brow: "#2a2529", iris: "#5a4538", heavy: 0.95 } },
};

/** hair pressed flat where a hat sits; what the hat hides is left out */
function press(p: Part, line: number): Part {
  const hid: boolean[] = [], q: Part = { ...p, pos: p.pos.slice() };
  for (let i = 0; i < q.pos.length; i += 3) { const x = q.pos[i]!, y = q.pos[i + 1]!, z = q.pos[i + 2]!, e = y - line - 0.12 * z, r = Math.hypot(x, z + 0.012); hid.push(e > 0.012); if (e > -0.02 && r > 0.207) { const k = 1 - (1 - 0.207 / r) * ramp(-0.02, 0.004, e); q.pos[i] = x * k; q.pos[i + 2] = (z + 0.012) * k - 0.012; } }
  const idx: number[] = []; for (let i = 0; i < q.idx.length; i += 3) if (!(hid[q.idx[i]!] && hid[q.idx[i + 1]!] && hid[q.idx[i + 2]!])) idx.push(q.idx[i]!, q.idx[i + 1]!, q.idx[i + 2]!);
  return { ...q, idx };
}
const headCache = new Map<ClinicRole, Part[]>();
function headOf(role: ClinicRole): Part[] {
  let p = headCache.get(role); if (!p) {
    const L = LOOKS[role], h = HEADS[role](L.hair), hair = h.hat ? h.hair.parts.map((q) => press(q, h.hat!.line)) : h.hair.parts;
    p = [headSkin(L.face.skin, h.hat ? (x, y, z) => h.hair.covers(x, y, z) || y > h.hat!.line + 0.03 : h.hair.covers), ...hair, ...(h.extra ?? []), ...(h.hat?.parts ?? [])]; headCache.set(role, p);
  } return p;
}
/** the two officers share one uniform and differ in head and hands */
function clothesOf(role: ClinicRole): Part[] {
  const L = LOOKS[role], c = ctx(L.build, L.face.skin); if (!role.startsWith("officer")) return WARDROBE[role as Exclude<keyof typeof WARDROBE, "officer">](c);
  return [...once(() => uniform ??= WARDROBE.officer(c)), ...hands(c)];
}
let uniform: Part[] | null = null;
const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, name: "clinic-people-trim" });
const small = (parts: Part[], name: string, m: THREE.Material = trimMat): THREE.Mesh => { const q = new THREE.Mesh(join(parts, false), m); q.name = name; q.castShadow = true; return q; };

/* ------------------------------------------------------------------ moods */
/** two more that people take on by themselves: hands on top of a skirt, and lying flat under a blanket */
type AnyMood = Mood | "lap" | "tucked";
/** lying under the blanket: head turned to who stands there (R = at their right hand), smiling; the right arm out for the pulse */
const { sin, cos, max, min, abs, sqrt, acos, atan2, PI } = Math;
const ease = (k: number) => k * k * (3 - 2 * k), v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion();
const a1 = v3(), a2 = v3(), a3 = v3(), a4 = v3(), a5 = v3(), a6 = v3(), m1 = new THREE.Matrix4(), b1 = q4(), b2 = q4(), b3 = q4(), b4 = q4(), b5 = q4(), eu = new THREE.Euler(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
/** where one hand goes. x values are given for the left side and mirrored for the right; space 0 = chest, 1 = head */
interface HandGoal { on: boolean; space: 0 | 1; p: V3; /** direction of the fingers */ f: V3; /** direction the palm looks */ n: V3; /** direction of the elbow */ e: V3; curl: number; thumb: number }
class Goal {
  hand: [HandGoal, HandGoal] = [0, 1].map((): HandGoal => ({ on: false, space: 0, p: [0, 0, 0], f: [0, -1, 0], n: [0, 0, 0], e: [1, 0, 0], curl: 0, thumb: 0 })) as [HandGoal, HandGoal];
  /** added turns: spine, chest, neck and head (pitch, yaw, roll each) */ add = new Float64Array(9); legs = 0; /** legs drawn in under a blanket */ short = 0;
  /** face: open eyes, smile, open mouth, brow height, brow tilt; k = how much of it */ face = { k: 0, open: 1, smile: 0, mouth: 0, brow: 0, tilt: 0 };
  reset() { this.hand[0].on = this.hand[1].on = false; this.add.fill(0); this.legs = this.short = 0; this.face.k = 0; }
  set(side: 1 | -1, space: 0 | 1, p: V3, f: V3, n: V3, e: V3, curl: number, thumb: number) { const h = this.hand[side > 0 ? 0 : 1]; h.on = true; h.space = space; h.p = p; h.f = f; h.n = n; h.e = e; h.curl = curl; h.thumb = thumb; }
  look(open: number, smile: number, mouth: number, brow: number, tilt: number) { Object.assign(this.face, { k: 1, open, smile, mouth, brow, tilt }); }
}
/** what each mood asks for at time t; low = squatting */
const MOODS: Record<AnyMood, (g: Goal, t: number, low: boolean) => void> = {
  shout(g, t) {
    const q = sin(t * 8.5), r = sin(t * 8.5 + 1.9), b = sin(t * 4.25), talk = 0.78 + 0.32 * sin(t * 12.5) * sin(t * 3.1);
    g.add[0] = 0.05 + 0.05 * sin(t * 8.5); g.add[2] = 0.09 * b; g.add[1] = 0.1 * sin(t * 2.6); g.add[3] = 0.04; g.add[5] = 0.05 * b; g.add[6] = -0.07 + 0.05 * q; g.add[8] = -0.09 * b;
    g.set(1, 0, [0.318 + 0.035 * q, 0.338 + 0.03 * r, 0.075 + 0.05 * q], [0.12 + 0.35 * q, 1, 0.12], [-0.15, 0, 1], [0.95, -0.35, -0.2], 0.1, 0);
    g.set(-1, 0, [0.318 + 0.035 * r, 0.338 - 0.03 * q, 0.075 + 0.05 * r], [0.12 + 0.35 * r, 1, 0.12], [-0.15, 0, 1], [0.95, -0.35, -0.2], 0.1, 0); g.look(1.04, -0.9, talk + 0.24, -0.6, -1.15);
  },
  cuffed(g, t) {
    const q = 0.004 * sin(t * 1.7); g.add[0] = 0.07; g.add[3] = 0.1; g.add[6] = 0.36; g.add[7] = 0.05 * sin(t * 0.6);
    for (const s of [1, -1] as const) g.set(s, 0, [0.05, -0.108 + q, -0.166], [-0.42, -0.86, -0.04], [-0.35, 0.12, -1], [1, 0.1, -0.12], 0.62, 0.35); g.look(0.74, -0.75, 0, 0.1, 0.55);
  },
  scared(g, t) {
    const q = 0.0045 * sin(t * 23), r = 0.0045 * sin(t * 21 + 1); g.add[0] = -0.13; g.add[3] = -0.09; g.add[6] = 0.06; g.add[2] = 0.012 * sin(t * 19); g.add[7] = 0.05 * sin(t * 1.3);
    g.set(1, 0, [0.118 + q, 0.075 + r, 0.2], [0.06, 1, 0.12], [-0.12, -0.08, 1], [0.75, -0.85, -0.2], 0.1, 0.0); g.set(-1, 0, [0.124 + r, 0.052 + q, 0.21], [0.1, 1, 0.16], [-0.12, -0.08, 1], [0.75, -0.85, -0.2], 0.1, 0.0); g.look(1.12, -0.7, 0.34, 0.9, 0.9);
  },
  dizzy(g, t) {
    const a = t * 1.7; g.add[0] = 0.05 + 0.04 * cos(a); g.add[2] = 0.075 * sin(a); g.add[3] = 0.03 + 0.03 * cos(a); g.add[5] = 0.05 * sin(a - 0.3); g.add[6] = 0.17 + 0.07 * cos(a - 0.5); g.add[8] = 0.12 * sin(a - 0.6);
    g.set(-1, 1, [0.132, 0.05, 0.2], [-0.9, 0.42, -0.02], [-0.18, -0.1, -1], [0.8, -0.72, 0.15], 0.2, 0.12); g.look(0.5 + 0.12 * sin(t * 2.3), -0.55, 0.16, 0.35, 0.9);
  },
  call(g, t) {
    const talk = max(0, sin(t * 10.5) * 0.5 + sin(t * 6.7) * 0.4); g.add[3] = 0.03; g.add[6] = 0.05 + 0.03 * sin(t * 2.6); g.add[8] = 0.07; g.add[7] = 0.06 * sin(t * 0.9);
    g.set(-1, 1, [0.268, -0.084, 0.004], [0.04, 0.74, 0.62], [-1, 0.08, 0.02], [0.6, -0.85, 0.1], 0.95, 0.6); g.look(1.02, -0.15, 0.12 + 0.72 * talk, 0.45, 0.45);
  },
  treat(g, t, low) {
    const c = t * 2.3, y = low ? -0.085 : -0.045, z = low ? 0.3 : 0.262, u = 0.012; g.add[0] = low ? 0.05 : 0.1; g.add[3] = 0.09; g.add[6] = low ? 0.3 : 0.32; g.add[7] = 0.05 * sin(t * 0.7);
    g.set(1, 0, [0.074 + u * cos(c * 0.6), y + 0.006 * sin(c), z - 0.012], [-0.5, -0.2, 0.85], [-0.55, -0.75, -0.2], [0.85, -0.6, -0.35], 0.5, 0.45);
    g.set(-1, 0, [0.07 + u * 1.4 * sin(c), y + 0.026 + 0.013 * cos(c * 1.3), z + 0.008 * sin(c * 0.8)], [-0.55, -0.42, 0.78], [-0.5, -0.75, -0.3], [0.85, -0.6, -0.35], 0.72, 0.65); g.look(0.88, 0.25, 0, -0.1, 0.1);
  },
  grip(g, t) {
    const q = 0.004 * sin(t * 2.1); g.add[0] = 0.06; g.add[3] = 0.03; for (const s of [1, -1] as const) g.set(s, 0, [0.104, -0.105 + q * s, 0.262], [-0.14, -0.1, 1], [-0.42, -0.95, 0], [0.7, -0.8, -0.35], 1.2, 0.85); g.look(0.98, 0.1, 0, -0.15, -0.15);
  },
  armOut(g) { g.set(1, 0, [0.236, -0.07, 0.232], [0.12, -0.05, 1], [-0.12, 1, 0.05], [0.65, -0.8, -0.4], 0.26, 0.05); },
  armOutR(g) { g.set(-1, 0, [0.236, -0.07, 0.232], [0.12, -0.05, 1], [-0.12, 1, 0.05], [0.65, -0.8, -0.4], 0.26, 0.05); },
  greetR(g, t) { MOODS.tucked(g, t, false); g.add[7] = -0.72; g.add[6] = 0.1; g.look(0.92 + 0.05 * sin(t * 0.9), 0.9, 0, 0.25, 0.1); },
  greetFoot(g, t) { MOODS.tucked(g, t, false); g.add[6] = 0.3; g.add[7] = 0.06 * sin(t * 0.8); g.look(0.92, 0.9, 0, 0.25, 0.1); },
  chatR(g, t) { MOODS.greetR(g, t, false); g.add[8] = 0.05 * sin(t * 1.6); g.look(0.95, 0.75, max(0, sin(t * 9.5) * 0.5 + sin(t * 6.1) * 0.4) * 0.6, 0.35, 0.1); },
  armR(g, t) { MOODS.greetR(g, t, false); g.set(-1, 0, [0.268, -0.2, 0.075], [0.18, -1, 0.02], [0.1, 0.05, 1], [1, 0, -0.1], 0.25, 0.1); },
  legsUp(g) { g.legs = 1; },
  lap(g) { for (const s of [1, -1] as const) g.set(s, 0, [0.088, -0.088, 0.222], [-0.46, -0.1, 1], [-0.1, -1, -0.1], [0.75, -0.6, -0.6], 0.3, 0.1); },
  tucked(g) { g.short = 1; for (const s of [1, -1] as const) g.set(s, 0, [0.182, -0.255, -0.03], [0.05, -1, 0], [-0.25, 0, -1], [1, 0, -0.35], 0.2, 0.05); },
  wave(g, t) { const q = sin(t * 9); g.add[2] = 0.045; g.add[8] = -0.06; g.set(-1, 0, [0.29 + 0.042 * q, 0.258, 0.092], [0.1 + 0.34 * q, 1, 0.06], [0, 0, 1], [0.85, -0.75, -0.2], 0.08, 0); g.look(1, 1, 0.6, 0.5, 0.1); },
};

/** round tube bent like a telephone handset, seen from the ear side */
function handset(): THREE.Mesh {
  const pts = Array.from({ length: 11 }, (_, i) => { const q = i / 5 - 1; return new THREE.Vector3(-0.012 - 0.026 * (1 - q * q), q * 0.082, 0); }), rad = [0.021, 0.0255, 0.0245, 0.0165, 0.0125, 0.0118, 0.0125, 0.0165, 0.0245, 0.0255, 0.021], pos: number[] = [], idx: number[] = [], S = 9, c = new THREE.Vector3();
  pts.forEach((p, j) => { const a = pts[max(0, j - 1)]!, b = pts[min(10, j + 1)]!; c.subVectors(b, a).normalize(); for (let i = 0; i < S; i++) { const g = (i / S) * PI * 2, r = rad[j]!; pos.push(p.x + cos(g) * c.y * r, p.y - cos(g) * c.x * r, sin(g) * r * 1.05); } });
  for (let j = 0; j < 10; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + ((i + 1) % S); idx.push(a, a + S, b, b, a + S, b + S); }
  for (const j of [0, 10]) { const m = pos.length / 3, p = pts[j]!; pos.push(p.x, p.y + (j ? 0.012 : -0.012), 0); for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + ((i + 1) % S); j ? idx.push(m, b, a) : idx.push(m, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat("rose", "satin")); m.name = "handset"; m.castShadow = true; return m;
}

export class ClinicPerson extends Person {
  role: ClinicRole; private mood: Mood | null = null; private weights = new Map<AnyMood, number>(); private goal = new Goal(); private expr: ClinicFace; private extra = new Map<string, THREE.Mesh>(); private faceNow = { k: 0, open: 1, smile: 0, mouth: 0, brow: 0, tilt: 0 };
  constructor(role: ClinicRole) {
    const L = LOOKS[role], face = makeClinicFace(L.face);
    super(L.build, { noTag: true, pick: `clinic-${role}`, weight: L.kg, phase: L.phase, face, clothes: () => ({ parts: ready.get(role) ?? clothesOf(role), hat: false }), head: () => headOf(role).map((p) => ({ ...p, pos: p.pos.slice() })) });
    this.role = role; this.expr = face;
  }
  setMood(m: Mood | null) { this.mood = m; }
  /** the mood in force, or what this person does without one */
  private wanted(): AnyMood | null { const w = this.mood ?? (this.role === "patient-b" && this.pose === "sit" && !this.action ? "lap" : this.role === "patient-e" && this.pose === "sleep" && !this.action ? "tucked" : null); if (w && !this.weights.has(w)) this.weights.set(w, 0); return w; }
  /** bone of the left upper arm, for the blood pressure cuff */
  get upperArm(): THREE.Bone { return this.motion.rig.bones.armL; }
  private bit(id: string, on: boolean, make: () => THREE.Mesh, bone: THREE.Bone) { let b = this.extra.get(id); if (!b && on) { b = make(); this.extra.set(id, b); bone.add(b); } if (b) b.visible = on; return b; }
  setBandage(on: boolean) { this.bit("bandage", on, () => small([bandage(headOf(this.role))], "bandage"), this.motion.rig.bones.head); }
  setWound(on: boolean) { this.bit("wound", on, () => { const m = small([wound()], "wound"); m.castShadow = false; return m; }, this.motion.rig.bones.head); }
  snap(x: number, z: number, heading: number) { const want = this.wanted(); for (const m of [...this.weights.keys()]) if (m === want) this.weights.set(m, 1); else this.weights.delete(m); super.snap(x, z, heading); this.overlay(); }
  update(dt: number, speed: number, heading: number) {
    const step = min(dt, 0.1), f = this.faceNow, want = this.wanted(); let k = 0; for (const [m, w] of this.weights) { const n = max(0, min(1, w + (m === want ? step : -step) / 0.35)); if (n <= 0 && m !== want) this.weights.delete(m); else this.weights.set(m, n); }
    // the face of the strongest mood goes in before the character blinks and looks
    let best: AnyMood | null = null; for (const [m, w] of this.weights) if (w > k) { k = w; best = m; }
    if (best) { const g = this.goal; g.reset(); MOODS[best](g, this.motion.t + step, false); const q = f.k < 0.05 ? 1 : 1 - Math.exp(-step * 18), F = g.face; if (F.k) { f.open += (F.open - f.open) * q; f.smile += (F.smile - f.smile) * q; f.mouth += (F.mouth - f.mouth) * q; f.brow += (F.brow - f.brow) * q; f.tilt += (F.tilt - f.tilt) * q; } f.k = F.k ? ease(k) : max(0, f.k - step * 4); } else f.k = 0;
    Object.assign(this.expr.over, f); super.update(dt, speed, heading); this.overlay();
  }

  /* ---- arms, back, head and legs of the moods, laid over the finished pose ---- */
  private overlay() {
    const B = this.motion.rig.bones, low = this.pose === "crouch"; let cuffs = 0, phone = 0; B.legL.scale.z = B.legR.scale.z = 1; // the character itself never resets these two
    for (const [m, w] of this.weights) {
      if (w <= 0) continue; const k = ease(w), g = this.goal; g.reset(); MOODS[m](g, this.motion.t, low); if (m === "cuffed") cuffs = k; if (m === "call") phone = k;
      const A = g.add, turn = (b: THREE.Bone, x: number, y: number, z: number) => { if (x || y || z) b.quaternion.multiply(b1.setFromEuler(eu.set(x * k, y * k, z * k, "YXZ"))); };
      turn(B.spine, A[0]!, A[1]!, A[2]!); turn(B.chest, A[3]!, A[4]!, A[5]!); turn(B.neck, A[6]! * 0.45, A[7]! * 0.45, A[8]! * 0.45); turn(B.head, A[6]! * 0.55, A[7]! * 0.55, A[8]! * 0.55);
      for (let i = 0; i < 2; i++) if (g.hand[i]!.on) this.reach(i, g.hand[i]!, k);
      if (g.short) for (const s of ["L", "R"] as const) { const q = 1 - 0.2 * k; B[`shin${s}`].position.y *= q; B[`foot${s}`].position.y *= q; B[`foot${s}`].quaternion.slerp(b1.setFromAxisAngle(X, 0.08), k); B[`leg${s}`].scale.z = 1 - 0.5 * k; } if (g.short) { B.hipsD.scale.z *= 1 - 0.4 * k; B.spineD.scale.z *= 1 - 0.16 * k; }
      if (g.legs) for (const s of ["L", "R"] as const) { const o = s === "L" ? 1 : -1; B[`leg${s}`].quaternion.slerp(b1.setFromEuler(eu.set(-0.39, o * 0.1, o * 0.05, "YXZ")), k); B[`shin${s}`].quaternion.slerp(b1.setFromAxisAngle(X, 0.07), k); B[`foot${s}`].quaternion.slerp(b1.setFromAxisAngle(X, 0.12), k); }
    }
    const c = this.bit("cuffs", cuffs > 0.55, () => this.makeCuffs(), B.chest); if (c) c.scale.setScalar(max(0.01, min(1, (cuffs - 0.55) * 4)));
    const h = this.bit("handset", phone > 0.02, handset, B.head); if (h) { h.position.set(-0.213, -0.036, 0.034); h.rotation.set(-0.42, 0.12, 0.1); h.scale.setScalar(max(0.01, phone)); }
  }
  /** turns shoulder, elbow and wrist so that the hand gets to its goal, mixed in by k */
  private reach(i: number, h: HandGoal, k: number) {
    const s = i ? "R" : "L", sd = i ? -1 : 1, B = this.motion.rig.bones, d = this.motion.rig.dims, arm = B[`arm${s}`], fore = B[`fore${s}`], hand = B[`hand${s}`];
    const W = a2.set(sd * h.p[0], h.p[1], h.p[2]), f = a3.set(sd * h.f[0], h.f[1], h.f[2]), n = a4.set(sd * h.n[0], h.n[1], h.n[2]);
    if (h.space) { b1.copy(B.neck.quaternion).multiply(B.head.quaternion); W.applyQuaternion(b1); a1.copy(B.head.position).applyQuaternion(B.neck.quaternion).add(B.neck.position); W.add(a1); f.applyQuaternion(b1); n.applyQuaternion(b1); }
    // how the hand is turned: fingers along f, palm towards n
    a5.copy(f).normalize().multiplyScalar(-1); a6.copy(n).multiplyScalar(-sd); a6.addScaledVector(a5, -a6.dot(a5)).normalize(); a1.crossVectors(a6, a5); b2.setFromRotationMatrix(m1.makeBasis(a6, a5, a1));
    const S = a1.copy(arm.position); S.y = d.shoulderY - d.chest; const dir = a3.subVectors(W, S); let D = dir.length() || 1e-6; dir.multiplyScalar(1 / D);
    const st = max(1, min(1.06, D / ((d.upper + d.fore) * 0.985))), l1 = d.upper * st, l2 = d.fore * st; D = max(abs(l1 - l2) + 0.05, min((l1 + l2) * 0.9995, D));
    const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), r = sqrt(max(0, l1 * l1 - a * a)), p = a4.set(sd * h.e[0], h.e[1], h.e[2]); p.addScaledVector(dir, -p.dot(dir)).normalize();
    const u = a5.copy(dir).multiplyScalar(a).addScaledVector(p, r).normalize(), z = a6.copy(p).multiplyScalar(-1); z.addScaledVector(u, -z.dot(u)).normalize(); u.multiplyScalar(-1); a1.crossVectors(u, z); b3.setFromRotationMatrix(m1.makeBasis(a1, u, z));
    const bend = PI - acos(max(-1, min(1, (l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2)))); b4.setFromAxisAngle(X, -bend); // forearm in the arm's space
    b5.copy(b3).multiply(b4).invert().multiply(b2); if (b5.w < 0) b5.set(-b5.x, -b5.y, -b5.z, -b5.w); const tw = atan2(b5.y, b5.w) * 2 * 0.55; b1.setFromAxisAngle(Y, tw); // the forearm takes over half of the twist
    arm.quaternion.slerp(b3, k); fore.quaternion.slerp(b4.multiply(b1), k); hand.quaternion.slerp(b1.invert().multiply(b5), k); fore.position.y += (-l1 - fore.position.y) * k; hand.position.y += (-l2 - hand.position.y) * k;
    const f1 = B[`fing1${s}`].rotation, f2 = B[`fing2${s}`].rotation, th = B[`thumb${s}`].rotation, m = (x: number, y: number) => x + (y - x) * k; f1.z = m(f1.z, -sd * h.curl); f2.z = m(f2.z, -sd * h.curl * 1.15); th.x = m(th.x, h.thumb * 0.55); th.z = m(th.z, -sd * h.thumb * 1.1);
  }
  /** two steel cuffs around the wrists behind the back and the chain between them, in the space of the chest */
  private makeCuffs(): THREE.Mesh {
    const B = this.motion.rig.bones, G = new Goal(), parts: Part[] = [], skin: Skin = () => [[0, 1]], at: THREE.Vector3[] = []; MOODS.cuffed(G, 0, false);
    for (const i of [0, 1]) {
      const s = i ? "R" : "L", all = [B[`arm${s}`], B[`fore${s}`], B[`hand${s}`]], was = all.map((b) => [b.position.clone(), b.quaternion.clone()] as const); this.reach(i, G.hand[i]!, 1); all.forEach((b) => b.updateMatrix());
      const M = all[0]!.matrix.clone().multiply(all[1]!.matrix).multiply(all[2]!.matrix), p = new THREE.Vector3(0, -0.001, 0).applyMatrix4(M), ax = new THREE.Vector3(0, 1, 0).transformDirection(M); all.forEach((b, j) => { b.position.copy(was[j]![0]); b.quaternion.copy(was[j]![1]); });
      parts.push(tie([p.x, p.y, p.z], [ax.x, ax.y, ax.z], 0.034, 0.0105, "#ffffff", skin, 9)); at.push(p.add(new THREE.Vector3(0, -0.004, -0.036)));
    }
    const [l, r] = at as [THREE.Vector3, THREE.Vector3]; for (const i of [0, 1]) { const q = l.clone().lerp(r, 0.29 + 0.42 * i); parts.push(tie([q.x, q.y - 0.008, q.z], i ? [0, 1, 0.4] : [0, 0.4, 1], 0.0215, 0.0048, "#ffffff", skin, 5, 3)); }
    const g = join(parts, false); g.deleteAttribute("color"); const m = new THREE.Mesh(g, mat("steel", "metal")); m.name = "handcuffs"; m.castShadow = true; return m;
  }
  dispose() { for (const b of this.extra.values()) { b.geometry.dispose(); b.removeFromParent(); } this.extra.clear(); this.expr.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); super.dispose(); }
}
export function buildClinicPerson(role: ClinicRole): ClinicPerson { return new ClinicPerson(role); }
/** the same in turns of 20 to 30 ms */
export function* personSteps(role: ClinicRole): Generator<void, ClinicPerson, void> {
  yield* inTurns(() => headOf(role)); yield; const clothes = yield* inTurns(() => clothesOf(role)); yield; ready.set(role, clothes); const p = new ClinicPerson(role); ready.delete(role); return p;
}
const ready = new Map<ClinicRole, Part[]>();
