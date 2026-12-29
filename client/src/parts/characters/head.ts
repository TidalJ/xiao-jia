/* Heads: skull, face, hair. Modelled around the head joint (origin = skull centre), +Z is the face. */
import * as THREE from "three";
import { ball, blend, both, cut, egg, grow, half, join, limb, mesh, mirror, ramp, slim, strand, type Part, type Sdf, type Skin, type V3 } from "./sdf";

export const SKIN = "#fabf97", SKIN_DEEP = "#f3b594", BLUSH = "#ee7a70", LIP = "#b5574d";
export const HAIR = { tuan: "#4a3220", shu: "#7a4a2b" } as const;
export const EAR_PINK = "#f2b8c6";

/* ---- skull ---- */
export const skull: Sdf = blend(0.05,
  egg([0, 0.01, -0.012], [0.193, 0.19, 0.186]),
  egg([0, -0.078, 0.022], [0.169, 0.112, 0.15]),       // full cheeks
  egg([0, -0.13, 0.044], [0.102, 0.056, 0.096]),       // soft chin
);
export const ears: Sdf = mirror(cut(0.012, egg([0.192, -0.03, -0.012], [0.026, 0.044, 0.034], [0, 0.35, 0]), ball([0.222, -0.028, 0.008], 0.02)));
const nose: Sdf = egg([0, -0.045, 0.178], [0.017, 0.013, 0.016]);
export const headSdf: Sdf = (() => { const a = blend(0.012, skull, ears), b = blend(0.022, a, nose); return b; })();

/** first point on the skin when looking at the face from the front at (x, y); pushed out by `lift` */
export function onFace(x: number, y: number, lift = 0, s: Sdf = skull): { p: THREE.Vector3; n: THREE.Vector3 } {
  let z = 0.32;
  for (let i = 0; i < 40; i++) { const d = s(x, y, z); if (d < 0.0004) break; z -= d * 0.9; }
  const e = 0.002, n = new THREE.Vector3(s(x + e, y, z) - s(x - e, y, z), s(x, y + e, z) - s(x, y - e, z), s(x, y, z + e) - s(x, y, z - e)).normalize();
  return { p: new THREE.Vector3(x, y, z).addScaledVector(n, lift), n };
}

export function headPart(skin: Skin, occ: Sdf, tone = SKIN, cell = 0.026): Part {
  const c = new THREE.Color(tone), b = new THREE.Color(tone).lerp(new THREE.Color(BLUSH), 0.68), o = new THREE.Color();
  return slim(mesh({
    sdf: headSdf, from: [-0.25, -0.24, -0.23], to: [0.25, 0.23, 0.23], cell, skin, occluder: occ, shade: 0.42, hide: occ, hideDepth: 0.011, // skin under the hair is left out
    paint: (x, y, z) => {
      const d = Math.hypot((Math.abs(x) - 0.118) / 0.05, (y + 0.072) / 0.034), k = z > 0 ? 1 - ramp(0.35, 1.15, d) : 0;
      const tip = (1 - ramp(0.01, 0.03, Math.hypot(x, y + 0.045))) * (z > 0.17 ? 0.35 : 0), e = Math.abs(x) > 0.2 ? 0.25 : 0;
      return o.copy(c).lerp(b, Math.max(k * 0.92, tip, e));
    },
  }), 0.62);
}

/* ---- hair ---- */
const O: V3 = [0, 0.012, -0.014];
/** point on a shape in a direction from the head's middle: az 0 = front, + = the character's left (+X); el = up. Degrees; `up` lifts it off the surface */
function over(s: Sdf, az: number, el: number, up = 0): V3 {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, v: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  let t = 0.05; for (let i = 0; i < 40; i++) { const d = s(O[0] + v[0] * t, O[1] + v[1] * t, O[2] + v[2] * t); if (d > -0.0003) break; t -= d * 0.8; }
  return [O[0] + v[0] * (t + up), O[1] + v[1] * (t + up), O[2] + v[2] * (t + up)];
}
/** a lock lying on a shape: [az, el, lift, radius] from root to tip */
const lock = (s: Sdf, ...p: [number, number, number, number][]): Sdf => strand(p.map(([a, e, u]) => over(s, a, e, u)), p.map((q) => q[3]), 10);

