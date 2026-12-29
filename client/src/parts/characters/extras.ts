/* Background people for the outing places and the park, on the same skeleton, poses and actions as 小團 and 小鼠.
   buildExtra("doctor", { seed: 3 }) always gives the same doctor; seeds next to each other never look alike. */
import * as THREE from "three";
import { bellyGeometry, handParts } from "./body";
import { headSdf, onFace, skull, type Face } from "./head";
import { cuffs, shoeSkin, armSkin, bare, band, calfSkin, collar, cord, ctx, drape, front, lift, neckRing, onTop, reach, sewn, shirt, tone, trousers, twin, type Ctx, type Dressed, type Top, type Wear } from "./outfits";
import { buildPerson, type Person } from "./people";
import { ball, blend, both, cut, egg, grow, half, inTurns, limb, mesh, mirror, move, ramp, ring, slim, strand, type Part, type Sdf, type Skin,
  type V3 } from "./sdf";
import { rigid } from "./skeleton";
import type { PersonCharacter, PoseOptions, PersonPose, WorldAnchor } from "./types";

export const EXTRA_KINDS = ["officeColleague", "receptionist", "doctor", "nurse", "patient", "policeOfficer", "paramedic", "cashier", "shopper", "lifeguard", "swimmer", "yogaTeacher", "gymMember", "beachVisitor", "child"] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];
export interface ExtraOptions { /** same seed, same person */ seed?: number; /** tuan = broader, shu = slimmer */ build?: "tuan" | "shu"; skin?: string; hair?: string; phase?: number; /** a pregnant mother: the bump is part of her silhouette, in her top's colour */ pregnant?: boolean }

/* any wording the places may use */
const ALIAS: [RegExp, ExtraKind][] = [
  [/swim(mer|ming)?$|swimmer|泳客|游泳/, "swimmer"], [/lifeguard|guard$|救生/, "lifeguard"], [/yoga|瑜伽|teacher|instructor|coach|trainer|教練|教练/, "yogaTeacher"], [/child|kid|boy|girl|toddler|小孩|孩子|儿童/, "child"],
  [/paramedic|ambulance|rescue|medic$|急救/, "paramedic"], [/police|cop$|security|officer|警察|保安/, "policeOfficer"], [/nurse|护士|護士/, "nurse"], [/doctor|physician|dentist|医生|醫生/, "doctor"], [/patient|病人|患者/, "patient"],
  [/recept|frontdesk|concierge|前台/, "receptionist"], [/cashier|clerk|baker|vendor|barista|stall|seller|staff|server|waiter|店员|收银|收銀/, "cashier"], [/gym|runner|athlete|fitness|jogger|cyclist|lifter|健身/, "gymMember"],
  [/beach|sunbath|surfer|tourist|holiday|沙滩|游客/, "beachVisitor"], [/colleague|cowork|office|worker|developer|engineer|manager|boss|同事/, "officeColleague"], [/shopper|customer|visitor|passer|walker|picnic|couple|parent|person|people|adult|顾客|路人/, "shopper"],
];
export function extraKind(name: string): ExtraKind {
  if ((EXTRA_KINDS as readonly string[]).includes(name)) return name as ExtraKind;
  const s = name.toLowerCase().replace(/[\s_\-.]+/g, ""); for (const [r, k] of ALIAS) if (r.test(s)) return k; return "shopper";
}

/* ---- people differ in skin, hair, build ---- */
const SKINS = ["#ffd9b8", "#e9b48b", "#f7c9a4", "#b57d56", "#8a5a3e"], HAIRS = ["#2b2320", "#6b4630", "#3d2a20", "#a8713f", "#1f1d24", "#8c4a2e"], GREY = "#a9a6a4";
const pick = <A,>(a: readonly A[], i: number): A => a[((i % a.length) + a.length) % a.length]!;
export type Style = "crop" | "part" | "bob" | "tail" | "bun" | "curly" | "long" | "beard" | "wave";
export interface Look { seed: number; c: Ctx; skin: string; hair: string; style: Style; glasses: boolean; beard: boolean; v: number }

const headSkin: Skin = rigid("head");
/** repaints skin parts made for the main characters */
export function retone(p: Part, hex: string, from = "#ffd9b8"): Part {
  const a = new THREE.Color(from), b = new THREE.Color(hex), col = p.col.slice(); for (let i = 0; i < col.length; i += 3) { col[i]! *= b.r / a.r; col[i + 1]! *= b.g / a.g; col[i + 2]! *= b.b / a.b; } return { ...p, col };
}

/** the shared skull with a blush that suits every skin tone */
function ownHead(tone0: string, occ: Sdf): Part {
  const c = new THREE.Color(tone0), l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1, b = c.clone().lerp(new THREE.Color(l > 0.55 ? "#f59c93" : l > 0.3 ? "#e07a62" : "#a8452f"), l > 0.55 ? 0.5 : l > 0.3 ? 0.36 : 0.3), o = new THREE.Color();
  return slim(mesh({ sdf: headSdf, from: [-0.25, -0.24, -0.23], to: [0.25, 0.23, 0.23], cell: 0.031, skin: headSkin, occluder: occ, shade: 0.4, paint: (x, y, z) => { const d = Math.hypot((Math.abs(x) - 0.118) / 0.05, (y + 0.072) / 0.034), k = z > 0 ? 1 - ramp(0.35, 1.2, d) : 0, e = Math.abs(x) > 0.2 ? 0.25 : 0; return o.copy(c).lerp(b, Math.max(k * 0.85, e)); } }), 0.38);
}

/* ---- hair, eight and a bit styles on the bare skull ---- */
const FACE: Sdf = egg([0, -0.055, 0.2], [0.166, 0.158, 0.17]);
const shell = (g: number, y = -0.05, tilt = 0.62): Sdf => cut(0.02, both(0.02, grow(skull, g), half([0, y, -0.02], [0, -0.8, tilt])), FACE);
const burns = mirror(strand([[0.17, 0.08, 0.045], [0.198, 0.01, 0.05], [0.197, -0.05, 0.045]], [0.028, 0.022, 0.007], 5));
const tight = shell(0.021, -0.08, 0.5);
/** point over the skull: th = angle from the face (+ to the left), ph = height angle, h = distance from the skin */
const over = (th: number, ph: number, h: number): V3 => { const v: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)], R = reach(skull, [0, 0.01, -0.01], v) + h; return [v[0] * R, 0.01 + v[1] * R, -0.01 + v[2] * R]; };
/** lock lying on the head through (th, ph) pairs, r thick in the middle and pointed at the end */
const lock = (pts: [number, number, number?][], r: number, tip = 0.25, n = 7): Sdf => strand(pts.map(([t, p, h]) => over(t, p, (h ?? 0.012))), pts.map((_, i) => (i === pts.length - 1 ? r * tip : i === 0 ? r * 0.75 : r)), n);
/** combed grooves on the back of the head */
const combed = (s: Sdf, n = 13, amp = 0.0045): Sdf => (x, y, z) => { const d = s(x, y, z); if (d > 0.05 || d < -0.05) return d; return d + amp * Math.cos(n * Math.atan2(x, -z - 0.01)) * ramp(0.16, 0.08, y) * ramp(0.07, 0.0, z); };
export const HAIR: Record<Style, () => Sdf> = {
  crop: () => blend(0.014, combed(shell(0.02)), burns, ...[-0.62, -0.32, -0.03, 0.26, 0.56].map((t, i) => lock([[t * 0.4 - 0.1, 1.35], [t * 0.8, 0.98, 0.016], [t + 0.08, 0.68, 0.014], [t + 0.24, 0.47 + (i % 2) * 0.05, 0.004]], 0.032)), lock([[-1.0, 1.1], [-0.95, 0.75], [-0.88, 0.42, 0.004]], 0.03), lock([[1.0, 1.1], [1.0, 0.75], [1.1, 0.4, 0.004]], 0.03)),
  part: () => blend(0.014, combed(shell(0.024)), burns, lock([[-0.55, 1.15, 0.02], [-0.2, 0.92, 0.026], [0.25, 0.68, 0.02], [0.66, 0.42, 0.012], [0.95, 0.2, 0.004]], 0.043, 0.25, 9), lock([[-0.75, 1.2, 0.02], [0.05, 1.12, 0.03], [0.7, 0.78, 0.022], [1.15, 0.36, 0.006]], 0.042), lock([[-0.62, 1.1, 0.014], [-0.82, 0.8, 0.018], [-0.96, 0.4, 0.006]], 0.034)),
  bob: () => {
    const mass = both(0.03, blend(0.06, grow(egg([0, -0.004, -0.018], [0.2, 0.2, 0.196]), 0.02), egg([0, -0.085, -0.03], [0.226, 0.15, 0.196])), half([0, -0.165, 0], [0, -1, 0.25]));
    return blend(0.014, combed(cut(0.022, mass, blend(0.03, egg([0, -0.075, 0.215], [0.15, 0.17, 0.2]), limb([0, -0.26, 0.2], [0, -0.26, 0.0], 0.13, 0.115))), 11, 0.006),
      strand([over(0.2, 1.3, 0.014), over(-0.3, 0.9, 0.02), over(-0.78, 0.5, 0.016), [-0.176, -0.0, 0.112], [-0.182, -0.1, 0.1]], [0.03, 0.04, 0.036, 0.026, 0.012], 9), strand([over(0.2, 1.3, 0.014), over(0.55, 0.9, 0.018), over(0.95, 0.45, 0.014), [0.19, -0.02, 0.09], [0.186, -0.11, 0.092]], [0.03, 0.036, 0.034, 0.024, 0.012], 9));
  },
  tail: () => blend(0.014, combed(tight, 15, 0.004), burns, lock([[0.15, 1.25], [-0.4, 0.85, 0.014], [-0.95, 0.42, 0.01], [-1.3, 0.12, 0.002]], 0.034), lock([[0.15, 1.25], [0.62, 0.85, 0.012], [1.05, 0.42, 0.008], [1.35, 0.12, 0.002]], 0.032),
    strand([[0, 0.09, -0.175], [0, 0.12, -0.255], [0, 0.05, -0.33], [0.0, -0.08, -0.315], [0.0, -0.17, -0.265]], [0.034, 0.05, 0.062, 0.048, 0.01],
      9)), // tied below the crown, not to be seen over the forehead
  bun: () => blend(0.012, combed(tight, 15, 0.004), lock([[0, 1.3], [-0.55, 0.85, 0.012], [-1.05, 0.4, 0.008], [-1.35, 0.12, 0.002]], 0.03), lock([[0, 1.3], [0.55, 0.85, 0.012], [1.05, 0.4, 0.008], [1.35, 0.12, 0.002]], 0.03), lock([[-0.1, 1.35], [-0.05, 0.95, 0.01], [0.3, 0.62, 0.006]], 0.026),
    cut(0.012, egg([0, -0.07, -0.212], [0.08, 0.07, 0.058]), ring([0, -0.07, -0.212], 0.088, 0.066, 0.01, [0.2, 0, 0.45])),
      // low at the nape: the knot on top is 小團's
    mirror(strand([[0.183, 0.04, 0.08], [0.197, -0.04, 0.085], [0.186, -0.12, 0.09]], [0.014, 0.013, 0.004], 5))),
  curly: () => { const b = blend(0.03, cut(0.03, both(0.03, grow(egg([0, 0.025, -0.02], [0.2, 0.2, 0.195]), 0.05), half([0, -0.09, -0.02], [0, -0.8, 0.5])), egg([0, -0.07, 0.23], [0.17, 0.175, 0.19])));
    return (x, y, z) => b(x, y, z) - 0.015 * Math.sin(x * 44 + 1) * Math.sin(y * 44) * Math.sin(z * 44 + 0.6) - 0.004; },
  long: () => {
    const back = both(0.03, blend(0.05, grow(egg([0, 0.0, -0.018], [0.2, 0.2, 0.196]), 0.018), limb([0, -0.05, -0.1], [0, -0.22, -0.115], 0.15, 0.125)), half([0, -0.27, 0], [0, -1, 0]), half([0, 0, 0.13], [0, 0, 1]));
    const side = (s: number, t: number) => strand([over(0.1, 1.35, 0.012), over(0.1 + s * 0.45, 0.95, 0.016), over(s * t, 0.45, 0.014), [s * 0.19, -0.02, 0.085], [s * 0.172, -0.14, 0.062], [s * 0.15, -0.235, 0.045]], [0.028, 0.036, 0.034, 0.03, 0.03, 0.013], 10);
    return blend(0.016, combed(cut(0.022, back, blend(0.03, egg([0, -0.075, 0.22], [0.155, 0.18, 0.21]), limb([0, -0.28, 0.2], [0, -0.28, 0.0], 0.15, 0.115))), 11, 0.007), side(1, 0.95), side(-1, 0.85));
  },
  beard: () => blend(0.02, both(0.015, grow(skull, 0.013), half([0, 0.075, 0], [0, 1, 0.1]), half([0, -0.06, -0.02], [0, -0.8, 0.62]), (x, y, z) => -FACE(x, y, z) + 0.004), burns),
  wave: () => blend(0.014, combed(shell(0.026)), burns, lock([[-0.45, 1.2, 0.02], [-0.2, 0.95, 0.045], [0.2, 0.8, 0.045], [0.5, 0.6, 0.02]], 0.046), lock([[0.1, 1.25, 0.02], [0.5, 0.95, 0.036], [0.85, 0.65, 0.02], [1.05, 0.34, 0.004]], 0.042), lock([[-0.5, 1.15, 0.016], [-0.75, 0.82, 0.024], [-0.92, 0.42, 0.006]], 0.038), lock([[-0.3, 1.0, 0.02], [-0.35, 0.75, 0.024], [-0.15, 0.55, 0.012]], 0.03)),
};
export const BEARD: Sdf = cut(0.012, both(0.012, grow(skull, 0.014), half([0, -0.072, 0], [0, 1, 0.32]), half([0, 0, 0.0], [0, 0, -1])), egg([0, -0.088, 0.21], [0.046, 0.021, 0.08]));
export const hairShade = (hex: string) => { const c = new THREE.Color(hex), hi = c.clone().lerp(new THREE.Color("#ffd2a0"), 0.035), lo = c.clone().multiplyScalar(0.8), o = new THREE.Color(); return (_x: number, y: number, z: number) => o.copy(lo).lerp(c, ramp(-0.22, 0.02, y)).lerp(hi, ramp(0.05, 0.2, y) * ramp(-0.12, 0.12, z)); };

