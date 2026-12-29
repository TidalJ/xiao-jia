/* Light background people: about 1,500 triangles and one draw call each, for guests far from the camera.
   buildLight("shopper", { seed: 4 }) is the same person as buildExtra("shopper", { seed: 4 }): same skin, hair, clothes, size and calls.
   Clothes are not cut from a volume but drawn as nets of rings on the same shapes the full people wear; a net gives every cell its own
   colour, so hems, stripes, coat fronts and aprons are crisp without extra geometry. */
import * as THREE from "three";
import { handMatrix, armPoint, armT, J, REST, rigid, skinHand } from "./skeleton";
import { BEARD, buildOf, CROWN, extraKind, HAIR, hairShade, lookOf, scaled, sizeOf, styleOf, type ExtraKind, type ExtraOptions, type Hat, type Look, type Style } from "./extras";
import { onFace, skull, type Face } from "./head";
import { drape, front, onTop, reach, shoeSkin, tone, type Ctx, type Dressed } from "./outfits";
import { buildPerson } from "./people";
import { ball, blend, egg, grow, half, limb, mesh, mirror, move, ramp, slim, triangles, type Part, type Sdf, type Skin, type V3 } from "./sdf";
import type { PersonCharacter } from "./types";

export interface LightOptions extends ExtraOptions {
  /** false: actions still move the hands, but nothing is held, so it always stays one draw call. Default true */ props?: boolean;
  /** false: throws no shadow, which saves the second drawing in the shadow pass. Default true */ shadow?: boolean;
}

/* ---- nets ---- */
const SHADOW = new THREE.Color("#8a4a3a"), col = new THREE.Color(), fresh = (): Part => ({ pos: [], nor: [], col: [], si: [], sw: [], idx: [] });
const grad = (s: Sdf, p: V3, e = 0.004): V3 => { const x = s(p[0] + e, p[1], p[2]) - s(p[0] - e, p[1], p[2]), y = s(p[0], p[1] + e, p[2]) - s(p[0], p[1] - e, p[2]), z = s(p[0], p[1], p[2] + e) - s(p[0], p[1], p[2] - e), l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
interface NetOpts {
  /** colour of the cell between rows r, r+1 and columns k, k+1; null leaves it out */ paint: string | ((r: number, k: number) => string | null);
  skin: Skin | ((r: number) => Skin); byRow?: boolean;
  /** shape whose slope gives the normals; without it they come from the net itself */ on?: Sdf;
  /** what shades the net */ occ?: Sdf; shade?: number; open?: boolean; tint?: (c: THREE.Color, p: V3) => void;
}
function net(rows: V3[][], o: NetOpts): Part {
  const out = fresh(), R = rows.length, C = rows[0]!.length, loop = !o.open, K = loop ? C : C - 1, seen = new Map<string, number>(), at = (r: number, k: number) => rows[r]![loop ? (k + C) % C : k]!;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), nor: V3[] = [], sum = new THREE.Vector3(), mid = new THREE.Vector3(); let turn = 0;
  for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) {
    if (o.on) { nor.push(grad(o.on, at(r, k))); continue; }
    const g = (q: number, i: number) => at(Math.max(0, Math.min(R - 1, q)), loop ? i : Math.max(0, Math.min(C - 1, i))), u0 = g(r, k - 1), u1 = g(r, k + 1), v0 = g(r - 1, k), v1 = g(r + 1, k);
    a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); a.cross(b);
    if (a.lengthSq() < 1e-14) { const c0 = rows[r ? 0 : R - 1]!; mid.set(0, 0, 0); for (const p of c0) mid.add(b.set(...p)); mid.multiplyScalar(1 / C); a.set(...at(r, k)).sub(mid); a.normalize(); nor.push([a.x, a.y, a.z]); continue; }
    a.normalize(); nor.push([a.x, a.y, a.z]);
  }
  if (!o.on) { // outward: away from the middle of the net
    mid.set(0, 0, 0); for (const row of rows) for (const p of row) mid.add(b.set(...p)); mid.multiplyScalar(1 / (R * C)); let v = 0; rows.forEach((row, r) => row.forEach((p, k) => { const n = nor[r * C + k]!; if (row[0] !== row[1]) v += (p[0] - mid.x) * n[0] + (p[1] - mid.y) * n[1] + (p[2] - mid.z) * n[2]; }));
    if (v < 0) nor.forEach((n, i) => { if (rows[Math.floor(i / C)]![0] !== rows[Math.floor(i / C)]![1]) { n[0] *= -1; n[1] *= -1; n[2] *= -1; } });
  }
  const quads: number[][] = [];
  const put = (r: number, k: number, hex: string): number => {
    k = loop ? k % C : k; const key = `${r}|${k}|${hex}`; let i = seen.get(key); if (i !== undefined) return i; i = out.pos.length / 3; seen.set(key, i);
    const p = at(r, k), n = nor[r * C + k]!; out.pos.push(...p); out.nor.push(...n); col.set(hex); o.tint?.(col, p);
    let ao = 0; if (o.occ) for (const [h, w] of [[0.02, 0.35], [0.055, 0.4], [0.1, 0.25]] as const) ao += w * Math.max(0, 1 - Math.max(0, o.occ(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) / h);
    const s = Math.min(0.85, ao * (o.shade ?? 0.45)); out.col.push(col.r * (1 - s + s * SHADOW.r), col.g * (1 - s + s * SHADOW.g), col.b * (1 - s + s * SHADOW.b));
    weigh(out, (o.byRow ? (o.skin as (r: number) => Skin)(r) : (o.skin as Skin))(...p)); return i;
  };
  for (let r = 0; r < R - 1; r++) for (let k = 0; k < K; k++) {
    const hex = typeof o.paint === "string" ? o.paint : o.paint(r, k); if (hex === null) continue;
    const q = [at(r, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k)], v = [put(r, k, hex), put(r, k + 1, hex), put(r + 1, k + 1, hex), put(r + 1, k, hex)];
    a.set(q[2]![0] - q[0]![0], q[2]![1] - q[0]![1], q[2]![2] - q[0]![2]); b.set(q[3]![0] - q[1]![0], q[3]![1] - q[1]![1], q[3]![2] - q[1]![2]); sum.crossVectors(a, b); for (const i of v) turn += sum.x * out.nor[i * 3]! + sum.y * out.nor[i * 3 + 1]! + sum.z * out.nor[i * 3 + 2]!;
    quads.push(a.lengthSq() <= b.lengthSq() ? [v[0]!, v[1]!, v[2]!, v[0]!, v[2]!, v[3]!] : [v[1]!, v[2]!, v[3]!, v[1]!, v[3]!, v[0]!]);
  }
  const P = out.pos, same = (i: number, j: number) => Math.abs(P[i * 3]! - P[j * 3]!) + Math.abs(P[i * 3 + 1]! - P[j * 3 + 1]!) + Math.abs(P[i * 3 + 2]! - P[j * 3 + 2]!) < 1e-6;
  for (const q of quads) for (let i = 0; i < 6; i += 3) { const [x, y, z] = [q[i]!, q[i + 1]!, q[i + 2]!]; if (same(x, y) || same(y, z) || same(z, x)) continue; if (turn < 0) out.idx.push(x, z, y); else out.idx.push(x, y, z); }
  return out;
}
function weigh(out: Part, q: [number, number][]) { const w = q.filter((e) => e[1] > 0.02).sort((x, y) => y[1] - x[1]).slice(0, 4), s = w.reduce((x, e) => x + e[1], 0) || 1; for (let i = 0; i < 4; i++) { out.si.push(w[i]?.[0] ?? 0); out.sw.push((w[i]?.[1] ?? 0) / s); } }
/** ring around c in the plane of u and v; r = how far each direction goes */
const round = (c: V3, u: V3, v: V3, n: number, r: (dir: V3, a: number) => number, turn = 0): V3[] => Array.from({ length: n }, (_, i): V3 => { const a = turn + (i / n) * Math.PI * 2, s = Math.sin(a), k = Math.cos(a), d: V3 = [u[0] * k + v[0] * s, u[1] * k + v[1] * s, u[2] * k + v[2] * s], R = r(d, a); return [c[0] + d[0] * R, c[1] + d[1] * R, c[2] + d[2] * R]; });
const X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1];
const flipped = (p: Part, skin: Skin): Part[] => { const q = fresh(); for (let i = 0; i < p.pos.length; i += 3) { const v: V3 = [-p.pos[i]!, p.pos[i + 1]!, p.pos[i + 2]!]; q.pos.push(...v); q.nor.push(-p.nor[i]!, p.nor[i + 1]!, p.nor[i + 2]!); weigh(q, skin(...v)); } q.col = p.col.slice(); for (let i = 0; i < p.idx.length; i += 3) q.idx.push(p.idx[i]!, p.idx[i + 2]!, p.idx[i + 1]!); return [p, q]; };
/** flat sticker lying on a shape: outline points and one normal */
function sticker(pts: V3[], n: V3, hex: string, skin: Skin, puff = 0): Part {
  const o = fresh(), c = new THREE.Color(hex), m: V3 = [0, 1, 2].map((i) => pts.reduce((a, p) => a + p[i]!, 0) / pts.length + n[i]! * puff) as V3, all = puff ? [m, ...pts] : pts;
  for (const p of all) { o.pos.push(...p); const d: V3 = puff && p !== m ? [n[0] + (p[0] - m[0]) * 12, n[1] + (p[1] - m[1]) * 12, n[2]] : n, l = Math.hypot(...d); o.nor.push(d[0] / l, d[1] / l, d[2] / l); o.col.push(c.r, c.g, c.b); weigh(o, skin(...p)); }
  const N = pts.length, tri = (i: number, j: number, k: number) => { const A = all[i]!, B = all[j]!, D = all[k]!, x = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), y = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), z = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (x * n[0] + y * n[1] + z * n[2] < 0) o.idx.push(i, k, j); else o.idx.push(i, j, k); };
  if (puff) for (let i = 0; i < N; i++) tri(0, 1 + i, 1 + ((i + 1) % N)); else for (let i = 1; i < N - 1; i++) tri(0, i, i + 1); return o;
}
/** ribbon along points on a shape, w wide */
function ribbon(line: { p: V3; n: V3 }[], w: number, h: number, hex: string, skin: Skin): Part {
  const rows = line.map(({ p, n }, i): V3[] => { const a = line[Math.max(0, i - 1)]!.p, b = line[Math.min(line.length - 1, i + 1)]!.p, t: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s: V3 = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], l = (Math.hypot(...s) || 1) / (w / 2); return [-1, 1].map((q): V3 => [p[0] + n[0] * h + (s[0] / l) * q, p[1] + n[1] * h + (s[1] / l) * q, p[2] + n[2] * h + (s[2] / l) * q]); });
  const o = net(rows, { paint: hex, skin, open: true }); let v = 0; line.forEach((q, i) => { v += o.nor[i * 6]! * q.n[0] + o.nor[i * 6 + 1]! * q.n[1] + o.nor[i * 6 + 2]! * q.n[2]; });
  if (v < 0) { for (let i = 0; i < o.idx.length; i += 3) [o.idx[i + 1], o.idx[i + 2]] = [o.idx[i + 2]!, o.idx[i + 1]!]; }
  // corners are stored in the order they were first needed: normals from the shape, not from the thin ribbon
  for (let i = 0; i < o.pos.length; i += 3) { let best = 0, d = Infinity; line.forEach((q, j) => { const e = Math.hypot(q.p[0] - o.pos[i]!, q.p[1] - o.pos[i + 1]!, q.p[2] - o.pos[i + 2]!); if (e < d) { d = e; best = j; } }); const n = line[best]!.n; o.nor[i] = n[0]; o.nor[i + 1] = n[1]; o.nor[i + 2] = n[2]; } return o;
}