/** what a hairdo is made of: a smooth shell for the volume and drawn locks lying on it */
interface Tress { on: Sdf; /** az, el, half width, height above `on` from root to tip */ p: [number, number, number, number][]; tone?: number; n?: number }
interface Hairdo { shell: Sdf; tresses: Tress[]; from: V3; to: V3; knot?: boolean }
const DO = new Map<Sdf, Hairdo>();
const asSdf = (h: Hairdo): Sdf => blend(0.013, grow(h.shell, 0.0115), // the drawn locks fill the shell up by about this much
  ...h.tresses.map((t) => lock(t.on, ...t.p.map(([a, e, w, q]): [number, number, number, number] => [a, e, q - Math.max(0.004, w * 0.72), Math.max(0.004, w * 0.72)]))));

/* 小團: short, parted on the character's left, swept to the right; round top knot */
const BUN: V3 = [0.004, 0.262, -0.04], BUN_R = 0.074;
function tuanHair(): Hairdo {
  const face = blend(0.04, egg([0, -0.05, 0.2], [0.186, 0.19, 0.17]), egg([0, -0.03, 0.2], [0.27, 0.155, 0.158])), cap = grow(skull, 0.018), S = skull;
  const shell = cut(0.012, both(0.02, cap, half([0, -0.09, -0.03], [0, -0.86, 0.5])), face);
  const t: Tress[] = [];
  // back and sides: locks run down from the crown and taper into the nape
  const back: [number, number][] = [[104, -14], [124, -38], [145, -47], [166, -51], [187, -52], [208, -49], [229, -42], [250, -30], [262, -10]];
  back.forEach(([az, end], i) => { const w = (az - 180) * 0.07; t.push({ on: cap, tone: (i % 3) * 0.05 - 0.05, n: 8, p: [[az + w, 80, 0.012, 0.006], [az, 52, 0.036, 0.013], [az, 10, 0.045, 0.014], [az - w * 0.4, end * 0.55, 0.036, 0.013], [az - w, end, 0.003, 0.003]] }); });
  // sideburns and the short side of the parting
  t.push({ on: S, p: [[82, 44, 0.02, 0.026], [84, 18, 0.028, 0.026], [80, -6, 0.017, 0.018], [77, -24, 0.002, 0.003]] }, { on: S, p: [[-82, 44, 0.02, 0.026], [-84, 18, 0.028, 0.026], [-80, -6, 0.017, 0.018], [-77, -24, 0.002, 0.003]] });
  t.push({ on: S, tone: -0.04, p: [[48, 76, 0.014, 0.014], [66, 56, 0.036, 0.036], [73, 34, 0.034, 0.036], [73, 14, 0.024, 0.028], [68, -6, 0.002, 0.005]] });
  t.push({ on: S, tone: 0.05, p: [[42, 70, 0.014, 0.015], [52, 52, 0.034, 0.04], [55, 36, 0.027, 0.037], [46, 15, 0.002, 0.006]] });
  // fringe: long locks from the parting across the forehead, upper ones over lower ones
  t.push({ on: S, tone: -0.06, p: [[42, 55, 0.014, 0.016], [31, 42, 0.026, 0.035], [23, 33, 0.022, 0.032], [10, 19.5, 0.002, 0.006]] });
  t.push({ on: S, tone: 0.0, p: [[42, 62, 0.014, 0.016], [21, 49, 0.03, 0.039], [3, 38, 0.027, 0.036], [-13, 20, 0.002, 0.006]] });
  t.push({ on: S, tone: 0.06, p: [[44, 69, 0.014, 0.015], [12, 57, 0.034, 0.041], [-16, 43, 0.031, 0.039], [-34, 19, 0.002, 0.006]] });
  t.push({ on: S, tone: -0.03, p: [[48, 76, 0.014, 0.014], [-8, 66, 0.036, 0.04], [-42, 48, 0.035, 0.039], [-55, 12, 0.002, 0.006]] });
  t.push({ on: S, tone: 0.03, p: [[60, 83, 0.012, 0.013], [-60, 74, 0.034, 0.036], [-71, 44, 0.036, 0.037], [-72, 18, 0.026, 0.03], [-69, -6, 0.002, 0.005]] });
  return { shell, tresses: t, from: [-0.24, -0.2, -0.25], to: [0.24, 0.24, 0.2] };
}