export type Hat = "none" | "peaked" | "cap" | "straw" | "visor" | "nurse" | "swim" | "band" | "beanie" | "bucket";
export const CROWN: Sdf = egg([0, 0.045, -0.012], [0.232, 0.222, 0.24]);
const solid = (s: Sdf, from: V3, to: V3, cell: number, paint: string, skin: Skin, keep = 0.5, shade = 0.35, hide?: Sdf): Part => slim(mesh({ sdf: s, from, to, cell, paint, skin, shade, hide, hideDepth: 0.006 }), keep);
function hat(kind: Hat, a: string, b: string, hair: Sdf): { parts: Part[]; /** everything above this plane is flattened under the hat */ line: Sdf | null } {
  const K = headSkin, inside = egg([0, 0.02, -0.01], [0.2, 0.2, 0.2]);
  const brim = (s: Sdf, r: number, y: number, sag: number, n: number, color: string, open?: (a: number) => number): Part => {
    const rows: V3[][] = [[], [], [], []]; for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2, v: V3 = [Math.cos(q), 0, Math.sin(q)], R = reach(s, [0, y, -0.012], v) - 0.006, e = open ? open(q) : 1, w = Math.sin(q * 3 + 0.6) * 0.008;
      ([[0, 0.004], [e * r * 0.55, 0.006], [e * r, 0.001], [e * r * 0.98, -0.006]] as const).forEach(([d, h], j) => rows[j]!.push([v[0] * (R + d), y + h - sag * (d / r) ** 2 + w * (d / r), -0.012 + v[2] * (R + d)])); }
    return plate(rows, color, K, [0, 1, 0]);
  };
  switch (kind) {
    case "peaked": { // flat wide top over a dark band, short shiny peak
      const top = egg([0, 0.205, 0.0], [0.268, 0.058, 0.27], [0.12, 0, 0]);
      return { line: half([0, 0.1, 0], [0, -1, 0.12]), parts: [solid(blend(0.03, top, both(0.01, CROWN, half([0, 0.12, 0], [0, -1, 0.12]))), [-0.3, 0.06, -0.3], [0.3, 0.3, 0.3], 0.045, a, K, 0.5, 0.35, inside), band(CROWN, { c: [0, 0.092, 0], up: [0, 1, -0.12], h: 0.075, t: 0.006, n: 20, color: b, skin: K, inside: 0.02 }), visor(0.078, 0.098, 0.03, "#1c1c24"), badge([0, 0.137, reach(CROWN, [0, 0.137, 0], [0, 0, 1]) + 0.012], 0.026, "#f0c65a", K)] };
    }
    case "cap": return { line: half([0, 0.088, 0], [0, -1, 0.16]), parts: [solid(both(0.01, CROWN, half([0, 0.09, 0], [0, -1, 0.16])), [-0.27, 0.03, -0.29], [0.27, 0.3, 0.26], 0.043, a, K, 0.5, 0.3, inside), band(CROWN, { c: [0, 0.08, 0], up: [0, 1, -0.16], h: 0.028, t: 0.005, n: 18, color: b, skin: K, inside: 0.02 }), visor(0.105, 0.088, 0.018, b)] };
    case "visor": return { line: null, parts: [band(egg([0, 0.02, -0.004], [0.226, 0.214, 0.226]), { c: [0, 0.085, 0], up: [0, 1, -0.2], h: 0.055, t: 0.006, n: 20, color: a, skin: K, inside: 0.02 }), visor(0.1, 0.103, 0.018, b)] };
    case "straw": { const s = both(0.03, egg([0, 0.05, -0.012], [0.232, 0.215, 0.238]), half([0, 0.232, 0], [0, 1, 0])); return { line: half([0, 0.1, 0], [0, -1, 0.05]), parts: [solid(both(0.012, s, half([0, 0.1, 0], [0, -1, 0])), [-0.27, 0.06, -0.29], [0.27, 0.28, 0.26], 0.043, a, K, 0.5, 0.3, inside), brim(s, 0.128, 0.108, 0.022, 24, tone(a, -0.05)), band(s, { c: [0, 0.108, 0], up: [0, 1, 0], h: 0.045, t: 0.005, n: 20, color: b, skin: K, inside: 0.004 })] }; }
    case "bucket": { const s = both(0.03, egg([0, 0.05, -0.012], [0.228, 0.215, 0.234]), half([0, 0.225, 0], [0, 1, 0])); return { line: half([0, 0.09, 0], [0, -1, 0.05]), parts: [solid(both(0.012, s, half([0, 0.09, 0], [0, -1, 0])), [-0.27, 0.05, -0.29], [0.27, 0.28, 0.26], 0.043, a, K, 0.5, 0.3, inside), brim(s, 0.075, 0.095, 0.05, 20, b)] }; }
    case "beanie": return { line: half([0, 0.07, 0], [0, -1, 0.2]), parts: [solid(both(0.01, egg([0, 0.055, -0.012], [0.232, 0.232, 0.238]), half([0, 0.08, 0], [0, -1, 0.2])), [-0.27, 0.02, -0.29], [0.27, 0.32, 0.26], 0.043, a, K, 0.5, 0.3, inside), band(CROWN, { c: [0, 0.055, 0], up: [0, 1, -0.2], h: 0.06, t: 0.012, n: 22, ribs: true, color: b, skin: K, inside: 0.02 }), solid(ball([0, 0.31, -0.02], 0.045), [-0.07, 0.24, -0.09], [0.07, 0.37, 0.05], 0.03, b, K, 0.8)] };
    case "nurse": { const rows: V3[][] = [[], [], [], []]; for (let i = 0; i <= 8; i++) { const q = Math.PI / 2 + (i / 8 - 0.5) * 1.9, k = 1 - ((i / 8 - 0.5) * 2) ** 2, h = 0.035 + 0.05 * k; ([[0, 0.006], [h, 0.016], [h, 0.002], [0.004, -0.012]] as const).forEach(([y, t], j) => { const e = 0.62 + (y / 0.2), v: V3 = [Math.cos(q) * Math.cos(e), Math.sin(e), Math.sin(q) * Math.cos(e)], R = Math.max(reach(hair, [0, 0.01, 0], v), 0.236) + t + 0.004; rows[j]!.push([v[0] * R, 0.01 + v[1] * R, v[2] * R]); }); }
      const f = rows[1]![4]!, g = rows[0]![4]!, m: V3 = [0, (f[1] + g[1]) / 2, (f[2] + g[2]) / 2 + 0.006];
      return { line: null, parts: [plate(rows, a, K, [0, 0.6, 1], false), badge([0, m[1], m[2] + 0.004], 0.016, b, K, true)] }; }
    case "swim": return { line: half([0, 0, 0], [0, 1, 0]), parts: [solid(cut(0.012, both(0.012, grow(skull, 0.012), half([0, -0.03, -0.02], [0, -0.8, 0.5])), egg([0, -0.06, 0.2], [0.17, 0.165, 0.165])), [-0.25, -0.18, -0.25], [0.25, 0.25, 0.24], 0.036, a, K, 0.5, 0.25, grow(skull, -0.004)), goggles(b)] };
    case "band": return { line: null, parts: [band(blend(0.04, hair, egg([0, 0.02, 0.0], [0.204, 0.204, 0.206])), { c: [0, 0.055, 0], up: [0, 1, -0.42], h: 0.045, t: 0.014, n: 20, color: a, skin: K, inside: 0.02 })] };
    default: return { line: null, parts: [] };
  }
}
/** grid of points as a smooth plate, both sides visible where it is folded back */
function plate(rows: V3[][], color: string, skin: Skin, up: V3, loop = true, shades?: string[]): Part {
  const R = rows.length, C = rows[0]!.length, o: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
  const at = (r: number, k: number) => rows[Math.max(0, Math.min(R - 1, r))]![loop ? (k + C) % C : Math.max(0, Math.min(C - 1, k))]!;
  const n = (r: number, k: number) => { const u0 = at(r, k - 1), u1 = at(r, k + 1), v0 = at(r - 1, k), v1 = at(r + 1, k); a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); return a.cross(b).normalize(); };
  let vote = 0; for (let k = 0; k < C; k++) { const q = n(1, k); vote += q.x * up[0] + q.y * up[1] + q.z * up[2]; if (up[0] === 0 && up[1] === 0 && up[2] === 0) { const p = at(1, k); vote += q.x * p[0] + q.z * p[2]; } } const f = vote < 0 ? -1 : 1;
  for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) { const p = at(r, k), q = n(r, k).multiplyScalar(f); o.pos.push(...p); o.nor.push(q.x, q.y, q.z); c.set(shades?.[r] ?? color); o.col.push(c.r, c.g, c.b); const w = skin(...p).filter((e) => e[1] > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4), s = w.reduce((x, e) => x + e[1], 0) || 1; for (let i = 0; i < 4; i++) { o.si.push(w[i]?.[0] ?? 0); o.sw.push((w[i]?.[1] ?? 0) / s); }
    if (r < R - 1 && (loop || k < C - 1)) { const i = r * C + k, j = r * C + ((k + 1) % C), l = i + C, m = j + C; if (f < 0) o.idx.push(i, l, j, j, l, m); else o.idx.push(i, j, l, j, m, l); } }
  return o;
}
function visor(len: number, y: number, tilt: number, color: string): Part {
  const M = 10, rows: V3[][] = [[], [], [], [], []]; for (let i = 0; i <= M; i++) { const a = (i / M - 0.5) * 2.1, R = reach(CROWN, [0, y + 0.01, -0.012], [Math.sin(a), 0, Math.cos(a)]) - 0.008, e = 0.004 + len * Math.sqrt(Math.max(0, 1 - (a / 1.05) ** 2)); ([[0, 0.006], [0.5, 0.006], [1, 0.0], [0.97, -0.006], [0.2, -0.007]] as const).forEach(([u, t], j) => { const x = Math.sin(a) * (R + e * u * 0.3), z = Math.cos(a) * R - 0.012 + e * u; rows[j]!.push([x, y + 0.16 * (Math.cos(a) * R) * 0.6 - tilt * u * u - (x / 0.24) ** 2 * 0.02 * u + t, z]); }); }
  return plate(rows, color, headSkin, [0, 1, 0], false);
}
/** small raised emblem: a star or a plus, facing +Z */
function badge(at: V3, r: number, color: string, skin: Skin, plus = false): Part {
  const pts: [number, number][] = plus ? [[1, 0.36], [0.36, 0.36], [0.36, 1], [-0.36, 1], [-0.36, 0.36], [-1, 0.36], [-1, -0.36], [-0.36, -0.36], [-0.36, -1], [0.36, -1], [0.36, -0.36], [1, -0.36]] : Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 - (i / 10) * Math.PI * 2, q = i % 2 ? 0.55 : 1; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const o: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }, c = new THREE.Color(color), d = c.clone().multiplyScalar(0.75), w = skin(...at)[0]!, add = (x: number, y: number, z: number, n: V3, k: THREE.Color) => { o.pos.push(at[0] + x, at[1] + y, at[2] + z); o.nor.push(...n); o.col.push(k.r, k.g, k.b); o.si.push(w[0], 0, 0, 0); o.sw.push(1, 0, 0, 0); };
  add(0, 0, 0.005, [0, 0, 1], c); for (const [x, y] of pts) { add(x * r * 0.92, y * r * 0.92, 0.004, [x * 0.4, y * 0.4, 0.8], c); add(x * r, y * r, -0.006, [x * 0.9, y * 0.9, 0.2], d); }
  const n = pts.length; let ar = 0; for (let i = 0; i < n; i++) { const [a, b] = pts[i]!, [e, f] = pts[(i + 1) % n]!; ar += a * f - e * b; }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = 1 + i * 2, B = 1 + j * 2, t = ar > 0 ? [0, A, B, A, A + 1, B + 1, A, B + 1, B] : [0, B, A, A, B + 1, A + 1, A, B, B + 1]; o.idx.push(...t); }
  return o;
}
function goggles(color: string): Part { // pushed up on the forehead
  const lens = mirror(egg([0.058, 0.1, 0.168], [0.045, 0.03, 0.022], [-0.5, 0.35, 0]));
  return solid(blend(0.012, lens, both(0.004, grow(skull, 0.02), half([0, 0.112, 0], [0, 1, 0.1]), half([0, 0.092, 0], [0, -1, -0.1]))), [-0.23, 0.04, -0.23], [0.23, 0.16, 0.23], 0.026, color, headSkin, 0.4, 0.2, grow(skull, 0.012));
}
function glasses(color: string): Part[] {
  const out: Part[] = []; for (const s of [1, -1]) out.push(cord(Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 9) * Math.PI * 2, x = s * 0.075 + Math.cos(a) * 0.045, y = -0.014 + Math.sin(a) * 0.041, p = onFace(x, y, 0.012).p; return [p.x, p.y, Math.max(p.z, onFace(s * 0.075, -0.014, 0.012).p.z - 0.012)]; }), 0.0048, color, headSkin, { loop: true, n: 12, seg: 3 }));
  const z = onFace(0, -0.005, 0.016).p; out.push(cord([[-0.031, -0.006, z.z - 0.004], [0, 0.002, z.z + 0.002], [0.031, -0.006, z.z - 0.004]], 0.0045, color, headSkin, { n: 4, seg: 4 }));
  for (const s of [1, -1]) out.push(cord([[s * 0.119, -0.004, onFace(0.119, -0.004, 0.01).p.z], [s * 0.185, 0.0, 0.08], [s * 0.202, 0.0, 0.0]], 0.0045, color, headSkin, { n: 4, seg: 4 }));
  return out;
}