/* ---- what somebody wears ---- */
interface Wearing {
  top: string; /** thickness at shoulder, chest, hem */ g: V3; hem: number; hemC?: string; /** sleeve end along the arm; none = long */ sleeve?: number; loose?: V3; cuff?: string;
  neck: "round" | "collar" | "vee"; trim?: string; collar?: string;
  /** front that stands open: half width x0 at height y0, k wider per unit above it; from the hem up when x0 > 0 */ open?: { y0: number; x0: number; k: number; color: string };
  /** coloured rings around the trunk */ rings?: [number, number, string][];
  apron?: string; tails?: string; bib?: string; hood?: string; scarf?: string; lanyard?: string; /** cord round the neck with something small on it */ whistle?: string; scope?: boolean; tie?: string; placket?: string; buttons?: string;
  /** stickers: x, y, half width, half height, colour; 5 or 4 corners */ marks?: [number, number, number, number, string, ("star" | "plus" | "dot" | "bolt")?][];
  pants: string; pantsG?: number; leg?: number; pl?: V3; pc?: string; shoe?: string; sole?: string; sock?: string; high?: number;
  hat?: [Hat, string, string]; hair?: Style[];
}
const pick = <A,>(a: readonly A[], i: number): A => a[((i % a.length) + a.length) % a.length]!;
const JEANS = ["#4f6c93", "#3a4a6b", "#6f8aa8"], CHINO = ["#4a4a58", "#8b7355", "#3a4a6b"], W = "#fbf7f0", CREAM = "#fbf3e6";
/** the same choices as WARDROBE in extras.ts, in short */
const LIGHT: Record<ExtraKind, (v: number, k: "tuan" | "shu") => Wearing> = {
  officeColleague(n) {
    const v = n % 4, lanyard = pick(["#d27f86", "#5f83a6", "#5f8a78", "#eda36c"], v), pants = pick(CHINO, v);
    if (v === 1) return { top: "#5f8a78", neck: "collar", collar: "#fdf3ea", trim: "#4c7365", g: [0.014, 0.022, 0.018], hem: 0.525, lanyard, pants, shoe: "#8a5a3c", sole: "#3a2a22" };
    if (v === 3) return { top: "#c9b0d6", neck: "round", trim: "#b399c4", g: [0.016, 0.025, 0.022], hem: 0.525, hood: "#c0a7cd", lanyard, pants: "#3a4a6b", shoe: CREAM, sole: W };
    const c = pick(["#a9cbd9", "#fdf3ea", "#eab6b4", "#9db59a"], v); return { top: c, neck: "collar", g: [0.012, 0.018, 0.018], hem: 0.525, buttons: "#fdfcfa", lanyard, pants, shoe: "#4a4650", sole: "#2e2c34" };
  },
  receptionist(n) { const c = pick(["#3f7f86", "#4b5f8f", "#a8566a"], n); return { top: c, neck: "collar", collar: tone(c, 0.15), cuff: tone(c, 0.2), g: [0.015, 0.018, 0.022], hem: 0.505, hemC: tone(c, -0.1), open: { y0: 0.745, x0: 0, k: 0.36, color: "#fdfaf4" }, scarf: pick(["#f3d48a", "#eab6b4", "#f3d48a"], n), marks: [[0, 0.7, 0.011, 0.011, "#f3d48a", "dot"], [0, 0.64, 0.011, 0.011, "#f3d48a", "dot"], [0.082, 0.79, 0.022, 0.011, "#fdfcfa"]], pants: "#3b3a46", shoe: "#2e2c34", sole: "#1c1c22", hair: ["bun", "bob", "part", "tail"] }; },
  doctor(n) { return { top: "#fdfcfa", neck: "collar", collar: "#fdfcfa", trim: "#eeece8", hemC: "#fdfcfa", g: [0.018, 0.024, 0.026], hem: 0.535, open: { y0: 0.74, x0: 0.021, k: 0.3, color: pick(["#a9cbd9", "#9db59a", "#f3cfc4"], n) }, tails: "#fdfcfa", scope: true, marks: [[0.09, 0.785, 0.022, 0.011, "#5f83a6"], [0.093, 0.61, 0.03, 0.026, "#ebe8e3"], [-0.093, 0.61, 0.03, 0.026, "#ebe8e3"]], pants: "#4a5670", shoe: "#5b4636", sole: "#33261d" }; },
  nurse(n) { const c = pick(["#7fbfb4", "#8fb7dc", "#e9a3ae"], n); return { top: c, neck: "vee", trim: "#fdfcfa", sleeve: 0.115, g: [0.013, 0.02, 0.022], hem: 0.49, marks: [[0.072, 0.785, 0.027, 0.03, tone(c, 0.12)], [-0.07, 0.79, 0.016, 0.016, "#fdfcfa", "plus"], [0.078, 0.552, 0.032, 0.032, tone(c, -0.08)], [-0.078, 0.552, 0.032, 0.032, tone(c, -0.08)]], pants: c, pl: [0.01, 0.014, 0.022], shoe: "#fdfcfa", sole: "#fdfcfa", hat: ["nurse", "#fdfcfa", c], hair: ["bun", "crop", "tail", "bob"] }; },
  patient(n) { const c = pick(["#b9d3e4", "#c5dcc6", "#d9cbe6"], n); return { top: c, neck: "vee", trim: tone(c, 0.45), sleeve: 0.2, g: [0.017, 0.026, 0.036], hem: 0.475, marks: [[0.072, 0.75, 0.027, 0.03, tone(c, 0.3)]], pants: tone(c, 0.25), pl: [0.01, 0.014, 0.022], shoe: "#d9cfc0", sole: W, high: 0.075, hair: ["wave", "crop", "long", "beard", "curly"] }; },
  policeOfficer() { const c = "#6f93bd", navy = "#2c3550"; return { top: c, neck: "collar", trim: "#5f83ad", g: [0.013, 0.018, 0.013], hem: 0.576, hemC: "#22222b", tie: navy, marks: [[0.074, 0.8, 0.025, 0.025, "#f0c65a", "star"], [-0.074, 0.745, 0.027, 0.027, tone(c, -0.08)], [0, 0.592, 0.018, 0.013, "#d9c07a"]], pants: navy, shoe: "#1f1f27", sole: "#121216", hat: ["peaked", navy, "#1d2337"], hair: ["crop", "bun", "beard", "bob"] }; },
  paramedic() { const g = "#2f6b57", s = "#e3e6e8"; return { top: "#e9e34a", neck: "collar", trim: g, g: [0.018, 0.026, 0.024], hem: 0.515, hemC: g, cuff: g, loose: [0.013, 0.021, 0.026], rings: [[0.585, 0.62, s], [0.685, 0.718, s]], marks: [[0.072, 0.795, 0.024, 0.024, g, "plus"], [-0.072, 0.8, 0.022, 0.011, g]], pants: "#2f5a4c", pl: [0.01, 0.013, 0.018], shoe: "#2b2b33", sole: "#17171c", high: 0.115, hair: ["crop", "tail", "part", "beard"] }; },
  cashier(n) { const a = pick(["#5f8a78", "#c8694a", "#4f6c93"], n), c = pick([CREAM, CREAM, "#f3d48a"], n); return { top: c, neck: "collar", trim: tone(c, 0.3), cuff: a, sleeve: 0.13, g: [0.012, 0.018, 0.016], hem: 0.525, apron: a, rings: [[0.645, 0.665, a]], pants: "#4a4a58", shoe: CREAM, sole: W, hat: n % 2 ? undefined : ["visor", a, tone(a, -0.15)], hair: ["tail", "bob", "crop", "bun", "wave"] }; },
  shopper(n) {
    const v = n % 5;
    if (v === 0) return { top: "#e0a458", neck: "round", trim: "#c98c40", g: [0.016, 0.026, 0.022], hem: 0.525, hood: "#d59c53", marks: [[0, 0.61, 0.075, 0.042, "#d0944a"]], pants: JEANS[0]!, shoe: CREAM, sole: W };
    if (v === 1) return { top: "#5f8a78", neck: "round", trim: CREAM, sleeve: 0.16, g: [0.012, 0.015, 0.024], hem: 0.55, rings: [[0.635, 0.657, "#8a5a3c"]], pants: "#e8d5b5", leg: 0.22, pl: [0.018, 0.038, 0.05], pantsG: 0.014, shoe: "#8a5a3c", sole: "#5b3a28", sock: CREAM, hair: ["long", "bob", "bun", "tail"] };
    if (v === 2) return { top: "#f4efe6", neck: "round", trim: "#5f83a6", g: [0.012, 0.018, 0.018], hem: 0.525, rings: [[0.612, 0.636, "#5f83a6"], [0.69, 0.714, "#5f83a6"], [0.768, 0.792, "#5f83a6"]], pants: "#8b7355", shoe: "#d27f86", sole: W };
    if (v === 3) return { top: "#8f6fa8", neck: "round", trim: tone("#8f6fa8", 0.15), g: [0.018, 0.026, 0.026], hem: 0.5, open: { y0: 0.7, x0: 0.028, k: 0.2, color: CREAM }, scarf: "#f3d48a", pants: JEANS[1]!, shoe: "#8a5a3c", sole: "#4a3224", high: 0.115 };
    return { top: "#c8694a", neck: "collar", buttons: CREAM, g: [0.014, 0.021, 0.02], hem: 0.525, marks: [[0.075, 0.778, 0.03, 0.032, "#b85c3f"], [-0.075, 0.778, 0.03, 0.032, "#b85c3f"]], pants: JEANS[2]!, shoe: "#4a4650", sole: W };
  },
  lifeguard() { return { top: "#f6cf3f", neck: "round", trim: "#d8432f", sleeve: 0.11, g: [0.012, 0.018, 0.016], hem: 0.535, marks: [[0.07, 0.8, 0.021, 0.021, "#d8432f", "plus"], [0, 0.735, 0.014, 0.014, "#c3c9ce", "dot"]], whistle: "#d8432f", pants: "#d8432f", leg: 0.37, pl: [0.014, 0.027, 0.03], pc: "#f6cf3f", pantsG: 0.013, hat: ["cap", "#d8432f", "#f6cf3f"], hair: ["crop", "tail", "bob", "wave"] }; },
  swimmer(n, k) { const v = n % 3, a = pick(["#3f7fb0", "#d27f86", "#5f8a78"], v), b = pick(["#f3d48a", CREAM, "#eda36c"], v), t = k === "tuan"; return { top: t ? b : a, neck: "round", trim: t ? a : b, sleeve: 0.075, g: [0.006, 0.008, 0.016], hem: 0.555, loose: [0.003, 0.004, 0.004], pants: a, leg: t ? 0.4 : 0.44, pl: [0.012, 0.022, 0.024], pantsG: 0.01, pc: b, hat: v === 1 ? undefined : ["swim", a, "#2e3444"], hair: v === 1 ? ["crop", "bun", "curly"] : ["crop"] }; },
  yogaTeacher(n) { const a = pick(["#b9a8d0", "#e9a48f", "#8fb8a8"], n); return { top: a, neck: "round", trim: tone(a, 0.4), sleeve: 0.075, g: [0.007, 0.009, 0.008], hem: 0.56, loose: [0.004, 0.006, 0.006], rings: [[0.59, 0.611, tone(a, 0.4)]], pants: pick(["#5b4b7a", "#4a5670", "#6b4a5c"], n), leg: 0.155, pl: [0.004, 0.004, 0.006], pantsG: 0.008, pc: a, hair: ["bun", "tail", "bob"] }; },
  gymMember(n) { const v = n % 4, a = pick(["#d0655a", "#4a4a58", "#5fa0a8", "#e3a13c"], v), low = v % 2 === 0; return { top: a, neck: "round", trim: W, sleeve: v % 2 ? 0.08 : 0.12, g: [0.01, 0.016, 0.015], hem: 0.525, marks: v < 2 ? [[0, 0.794, 0.03, 0.046, W, "bolt"]] : [[0, 0.789, 0.045, 0.01, W]], ...(low ? { pants: "#2e2e36", leg: 0.36, pl: [0.013, 0.026, 0.03] as V3 } : { pants: "#3a3a48", leg: 0.17, pl: [0.004, 0.005, 0.007] as V3, pantsG: 0.008 }), pc: a, shoe: W, sole: a, sock: W, hat: v === 0 || v === 3 ? ["band", a, a] : undefined, hair: ["crop", "tail", "bun", "curly"] }; },
  beachVisitor(n) {
    const v = n % 4, dots = (c: string): Wearing["marks"] => ([[-0.078, 0.8], [0.08, 0.765], [-0.062, 0.68], [0.085, 0.65]] as const).map(([x, y]) => [x, y, 0.018, 0.018, c, "dot"]);
    if (v % 2) { const a = v === 1 ? "#f0a58a" : "#7fbcc4"; return { top: a, neck: "round", trim: CREAM, sleeve: 0.08, g: [0.01, 0.013, 0.012], hem: 0.61, hemC: CREAM, marks: dots(CREAM), pants: a, leg: 0.25, pl: [0.018, 0.038, 0.05], pantsG: 0.014, pc: CREAM, hat: ["straw", "#ecd3a0", v === 1 ? "#d0655a" : CREAM], hair: ["long", "bob", "tail"] }; }
    const a = v ? "#e9785f" : "#4f9aa8"; return { top: a, neck: "collar", trim: tone(a, 0.2), sleeve: 0.125, g: [0.016, 0.026, 0.028], hem: 0.505, loose: [0.014, 0.032, 0.034], marks: dots(v ? "#f9dfa0" : CREAM), pants: v ? "#f4e6cc" : "#e9d2a4", leg: 0.37, pl: [0.014, 0.025, 0.028], hat: v ? undefined : ["straw", "#ecd3a0", "#3f7f86"], hair: ["crop", "beard", "wave", "curly"] };
  },
  child(n) {
    const v = n % 4, bib = pick(["#4f7fae", "#d27f86", "#5f8a78", "#c8694a"], v), c = pick(["#f3d48a", CREAM, "#eda36c", "#a9cbd9"], v), shoe = pick(["#d0655a", "#f3d48a", CREAM, "#5f83a6"], v);
    if (v === 3) return { top: c, neck: "round", trim: CREAM, g: [0.015, 0.024, 0.02], hem: 0.525, hood: tone(c, -0.05), marks: [[0, 0.775, 0.042, 0.042, "#f3d48a", "star"]], pants: "#8b7355", shoe, sole: W, hair: ["wave", "tail", "curly"] };
    return { top: c, neck: "round", trim: tone(bib, 0.3), sleeve: v === 1 ? 0.12 : undefined, g: [0.012, 0.015, 0.014], hem: 0.525, bib, hemC: bib, rings: [[0.547, 0.69, bib]], pants: bib, pantsG: 0.018, leg: 0.095, pl: [0.014, 0.017, 0.022], pc: tone(bib, 0.3), shoe, sole: W, hat: v === 0 ? ["bucket", c, tone(c, -0.1)] : v === 2 ? ["beanie", "#d0655a", CREAM] : undefined, hair: v === 1 ? ["tail", "bob", "bun"] : ["crop", "bob"] };
  },
};