/* 小鼠: a round bob to the chin, straight fringe, locks framing the face, ends curling in */
const bob: Sdf = blend(0.05, egg([0, 0.006, -0.018], [0.204, 0.204, 0.2]), egg([0, -0.066, -0.038], [0.212, 0.138, 0.188]));
function shuHair(): Hairdo {
  const face = blend(0.03, egg([0, -0.066, 0.21], [0.156, 0.196, 0.205]), limb([0, -0.27, 0.2], [0, -0.27, -0.01], 0.135, 0.122));
  const shell = cut(0.012, both(0.028, bob, half([0, -0.16, 0], [0, -1, 0.1])), face), t: Tress[] = [];
  for (let i = 0; i < 10; i++) { // sides and back
    const az = 79 + i * 22.45, w = (az - 180) * 0.08;
    t.push({ on: bob, tone: ((i * 2) % 5) * 0.035 - 0.07, n: 12, p: [[az + w, 80, 0.012, 0.005], [az, 54, 0.036, 0.011], [az, 14, 0.047, 0.013], [az, -22, 0.045, 0.014], [az, -42, 0.032, 0.012], [az - w * 0.3, -56, 0.006, 0.002]] });
  }
  for (const s of [-1, 1]) t.push({ on: bob, tone: s * 0.03, n: 11, p: [[s * 40, 72, 0.014, 0.01], [s * 56, 44, 0.035, 0.017], [s * 60, 8, 0.036, 0.02], [s * 59, -22, 0.031, 0.02], [s * 52, -43, 0.018, 0.014], [s * 44, -53, 0.003, 0.002]] }); // face frame
  for (const [i, x] of [-0.13, 0.13, -0.08, 0.08, -0.028, 0.028].entries()) { // fringe, middle locks on top
    const az = (Math.asin(x / 0.19) * 180) / Math.PI;
    t.push({ on: skull, tone: [0, 0.02, 0.06, -0.05, -0.03, 0.05][i], p: [[az * 0.5, 80, 0.012, 0.007], [az * 0.82, 58, 0.03, 0.038], [az, 37, 0.0285, 0.037], [az * 1.02 + (i % 2 ? 1.5 : -1.5), 25, 0.019, 0.024], [az * 1.04 + (i % 2 ? 3 : -3), [15, 15.5, 17, 16, 17.5, 16.5][i]!, 0.003, 0.006]] });
  }
  return { shell, tresses: t, from: [-0.25, -0.2, -0.26], to: [0.25, 0.24, 0.2] };
}
const TH = tuanHair(), SH = shuHair(), flatS = asSdf(TH), knotS = blend(0.012, flatS, egg(BUN, [BUN_R * 1.04, BUN_R * 0.93, BUN_R]));
export const hairSdf = { tuan: knotS, tuanCap: flatS, shu: asSdf(SH) };
DO.set(knotS, { ...TH, knot: true }); DO.set(flatS, TH); DO.set(hairSdf.shu, SH);