/* ---- face: three small meshes, still blinks, talks and looks ---- */
const faceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, name: "people-face" });
function lightFace(look: Look): Face {
  const g = new THREE.Group(); g.name = "face"; const brows = look.style === "beard" ? "#4a3a30" : look.hair, dark = look.skin === SKINS[4] ? "#1c1210" : "#33211a", lip = look.skin === SKINS[4] || look.skin === SKINS[3] ? "#7c342e" : "#b5574d", shu = look.c.k === "shu";
  const EX = 0.074, EY = -0.012, W = 0.0225 + (look.v % 3) * 0.001, H = shu ? 0.034 : 0.031;
  const dot = (cx: number, cy: number, rx: number, ry: number, z: number, color: string, seg = 12, out = 0): THREE.BufferGeometry => { // small dome laid on the face
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(color), rings = [[0, 1], [0.6, 0.8], [1, 0]] as const; const m = onFace(cx, cy, 0);
    for (const [q, h] of rings) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, x = cx + Math.cos(a) * rx * q, y = cy + Math.sin(a) * ry * q, p = onFace(x, y, 0).p; pos.push(p.x, p.y, p.z + z * h + out); nor.push(m.n.x + Math.cos(a) * q * 0.6, m.n.y + Math.sin(a) * q * 0.6, m.n.z); col.push(c.r, c.g, c.b); }
    for (let r = 0; r < 2; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, A = r * seg; idx.push(A + i, A + seg + i, A + seg + j, A + i, A + seg + j, A + j); }
    const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); b.setIndex(idx); return b;
  };
  const line = (pts: [number, number][], r: number, color: string, seg = 6): THREE.BufferGeometry => { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => onFace(x, y, 0.0012).p)), seg, r, 4), n = t.attributes.position!.count, c = new THREE.Color(color), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } t.setAttribute("color", new THREE.BufferAttribute(col, 3)); t.deleteAttribute("uv"); return t; };
  const eyes = new THREE.Mesh(merge([-1, 1].flatMap((s) => [dot(s * EX, EY, W, H, 0.006, dark), dot(s * EX + 0.007, EY + H * 0.4, W * 0.34, H * 0.27, 0.002, "#ffffff", 6, 0.0062)])), faceMat);
  const eyeBox = new THREE.Group(); eyeBox.position.y = EY; eyes.position.y = -EY; eyeBox.add(eyes);
  const arc = (k: number): [number, number][] => [-1, -0.5, 0, 0.5, 1].map((q) => [q * W * 1.05, k * (1 - q * q) * 0.011]);
  const shut = new THREE.Mesh(merge([-1, 1].map((s) => line(arc(-1).map(([x, y]) => [s * EX + x, EY + 0.004 + y]), 0.004, dark))), faceMat);
  const mouthY = -0.093, still = [-1, 1].map((s) => line([-1, 0, 1].map((q): [number, number] => [s * (0.077 + q * 0.024), 0.05 + (1 - q * q) * 0.006 - (q > 0 ? 0.004 : 0)]), look.beard ? 0.0062 : shu ? 0.0042 : 0.0052, brows, 5));
  const browM = new THREE.Mesh(merge(still), faceMat), smile = new THREE.Mesh(line([-1, -0.6, 0, 0.6, 1].map((q) => [q * 0.026, mouthY + (q * q - 0.55) * 0.012]), 0.0036, lip, 8), faceMat), open = new THREE.Mesh(dot(0, 0, 0.019, 0.017, 0.003, "#8c3a35", 10), faceMat);
  const mb = new THREE.Group(), mp = onFace(0, mouthY - 0.003, 0).p, m0 = onFace(0, 0, 0).p; mb.position.set(0, mp.y, mp.z); open.position.set(0, 0, -m0.z + 0.001); mb.add(open); mb.rotation.x = 0.35;
  g.add(eyeBox, shut, browM, smile, mb); g.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  const face: Face = { group: g, set(o, _s, mo, brow, lx, ly) { o = Math.max(0, Math.min(1.1, o)); eyeBox.visible = o > 0.14; eyeBox.scale.y = Math.max(0.12, o); eyeBox.position.x = lx * 0.004; eyeBox.position.y = EY + ly * 0.003; shut.visible = o <= 0.14; browM.position.y = brow * 0.01; mb.visible = mo > 0.06; mb.scale.set(0.6 + mo * 0.45, Math.max(0.15, mo), 1); smile.visible = mo <= 0.35; } };
  face.set(1, 1, 0, 0, 0, 0); return face;
}
function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  for (const g of gs) { const b = pos.length / 3; pos.push(...(g.attributes.position!.array as unknown as number[])); nor.push(...(g.attributes.normal!.array as unknown as number[])); col.push(...(g.attributes.color!.array as unknown as number[])); for (const i of g.index!.array as unknown as number[]) idx.push(i + b); }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); o.setIndex(idx); return o;
}