/* ---- trunk, arms, legs ---- */
function clothes(L: Look, w: Wearing): Part[] {
  const c: Ctx = L.c, { d, s } = c, out: Part[] = [], end = d.upper + d.fore, sl = w.sleeve ?? end - 0.018, [r0, r1, r2] = w.loose ?? (sl < 0.25 ? [0.01, 0.022, 0.022] : [0.009, 0.016, 0.019]), trim = w.trim ?? tone(w.top, -0.12);
  // the same volumes as shirt() and trousers() in outfits.ts
  const sleeve = mirror(blend(0.03, limb(armPoint(d, 1, -0.015), armPoint(d, 1, d.upper), s.arm + 0.004 + r0, s.elbow + r1), limb(armPoint(d, 1, d.upper), armPoint(d, 1, end + 0.05), s.elbow + r1, s.wrist + r2)));
  const seat = blend(0.07, c.T, egg([0, d.hip - 0.035, 0.002], [d.hipX + s.thigh + 0.012, 0.12, s.thigh + 0.034])), trunk = grow(seat, drape(...w.g)), shirt = blend(0.045, trunk, sleeve);
  const [a, b, e] = w.pl ?? [0.008, 0.009, 0.014], xk = d.hipX + 0.004, xh = d.hipX + 0.006, leg = blend(0.04, limb([d.hipX, d.hip, 0], [xk, d.knee, 0.004], s.thigh + a, s.knee + b), limb([xk, d.knee, 0.004], [xh, 0.03, -0.006], s.knee + b, s.ankle + e), egg([xk, d.knee - 0.085, -0.014], [s.knee + 0.007, 0.095, s.knee + 0.007]));
  const legs = mirror(leg), hips = blend(0.05, grow(c.T, w.pantsG ?? 0.012), mirror(ball([d.hipX * 0.9, d.hip - 0.02, 0.0], s.thigh + a - 0.004))), all: Sdf = (x, y, z) => Math.min(trunk(x, y, z), sleeve(x, y, z), legs(x, y, z), Math.hypot(x, y - d.head, z) - 0.18);

  /* trunk: rings from the hem up, then a fan over the shoulders to the neck */
  const O: V3 = [0, 0.83, 0], op = w.open, wide = (y: number) => (op ? (y >= op.y0 - 1e-6 ? Math.max(0.004, op.x0 + (y - op.y0) * op.k) : op.x0) : 0);
  type Ring = { y: number; e?: number; c: string; off?: number; neck?: boolean };
  const hemC = w.hemC ?? trim, rings = (w.rings ?? []).slice(), ys = new Map<number, string>([[w.hem, hemC], [w.hem + 0.02, w.top]]);
  for (const y of [0.6, 0.7, 0.79]) if (y > w.hem + 0.045 && !rings.some(([p, q]) => y > p - 0.03 && y < q + 0.03) && !(op && Math.abs(y - op.y0) < 0.03)) ys.set(y, w.top);
  if (op && !op.x0) ys.set(op.y0, w.top); for (const [p, q, h] of rings) { ys.set(p, h); ys.set(q, w.top); }
  if (rings.length) { const top = Math.max(...rings.map((r) => r[1])); for (const y of [...ys.keys()]) if (ys.get(y) === w.top) for (const [p, q] of rings) if (y > p && y < q) ys.set(y, ys.get(p)!); if (top < 0.8 && ![...ys.keys()].some((y) => y > 0.8)) ys.set(0.83, w.top); }
  const R: Ring[] = [{ y: w.hem + 0.012, c: hemC, off: -0.02 }, ...[...ys].sort((p, q) => p[0] - q[0]).map(([y, h]): Ring => ({ y, c: h })), { y: 0, e: 0.36, c: w.top }, { y: 0, e: 0.62, c: w.top }, { y: 0, e: w.neck === "collar" ? 0.8 : 0.76, c: w.neck === "collar" ? w.top : trim }, { y: 0, e: w.neck === "collar" ? 0.94 : 0.84, c: "skin" }, { y: 0.968, neck: true, c: "skin" }];
  const cols = [w.bib ? 0.58 : 0.75, 1.22, 1.72, 2.25, 2.86], vee = w.neck === "vee" ? { y: 0.79, k: 0.36 } : null;
  if (vee) { const i = R.findIndex((q) => !q.e && !q.neck && q.y > 0.76); if (i > 0) R[i]!.y = vee.y; }
  const rows = R.map((q): V3[] => {
    const cy = q.e ? O[1] : q.y, ce = q.e ? Math.cos(q.e) : 1, se = q.e ? Math.sin(q.e) : 0, S = q.neck ? c.T : trunk, y1 = q.e ? 0.83 + se * 0.12 : q.y;
    const hw = vee && !q.neck ? (y1 < vee.y + 0.001 ? 0.004 : (y1 - vee.y) * vee.k) : op && !q.neck ? wide(y1) : 0, f = hw && (!op || op.x0 || y1 >= op.y0 - 1e-6) && (!vee || y1 >= vee.y - 1e-6) ? Math.max(0.03, Math.asin(Math.min(0.8, hw / (q.e ? 0.09 : 0.125)))) : 0.27;
    return [f, ...cols, ...cols.slice().reverse().map((x) => -x), -f].map((az): V3 => { const v: V3 = [Math.sin(az) * ce, se, Math.cos(az) * ce], r = reach(S, [0, cy, q.neck ? -0.004 : 0], v) + (q.off ?? 0) + (q.neck ? 0.002 : 0); return [v[0] * r, cy + v[1] * r, v[2] * r + (q.neck ? -0.004 : 0)]; });
  });
  const C = rows[0]!.length, bibbed = (r: number, k: number) => !!w.bib && (k === C - 1 || k === 0 || k === C - 2) && R[r]!.y > 0.6 && !R[r]!.e && R[r]!.y < 0.8;
  out.push(net(rows, { skin: c.top, on: shirt, occ: all, shade: 0.5, paint: (r, k) => { const h = R[r]!.c; if (h === "skin") return L.skin; if (k === C - 1 && r > 0 && !R[r]!.neck) { if (vee && (R[r]!.e || R[r]!.y >= vee.y - 1e-6)) return tone(L.skin, -0.04); if (op && (op.x0 || R[r]!.e || R[r]!.y >= op.y0 - 1e-6)) return op.color; } return bibbed(r, k) ? w.bib! : h; } }));

  /* arms: sleeve, a step in at the cuff, arm and mitten in one net */
  const long = sl > end - 0.05, T0 = (x: number, y: number) => armT(d, x, y), hl = skinHand(d, 1), hr = skinHand(d, -1), h = d.hand;
  const armW: Skin = (x, y, z) => { const t = T0(x, y); if (t > end - 0.012) return (x >= 0 ? hl : hr)(x, y, z); const g = ramp(-0.04, 0.05, t), f = ramp(d.upper - 0.045, d.upper + 0.045, t), m = x >= 0 ? "L" : "R"; return [[J.chestD, 1 - g], [J[`arm${m}`], g * (1 - f)], [J[`fore${m}`], g * f]]; };
  const cuffC = w.cuff ?? trim, AR: { t: number; s: Sdf | [number, number]; c: string; off?: number }[] = [{ t: -0.035, s: [0.014, 0.022], c: w.top }];
  for (const t of [0.004, 0.058, d.upper * 0.64, d.upper - 0.03, d.upper + 0.03, d.upper + d.fore * 0.6]) if (t < sl - 0.035) AR.push({ t, s: t < 0.09 ? shirt : sleeve, c: w.top });
  AR.push({ t: sl - 0.02, s: sleeve, c: cuffC }, { t: sl, s: sleeve, c: tone(cuffC, -0.25) });
  if (long) AR.push({ t: sl - 0.004, s: [s.wrist - 0.002, s.wrist], c: L.skin }); else { AR.push({ t: sl - 0.006, s: c.A, c: L.skin, off: 0.001 }); for (const t of [d.upper - 0.03, d.upper + 0.035, d.upper + d.fore * 0.6]) if (t > sl + 0.03) AR.push({ t, s: c.A, c: L.skin }); }
  AR.push({ t: end + h * 0.3, s: [0.0195, 0.0265], c: L.skin }, { t: end + h * 1.05, s: [0.018, 0.03], c: L.skin }, { t: end + h * 1.75, s: [0.0145, 0.026], c: L.skin }, { t: end + h * 2.12, s: [0.004, 0.008], c: L.skin });
  const U: V3 = [Math.cos(REST), Math.sin(REST), 0], arm = AR.map((q) => round(armPoint(d, 1, q.t), U, Z, 6, (v, an) => (typeof q.s === "function" ? Math.min(reach(q.s, armPoint(d, 1, q.t), v), q.s === shirt ? reach(sleeve, armPoint(d, 1, q.t), v) + 0.014 : 9) : (q.s[0] * q.s[1]) / Math.hypot(q.s[1] * Math.cos(an), q.s[0] * Math.sin(an))) + (q.off ?? 0), 0.22));
  out.push(...flipped(net(arm, { skin: armW, paint: (r) => AR[r]!.c, occ: all, shade: 0.42 }), armW));
  const M = handMatrix(d, 1), vt = new THREE.Vector3(), th = [[0, -h * 0.35, h * 0.28, 0.0125], [-0.003, -h * 0.85, h * 0.76, 0.0125], [-0.006, -h * 1.22, h * 0.95, 0.0095], [-0.007, -h * 1.42, h * 1.0, 0.002]].map(([x, y, z, r]) => round([0, 0, 0], X, [0, 0.62, 0.78], 3, () => r!, 0.5).map((p): V3 => { vt.set(p[0] + x!, p[1] + y!, p[2] + z!).applyMatrix4(M); return [vt.x, vt.y, vt.z]; }));
  const thumbW: Skin = (x) => [[x >= 0 ? J.thumbL : J.thumbR, 1]]; out.push(...flipped(net(th, { skin: thumbW, paint: tone(L.skin, -0.03) }), thumbW));

  /* legs: trouser leg, a step in at the hem, then sock or skin down to the foot */
  const lh = w.leg ?? 0.085, own: Sdf = (x, y, z) => Math.max(leg(x, y, z), 0.002 - x), pc = w.pc ?? tone(w.pants, -0.12), high = w.high ?? 0.09, bareFoot = !w.shoe, pantW: Skin = lh > d.knee ? (x, y, z) => c.leg(x, Math.max(y, d.knee + 0.06), z) : c.leg, calf = blend(0.02, c.L, c.F), sock = w.sock ?? (bareFoot ? L.skin : "#ece4d6"), sockTop = 0.155;
  const LR: { y: number; s: Sdf; c: string; off?: number; w?: Skin }[] = [{ y: d.hip + 0.02, s: own, c: w.pants }];
  for (const y of [0.53, 0.45, d.knee + 0.05, d.knee, d.knee - 0.05, 0.19]) if (y > lh + 0.05) LR.push({ y, s: own, c: w.pants }); LR.push({ y: lh + 0.02, s: own, c: pc }, { y: lh, s: own, c: tone(pc, -0.25) }, { y: lh + 0.01, s: calf, c: L.skin, off: 0.001, w: c.leg });
  const low = bareFoot ? 0.075 : high - 0.025; for (const y of [d.knee, d.knee - 0.06, 0.2]) if (y < lh - 0.04) LR.push({ y, s: calf, c: L.skin, w: c.leg }); if (!bareFoot && lh > sockTop + 0.03) LR.push({ y: sockTop, s: calf, c: sock, off: 0.003, w: c.leg }); else if (!bareFoot) LR[LR.length - 1]!.c = sock; if (lh > low + 0.02) LR.push({ y: low, s: calf, c: sock, off: bareFoot ? 0 : -0.001, w: c.leg }); else LR.push({ y: low, s: calf, c: sock, w: c.leg });
  const ax = (y: number): V3 => [y > d.knee ? d.hipX + 0.004 : xh - 0.002, y, y > d.knee ? 0.002 : -0.004 * (1 - y / d.knee)];
  for (const q of LR) if (q.s === own && q.y > w.hem - 0.012) q.off = -0.013; // under the top
  const legNet = LR.map((q) => round(ax(q.y), X, Z, 7, (v) => reach(q.s, ax(q.y), v) + (q.off ?? 0), 0.22));
  const legRow = (r: number): Skin => LR[r]!.w ?? pantW, mirrorW = (p: Part): Part[] => { const [l, q] = flipped(p, c.leg) as [Part, Part]; for (let i = 0; i < l.si.length; i++) { q.si[i] = SWAP[l.si[i]!]!; q.sw[i] = l.sw[i]!; } return [l, q]; };
  out.push(...mirrorW(net(legNet, { byRow: true, skin: legRow, paint: (r) => LR[r]!.c, occ: all, shade: 0.45 })));
  // seat of the trousers, closed below
  const HR: [number, number, number][] = [[0.625, 0, 0], [0.585, 0, 0], [0.555, 0.5, 0], [0.555, 1.15, 0]], seatRows = HR.map(([y, dn]) => round([0, y, 0], X, Z, 8, () => 1, 0.39).map((p): V3 => { const v: V3 = [p[0] * Math.cos(dn), -Math.sin(dn), p[2] * Math.cos(dn)], r = reach(hips, [0, y, 0], v) - (y > w.hem && !dn ? 0.014 : 0.004); return [v[0] * r, y + v[1] * r, v[2] * r]; })), low0: V3 = [0, 0.555 - reach(hips, [0, 0.555, 0], [0, -1, 0]), 0];
  out.push(net([...seatRows, seatRows[0]!.map(() => low0)], { skin: pantW, paint: w.pants, on: hips, occ: all, shade: 0.4 }));

  /* shoes, or bare feet */
  const sk = shoeSkin(c), up: Sdf = bareFoot ? grow(c.F, 0.001) : move(blend(0.028, limb([0, 0.046, -0.036], [0, 0.046, 0.0], 0.047, 0.045), limb([0, 0.045, 0], [0.002, 0.036, 0.085], 0.043, 0.037), egg([0.003, 0.034, 0.1], [0.045, 0.032, 0.048]), limb([0, 0.05, -0.022], [0, high, -0.012], 0.047, 0.045)), [d.hipX, 0, 0]);
  const at = (y: number): V3 => [d.hipX, y, 0.03 - 0.04 * ramp(0.035, 0.08, y)], FR: [number, string, number][] = bareFoot ? [[0.004, L.skin, 0], [0.03, L.skin, 0], [0.052, L.skin, 0], [0.085, L.skin, 0]] : [[0.002, w.sole!, 0.003], [0.024, w.shoe!, 0.004], [0.05, w.shoe!, 0], [high - 0.01, w.shoe!, 0.006], [high - 0.014, w.shoe!, -0.01]], TOE = [0, 0.45, 1.2, 2.2, Math.PI, -2.2, -1.2, -0.45];
  const foot = FR.map(([y, , o]) => TOE.map((q): V3 => { const a = at(y), v: V3 = [Math.sin(q), 0, Math.cos(q)], r = reach(up, at(Math.max(y, 0.018)), v) + o; return [a[0] + v[0] * r, y, a[2] + v[2] * r]; })); if (!bareFoot) foot.unshift(foot[0]!.map((): V3 => [d.hipX, 0.002, 0.03]));
  out.push(...mirrorW(net(foot, { skin: sk, occ: all, shade: 0.35, paint: (r) => (bareFoot ? L.skin : r === 0 ? w.sole! : FR[r - 1]![1] === w.shoe && r === 1 ? w.sole! : FR[r - 1]![1]) })));

  /* ---- sewn on ---- */
  const F = (x: number, y: number, S: Sdf = trunk) => front(S, x, y), H = 0.0065, sk2 = c.top, thighs: Skin = (x, y, z) => { const q = c.top(x, y, z); if (y > d.hip - 0.005) return q; const n = 0.85 * (1 - ramp(0.4, d.hip, y)) + 0.1, l = ramp(-0.1, 0.1, x); return [[J.hipsD, 1 - n], [J.legL, n * l], [J.legR, n * (1 - l)]]; };
  if (w.neck === "collar") { const rr = [[0.068, 0.002], [0.104, 0.009]].map(([q, up1]) => Array.from({ length: 9 }, (_, i): V3 => { const az = Math.PI / 2 + 0.24 + (i / 8) * (Math.PI * 2 - 0.48), r = q! + (q! > 0.09 && (i === 0 || i === 8) ? 0.014 : 0), g = onTop(trunk, Math.cos(az) * r, -0.004 + Math.sin(az) * r * (Math.sin(az) < 0 ? 0.78 : 0.95)); return [g.p[0] + g.n[0] * up1! * 1.4, g.p[1] + g.n[1] * up1! * 1.4 + (q! < 0.08 ? 0.012 : 0), g.p[2] + g.n[2] * up1! * 1.4]; })); const p = net(rr, { open: true, paint: w.collar ?? w.trim ?? tone(w.top, 0.18), skin: sk2 }); upward(p); out.push(p); }
  if (vee) out.push(...[1, -1].map((x) => ribbon([F(x * 0.003, vee.y - 0.003), F(x * 0.022, 0.84), F(x * 0.043, 0.885)], 0.013, 0.004, w.trim!, sk2)));
  if (w.scarf) { const rr = [[0.07, 0.968], [0.094, 0.955], [0.104, 0.928], [0.09, 0.9]].map(([q, y]) => round([0, y!, 0.004], X, Z, 8, () => q!)); out.push(net(rr, { paint: w.scarf, skin: sk2, occ: all }), sticker([[0.006, 0.915], [0.045, 0.91], [0.052, 0.83], [0.018, 0.825]].map(([x, y]) => out3(F(x!, y!), 0.014)), F(0.03, 0.86).n, tone(w.scarf, -0.08), sk2)); }
  if (w.hood) out.push(net([[0.79, 0.05, 0.028, -0.15], [0.84, 0.095, 0.05, -0.135], [0.9, 0.112, 0.055, -0.115], [0.945, 0.09, 0.03, -0.1]].map(([y, rx, rz, z]) => round([0, y!, z!], X, Z, 7, (_v, an) => (rx! * rz!) / Math.hypot(rz! * Math.cos(an), rx! * Math.sin(an)), 0.45)), { paint: w.hood, skin: sk2, occ: all, shade: 0.5 }), net([[0.093, 0.905], [0.105, 0.918], [0.083, 0.945]].map(([q, y]) => round([0, y!, -0.006], X, Z, 8, () => q!)), { paint: w.hood, skin: sk2, occ: all }));
  if (w.lanyard) { const pts = (x: number): { p: V3; n: V3 }[] => [onTop(trunk, x * 0.074, 0.05), F(x * 0.05, 0.84), F(x * 0.006, 0.735)]; out.push(...[1, -1].map((x) => ribbon(pts(x), 0.013, 0.006, w.lanyard!, sk2)), sticker([[-0.024, 0.675], [0.024, 0.675], [0.024, 0.738], [-0.024, 0.738]].map(([x, y]) => out3(F(x!, y!), 0.011)), F(0, 0.71).n, "#fdfcfa", sk2)); }
  if (w.whistle) out.push(...[1, -1].map((x) => ribbon([F(x * 0.062, 0.88), F(x * 0.036, 0.81), F(x * 0.003, 0.745)], 0.011, 0.005, w.whistle!, sk2)));
  if (w.scope) { for (const x of [1, -1]) out.push(ribbon([onTop(trunk, x * 0.088, -0.05), onTop(trunk, x * 0.095, 0.02), F(x * 0.075, 0.82), F(x * 0.053, 0.72)], 0.015, 0.011, "#3b4a63", sk2)); out.push(disc(F(-0.052, 0.708), 0.02, 0.014, "#c3c9ce", sk2)); }
  if (w.tie) out.push(sticker([[-0.013, 0.895], [0.013, 0.895], [0.022, 0.71], [0, 0.685], [-0.022, 0.71]].map(([x, y]) => out3(F(x!, Math.min(y!, 0.885)), 0.009)), F(0, 0.8).n, w.tie, sk2));
  if (w.buttons) for (const y of [0.835, 0.745, 0.655]) out.push(disc(F(0, y), 0.0095, 0.006, w.buttons, sk2, 5));
  for (const [x, y, a1, b1, hex, how] of w.marks ?? []) { const n = F(x, y).n, P = (q: [number, number][]) => q.map(([u, v]) => out3(F(x + u * a1, y + v * b1), H)); if (how === "dot") out.push(disc(F(x, y), a1, H, hex, sk2, 6, b1 / a1)); else if (how === "star") out.push(sticker(P(Array.from({ length: 10 }, (_, i): [number, number] => { const t = Math.PI / 2 - (i / 10) * Math.PI * 2, q = i % 2 ? 0.52 : 1; return [Math.cos(t) * q, Math.sin(t) * q]; })), n, hex, sk2, 0.004)); else if (how === "bolt") out.push(sticker(P([[-0.4, -1], [1, 0.16], [0.18, 0.16], [0.45, 1], [-0.95, -0.2], [-0.12, -0.2]]), n, hex, sk2, 0.002)); else if (how === "plus") out.push(sticker(P([[-1, -0.36], [1, -0.36], [1, 0.36], [-1, 0.36]]), n, hex, sk2), sticker(P([[-0.36, -1], [0.36, -1], [0.36, 1], [-0.36, 1]]).map((p): V3 => [p[0], p[1], p[2] + 0.0008]), n, hex, sk2)); else out.push(sticker(P([[-1, -1], [1, -1], [1, 1], [-1, 1]]), n, hex, sk2)); }
  if (w.bib) for (const x of [1, -1]) out.push(ribbon([F(x * 0.056, 0.77), F(x * 0.066, 0.855), onTop(trunk, x * 0.083, 0.0), front(trunk, x * 0.06, 0.84, -1), front(trunk, x * 0.035, 0.68, -1)], 0.024, 0.0085, w.bib, sk2));
  if (w.apron) { const on = blend(0.05, trunk, grow(legs, 0.012), grow(c.T, 0.03)), ay: [number, number][] = [[0.4, 0.14], [0.47, 0.138], [0.56, 0.132], [0.66, 0.12], [0.8, 0.076]], g = ay.map(([y, hw]) => [-1, -0.45, 0.45, 1].map((u): V3 => out3(front(on, u * hw, y), 0.011))); const p = net(g, { open: true, skin: thighs, paint: w.apron, occ: all, shade: 0.35 }); outward(p); out.push(p, sticker([[-0.06, 0.5], [0.06, 0.5], [0.06, 0.58], [-0.06, 0.58]].map(([x, y]) => out3(front(on, x!, y!), 0.0155)), [0, 0, 1], tone(w.apron, 0.16), thighs), ...[1, -1].map((x) => ribbon([F(x * 0.064, 0.79), F(x * 0.072, 0.86), onTop(trunk, x * 0.082, 0.0)], 0.018, 0.009, w.apron!, sk2))); }
  if (w.tails) { // open lower half of a coat, outside and lining
    const vol = blend(0.05, c.T, egg([0, d.hip, 0], [0.15, 0.12, 0.11])), N = 10, TR: [number, number][] = [[0.555, 0.0225], [0.48, 0.027], [0.405, 0.03]], line = (off: number) => TR.map(([y, r]) => Array.from({ length: N + 1 }, (_, i): V3 => { const g0 = 0.17 + ramp(0.56, 0.405, y) * 0.07, az = g0 + (i / N) * (Math.PI * 2 - g0 * 2), v: V3 = [Math.sin(az), 0, Math.cos(az)], q = reach(vol, [0, Math.max(y, d.hip + 0.01), 0], v) + r + off; return [v[0] * q, y, v[2] * q]; }));
    const a1 = net(line(0), { open: true, paint: w.tails, skin: thighs, occ: legs, shade: 0.2 }), b1 = net(line(-0.006).filter((_, i) => i !== 1), { open: true, paint: tone(w.tails, -0.16), skin: thighs, occ: legs, shade: 0.4 }); radial(a1, 1); radial(b1, -1); out.push(a1, b1);
  }
  return out;
}
const out3 = (q: { p: V3; n: V3 }, h: number): V3 => [q.p[0] + q.n[0] * h, q.p[1] + q.n[1] * h, q.p[2] + q.n[2] * h];
const disc = (q: { p: V3; n: V3 }, r: number, h: number, hex: string, skin: Skin, n = 7, sy = 1): Part => { const N = new THREE.Vector3(...q.n), u = new THREE.Vector3(1, 0, 0).addScaledVector(N, -N.x).normalize(), v = new THREE.Vector3().crossVectors(N, u); return sticker(Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2 + 0.3, x = Math.cos(a) * r, y = Math.sin(a) * r * sy; return [q.p[0] + N.x * (h - 0.003) + u.x * x + v.x * y, q.p[1] + N.y * (h - 0.003) + u.y * x + v.y * y, q.p[2] + N.z * (h - 0.003) + u.z * x + v.z * y]; }), q.n, hex, skin, 0.004); };
/** left and right joints exchanged */
const SWAP = Object.entries(J).reduce((a, [n, i]) => { a[i] = J[(/L$/.test(n) ? n.replace(/L$/, "R") : /R$/.test(n) ? n.replace(/R$/, "L") : n) as keyof typeof J]; return a; }, [] as number[]);
/** makes an open net face the side `f` asks for at its corners */
function facing(p: Part, f: (x: number, y: number, z: number) => V3) {
  let v = 0, w = 0; for (let i = 0; i < p.pos.length; i += 3) { const d = f(p.pos[i]!, p.pos[i + 1]!, p.pos[i + 2]!); v += d[0] * p.nor[i]! + d[1] * p.nor[i + 1]! + d[2] * p.nor[i + 2]!; }
  if (v < 0) for (let i = 0; i < p.nor.length; i++) p.nor[i] = -p.nor[i]!;
  for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [p.idx[i]! * 3, p.idx[i + 1]! * 3, p.idx[i + 2]! * 3], P = p.pos, ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!; w += (uy * vz - uz * vy) * p.nor[a]! + (uz * vx - ux * vz) * p.nor[a + 1]! + (ux * vy - uy * vx) * p.nor[a + 2]!; }
  if (w < 0) for (let i = 0; i < p.idx.length; i += 3) [p.idx[i + 1], p.idx[i + 2]] = [p.idx[i + 2]!, p.idx[i + 1]!];
}
const upward = (p: Part) => facing(p, () => [0, 1, 0]), outward = (p: Part) => facing(p, () => [0, 0, 1]), radial = (p: Part, s: number) => facing(p, (x, _y, z) => [x * s, 0, z * s]);