/** a drawn lock: follows the shape under it, thick in the middle, thin at the edges, pointed at the end */
function tress(t: Tress, paint: (x: number, y: number, z: number, n: V3) => THREE.Color, skin: Skin, limit?: Sdf): Part {
  const L = t.p.length - 1, N = t.n ?? 7, W = [-1, -0.62, 0, 0.62, 1], c = new THREE.CatmullRomCurve3(t.p.map(([a, e]) => new THREE.Vector3(...over(t.on, a, e))), false, "centripetal"), e = 0.003, S = t.on;
  const nrm = (p: THREE.Vector3) => new THREE.Vector3(S(p.x + e, p.y, p.z) - S(p.x - e, p.y, p.z), S(p.x, p.y + e, p.z) - S(p.x, p.y - e, p.z), S(p.x, p.y, p.z + e) - S(p.x, p.y, p.z - e)).normalize();
  const land = (p: THREE.Vector3) => { for (let i = 0; i < 3; i++) p.addScaledVector(nrm(p), -S(p.x, p.y, p.z)); return p; };
  const pos: number[] = [], edge: number[] = [], flat: boolean[] = [], M = W.length; let idx: number[] = [];
  for (let j = 0; j <= N; j++) {
    const k = j / N, f = k * L, a = Math.min(L - 1, Math.floor(f)), u = f - a, q = u * u * (3 - 2 * u), w = t.p[a]![2] + (t.p[a + 1]![2] - t.p[a]![2]) * (a === L - 1 ? u ** 1.5 : q), h = t.p[a]![3] + (t.p[a + 1]![3] - t.p[a]![3]) * q;
    const p = land(c.getPoint(k)), tan = c.getTangent(k), n = nrm(p), side = new THREE.Vector3().crossVectors(tan, n).normalize();
    for (const s of W) { const r = land(p.clone().addScaledVector(side, w * s)), m = nrm(r); r.addScaledVector(m, Math.abs(s) === 1 ? Math.min(0.004, h) * (S === skull ? -0.5 : -1) : h * (s === 0 ? 1 : 0.78));
      let q2 = limit ? limit(r.x, r.y, r.z) : -1; flat.push(q2 > 0.004); for (let i = 0; i < 3 && q2 > 0.002; i++) { r.addScaledVector(m, -Math.min(0.03, q2)); q2 = limit!(r.x, r.y, r.z); } // tucked under a hat
      pos.push(r.x, r.y, r.z); edge.push(Math.abs(s)); }
    if (j < N) for (let i = 0; i < M - 1; i++) { const o = j * M + i; idx.push(o, o + 1, o + M, o + 1, o + M + 1, o + M); }
  }
  if (limit) { const f = idx; idx = []; for (let i = 0; i < f.length; i += 3) if (!(flat[f[i]!] && flat[f[i + 1]!] && flat[f[i + 2]!])) idx.push(f[i]!, f[i + 1]!, f[i + 2]!); if (!idx.length) return { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const nn = g.attributes.normal!, mid = Math.floor(N / 2) * M + 2; let out = 0; for (let i = 2; i < nn.count; i += M) { const v = nrm(new THREE.Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!)); out += nn.getX(i) * v.x + nn.getY(i) * v.y + nn.getZ(i) * v.z; } void mid;
  if (out < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!]; g.setIndex(idx); g.computeVertexNormals(); }
  let v = 0; const tn = 1 + (t.tone ?? 0);
  return fromGeo(g, (x, y, z, n) => { const r = Math.floor(v / M) / N, d = edge[v++]!; return paint(x, y, z, n).clone().multiplyScalar(tn * (d === 1 ? 0.62 : d > 0.5 ? 0.92 : 1.06) * (1 - 0.18 * ramp(0.75, 1, r))); }, skin);
}
/** the top knot: hair wound into a little dumpling, with a tie around its foot */
function bun(skin: Skin, paint: (x: number, y: number, z: number, n: V3) => THREE.Color | string): Part[] {
  const U = 30, V = 9, TURN = 5, at = (u: number, v: number): V3 => {
    const e = -1.0 + v * 2.57, a = u * Math.PI * 2, tw = (a + v * 2.5) * (TURN / (Math.PI * 2)), g = Math.abs(((tw % 1) + 1) % 1 - 0.5) * 2, dent = Math.pow(g, 5) * 0.085 * Math.sin(Math.min(1, v * 1.12) * Math.PI), r = BUN_R * (1.02 - dent) , sq = Math.cos(e), top = Math.sin(e);
    return [BUN[0] + Math.sin(a) * sq * r * 1.06, BUN[1] + top * r * 0.93 + Math.pow(Math.max(0, v - 0.86) / 0.14, 2) * 0.006, BUN[2] + Math.cos(a) * sq * r * 1.03];
  };
  const tie = new THREE.TorusGeometry(0.046, 0.0125, 6, 18); tie.rotateX(Math.PI / 2 - 0.05); tie.scale(1.08, 1, 1.04); tie.translate(BUN[0], BUN[1] - 0.0555, BUN[2] - 0.001);
  return [grid(U, V, at, (x, y, z, n) => { const c = new THREE.Color(paint(x, y - 0.08, z, n)), a = Math.hypot(x - BUN[0], z - BUN[2]), k = (1 - ramp(-0.062, -0.01, y - BUN[1])) * 0.45; void a; return c.multiplyScalar(1 - k); }, skin), fromGeo(tie, "#5f83a6", skin)];
}