/* ---- lighter clothes from the same helpers ---- */
const pair2 = (f: (m: (p: [number, number][]) => [number, number][]) => Part): Part[] => [f((p) => p), f((p) => p.map(([x, y]): [number, number] => [-x, y]).reverse())];
const quad = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
interface PantsDef { hem?: number; loose?: [number, number, number]; cuff?: string; g?: number; waist?: number }
interface TopDef { color: string; g?: [number, number, number]; hem?: number; sleeve?: number; loose?: [number, number, number]; neck?: "round" | "collar" | "vee" | "none"; trim?: string; buttons?: string; carve?: Sdf[]; cuff?: string; hemColor?: string; r?: number; /** open front at the hem, radians; -1 = no hem band */ gap?: number }
function top(L: Look, d: TopDef): Top & { all: Part[] } {
  const c = L.c, end = c.d.upper + c.d.fore - 0.018, sl = d.sleeve ?? end, short = sl < 0.25, trim = d.trim ?? tone(d.color, -0.12), g = d.g ?? [0.012, 0.018, 0.018], r = d.r ?? (d.neck === "round" ? 0.086 : 0.079);
  const t = shirt(c, { g: drape(...g), hem: d.hem ?? 0.525, sleeve: sl, loose: d.loose ?? (short ? [0.01, 0.022, 0.022] : [0.009, 0.016, 0.019]), color: d.color, cell: 0.041, carve: d.carve, neck: d.carve ? 0.078 : undefined }), out: Part[] = [t.part];
  if (d.gap !== -1) out.push(band(t.raw, { c: [0, t.hem, 0], up: [0, 1, 0], h: 0.02, t: 0.0075, n: 20, color: d.hemColor ?? trim, skin: c.top, gap: d.gap })); out.push(...cuffs(c, t, 0.02, 0.0045, d.cuff ?? trim, { n: 8 }));
  if (short) out.push(retone(slim(armSkin(c, sl - 0.03), 0.6), L.skin));
  if (d.neck && d.neck !== "none") { out.push(retone(bare(t.raw, r, c.top), L.skin)); out.push(neckRing(t.raw, r, 0.0068, d.neck === "collar" ? tone(d.color, -0.06) : trim, c.top, 12)); if (d.neck === "collar") out.push(collar(t.raw, { r0: r - 0.014, w: 0.046, gap: 0.55, color: d.trim ?? tone(d.color, 0.18), skin: c.top, point: 0.012, n: 10 })); }
  if (d.buttons) { out.push(cord([0.885, 0.8, 0.7, 0.6, 0.545].map((y): V3 => lift(front(t.raw, 0.016, y), 0.0005)), 0.0035, tone(d.color, -0.1), c.top, { n: 5, seg: 3 })); for (const y of [0.84, 0.75, 0.66]) out.push(button(t.raw, 0, y, 0.0088, d.buttons, c.top)); }
  return { ...t, all: out };
}
function pants(L: Look, color: string, o: PantsDef = {}): Part[] {
  const t = trousers(L.c, { g: o.g ?? 0.012, hem: o.hem ?? 0.085, loose: o.loose ?? [0.008, 0.009, 0.014], color, cell: 0.044, waist: o.waist });
  const out = [t.part, ...t.ends(0.017, 0.0065, o.cuff ?? tone(color, -0.12), { n: 10 })]; return out;
}
const calves = (L: Look, from: number, to: number): Part => retone(slim(calfSkin(L.c, from, to, undefined, 0, 0.032), 0.5), L.skin);
const hands = (L: Look): Part[] => handParts(L.c.k, L.skin, 0.0165).map((p) => slim(p, 0.43));
/** shoe with a pale sole, or a sandal / clog when `open` */
function shoe(L: Look, color: string, sole = "#fbf7f0", o: { high?: number; sock?: string; lace?: string; slim?: number } = {}): Part[] {
  const c = L.c, sk = shoeSkin(c), X = c.d.hipX, h = o.high ?? 0.09, k = o.slim ?? 1, up = move(blend(0.028, limb([0, 0.046, -0.036], [0, 0.046, 0.0], 0.047 * k, 0.045 * k), limb([0, 0.045, 0], [0.002, 0.036, 0.085], 0.043 * k, 0.037 * k), egg([0.003, 0.034, 0.1], [0.045 * k, 0.032, 0.048]), limb([0, 0.05, -0.022], [0, h, -0.012], 0.047, 0.045)), [X, 0, 0]);
  const cell = 0.027, gx = cell * Math.ceil(0.15 / cell), out: Part[] = [slim(mesh({ sdf: mirror(both(0.008, up, half([0, h, 0], [0, 1, 0.25]), half([0, 0.012, 0], [0, -1, 0]))), from: [-gx, 0, -0.1], to: [gx + cell, h + 0.04, 0.17], cell, paint: color, skin: sk, shade: 0.4 }), 0.55)];
  const n = 12, rows: V3[][] = [[], [], []]; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)], r = reach(up, [X, 0.036, 0.03], v); ([[0, 0.003], [0.013, 0.009], [0.028, -0.006]] as const).forEach(([y, t], j) => rows[j]!.push([X + v[0] * (r + t), y, 0.03 + v[2] * (r + t)])); }
  const s = plate(rows, sole, sk, [0, 0, 0]); out.push(...twin(s, sk));
  if (o.lace) { const topAt = (z: number, x: number): V3 => { let y = 0.13; for (let i = 0; i < 24; i++) { const q = up(X + x, y, z); if (q < 0.0005) break; y -= q * 0.85; } return [X + x, y + 0.003, z]; }; for (const z of [0.045, 0.068]) out.push(...twin(cord([-0.02, 0, 0.02].map((x) => topAt(z, x)), 0.0042, o.lace, sk, { n: 2, seg: 3 }), sk)); }
  out.push(slim(mesh({ sdf: both(0.004, grow(c.L, o.sock ? 0.006 : 0.001), half([0, o.sock ? 0.155 : 0.135, 0], [0, 1, 0]), half([0, 0.07, 0], [0, -1, 0])), from: [-0.15, 0.05, -0.07], to: [0.15, 0.175, 0.06], cell: 0.03, paint: o.sock ?? "#ece4d6", skin: (x, y, z) => c.leg(x, y - ramp(0, 0.045, z) * 0.05 * (1 - ramp(0.09, 0.125, y)), z), shade: 0.3 }), 0.6));
  return out;
}
/** cloth that hangs over both thighs: aprons, coat tails */
const overLegs = (c: Ctx, y0: number): Skin => (x, y, z) => { const w = c.top(x, y, z); if (y > c.d.hip - 0.005) return w; const k = 0.85 * (1 - ramp(y0, c.d.hip, y)) + 0.1, l = ramp(-0.1, 0.1, x); return [[c.top(0, c.d.hip, 0)[3]![0], 1 - k], [c.leg(0.1, 0.45, 0)[2]![0], k * l], [c.leg(-0.1, 0.45, 0)[6]![0], k * (1 - l)]]; };
/** wide cropped legs: hang like a skirt, stay decent in every pose */
const culottes = (L: Look, color: string, hemAt = 0.23, edge?: string): Part[] => pants(L, color, { hem: hemAt, g: 0.014, loose: [0.018, 0.038, 0.05], cuff: edge ?? tone(color, -0.1), waist: 0.66 });
/** the open lower half of a long coat, with its lining */
function tails(L: Look, y1: number, y0: number, color: string, gap: number, r0: number, r1: number): Part {
  const c = L.c, N = 24, vol = blend(0.05, c.T, egg([0, c.d.hip, 0], [0.15, 0.12, 0.11])), ys: [number, number][] = [[y1, r0], [(y1 + y0) / 2 + 0.03, (r0 + r1) / 2], [y0 + 0.05, r1], [y0 + 0.004, r1 + 0.002], [y0, r1 - 0.004], [y0 + 0.004, r1 - 0.011], [y1 - 0.02, r0 - 0.011]];
  const rows = ys.map(([y, r], j) => Array.from({ length: N + 1 }, (_, i): V3 => { const g = gap / 2 + ramp(y1, y0, y) * 0.07, a = Math.PI / 2 + g + (i / N) * (Math.PI * 2 - g * 2), v: V3 = [Math.cos(a), 0, Math.sin(a)], R = reach(vol, [0, Math.max(y, c.d.hip + 0.01), 0], v) + r - (j < 4 && (i === 0 || i === N) ? 0.004 : 0); return [v[0] * R, y, v[2] * R]; }));
  return plate(rows, color, overLegs(c, y0), [0, 0, 0], false, ys.map((_, i) => (i > 4 ? tone(color, -0.16) : color)));
}
/** front panel: apron, bib */
function panel(L: Look, on: Sdf, w: (y: number) => number, ys: number[], color: string, h = 0.008, edge?: string): Part {
  const c = L.c, y0 = ys[ys.length - 1]!, sk = overLegs(c, y0), n = 7, rows = ys.map((y) => Array.from({ length: n + 2 }, (_, i): V3 => { const u = Math.max(-1, Math.min(1, ((i - 1) / (n - 1)) * 2 - 1)), end = i === 0 || i === n + 1, p = lift(front(on, u * w(y), y), end ? -0.004 : h); return p; }));
  return plate([rows[0]!.map((p): V3 => [p[0], p[1] + 0.001, p[2] - 0.01]), ...rows, rows[rows.length - 1]!.map((p): V3 => [p[0], p[1] + 0.001, p[2] - 0.012])], color, sk, [0, 0, 1], false, edge ? [edge, edge, ...rows.slice(2).map(() => color), edge, edge] : undefined);
}
const lanyard = (L: Look, on: Sdf, color: string): Part[] => { const c = L.c, y = 0.735, p = (x: number, yy: number) => lift(front(on, x, yy), 0.004); const card = sewn(grow(on, 0.004), quad(-0.022, y - 0.052, 0.022, y), 0.006, "#fdfcfa", c.top, { inset: 0.004 }); return [...twin(cord([p(0.062, 0.885), p(0.045, 0.835), p(0.018, 0.765), p(0.003, 0.738)], 0.0055, color, c.top, { n: 5, seg: 4 }), c.top), card, sewn(grow(on, 0.0095), quad(-0.013, y - 0.028, 0.013, y - 0.012), 0.002, color, c.top, { inset: 0.002 })]; };
const nameTag = (L: Look, on: Sdf, color: string, x = 0.066, y = 0.8): Part => sewn(on, quad(x - 0.022, y - 0.01, x + 0.022, y + 0.012), 0.006, color, L.c.top, { inset: 0.003 });
/** open jacket or coat: what the shirt under it shows */
function under(L: Look, color: string, y0: number, hide: Sdf): Part[] { const c = L.c, tee = grow(c.T, 0.009); return [slim(mesh({ sdf: both(0.005, tee, half([0, 0.955, 0], [0, 1, 0.2]), half([0, y0, 0], [0, -1, 0])), from: [-0.114, y0 - 0.02, 0], to: [0.114, 0.98, 0.19], cell: 0.038, paint: color, skin: c.top, hide, hideDepth: 0.01, shade: 0.35 }), 0.7), collar(tee, { r0: 0.06, w: 0.029, gap: 0.5, color, skin: c.top, point: 0.013, n: 10 })]; }
const V = (y0: number, k: number, b = 0): Sdf => (x, y, z) => (z < 0 ? 0.2 : Math.max(Math.abs(x) - b - Math.max(0, y - y0) * k, b ? -1 : y0 - y));
/** rolled edge along an open front, from the hem up to the neck */
const facing = (L: Look, on: Sdf, xs: (y: number) => number, y0: number, color: string, r = 0.0075): Part[] => twin(cord([0, 0.18, 0.36, 0.54, 0.72, 0.88, 1].map((q): V3 => { const y = y0 + (0.905 - y0) * q; return lift(front(on, xs(y), y), 0.002); }), r, color, L.c.top, { n: 6, seg: 4 }), L.c.top);
const lapels = (L: Look, on: Sdf, color: string): Part[] => { const e = (y: number) => (y - 0.745) * 0.36 - 0.008; return pair2((f) => sewn(on, f([[0.0, 0.732], [0.03, 0.768], [0.058, 0.81], [0.084, 0.85], [0.06, 0.86], [0.075, 0.885], [0.078, 0.915], [e(0.915), 0.915], [e(0.87), 0.87], [e(0.82), 0.82], [e(0.775), 0.775]]), 0.0085, color, L.c.top, { inset: 0.0045 })); };
/** round band over the cloth, reflective strips and belts */
const around = (L: Look, on: Sdf, y: number, h: number, color: string, t = 0.004, n = 14): Part => band(on, { c: [0, y, 0], up: [0, 1, 0], h, t, n, color, skin: L.c.top, inside: 0.004 });
const armBand = (L: Look, on: Sdf, at: number, h: number, color: string): Part[] => { const d = L.c.d, s = Math.sin(0.66), q = Math.cos(0.66); return twin(band(on, { c: [d.shoulderX + at * s, d.shoulderY - at * q, 0], up: [-s, q, 0], h, t: 0.0085, n: 9, color, skin: L.c.top, inside: 0.004 }), L.c.top); };