/** lower edge of a swimming cap around the head, as an angle of height */
const capEdge = (az: number) => -0.3 + 0.82 * ((Math.cos(az) + 1) / 2) ** 1.6;
/* ---- head: skull, hair, face, hat; everything around the head joint ---- */
const EYE = J.toeR + 1, EY = -0.012;
function headOf(L: Look, w: Wearing, kind: ExtraKind): Part[] {
  const K = rigid("head"), out: Part[] = [], h = w.hat; let hs = HAIR[L.style](), line: Sdf | null = null;
  if (h) line = h[0] === "peaked" ? half([0, 0.1, 0], [0, -1, 0.12]) : h[0] === "cap" ? half([0, 0.088, 0], [0, -1, 0.16]) : h[0] === "straw" ? half([0, 0.1, 0], [0, -1, 0.05]) : h[0] === "bucket" ? half([0, 0.09, 0], [0, -1, 0.05]) : h[0] === "beanie" ? half([0, 0.07, 0], [0, -1, 0.2]) : null;
  const swim = h?.[0] === "swim"; if (swim) hs = grow(skull, -0.02); else if (line) { const l = line, h0 = hs, flat = grow(skull, 0.02); hs = (x, y, z) => Math.max(h0(x, y, z), Math.min(-l(x, y, z), flat(x, y, z))); }
  /* skull */
  const t0 = new THREE.Color(L.skin), lum = t0.r * 0.3 + t0.g * 0.6 + t0.b * 0.1, blush = t0.clone().lerp(new THREE.Color(lum > 0.55 ? "#f59c93" : lum > 0.3 ? "#e07a62" : "#a8452f"), lum > 0.55 ? 0.5 : lum > 0.3 ? 0.36 : 0.3), occ = blend(0.001, skull, hs);
  const az = [0, 0.36, 0.7, 1.05, 1.5, 2.05, 2.62], cols = [...az, Math.PI, ...az.slice(1).reverse().map((q) => -q)], el = [-1.2, -0.82, -0.52, -0.27, 0.0, 0.3, 0.68, 1.1, Math.PI / 2], pts = el.map((e) => cols.map((a): V3 => { const v: V3 = e > 1.5 ? [0, 1, 0] : [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], r = reach(skull, [0, -0.02, 0], v); return [v[0] * r, -0.02 + v[1] * r, v[2] * r]; })), deep = pts.map((r) => r.map((p) => hs(...p) < -0.009 || (line && line(...p) < -0.012) || (swim && Math.atan2(p[1] - 0.01, Math.hypot(p[0], p[2] + 0.01)) > capEdge(Math.atan2(p[0], p[2] + 0.01)) + 0.04)));
  const red = (c: THREE.Color, p: V3) => { if (p[2] > 0) c.lerp(blush, 0.8 * (1 - ramp(0.4, 1.25, Math.hypot((Math.abs(p[0]) - 0.118) / 0.055, (p[1] + 0.072) / 0.04)))); };
  out.push(net(pts, { skin: K, on: skull, occ, shade: 0.42, tint: red, paint: (r, k) => (deep[r]![k] && deep[r]![(k + 1) % cols.length] && deep[r + 1]![k] && deep[r + 1]![(k + 1) % cols.length] ? null : L.skin) }));
  if (!swim && !(hs(0.21, -0.03, -0.01) < 0) && !(hs(-0.21, -0.03, -0.01) < 0)) for (const s of [1, -1]) { const c: V3 = [s * 0.186, -0.03, -0.01], rr = ([[0.0, 1], [0.024, 0.78], [0.03, 0]] as const).map(([o, q]) => Array.from({ length: 6 }, (_, i): V3 => { const a = (i / 6) * Math.PI * 2; return [c[0] + s * o, c[1] + Math.sin(a) * 0.046 * q, c[2] + Math.cos(a) * 0.036 * q - o * 0.3]; })); out.push(net(rr, { skin: K, paint: `#${t0.clone().lerp(blush, 0.4).getHexString()}`, occ: hs, shade: 0.4 })); }
  const np = onFace(0, -0.047, 0); out.push(sticker([[-0.017, -0.05], [0, -0.06], [0.017, -0.05], [0, -0.032]].map(([x, y]) => { const q = onFace(x!, y!, 0.002).p; return [q.x, q.y, q.z] as V3; }), [np.n.x, np.n.y, np.n.z], `#${t0.clone().lerp(blush, 0.22).getHexString()}`, K, 0.011));
  /* hair */
  if (!swim) {
    const low = L.style === "long" ? -0.3 : -0.25, back = L.style === "tail" ? -0.42 : -0.29, goal = line ? 215 : { tail: 330, bun: 300, long: 310, bob: 270 }[L.style as string] ?? 250;
    out.push(dye(`${L.style}|${line ? h![0] : ""}`, goal, hairShade(L.hair), () => mesh({ sdf: hs, from: [-0.3, low, back], to: [0.3, 0.35, 0.27], cell: 0.042, skin: K, paint: "#ffffff", hide: skull, hideDepth: 0.016, shade: 0.55 })));
    if (L.style === "tail") { const c = new THREE.Vector3(0, 0.196, -0.192), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95, 0, 0)), v = new THREE.Vector3(); out.push(net([[0.036, -0.014], [0.05, 0], [0.036, 0.014]].map(([r, y]) => Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 7) * Math.PI * 2; v.set(Math.cos(a) * r!, y!, Math.sin(a) * r!).applyQuaternion(q).add(c); return [v.x, v.y, v.z]; })), { skin: K, paint: pick(["#d27f86", "#5f83a6", "#f3d48a"], L.seed) })); }
  }
  if (L.beard) { out.push(dye("chin", 90, hairShade(L.style === "beard" ? L.hair : tone(L.hair, 0.04)), () => mesh({ sdf: BEARD, from: [-0.22, -0.24, -0.03], to: [0.22, 0.02, 0.24], cell: 0.036, skin: K, paint: "#ffffff", hide: skull, hideDepth: -0.001, shade: 0.4 }))); }
  /* face: eyes hang on their own joint so that they can blink */
  const dark = lum < 0.12 ? "#120b09" : "#24150f", lip = lum < 0.25 ? "#7c342e" : "#b5574d", eyeW: Skin = () => [[EYE, 1]], shu = L.c.k === "shu", ew = 0.0225 + (L.v % 3) * 0.001, eh = shu ? 0.034 : 0.031;
  const flat = (x: number, y: number, h1: number): V3 => { const q = onFace(x, y, h1).p; return [q.x, q.y, q.z]; }, N = (x: number, y: number): V3 => { const q = onFace(x, y).n; return [q.x, q.y, q.z]; };
  for (const s of [1, -1]) {
    out.push(sticker(Array.from({ length: 10 }, (_, i) => { const a = ((i + 0.5) / 10) * Math.PI * 2; return flat(s * 0.074 + Math.cos(a) * ew * 1.04, EY + Math.sin(a) * eh * 1.04, 0.0045); }), N(s * 0.074, EY), dark, eyeW, 0.003), sticker([[0, -1], [0.95, -0.31], [0.59, 0.81], [-0.59, 0.81], [-0.95, -0.31]].map(([u, v]) => flat(s * 0.074 + 0.007 + u! * ew * 0.38, EY + eh * 0.4 + v! * eh * 0.3, 0.0085)), N(s * 0.074, EY), "#ffffff", eyeW));
    out.push(strap([-1, 0, 1].map((q): V2 => [s * (0.077 + q * 0.024), 0.05 + (1 - q * q) * 0.006 - (q > 0 ? 0.004 : 0)]), L.beard ? 0.0125 : shu ? 0.0085 : 0.0105, L.style === "beard" ? "#4a3a30" : L.hair, K));
  }
  out.push(strap([-1, -0.5, 0, 0.5, 1].map((q): V2 => [q * 0.027, -0.093 + (q * q - 0.55) * 0.013]), 0.0078, lip, K, L.beard ? 0.012 : 0.0045));
  if (L.glasses) { const g = tone(pick(["#3a3036", "#8a4b3a", "#46618a"], L.seed), -0.3), z = onFace(0.074, EY, 0.012).p.z; for (const s of [1, -1]) { const ring = [0.0405, 0.0505].map((r) => Array.from({ length: 8 }, (_, i): V3 => { const a = ((i + 0.5) / 8) * Math.PI * 2, x = s * 0.075 + Math.cos(a) * r; return [x, -0.014 + Math.sin(a) * r * 0.92, Math.min(z, onFace(Math.min(0.125, Math.max(-0.125, x)), -0.014, 0.014).p.z + 0.004)]; })), p = net(ring, { skin: K, paint: g }); outward(p); out.push(p, sticker([[s * 0.12, 0.002, onFace(0.119, 0, 0.012).p.z], [s * 0.2, 0.004, 0.03], [s * 0.2, -0.007, 0.03], [s * 0.12, -0.009, onFace(0.119, 0, 0.012).p.z]], [s * 0.75, 0, 0.66], g, K)); } out.push(sticker([[-0.03, -0.004, z], [0.03, -0.004, z], [0.03, 0.005, z], [-0.03, 0.005, z]], [0, 0, 1], g, K)); }
  if (kind === "patient" && L.seed % 2 === 0) out.push(sticker([[-0.02, 0.055], [0.055, 0.075], [0.05, 0.1], [-0.025, 0.08]].map(([x, y]) => flat(x!, y!, 0.006)), N(0.015, 0.078), "#f3d9bd", K));
  if (h) out.push(...hatOf(h, hs));
  if (kind === "child") for (const p of out) for (let i = 0; i < p.pos.length; i++) p.pos[i] = p.pos[i]! * 1.12 + (i % 3 === 1 ? 0.018 : 0);
  return out;
}
type V2 = [number, number];
function merged(...ps: Part[]): Part { const o = fresh(); for (const p of ps) { const b = o.pos.length / 3; o.pos.push(...p.pos); o.nor.push(...p.nor); o.col.push(...p.col); o.si.push(...p.si); o.sw.push(...p.sw); for (const i of p.idx) o.idx.push(i + b); } return o; }
/** hair is meshed once per style, in white, and then dyed: the shading comes back out of the white */
const wigs = new Map<string, Part>();
function dye(key: string, goal: number, paint: (x: number, y: number, z: number) => THREE.Color, make: () => Part): Part {
  let m = wigs.get(key); if (!m) { m = make(); m = slim(m, Math.min(1, goal / triangles([m]))); wigs.set(key, m); }
  const c = m.col.slice(); for (let i = 0; i < c.length; i += 3) { const s = Math.min(0.4, (1 - c[i]!) / (1 - SHADOW.r)) * (m.pos[i + 1]! > 0.19 ? 0.5 : 1), q = paint(m.pos[i]!, m.pos[i + 1]!, m.pos[i + 2]!); c[i] = q.r * (1 - s) + s * SHADOW.r; c[i + 1] = q.g * (1 - s) + s * SHADOW.g; c[i + 2] = q.b * (1 - s) + s * SHADOW.b; }
  return { ...m, pos: m.pos.slice(), col: c };
}
/** short painted line on the face */
function strap(p: V2[], w: number, hex: string, skin: Skin, h = 0.0045): Part {
  const rows = [-0.5, 0.5].map((q) => p.map(([x, y], i): V3 => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = i === 0 || i === p.length - 1 ? 0.55 : 1, v = onFace(x - ((b[1] - a[1]) / l) * w * q * t, y + ((b[0] - a[0]) / l) * w * q * t, h).p; return [v.x, v.y, v.z]; })), o = net(rows, { open: true, paint: hex, skin }); outward(o); return o;
}
function hatOf([kind, a, b]: [Hat, string, string], hair: Sdf): Part[] {
  const K = rigid("head"), n = 10, O: V3 = [0, 0.045, -0.012];
  /** dome over the skull from a plane upwards; `edge` colours the lowest ring */
  const dome = (S: Sdf, y0: number, tilt: number, edge: string, h = 0.03): Part => { const e0 = (az: number) => Math.atan2(y0 - O[1] + tilt * Math.cos(az) * 0.23, 0.23), rows = [0, h / 0.23, 0.62, 1.08].map((e) => Array.from({ length: n }, (_, i): V3 => { const az = (i / n) * Math.PI * 2, q = e < 0.3 ? e0(az) + e : e, v: V3 = [Math.sin(az) * Math.cos(q), Math.sin(q), Math.cos(az) * Math.cos(q)], r = reach(S, O, v) + (e < 0.3 ? 0.005 : 0); return [v[0] * r, O[1] + v[1] * r, O[2] + v[2] * r]; })), top = reach(S, O, [0, 1, 0]); const lid = rows[0]!.map((p): V3 => [p[0] * 0.8, p[1] + 0.006, p[2] * 0.8]), under = net([lid, rows[0]!], { skin: K, paint: tone(edge, -0.3) }); facing(under, () => [0, -1, 0]); return merged(net([...rows, rows[0]!.map((): V3 => [0, O[1] + top, O[2]])], { skin: K, paint: (r) => (r === 0 ? edge : a), on: S, shade: 0.25 }), under); };
  const brim = (S: Sdf, w: number, y: number, sag: number, hex: string): Part[] => { const N = 12, r = (q: number, dy: number) => Array.from({ length: N }, (_, i): V3 => { const az = (i / N) * Math.PI * 2, v: V3 = [Math.sin(az), 0, Math.cos(az)], R = reach(S, [0, y, -0.012], v) - 0.004 + q * w; return [v[0] * R, y - sag * q * q + dy + Math.sin(az * 3) * 0.007 * q, -0.012 + v[2] * R]; }), u = net([r(0, 0.004), r(0.55, 0.004), r(1, 0)], { paint: hex, skin: K }), d = net([r(-0.3, -0.004), r(1, -0.004)], { paint: tone(hex, -0.22), skin: K }); upward(u); facing(d, () => [0, -1, 0]); return [u, d]; };
  const peak = (len: number, y: number, tilt: number, hex: string): Part[] => { const at = (q: number, dy: number) => Array.from({ length: 6 }, (_, i): V3 => { const t = (i / 5 - 0.5) * 2.0, R = reach(CROWN, [0, y + 0.01, -0.012], [Math.sin(t), 0, Math.cos(t)]) - 0.006, e = 0.004 + len * Math.sqrt(Math.max(0, 1 - (t / 1.03) ** 2)); return [Math.sin(t) * (R + e * q * 0.3), y - tilt * q * q + dy - (Math.sin(t)) ** 2 * 0.02 * q, Math.cos(t) * R - 0.012 + e * q]; }), u = net([at(0, 0.02), at(1, 0.004)], { open: true, paint: hex, skin: K }), d = net([at(0, 0.008), at(1, 0.002)], { open: true, paint: tone(hex, -0.2), skin: K }); upward(u); facing(d, () => [0, -1, 0]); return [u, d]; };
  const belt = (S: Sdf, y: number, tilt: number, h: number, t: number, hex: string): Part => net([-1, 1].map((q) => Array.from({ length: 12 }, (_, i): V3 => { const az = (i / 12) * Math.PI * 2, v: V3 = [Math.sin(az), 0, Math.cos(az)], yy = y + (q * h) / 2 + tilt * v[2] * 0.2, R = reach(S, [0, yy, 0], v) + t; return [v[0] * R, yy, v[2] * R]; })), { paint: hex, skin: K, on: S });
  switch (kind) {
    case "peaked": { const S = egg([0, 0.205, 0], [0.268, 0.058, 0.27], [0.12, 0, 0]), rows = [[0.085, 0.228], [0.13, 0.234], [0.195, 0.27], [0.24, 0.215]].map(([y, r]) => round([0, y!, -0.004], X, Z, 11, () => r!).map((p): V3 => [p[0], p[1] - p[2] * 0.12, p[2]])); const under = net([rows[0]!.map((p): V3 => [p[0] * 0.8, p[1], p[2] * 0.8]), rows[0]!], { skin: K, paint: tone(b, -0.2) }); facing(under, () => [0, -1, 0]); return [under, net([...rows, rows[0]!.map((): V3 => [0, 0.258, -0.004])], { skin: K, paint: (r) => (r === 0 ? b : a), on: blend(0.02, S, egg([0, 0.12, -0.004], [0.235, 0.09, 0.235])) }), ...peak(0.078, 0.092, 0.03, "#1c1c24"), sticker(Array.from({ length: 6 }, (_, i): V3 => { const q = (i / 6) * Math.PI * 2; return [Math.cos(q) * 0.025, 0.118 + Math.sin(q) * 0.027, 0.243]; }), [0, 0.1, 1], "#f0c65a", K, 0.006)]; }
    case "cap": return [dome(CROWN, 0.085, 0.16, b), ...peak(0.105, 0.1, 0.018, b)];
    case "visor": return [belt(egg([0, 0.02, -0.004], [0.226, 0.214, 0.226]), 0.09, 0.12, 0.055, 0.005, a), ...peak(0.1, 0.1, 0.018, b)];
    case "straw": { const S = egg([0, 0.05, -0.012], [0.232, 0.19, 0.238]); return [dome(S, 0.1, 0, b, 0.045), ...brim(S, 0.128, 0.106, 0.022, tone(a, -0.05))]; }
    case "bucket": { const S = egg([0, 0.05, -0.012], [0.228, 0.187, 0.234]); return [dome(S, 0.09, 0, a), ...brim(S, 0.075, 0.095, 0.05, b)]; }
    case "beanie": { const S = egg([0, 0.055, -0.012], [0.232, 0.232, 0.238]), P: V3 = [0, 0.31, -0.02]; return [dome(S, 0.045, 0.2, b, 0.055), net([-0.8, 0, 0.8].map((e) => round([P[0], P[1] + Math.sin(e) * 0.045, P[2]], X, Z, 6, () => Math.cos(e) * 0.045)).concat([Array.from({ length: 6 }, (): V3 => [P[0], P[1] + 0.045, P[2]])]), { skin: K, paint: b })]; }
    case "nurse": { const g = [0.0, 0.05, 0.085].map((y, j) => [-0.85, -0.45, 0, 0.45, 0.85].map((t): V3 => { const k = 1 - (t / 0.95) ** 2, e = 0.6 + (y * (0.35 + 0.65 * k)) / 0.21, v: V3 = [Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)], R = Math.max(reach(hair, [0, 0.01, 0], v), 0.236) + (j === 0 ? 0.004 : 0.018); return [v[0] * R, 0.01 + v[1] * R, v[2] * R]; })), p = net(g, { open: true, paint: a, skin: K }), q = net(g.slice(0, 3).map((r) => r.map((u): V3 => [u[0] * 0.985, u[1] - 0.004, u[2] * 0.975])), { open: true, paint: tone(a, -0.15), skin: K }); outward(p); facing(q, () => [0, -0.2, -1]); const m = g[1]![2]!; return [p, q, sticker([[-0.018, -0.006], [0.018, -0.006], [0.018, 0.006], [-0.018, 0.006]].map(([x, y]): V3 => [x!, m[1] - 0.012 + y!, m[2] + 0.009 - y! * 0.5]), [0, 0.5, 0.86], b, K), sticker([[-0.006, -0.018], [0.006, -0.018], [0.006, 0.018], [-0.006, 0.018]].map(([x, y]): V3 => [x!, m[1] - 0.012 + y!, m[2] + 0.0095 - y! * 0.5]), [0, 0.5, 0.86], b, K)]; }
    case "swim": { const S = grow(skull, 0.02), rows = [0, 0.33, 0.66, 1].map((e) => Array.from({ length: 12 }, (_, i): V3 => { const az = (i / 12) * Math.PI * 2, q = capEdge(az), e1 = q + (1.12 - q) * e, v: V3 = [Math.sin(az) * Math.cos(e1), Math.sin(e1), Math.cos(az) * Math.cos(e1)], R = reach(S, [0, 0.01, -0.01], v); return [v[0] * R, 0.01 + v[1] * R, -0.01 + v[2] * R]; })); const up = reach(S, [0, 0.01, -0.01], [0, 1, 0]); return [net([...rows, rows[0]!.map((): V3 => [0, 0.01 + up, -0.01])], { skin: K, paint: a, on: S, shade: 0.2 }), belt(S, 0.1, 0.05, 0.016, 0.004, b), ...[1, -1].map((s) => { const c = onFace(s * 0.055, 0.095, 0.018, skull), q = { p: [c.p.x, c.p.y, c.p.z] as V3, n: [c.n.x, c.n.y, c.n.z] as V3 }; return disc(q, 0.044, 0.004, b, K, 8, 0.7); })]; }
    case "band": return [belt(blend(0.04, hair, egg([0, 0.02, 0], [0.204, 0.204, 0.206])), 0.06, 0.4, 0.045, 0.012, a)];
    default: return [];
  }
}