/** a little lighter where the light falls, darker towards roots at the nape and between locks */
export const hairPaint = (hex: string) => {
  const c = new THREE.Color(hex), hi = c.clone().multiplyScalar(1.28).lerp(new THREE.Color("#c98a55"), 0.035), lo = c.clone().multiplyScalar(0.74), o = new THREE.Color();
  return (x: number, y: number, z: number, _n?: V3) => { const h = Math.hypot(x, z); return o.copy(lo).lerp(c, ramp(-0.17, 0.02, y)).lerp(hi, ramp(0.05, 0.13, y) * (1 - ramp(0.17, 0.21, y)) * ramp(0.02, 0.12, h) * (z > -0.05 ? 1 : 0.6)); };
};
/** places no hat reaches: there a pressed hairdo equals the free one */
const LOW: V3[] = [[0, -0.13, -0.2], [0.2, -0.09, -0.03], [-0.17, -0.1, -0.11]];
export const hairPart = (s: Sdf, hex: string, skin: Skin, cell = 0.024): Part => {
  const paint = hairPaint(hex); let h = DO.get(s), limit: Sdf | undefined;
  if (!h) for (const b of [flatS, hairSdf.shu]) if (LOW.every((p) => s(...p) === b(...p))) { const d = DO.get(b)!; h = { ...d, shell: (x, y, z) => Math.max(d.shell(x, y, z), s(x, y, z)) }; limit = s; } // our own hair, pressed flat by a hat
  if (!h) return slim(mesh({ sdf: s, from: [-0.29, -0.24, -0.27], to: [0.29, 0.37, 0.27], cell: Math.min(cell, 0.022), skin, paint, hide: skull, hideDepth: 0.014, shade: 0.7 }), 0.5);
  const shell = slim(mesh({ sdf: h.shell, from: h.from, to: h.to, cell, skin, paint: (x, y, z, n) => paint(x, y, z, n).multiplyScalar(0.8), hide: skull, hideDepth: 0.012, shade: 0.35 }), 0.55);
  return merge(shell, ...h.tresses.map((t) => tress(t, paint, skin, limit)), ...(h.knot ? bun(skin, paint) : []));
};

/* ---- shapes drawn as grids: always a clean outline ---- */
type Tint = string | ((x: number, y: number, z: number, n: V3) => THREE.Color | string);
function weigh(p: Part, w: [number, number][]) { const q = w.filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), t = q.reduce((a, e) => a + e[1], 0) || 1; for (let i = 0; i < 4; i++) { p.si.push(q[i]?.[0] ?? 0); p.sw.push((q[i]?.[1] ?? 0) / t); } }
function fromGeo(g: THREE.BufferGeometry, paint: Tint, skin: Skin): Part {
  const P = g.attributes.position!, N = g.attributes.normal!, o: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: Array.from(g.index!.array) }, c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n: V3 = [N.getX(i), N.getY(i), N.getZ(i)]; o.pos.push(x, y, z); o.nor.push(...n); c.set((typeof paint === "string" ? paint : paint(x, y, z, n)) as THREE.ColorRepresentation); o.col.push(c.r, c.g, c.b); weigh(o, skin(x, y, z)); }
  return o;
}
/** closed around u, open along v (0 bottom .. 1 top) */
function grid(U: number, V: number, at: (u: number, v: number) => V3, paint: Tint, skin: Skin): Part {
  const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], idx: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), e = 0.004;
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = i / U, v = j / V, p = at(u, v), u0 = at(u - e, Math.min(v, 0.985)), u1 = at(u + e, Math.min(v, 0.985)), v0 = at(u, Math.max(0, v - e)), v1 = at(u, Math.min(1, v + e));
    a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); a.cross(b); if (a.lengthSq() < 1e-16 || j === V) a.set(0, 1, 0); a.normalize(); pos.push(...p); nor.push(a.x, a.y, a.z);
    if (i < U && j < V) { const q = j * (U + 1) + i; idx.push(q, q + 1, q + U + 1); if (j < V - 1) idx.push(q + 1, q + U + 2, q + U + 1); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return fromGeo(g, paint, skin);
}
function merge(...ps: Part[]): Part { const o: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }; for (const p of ps) { const b = o.pos.length / 3; for (const k of ["pos", "nor", "col", "si", "sw"] as const) for (const v of p[k]) o[k].push(v); for (const v of p.idx) o.idx.push(v + b); } return o; }