interface Dress { parts: Part[]; hat?: [Hat, string, string]; /** only these hair styles go under the hat */ hair?: Style[]; bare?: boolean }
const JEANS = ["#4f6c93", "#3a4a6b", "#6f8aa8"], CHINO = ["#4a4a58", "#8b7355", "#3a4a6b"];
const WARDROBE: Record<ExtraKind, (L: Look) => Dress> = {
  officeColleague(L) {
    const v = L.v % 4, col = pick(["#a9cbd9", "#fdf3ea", "#eab6b4", "#9db59a"], v), lan = pick(["#d27f86", "#5f83a6", "#5f8a78", "#eda36c"], v);
    if (v === 1) { const t = top(L, { color: "#5f8a78", neck: "round", trim: "#4c7365", g: [0.014, 0.022, 0.018] }); return { parts: [...t.all, collar(t.raw, { r0: 0.068, w: 0.034, gap: 0.6, color: "#fdf3ea", skin: L.c.top, point: 0.01, n: 10 }), ...lanyard(L, t.raw, lan), ...pants(L, pick(CHINO, v)), ...shoe(L, "#8a5a3c", "#3a2a22", { slim: 0.95 })] }; }
    if (v === 3) { const t = top(L, { color: "#c9b0d6", neck: "round", trim: "#b399c4", g: [0.016, 0.025, 0.022] }); return { parts: [...t.all, hoodie(L, t, "#c9b0d6"), ...lanyard(L, t.raw, lan), ...pants(L, "#3a4a6b"), ...shoe(L, "#fbf3e6", "#fbf7f0", { lace: "#c9b0d6" })] }; }
    const t = top(L, { color: col, neck: "collar", buttons: "#fdfcfa" }); return { parts: [...t.all, ...lanyard(L, t.raw, lan), ...pants(L, pick(CHINO, v)), ...shoe(L, "#4a4650", "#2e2c34", { slim: 0.95 })] };
  },
  receptionist(L) {
    const main = pick(["#3f7f86", "#4b5f8f", "#a8566a"], L.v), t = top(L, { color: main, carve: [V(0.745, 0.36)], g: [0.015, 0.018, 0.022], hem: 0.505, hemColor: tone(main, -0.1), cuff: tone(main, 0.2) });
    return { parts: [...t.all, ...under(L, "#fdfaf4", 0.71, t.sdf), collar(t.raw, { r0: 0.077, w: 0.036, gap: 1.5, color: tone(main, 0.15), skin: L.c.top, n: 10, point: 0 }), ...lapels(L, t.raw, tone(main, 0.15)), neckRing(t.raw, 0.08, 0.009, tone(main, 0.15), L.c.top, 12), button(t.raw, 0, 0.7, 0.012, "#f3d48a", L.c.top), button(t.raw, 0, 0.64, 0.012, "#f3d48a", L.c.top), scarf(L, pick(["#f3d48a", "#eab6b4", "#f3d48a"], L.v)), nameTag(L, t.raw, "#fdfcfa", 0.082, 0.79), ...pants(L, "#3b3a46"), ...shoe(L, "#2e2c34", "#1c1c22", { slim: 0.92 })], hair: ["bun", "bob", "part", "tail"] };
  },
  doctor(L) {
    const t = top(L, { color: "#fdfcfa", carve: [V(0.74, 0.3, 0.021)], gap: -1, hem: 0.535, g: [0.018, 0.024, 0.026], trim: "#eeece8" }), sh = pick(["#a9cbd9", "#9db59a", "#f3cfc4"], L.v);
    const S = grow(t.raw, 0.002), st: V3[] = [[0.052, 0.72, 1], [0.076, 0.8, 1], [0.075, 0.87, 1]].map(([x, y]) => lift(front(S, x!, y!), 0.007)); const nk = [0.3, 0.9, 1.5].map((a): V3 => lift(onTop(S, Math.cos(-a) * 0.096, Math.sin(-a) * 0.096), 0.014));
    const loop = [...st, ...nk, ...[...nk].reverse().slice(1).map((p): V3 => [-p[0], p[1], p[2]]), ...[...st].reverse().map((p): V3 => [-p[0], p[1], p[2]])];
    return { parts: [...t.all, ...under(L, sh, 0.52, t.sdf), tails(L, 0.56, 0.405, "#fdfcfa", 0.3, 0.021, 0.026), ...facing(L, t.raw, (y) => 0.021 + Math.max(0, y - 0.74) * 0.3, 0.54, "#f4f2ee", 0.008), collar(t.raw, { r0: 0.077, w: 0.04, gap: 1.1, color: "#fdfcfa", skin: L.c.top, n: 10, point: 0.01 }), cord(loop, 0.0072, "#3b4a63", L.c.top, { n: 15, seg: 4 }), button(grow(S, 0.004), -0.052, 0.705, 0.02, "#c3c9ce", L.c.top), button(grow(S, 0.004), 0.052, 0.71, 0.011, "#c3c9ce", L.c.top), ...pair2((f) => sewn(t.raw, f(quad(0.062, 0.585, 0.125, 0.64)), 0.006, "#ebe8e3", L.c.top)), nameTag(L, t.raw, "#5f83a6", 0.09, 0.775), ...pants(L, "#4a5670"), ...shoe(L, "#5b4636", "#33261d", { slim: 0.95 })] };
  },
  nurse(L) {
    const main = pick(["#7fbfb4", "#8fb7dc", "#e9a3ae"], L.v), t = top(L, { color: main, neck: "vee", sleeve: 0.115, trim: "#fdfcfa", hem: 0.49, g: [0.013, 0.02, 0.022], r: 0.088 });
    return { parts: [...t.all, ...vneck(L, t, "#fdfcfa"), sewn(t.raw, quad(0.045, 0.755, 0.1, 0.815), 0.006, tone(main, 0.12), L.c.top), badge(lift(front(t.raw, -0.07, 0.79), 0.007), 0.017, "#fdfcfa", L.c.top, true), ...pair2((f) => sewn(t.raw, f(quad(0.045, 0.52, 0.11, 0.585)), 0.006, tone(main, -0.08), L.c.top)), ...pants(L, main, { loose: [0.01, 0.014, 0.022] }), ...shoe(L, "#fdfcfa", "#fdfcfa")], hat: ["nurse", "#fdfcfa", main], hair: ["bun", "crop", "tail", "bob"] };
  },
  patient(L) {
    const main = pick(["#b9d3e4", "#c5dcc6", "#d9cbe6"], L.v), t = top(L, { color: main, neck: "vee", sleeve: 0.2, trim: tone(main, 0.45), hem: 0.475, g: [0.017, 0.026, 0.036], r: 0.084 });
    return { parts: [...t.all, ...vneck(L, t, tone(main, 0.45)), sewn(t.raw, quad(0.045, 0.72, 0.1, 0.78), 0.005, tone(main, 0.3), L.c.top), ...pants(L, tone(main, 0.25), { loose: [0.01, 0.014, 0.022] }), ...shoe(L, "#d9cfc0", "#fbf7f0", { high: 0.075 })], hair: ["wave", "crop", "long", "beard", "curly"] };
  },
  policeOfficer(L) {
    const main = "#6f93bd", t = top(L, { color: main, neck: "collar", trim: "#5f83ad", g: [0.013, 0.018, 0.013], hem: 0.6 }), navy = "#2c3550", y = 0.8;
    return { parts: [...t.all, sewn(t.raw, [[-0.016, 0.88], [-0.013, 0.86], [-0.021, 0.7], [0, 0.675], [0.021, 0.7], [0.013, 0.86], [0.016, 0.88]], 0.009, navy, L.c.top, { inset: 0.003 }), badge(lift(front(t.raw, 0.074, y), 0.007), 0.025, "#f0c65a", L.c.top), ...pair2((f) => sewn(t.raw, f(quad(0.045, 0.715, 0.1, 0.77)), 0.006, tone(main, -0.08), L.c.top)), ...epaulettes(L, t, navy), belt(L, "#22222b", "#d9c07a"), ...pants(L, navy), ...shoe(L, "#1f1f27", "#121216", { slim: 0.97 })], hat: ["peaked", navy, "#1d2337"], hair: ["crop", "bun", "beard", "bob"] };
  },
  paramedic(L) {
    const main = "#e9e34a", t = top(L, { color: main, neck: "collar", trim: "#2f6b57", g: [0.018, 0.026, 0.024], hem: 0.515, loose: [0.013, 0.021, 0.026], hemColor: "#2f6b57", cuff: "#2f6b57" }), S = t.raw, sil = "#e3e6e8";
    return { parts: [...t.all, around(L, S, 0.6, 0.034, sil, 0.007), around(L, S, 0.7, 0.03, sil, 0.007), ...armBand(L, S, 0.24, 0.03, sil), cord([0.89, 0.8, 0.7, 0.6, 0.54].map((y): V3 => lift(front(S, 0, y), 0.004)), 0.0065, "#2f6b57", L.c.top, { n: 6, seg: 4 }), badge(lift(front(S, 0.072, 0.795), 0.008), 0.024, "#2f6b57", L.c.top, true), nameTag(L, S, "#2f6b57", -0.072, 0.795), ...pants(L, "#2f5a4c", { loose: [0.01, 0.013, 0.018] }), ...shoe(L, "#2b2b33", "#17171c", { high: 0.115, lace: "#5b5b66" })], hair: ["crop", "tail", "part", "beard"] };
  },
  cashier(L) {
    const ap = pick(["#5f8a78", "#c8694a", "#4f6c93"], L.v), sh = pick(["#fbf3e6", "#fbf3e6", "#f3d48a"], L.v), t = top(L, { color: sh, neck: "collar", trim: tone(sh, 0.3), cuff: ap, sleeve: 0.13, g: [0.012, 0.018, 0.016] }), on = blend(0.05, t.raw, grow(L.c.L, 0.02), grow(L.c.T, 0.03));
    return { parts: [...t.all, panel(L, on, (y) => (y > 0.68 ? 0.072 + (0.8 - y) * 0.12 : 0.135), [0.805, 0.79, 0.74, 0.69, 0.66, 0.6, 0.53, 0.46, 0.415, 0.4], ap, 0.009, tone(ap, 0.35)), ...twin(cord([lift(front(t.raw, 0.064, 0.795), 0.008), lift(front(t.raw, 0.072, 0.86), 0.006), lift(onTop(t.raw, 0.082, 0.01), 0.008)], 0.0085, ap, L.c.top, { n: 4, seg: 4 }), L.c.top), around(L, t.raw, 0.655, 0.018, ap, 0.006), sewn(grow(on, 0.008), quad(-0.06, 0.5, 0.06, 0.585), 0.007, tone(ap, 0.16), overLegs(L.c, 0.4)), nameTag(L, grow(t.raw, 0.008), "#fdfcfa", 0.03, 0.765), ...pants(L, "#4a4a58"), ...shoe(L, "#fbf3e6", "#fbf7f0", { lace: ap })], hat: L.v % 2 ? undefined : ["visor", ap, tone(ap, -0.15)], hair: ["tail", "bob", "crop", "bun", "wave"] };
  },
  shopper(L) {
    const v = L.v % 5;
    if (v === 0) { const t = top(L, { color: "#e0a458", neck: "round", trim: "#c98c40", g: [0.016, 0.026, 0.022] }); return { parts: [...t.all, hoodie(L, t, "#e0a458"), sewn(t.raw, [[-0.07, 0.56], [0.07, 0.56], [0.085, 0.6], [0.055, 0.655], [-0.055, 0.655], [-0.085, 0.6]], 0.007, "#d0944a", L.c.top), ...pants(L, JEANS[0]!), ...shoe(L, "#fbf3e6", "#fbf7f0", { lace: "#5f83a6" })] }; }
    if (v === 1) { const t = top(L, { color: "#5f8a78", neck: "round", trim: "#fbf3e6", hem: 0.55, sleeve: 0.16, g: [0.012, 0.015, 0.024] }); return { parts: [...t.all, around(L, t.raw, 0.645, 0.02, "#8a5a3c", 0.006), ...culottes(L, "#e8d5b5", 0.22), calves(L, 0.27, 0.12), ...shoe(L, "#8a5a3c", "#5b3a28", { slim: 0.95, sock: "#fbf3e6" })], hair: ["long", "bob", "bun", "tail"] }; }
    if (v === 2) { const t = top(L, { color: "#f4efe6", carve: undefined, neck: "round", trim: "#5f83a6" }); return { parts: [...t.all, ...[0.79, 0.735, 0.68, 0.625].map((y) => around(L, t.raw, y, 0.021, "#5f83a6", 0.0055, 16)), ...pants(L, "#8b7355"), ...shoe(L, "#d27f86", "#fbf7f0", { lace: "#fbf7f0" })] }; }
    if (v === 3) { const main = "#8f6fa8", t = top(L, { color: main, carve: [V(0.7, 0.2, 0.028)], gap: 0.42, hem: 0.5, g: [0.018, 0.026, 0.026], trim: tone(main, 0.15) }); return { parts: [...t.all, ...under(L, "#fbf3e6", 0.52, t.sdf), ...facing(L, t.raw, (y) => 0.028 + Math.max(0, y - 0.7) * 0.2, 0.505, tone(main, 0.15)), scarf(L, "#f3d48a", 1.25), ...pants(L, JEANS[1]!), ...shoe(L, "#8a5a3c", "#4a3224", { high: 0.115 })] }; }
    const t = top(L, { color: "#c8694a", neck: "collar", buttons: "#fbf3e6", g: [0.014, 0.021, 0.02] }); return { parts: [...t.all, ...pair2((f) => sewn(t.raw, f(quad(0.045, 0.745, 0.105, 0.81)), 0.006, "#b85c3f", L.c.top)), ...pants(L, JEANS[2]!), ...shoe(L, "#4a4650", "#fbf7f0", { lace: "#fbf7f0" })] };
  },
  lifeguard(L) {
    const t = top(L, { color: "#f6cf3f", neck: "round", trim: "#d8432f", sleeve: 0.11, g: [0.012, 0.018, 0.016], hem: 0.535 }), S = t.raw, wh = lift(front(S, 0.0, 0.735), 0.012);
    return { parts: [...t.all, badge(lift(front(S, 0.07, 0.8), 0.007), 0.021, "#d8432f", L.c.top, true), ...twin(cord([lift(front(S, 0.06, 0.885), 0.004), lift(front(S, 0.035, 0.81), 0.004), [0.002, wh[1] + 0.016, wh[2]]], 0.0042, "#d8432f", L.c.top, { n: 5, seg: 4 }), L.c.top), solid(blend(0.006, ball(wh, 0.015), limb([wh[0], wh[1] + 0.008, wh[2]], [wh[0] + 0.02, wh[1] + 0.008, wh[2]], 0.008)), [wh[0] - 0.03, wh[1] - 0.03, wh[2] - 0.03], [wh[0] + 0.045, wh[1] + 0.03, wh[2] + 0.03], 0.012, "#c3c9ce", L.c.top, 0.6), ...pants(L, "#d8432f", { hem: 0.37, loose: [0.014, 0.027, 0.03], cuff: "#f6cf3f", g: 0.013 }), calves(L, 0.41, -0.02)], hat: ["cap", "#d8432f", "#f6cf3f"], hair: ["crop", "tail", "bob", "wave"], bare: true };
  },
  swimmer(L) {
    const v = L.v % 3, a = pick(["#3f7fb0", "#d27f86", "#5f8a78"], v), b = pick(["#f3d48a", "#fbf3e6", "#eda36c"], v), H: [Hat, string, string] = ["swim", a, "#2e3444"];
    return { parts: swimwear(L, a, b), hat: v === 1 ? undefined : H, hair: v === 1 ? ["crop", "bun", "curly"] : ["crop"], bare: true };
  },
  yogaTeacher(L) {
    const a = pick(["#b9a8d0", "#e9a48f", "#8fb8a8"], L.v), t = top(L, { color: a, neck: "round", trim: tone(a, 0.4), sleeve: 0.075, g: [0.007, 0.009, 0.008], hem: 0.56, r: 0.094, loose: [0.004, 0.006, 0.006] });
    return { parts: [...t.all, around(L, t.raw, 0.6, 0.02, tone(a, 0.4), 0.003), ...pants(L, pick(["#5b4b7a", "#4a5670", "#6b4a5c"], L.v), { hem: 0.155, loose: [0.004, 0.004, 0.006], g: 0.008, cuff: a }), calves(L, 0.19, -0.02)], hair: ["bun", "tail", "bob"], bare: true };
  },
  gymMember(L) {
    const v = L.v % 4, a = pick(["#d0655a", "#4a4a58", "#5fa0a8", "#e3a13c"], v), t = top(L, { color: a, neck: "round", trim: "#fbf7f0", sleeve: v % 2 ? 0.08 : 0.12, g: [0.01, 0.016, 0.015] }), low = v % 2 === 0;
    return { parts: [...t.all, sewn(t.raw, v < 2 ? [[-0.012, 0.75], [0.03, 0.8], [0.006, 0.8], [0.014, 0.84], [-0.028, 0.785], [-0.004, 0.785]] : quad(-0.045, 0.78, 0.045, 0.798), 0.004, "#fbf7f0", L.c.top, { inset: 0.003 }), ...(low ? [...pants(L, "#2e2e36", { hem: 0.36, loose: [0.013, 0.026, 0.03], cuff: a }), calves(L, 0.4, 0.13)] : [...pants(L, "#3a3a48", { hem: 0.17, loose: [0.004, 0.005, 0.007], g: 0.008, cuff: a }), calves(L, 0.2, 0.13)]), ...shoe(L, "#fbf7f0", a, { sock: "#fbf7f0", lace: a })], hat: v === 0 || v === 3 ? ["band", a, a] : undefined, hair: ["crop", "tail", "bun", "curly"] };
  },
  beachVisitor(L) {
    const v = L.v % 4;
    if (v % 2) { const a = v === 1 ? "#f0a58a" : "#7fbcc4", t = top(L, { color: a, neck: "round", trim: "#fbf3e6", sleeve: 0.08, hem: 0.62, hemColor: a, g: [0.01, 0.013, 0.012], r: 0.09 }); return { parts: [...t.all, ...culottes(L, a, 0.25, "#fbf3e6"), ...flowers(L, t.raw, "#fbf3e6"), around(L, blend(0.03, t.raw, grow(L.c.T, 0.016)), 0.632, 0.022, "#fbf3e6", 0.007), calves(L, 0.3, -0.02)], hat: ["straw", "#ecd3a0", v === 1 ? "#d0655a" : "#fbf3e6"], hair: ["long", "bob", "tail"], bare: true }; }
    const a = v ? "#e9785f" : "#4f9aa8", t = top(L, { color: a, neck: "collar", trim: tone(a, 0.2), sleeve: 0.125, g: [0.016, 0.026, 0.028], hem: 0.505, loose: [0.014, 0.032, 0.034], buttons: "#fbf3e6" });
    return { parts: [...t.all, ...flowers(L, t.raw, v ? "#f9dfa0" : "#fbf3e6"), ...pants(L, v ? "#f4e6cc" : "#e9d2a4", { hem: 0.37, loose: [0.014, 0.025, 0.028], g: 0.012 }), calves(L, 0.41, -0.02)], hat: v ? undefined : ["straw", "#ecd3a0", "#3f7f86"], hair: ["crop", "beard", "wave", "curly"], bare: true };
  },
  child(L) {
    const v = L.v % 4, bib = pick(["#4f7fae", "#d27f86", "#5f8a78", "#c8694a"], v), str = pick(["#f3d48a", "#fbf3e6", "#eda36c", "#a9cbd9"], v), shoes = shoe(L, pick(["#d0655a", "#f3d48a", "#fbf3e6", "#5f83a6"], v), "#fbf7f0", { lace: "#fbf7f0" });
    if (v === 3) { const t = top(L, { color: str, neck: "round", trim: "#fbf3e6", g: [0.015, 0.024, 0.02] }); return { parts: [...t.all, hoodie(L, t, str), sewn(t.raw, Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, q = i % 2 ? 0.022 : 0.042; return [Math.cos(a) * q, 0.775 + Math.sin(a) * q]; }), 0.005, "#f3d48a", L.c.top, { inset: 0.004 }), ...pants(L, "#8b7355"), ...shoes], hair: ["wave", "tail", "curly"] }; }
    const t = top(L, { color: str, neck: "round", trim: tone(bib, 0.3), sleeve: v === 1 ? 0.12 : undefined, g: [0.012, 0.015, 0.01], hem: 0.655 }), on = blend(0.05, t.raw, grow(L.c.T, 0.024));
    return { parts: [...t.all, panel(L, on, (y) => 0.07 + Math.max(0, 0.7 - y) * 0.45, [0.8, 0.76, 0.72, 0.69], bib, 0.011), ...twin(cord([lift(front(t.raw, 0.06, 0.795), 0.009), lift(front(t.raw, 0.07, 0.86), 0.006), lift(onTop(t.raw, 0.08, -0.01), 0.008), lift(front(t.raw, 0.06, 0.8, -1), 0.006), lift(front(t.raw, 0.03, 0.68, -1), 0.006)], 0.0115, bib, L.c.top, { n: 8, seg: 4 }), L.c.top), ...[1, -1].map((q) => button(grow(t.raw, 0.012), q * 0.056, 0.783, 0.014, "#f3d48a", L.c.top)), sewn(grow(on, 0.01), quad(-0.036, 0.715, 0.036, 0.762), 0.006, tone(bib, 0.14), L.c.top),
      around(L, grow(L.c.T, 0.03), 0.684, 0.02, tone(bib, 0.14), 0.005), ...pants(L, bib, { hem: 0.095, loose: [0.014, 0.017, 0.022], cuff: tone(bib, 0.3), g: 0.03, waist: 0.7 }), ...shoes], hat: v === 0 ? ["bucket", str, tone(str, -0.1)] : v === 2 ? ["beanie", "#d0655a", "#fbf3e6"] : undefined, hair: v === 1 ? ["tail", "bob", "bun"] : ["crop", "bob"] };
  },
};
/* small shared pieces */
/** domed stud: buttons, dots, flower hearts */
function button(s: Sdf, x: number, y: number, r: number, color: string, skin: Skin): Part {
  const f = front(s, x, y), n = new THREE.Vector3(...f.n), a = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new THREE.Vector3().crossVectors(n, a), rows: V3[][] = [];
  for (const [q, h] of [[1.0, -0.004], [0.86, Math.min(0.005, r * 0.55)], [0, Math.min(0.006, r * 0.7)]] as const) rows.push(Array.from({ length: 7 }, (_, i): V3 => { const t = (i / 7) * Math.PI * 2, p = new THREE.Vector3(...f.p).addScaledVector(n, h).addScaledVector(a, Math.cos(t) * r * q).addScaledVector(b, Math.sin(t) * r * q); return [p.x, p.y, p.z]; }));
  const o = plate(rows, color, skin, f.n); for (let i = 14; i < 21; i++) { o.nor[i * 3] = f.n[0]; o.nor[i * 3 + 1] = f.n[1]; o.nor[i * 3 + 2] = f.n[2]; } return o;
}
function hoodie(L: Look, t: Top, color: string): Part { const c = L.c; return slim(mesh({ sdf: cut(0.02, blend(0.03, egg([0, 0.875, -0.122], [0.106, 0.076, 0.044], [0.12, 0, 0]), ring([0, 0.93, -0.01], 0.092, 0.09, 0.02, [0.28, 0, 0])), egg([0, 0.965, -0.126], [0.068, 0.05, 0.03]), limb([0, 0.9, 0.0], [0, 1.1, 0.02], 0.07, 0.085)), from: [-0.15, 0.77, -0.2], to: [0.15, 1.0, 0.14], cell: 0.034, paint: tone(color, -0.05), skin: c.top, hide: t.raw, hideDepth: 0.004, shade: 0.5 }), 0.6); }
function scarf(L: Look, color: string, k = 1): Part { const c = L.c, s = blend(0.02, ring([0, 0.93, 0.002], 0.079 * (0.9 + k * 0.1), 0.078 * (0.9 + k * 0.1), 0.0165 * k, [0.16, 0, 0]), strand([[0.012, 0.918, 0.09], [0.026, 0.875, 0.118], [0.03, 0.83 - (k - 1) * 0.3, 0.128]], [0.016 * k, 0.018 * k, 0.012 * k], 5)); return solid(s, [-0.13, 0.7, -0.13], [0.13, 1.0, 0.17], 0.028, color, c.top, 0.6, 0.45, c.T); }
function vneck(L: Look, t: Top, color: string): Part[] { const S = t.raw, V0 = 0.79, L2 = (u: number, k: number): V3 => { const A = front(S, 0, V0).p, B = onTop(S, Math.cos(Math.PI / 2 - 0.62) * 0.088, Math.sin(Math.PI / 2 - 0.62) * 0.088).p, q: V3 = [A[0] + (B[0] - A[0]) * u * k, A[1] + (B[1] - A[1]) * u, 0]; return lift(front(S, q[0], Math.min(q[1], 0.895)), 0.003); };
  const us = [0.03, 0.3, 0.6, 0.85, 1], rows = [-1, -0.5, 0, 0.5, 1].map((k) => us.map((u) => L2(u, k))); return [plate(rows, tone(L.skin, -0.04), L.c.top, [0, 0, 1], false), ...twin(cord(us.map((u) => L2(u, 1)), 0.0062, color, L.c.top, { n: 5, seg: 4 }), L.c.top)]; }