/* ---- one person ---- */
const store = new Map<string, { clothes: Part[]; head: Part[] }>(); let count = 0;
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.5);
/** Light guest, called and used exactly like buildExtra(). Unknown kinds dress like a shopper. */
export function buildLight(name: ExtraKind | (string & {}), o: LightOptions = {}): PersonCharacter {
  const kind = extraKind(name), seed = o.seed ?? count++, s = Math.abs(Math.round(seed)), build = buildOf(kind, s, o), key = [kind, s, build, o.skin ?? "", o.hair ?? ""].join("|"); let e = store.get(key);
  if (!e) { const look = lookOf(kind, s, build, o), w = LIGHT[kind](s, build); styleOf(look, kind, build, w.hair, o); e = { clothes: clothes(look, w), head: headOf(look, w, kind) }; store.set(key, e); }
  const E = e, eyes = new THREE.Bone(), y0 = kind === "child" ? EY * 1.12 + 0.018 : EY, face: Face = { group: new THREE.Group(), set(open, _s, _m, _b, lx, ly) { eyes.scale.y = Math.max(0.13, Math.min(1.08, open)); eyes.position.x = lx * 0.004; eyes.position.y = y0 + ly * 0.003; } };
  eyes.position.y = y0; face.group.add(eyes);
  const who = buildPerson(build, { clothes: (): Dressed => ({ parts: E.clothes, hat: false }), head: () => E.head.map((p) => ({ ...p, pos: p.pos.slice() })), face, noTag: true, pick: `extra:${kind}`, phase: o.phase ?? ((seed * 0.77) % 5) + 0.4, weight: build === "tuan" ? 70 - ((seed * 3) % 7) : 54 - ((seed * 3) % 6) });
  const sk = who.motion.rig.skeleton; sk.bones.push(eyes); sk.boneInverses.push(new THREE.Matrix4().makeTranslation(0, -(who.motion.rig.dims.head + y0), 0)); sk.init();
  const body = who.root.getObjectByName("body") as THREE.SkinnedMesh; body.boundingSphere = SPHERE.clone(); body.frustumCulled = true; body.castShadow = o.shadow !== false;
  if (o.props === false) { const act = who.setAction.bind(who), M = who.motion; who.setAction = (a, q) => { act(a, q); for (const h of M["held"]) h.prop.obj.removeFromParent(); }; }
  const size = sizeOf(kind, seed); who.root.scale.setScalar(size); if (size !== 1) scaled(who, size);
  return who;
}