/** round mouse ears, thick at the root and sunk into the hair: 小鼠's mark */
export function mouseEars(skin: Skin, cell = 0.016): Part[] {
  void cell; const prof: [number, number][] = [[0, -0.024], [0.034, -0.0225], [0.06, -0.014], [0.0725, -0.001], [0.0735, 0.007], [0.0685, 0.0125], [0.0605, 0.0115], [0.053, 0.004], [0.03, -0.004], [0, -0.0062]];
  const c0 = new THREE.Color(EAR_PINK), c1 = new THREE.Color("#fbd5d8"), dark = new THREE.Color("#d98a98"), o = new THREE.Color();
  return ([1, -1] as const).map((s) => {
    const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 22), m = new THREE.Matrix4(), local = g.attributes.position!.clone();
    m.makeRotationFromEuler(new THREE.Euler(0.06, s * 0.3, -s * 0.36, "YXZ")).setPosition(s * 0.136, 0.232, -0.03);
    g.rotateX(Math.PI / 2); g.scale(1, 1.03, 1); g.applyMatrix4(m); let i = 0;
    return fromGeo(g, () => { const r = Math.hypot(local.getX(i), local.getZ(i)), front = local.getY(i) > -0.007 && r < 0.062, low = 1 - ramp(-0.07, 0.0, -local.getZ(i) * -1 * -1); i++; return o.copy(c0).lerp(front ? c1 : c0, 1 - ramp(0.045, 0.062, r)).lerp(dark, front ? 0.25 * low * (1 - ramp(0.05, 0.062, r)) : 0); }, skin);
  });
}