function flowers(L: Look, s: Sdf, color: string): Part[] { return [[-0.078, 0.8], [0.08, 0.765], [-0.062, 0.68], [0.085, 0.65]].flatMap(([x, y]) => [button(grow(s, -0.0045), x!, y!, 0.018, color, L.c.top), button(grow(s, 0.0025), x!, y!, 0.0075, "#e3a13c", L.c.top)]); }
function epaulettes(L: Look, t: Top, color: string): Part[] { const d = L.c.d, pts = [0.1, 0.125, 0.15].map((x): V3 => lift(onTop(t.raw, Math.min(x, d.shoulderX), 0), 0.004)); return twin(cord(pts, [0.014, 0.018, 0.013], color, L.c.top, { n: 4, seg: 5 }), L.c.top); }
function belt(L: Look, color: string, buckle: string): Part { const c = L.c, s = grow(blend(0.05, c.T, egg([0, c.d.hip, 0], [0.14, 0.11, 0.11])), 0.02), b = around(L, s, 0.592, 0.03, color, 0.006), q = sewn(grow(s, 0.005), quad(-0.017, 0.594, 0.017, 0.62), 0.006, buckle, c.top, { inset: 0.003 }); return joinParts([b, q]); }
function joinParts(ps: Part[]): Part { const o: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }; for (const p of ps) { const b = o.pos.length / 3; o.pos.push(...p.pos); o.nor.push(...p.nor); o.col.push(...p.col); o.si.push(...p.si); o.sw.push(...p.sw); for (const i of p.idx) o.idx.push(i + b); } return o; }
/** swim shorts with a rash top, or a one-piece with shorts */
function swimwear(L: Look, a: string, b: string): Part[] {
  const c = L.c, t = top(L, { color: c.k === "tuan" ? b : a, neck: "round", trim: c.k === "tuan" ? a : b, sleeve: 0.075, g: [0.006, 0.008, 0.016], hem: 0.555, r: 0.088, loose: [0.003, 0.004, 0.004] });
  return [...t.all, ...pants(L, a, { hem: c.k === "tuan" ? 0.4 : 0.44, loose: [0.012, 0.022, 0.024], g: 0.01, cuff: b }), calves(L, 0.47, -0.02)];
}

/* ---- putting one person together ---- */
/** which of the two builds a seed gets when none is asked for */
export const buildOf = (kind: ExtraKind, s: number, o: ExtraOptions): "tuan" | "shu" => o.build ?? ((s + EXTRA_KINDS.indexOf(kind)) % 2 ? "shu" : "tuan");
export function lookOf(kind: ExtraKind, s: number, build: "tuan" | "shu", o: ExtraOptions): Look {
  const n = EXTRA_KINDS.indexOf(kind); return { seed: s, c: ctx(build), v: s, skin: o.skin ?? pick(SKINS, s * 2 + n), hair: o.hair ?? pick(HAIRS, s + n * 2 + (s >> 2)), style: "crop", glasses: false, beard: false };
}
/** hair, beard and glasses, from the styles that go with the clothes */
export function styleOf(look: Look, kind: ExtraKind, build: "tuan" | "shu", styles: Style[] | undefined, o: ExtraOptions): void {
  const n = EXTRA_KINDS.indexOf(kind), s = look.seed, all: Style[] = ["crop", "bob", "part", "long", "curly", "tail", "beard", "bun", "wave"], list = (styles ?? all).filter((q) => q !== "beard" || build === "tuan");
  look.style = pick(list, s); if (!o.hair && kind !== "child" && (s + n) % 7 === 5) look.hair = GREY;
  if (look.style === "bob" && !o.hair && look.hair !== GREY) look.hair = HAIRS[4]!; // the brown bob is 小鼠's
  look.beard = look.style === "beard" || (build === "tuan" && kind !== "child" && (s * 5 + n) % 6 === 1);
  look.glasses = kind !== "swimmer" && kind !== "child" && (s * 3 + n) % 4 === 1;
}
export const sizeOf = (kind: ExtraKind, seed: number) => (kind === "child" ? 0.7 + (seed % 3) * 0.03 : [1, 0.965, 1.03, 0.985, 1.015][seed % 5]!);
const store = new Map<string, { clothes: Part[]; head: Part[]; look: Look }>();
function person(kind: ExtraKind, seed: number, o: ExtraOptions) {
  const s = Math.abs(Math.round(seed)), build = buildOf(kind, s, o), key = [kind, s, build, o.skin ?? "", o.hair ?? ""].join("|"); let e = store.get(key); if (e) return { key, ...e, build };
  const look = lookOf(kind, s, build, o), d = WARDROBE[kind](look); styleOf(look, kind, build, d.hair, o);
  let hs = HAIR[look.style](); const H = d.hat ? hat(...d.hat, hs) : null; if (d.hat?.[0] === "swim") hs = grow(skull, -0.02); else if (H?.line) { const l = H.line, h0 = hs, flat = grow(skull, 0.02); hs = (x, y, z) => Math.max(h0(x, y, z), Math.min(-l(x, y, z), flat(x, y, z))); }
  const K = headSkin, face = ownHead(look.skin, blend(0.001, skull, hs)), paint = hairShade(look.hair), head: Part[] = [face];
  if (d.hat?.[0] !== "swim") { const low = look.style === "long" ? -0.3 : -0.25, back = look.style === "tail" ? -0.42 : -0.29; head.push(slim(mesh({ sdf: hs, from: [-0.3, low, back], to: [0.3, 0.35, 0.27], cell: 0.03, skin: K, paint, hide: skull, hideDepth: 0.02, shade: 0.55 }), H?.line ? 0.3 : look.style === "curly" ? 0.34 : 0.33)); }
  if (look.beard) head.push(slim(mesh({ sdf: BEARD, from: [-0.22, -0.24, -0.03], to: [0.22, 0.02, 0.24], cell: 0.028, skin: K, paint: hairShade(look.style === "beard" ? look.hair : tone(look.hair, 0.04)), hide: skull, hideDepth: -0.001, shade: 0.4 }), 0.6));
  if (look.style === "tail") head.push(ringTie(pick(["#d27f86", "#5f83a6", "#f3d48a"], s)));
  if (look.glasses) head.push(...glasses(pick(["#3a3036", "#8a4b3a", "#46618a"], s))); if (H) head.push(...H.parts);
  if (kind === "child") for (const p of head) for (let i = 0; i < p.pos.length; i++) p.pos[i] = p.pos[i]! * 1.12 + (i % 3 === 1 ? 0.018 : 0);
  if (kind === "patient" && s % 2 === 0) head.push(sewn(skull, [[-0.02, 0.055], [0.055, 0.075], [0.05, 0.1], [-0.025, 0.08]], 0.005, "#f3d9bd", K, { inset: 0.004 }));
  e = { clothes: [...d.parts, ...hands(look)], head, look }; store.set(key, e); return { key, ...e, build };
}
const ringTie = (c: string): Part => solid(ring([0, 0.106, -0.217], 0.037, 0.037, 0.015, [-1.2, 0, 0]), [-0.066, 0.03, -0.275], [0.066, 0.18, -0.155],
  0.022, c, headSkin, 0.8);