/* ---- face: eyes, lids, brows, mouth. Small separate meshes so that it can blink, chew and smile ---- */
export interface Face {
  group: THREE.Group; /** where a cup or a spoon goes, around the head joint; default: the drawn mouth */ mouth?: THREE.Vector3;
  /** open 0..1, smile -1..1, mouth 0..1 (open), brow -1..1 (concentrating … raised), look = eye direction */
  set(open: number, smile: number, mouth: number, brow: number, lookX: number, lookY: number): void;
}
/** the inside of an open mouth with the tongue: flat on top, round below */
export function openMouth(): THREE.Group {
  const hole = new THREE.Group(), well = disc(0.026, 0.024, 0.006, 18, 3), at = well.attributes.position!;
  for (let i = 0; i < at.count; i++) if (at.getY(i) > 0) at.setY(i, at.getY(i) * 0.42);
  const tongue = new THREE.Mesh(disc(0.0145, 0.0085, 0.0028), flat("#ee8f86", 0.7));
  tongue.position.set(0, -0.0125, 0.0036);
  hole.add(new THREE.Mesh(well, flat("#8c3a35", 0.8)), tongue);
  return hole;
}
const disc = (rx: number, ry: number, rz: number, w = 12, h = 3) => {
  const e = new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI / 2);
  e.rotateX(Math.PI / 2); e.scale(rx, ry, rz);
  return e;
};
const flat = (c: string, r = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
export function makeFace(kind: "tuan" | "shu", brows: string, lash = true, skinTone = SKIN): Face {
  const g = new THREE.Group(); g.name = "face";
  const dark = flat("#33211a", 0.28), iris = flat(kind === "tuan" ? "#8a5a36" : "#9a5f3a", 0.35), white = new THREE.MeshBasicMaterial({ color: "#ffffff" }), browM = flat(brows, 0.8), lip = flat(LIP, 0.7);
  void skinTone;
  const EX = 0.074, EY = -0.012, EW = kind === "tuan" ? 0.0235 : 0.0255, EH = kind === "tuan" ? 0.033 : 0.036;
  const eyes: { open: THREE.Group; pupil: THREE.Group; shut: THREE.Mesh; brow: THREE.Object3D; by: number; base: THREE.Vector3 }[] = [];
  for (const s of [-1, 1]) {
    const f = onFace(s * EX, EY, -0.0015), hold = new THREE.Group();
    hold.position.copy(f.p); hold.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f.n.clone().setY(f.n.y * 0.5).normalize());
    const open = new THREE.Group(), pupil = new THREE.Group();
    open.add(new THREE.Mesh(disc(EW, EH, 0.0075, 20, 4), dark));
    const ir = new THREE.Mesh(disc(EW * 0.74, EH * 0.5, 0.0045), iris); ir.position.set(0, -EH * 0.36, 0.0046); pupil.add(ir);
    const g1 = new THREE.Mesh(disc(EW * 0.34, EH * 0.27, 0.002, 10, 2), white); g1.position.set(EW * 0.3, EH * 0.42, 0.0068); pupil.add(g1);
    const g2 = new THREE.Mesh(disc(EW * 0.16, EH * 0.13, 0.0016, 7, 2), white); g2.position.set(-EW * 0.32, -EH * 0.38, 0.0078); pupil.add(g2);
    open.add(pupil);
    if (lash) for (let i = 0; i < 2; i++) {
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.0021, 0.009, 1, 5), dark); l.position.set(s * EW * (0.86 + i * 0.12), EH * (0.72 - i * 0.34), 0.002); l.rotation.z = s * -(0.75 + i * 0.35); open.add(l);
    }
    hold.add(open);
    const arc = new THREE.TorusGeometry(EW * 1.02, 0.0042, 5, 10, Math.PI * 0.86); arc.rotateZ(Math.PI + Math.PI * 0.07);
    const shut = new THREE.Mesh(arc, dark); shut.position.set(0, 0.004, 0.003); shut.scale.y = 0.62; hold.add(shut);
    g.add(hold);
    const b = onFace(s * 0.077, 0.052, 0.001), pts = [-1, -0.4, 0.3, 1].map((q) => { const o = onFace(s * (0.077 + q * 0.023), 0.052 + (1 - q * q) * 0.0065 - (q > 0 ? q * 0.004 : 0), 0.0012); return o.p.sub(b.p); });
    const brow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, kind === "tuan" ? 0.0052 : 0.0042, 5), browM); brow.position.copy(b.p); g.add(brow);
    eyes.push({ open, pupil, shut, brow, by: b.p.y, base: b.p.clone() });
  }
  // mouth: a smile line, and a rounded opening behind it for talking, eating, laughing
  const MY = -0.093, mw = 0.027, smileGeo = (k: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.62, 0, 0.62, 1].map((q) => onFace(q * mw, MY + (q * q - 0.55) * 0.0135 * k, 0.0008).p)), 10, 0.0036, 5);
  const line = new THREE.Mesh(smileGeo(1), lip), base = line.geometry.attributes.position as THREE.BufferAttribute, flatPos = (smileGeo(-0.35).attributes.position as THREE.BufferAttribute).array.slice(), smilePos = base.array.slice();
  g.add(line);
  const mf = onFace(0, MY - 0.001, -0.0012), hole = openMouth(); hole.position.copy(mf.p); hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mf.n); g.add(hole);
  g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  let lastSmile = 1;
  const face: Face = {
    group: g,
    set(open, smile, mouth, brow, lx, ly) {
      for (const [i, e] of eyes.entries()) {
        const o = Math.max(0, Math.min(1.12, open));
        e.open.visible = o > 0.3; e.open.scale.set(1 + (1 - o) * 0.08, Math.max(0.3, o), 1); e.open.position.y = -(1 - Math.min(1, o)) * EH * 0.35; e.shut.visible = o <= 0.3; e.shut.scale.y = smile > 0.55 ? -0.7 : 0.62; e.shut.position.y = smile > 0.55 ? -0.006 : 0.004;
        e.pupil.position.set(lx * 0.004, ly * 0.004, 0);
        e.brow.position.y = e.by + brow * 0.012 - (1 - Math.min(1, o)) * 0.002; e.brow.rotation.z = (i ? -1 : 1) * Math.min(0, brow) * 0.14;
      }
      const w = Math.max(0, Math.min(1, mouth)); hole.visible = w > 0.06; hole.scale.set(0.55 + w * 0.5, Math.max(0.12, w), 1); line.visible = w <= 0.35;
      if (Math.abs(smile - lastSmile) > 0.02) { lastSmile = smile; const a = base.array as Float32Array, k = (smile + 0.35) / 1.35; for (let i = 0; i < a.length; i++) a[i] = flatPos[i]! + (smilePos[i]! - flatPos[i]!) * k; base.needsUpdate = true; }
    },
  };
  face.set(1, 1, 0, 0, 0, 0);
  return face;
}
export { join };