const copy = (p: Part): Part => ({ ...p, pos: p.pos.slice() });
let count = 0;

/** Sews the clothes of a background person in short steps; buildExtra() with the same numbers is quick afterwards. */
export function* sewExtra(name: ExtraKind | (string & {}), o: ExtraOptions & { seed: number }): Generator<void, void> {
  yield* inTurns(() => person(extraKind(name), o.seed, o)); }
/** A background person. Unknown kinds dress like a shopper. Add `.root` to the scene, then setPose / setAction / update as for 小團. */
export function buildExtra(name: ExtraKind | (string & {}), o: ExtraOptions = {}): PersonCharacter {
  const kind = extraKind(name), seed = o.seed ?? count++, p = person(kind, seed, o), face = lightFace(p.look); if (kind === "child") { face.group.scale.setScalar(1.12); face.group.position.y = 0.018; }
  const who = buildPerson(p.build, { clothes: (_w: Wear): Dressed => ({ parts: p.clothes, hat: false }), head: () => p.head.map(copy), face, noTag: true, pick: `extra:${kind}`, phase: o.phase ?? ((seed * 0.77) % 5) + 0.4, weight: p.build === "tuan" ? 70 - ((seed * 3) % 7) : 54 - ((seed * 3) % 6) });
  if (o.pregnant) {
    /* The bump is not a ball held in front: a tall ellipsoid whose centre
       sits inside the torso, so only its front cap shows and the waist,
       back and chest lines run into it without a seam. Its colour is the
       mother's own top (the patient palette, picked by the same seed),
       so the cloth reads as stretched over the belly. She is seated
       (waiting room / classroom), hips on the seat, waist above it. */
    const belly = new THREE.Mesh(
      bellyGeometry(),
      new THREE.MeshStandardMaterial({ color: pick(["#b9d3e4", "#c5dcc6", "#d9cbe6"], seed), roughness: 0.9 }),
    );
    // centre in the lower abdomen, below the navel; the egg shape
    // tapers up into the chest with no seam (see bellyGeometry)
    // each mother is at her own stage: seed picks 16..38 weeks, so
    // bumps differ clearly from woman to woman, late ones big and round
    const weeks = 16 + ((seed * 7) % 23);
    const k = weeks < 28 ? 0.18 + ((weeks - 12) / 16) * 0.47 : Math.min(1, 0.65 + ((weeks - 28) / 12) * 0.35);
    belly.scale.set(0.102 + k * 0.052, 0.108 + k * 0.06, 0.095 + k * 0.108);
    belly.position.set(0, 0.59 - k * 0.01, 0.014 + k * 0.028);
    belly.rotation.x = 0.05;
    who.root.add(belly);
  }
  // heights differ a little; children are clearly smaller. Everything given in world units is converted here.
  const size = sizeOf(kind, seed); who.root.scale.setScalar(size); if (size !== 1) scaled(who, size);
  return who;
}
export function scaled(p: Person, k: number) {
  const up = p.update.bind(p), enter = p.enter.bind(p), pose = p.setPose.bind(p), small = k < 0.85, hips = p.motion.rig.bones.hips; let goal = 0, on = 0, first = true;
  const SEAT = 0.34, seated = (q: PersonPose) => q === "sit" || q === "lounge";
  /** short legs: a high seat lifts the whole child and lets the feet dangle in front of it */
  const own = (q: PersonPose, h: number) => { h /= k; goal = small && seated(q) && h > SEAT ? h - SEAT : 0; return h - goal; };
  p.update = (dt, speed, heading) => {
    up(dt, speed / k, heading); if (!small) return;
    const want = goal > 0 && seated(p.pose) && !(p.busy && p.motion.hipsPos.y > 0.56) ? 1 : 0; on = first && !p.busy ? want : on + (want - on) * Math.min(1, dt * 7); first = false;
    if (on > 0.001) { hips.position.y += goal * on; hips.position.z += on * ((0.27 * (1 - k)) / k + 0.03); }
  };
  p.enter = (a: WorldAnchor, b?: number) => { const at = a.at.clone(); at.y = p.root.position.y + own(a.pose, at.y - p.root.position.y); enter({ ...a, at }, b); };
  p.setPose = (q: PersonPose, o: PoseOptions = {}) => { const h = o.surface ?? (q === "sit" || q === "lounge" || q === "tuck" ? 0.4 : q === "sleep" || q === "side" || q === "prone" ? 0.42 : q === "spa" ? 0.12 : 0); first = o.blend === 0; pose(q, { ...o, surface: own(q, h) }); };
  p.headTop = (out) => { const h = p.motion.headPos; return out.set(h.x, h.y + 0.35 + goal * on, h.z).multiplyScalar(k).applyAxisAngle(UP, p.motion.yaw).add(p.root.position); };
}
const UP = new THREE.Vector3(0, 1, 0);
