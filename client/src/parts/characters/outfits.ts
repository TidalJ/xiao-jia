/* Clothes. `dress` returns every skinned part below the head: visible skin, hands, clothes, shoes, and things worn on the head.
   Cloth volumes are the body's own shapes, a little thicker (sdf.ts). Edges, ribs, collars, straps and appliqués are
   thin swept strips laid on those volumes, so that every hem has a crisp, round lip with an opening behind it. */
import * as THREE from "three";
import { armSdf, footSdf, handParts, legSdf, shapeOf, torsoSdf, type Build } from "./body";
import { hairSdf, SKIN } from "./head";
import { ball, blend, both, cut, egg, grow, half, limb, mesh, mirror, move, ramp, shape, slim, strand, type Part, type Sdf, type Skin, type V3 } from "./sdf";
import { armPoint, DIMS, REST, rigid, skinLeg, skinTop, type Dims } from "./skeleton";
import type { Look, OutfitId } from "./types";

export type Wear = OutfitId | "swim" | "towel";
export interface Dressed { parts: Part[]; /** use the flat hair under a hat */ hat: boolean; /** presses the hair flat under the hat; shapes around the head joint */ press?: (hair: Sdf) => Sdf }

/** cut edges keep the cloth's own direction, so that no dark wedge climbs up from a hem */
const flatRim = (p: Part, raw: Sdf): Part => shape(() => flatRimNow(p, raw));
function flatRimNow(p: Part, raw: Sdf): Part {
  const e = 0.004; for (let i = 0; i < p.pos.length; i += 3) {
    const x = p.pos[i]!, y = p.pos[i + 1]!, z = p.pos[i + 2]!; if (Math.abs(raw(x, y, z)) > 0.008) continue;
    const a = raw(x + e, y, z) - raw(x - e, y, z), b = raw(x, y + e, z) - raw(x, y - e, z), c = raw(x, y, z + e) - raw(x, y, z - e), l = Math.hypot(a, b, c) || 1; p.nor[i] = a / l; p.nor[i + 1] = b / l; p.nor[i + 2] = c / l;
  } return p;
}

/* ---------------- swept strips ---------------- */
const col = new THREE.Color(), WARM = new THREE.Color("#8a4a3a");
export const tone = (hex: string, k: number) => { const c = new THREE.Color(hex); return `#${(k > 0 ? c.lerp(new THREE.Color("#ffffff"), k) : c.multiplyScalar(1 + k)).getHexString()}`; };
/** a grid of points turned into a smooth skin; rows run along the strip's profile, columns along its length */
function sheet(rows: V3[][], o: { loop?: boolean; paint: string | ((r: number, c: number) => string); skin: Skin; dim?: (r: number) => number; /** rough outward direction at the middle of the strip, sets which side is visible */ face: (p: V3) => V3; probe?: number }): Part {
  const R = rows.length, C = rows[0]!.length, out: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] };
  const at = (r: number, c: number) => rows[Math.max(0, Math.min(R - 1, r))]![o.loop ? (c + C) % C : Math.max(0, Math.min(C - 1, c))]!;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let vote = 0; const pr = o.probe ?? R >> 1;
  for (let c = 0; c < C; c++) { const u0 = at(pr, c - 1), u1 = at(pr, c + 1), v0 = at(pr - 1, c), v1 = at(pr + 1, c), f = o.face(at(pr, c)); a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); a.cross(b).normalize(); vote += a.x * f[0] + a.y * f[1] + a.z * f[2]; }
  const flip = vote < 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const p = at(r, c), u0 = at(r, c - 1), u1 = at(r, c + 1), v0 = at(r - 1, c), v1 = at(r + 1, c);
    a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); a.cross(b); if (a.lengthSq() < 1e-12) a.set(...o.face(p)).normalize(); else { a.normalize(); if (flip) a.negate(); }
    out.pos.push(...p); out.nor.push(a.x, a.y, a.z);
    col.set(typeof o.paint === "string" ? o.paint : o.paint(r, c)); const s = o.dim?.(r) ?? 0;
    out.col.push(col.r * (1 - s + s * WARM.r), col.g * (1 - s + s * WARM.g), col.b * (1 - s + s * WARM.b));
    weigh(out, o.skin(...p));
    if (r < R - 1 && (o.loop || c < C - 1)) {
      const i = r * C + c, j = r * C + ((c + 1) % C), k = i + C, l = j + C;
      if (flip) out.idx.push(i, k, j, j, k, l); else out.idx.push(i, j, k, j, l, k);
    }
  }
  return out;
}
function weigh(out: Part, q: [number, number][]) {
  const w = q.filter((e) => e[1] > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = w.reduce((x, e) => x + e[1], 0) || 1;
  for (let i = 0; i < 4; i++) { out.si.push(w[i]?.[0] ?? 0); out.sw.push((w[i]?.[1] ?? 0) / sum); }
}
/** distance from c along direction v to where the shape ends */
export function reach(s: Sdf, c: V3, v: V3, max = 0.45): number {
  let t = 0.004;
  for (let i = 0; i < 40; i++) { const d = s(c[0] + v[0] * t, c[1] + v[1] * t, c[2] + v[2] * t); if (d > -0.0005) break; t -= d * 0.85; if (t > max) return max; }
  return t;
}
export interface BandOpts { /** centre and axis of the opening, axis points away from the edge into the cloth */ c: V3; up: V3; h: number; t: number; n: number; ribs?: boolean; color: string; skin: Skin; /** depth of the visible inside */ inside?: number; /** open front, radians left out */ gap?: number; lift?: number; /** the inside can be seen */ deep?: boolean }
/** the finished edge of a garment: hem, cuff, neckband, turned trouser end */
export function band(s: Sdf, o: BandOpts): Part {
  const up = new THREE.Vector3(...o.up).normalize(), e1 = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), e2 = new THREE.Vector3().crossVectors(e1, up);
  const c = new THREE.Vector3(...o.c), ins = o.inside ?? 0.012, L = o.lift ?? 0;
  const prof: [number, number][] = [[o.h, -0.003], [o.h - 0.002, o.t * 0.75], [o.h * 0.5, o.t], [0.004, o.t * 0.85], [-0.002, o.t * 0.2], [0.001, -ins * 0.6]]; if (o.deep) prof.push([o.h * 0.6, -ins]);
  const rows: V3[][] = prof.map(() => []), loop = !o.gap, m = loop ? o.n : o.n + 1;
  for (let i = 0; i < m; i++) {
    const a = loop ? (i / o.n) * Math.PI * 2 : Math.PI / 2 + o.gap! / 2 + (i / o.n) * (Math.PI * 2 - o.gap!);
    const v = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
    prof.forEach(([y, r], j) => {
      const q = c.clone().addScaledVector(up, y), R = reach(s, [q.x, q.y, q.z], [v.x, v.y, v.z]) + L + r + (o.ribs && j > 0 && j < 5 ? (i % 2 ? 0.0016 : -0.0016) : 0);
      q.addScaledVector(v, R); rows[j]!.push([q.x, q.y, q.z]);
    });
  }
  return sheet(rows, { loop, paint: o.ribs ? (_r, i) => (i % 2 ? o.color : tone(o.color, -0.1)) : o.color, skin: o.skin, dim: (r) => (r === 0 ? 0.25 : r === 5 ? 0.45 : r === 6 ? 0.75 : 0), probe: 2, face: (p) => { const v = new THREE.Vector3(...p).sub(c); v.addScaledVector(up, -v.dot(up)); return [v.x, v.y, v.z]; } });
}
/** round cord through points: piping, laces, draw strings, straps, soft rolls. r may change along the way */
export function cord(pts: V3[], r: number | number[], color: string, skin: Skin, o: { loop?: boolean; seg?: number; n?: number } = {}): Part {
  const k = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.loop, "centripetal"), n = o.n ?? pts.length, seg = o.seg ?? 5, rows: V3[][] = Array.from({ length: seg + 1 }, () => []);
  const F = k.computeFrenetFrames(n, !!o.loop), mid: V3[] = [];
  const rad = (t: number) => { if (typeof r === "number") return r; const f = t * (r.length - 1), a = Math.min(r.length - 2, Math.floor(f)); return r[a]! + (r[a + 1]! - r[a]!) * (f - a); };
  for (let i = 0; i < (o.loop ? n : n + 1); i++) {
    const p = k.getPoint(i / n), end = !o.loop && (i === 0 || i === n) ? 0.3 : 1; mid.push([p.x, p.y, p.z]);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, q = p.clone().addScaledVector(F.normals[i]!, Math.cos(a) * rad(i / n) * end).addScaledVector(F.binormals[i]!, Math.sin(a) * rad(i / n) * end); rows[j]!.push([q.x, q.y, q.z]); }
  }
  const pr = seg >> 1;
  return sheet(rows, { loop: o.loop, paint: color, skin, probe: pr, face: (q) => { const c = mid[rows[pr]!.findIndex((e) => e[0] === q[0] && e[1] === q[1] && e[2] === q[2])] ?? mid[0]!; return [q[0] - c[0], q[1] - c[1], q[2] - c[2]]; } });
}
/** point of the cloth seen from the front (dir 1) or the back (dir -1) */
export function front(s: Sdf, x: number, y: number, dir = 1): { p: V3; n: V3 } {
  let z = 0.34; for (let i = 0; i < 36; i++) { const d = s(x, y, z * dir); if (d < 0.0004) break; z -= d * 0.85; }
  z *= dir; const e = 0.003, n: V3 = [s(x + e, y, z) - s(x - e, y, z), s(x, y + e, z) - s(x, y - e, z), s(x, y, z + e) - s(x, y, z - e)], l = Math.hypot(...n) || 1;
  return { p: [x, y, z], n: [n[0] / l, n[1] / l, n[2] / l] };
}
export const lift = (q: { p: V3; n: V3 }, h: number): V3 => [q.p[0] + q.n[0] * h, q.p[1] + q.n[1] * h, q.p[2] + q.n[2] * h];
/** flat piece of cloth sewn on the front: lapel, pocket, moon, star. Outline in x, y seen from the front, counter-clockwise */
export function sewn(s: Sdf, shape: [number, number][], h: number, color: string, skin: Skin, o: { inset?: number; dir?: number } = {}): Part {
  const pts = shape.flatMap((p, i): [number, number][] => { const q = shape[(i + 1) % shape.length]!, k = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.034)); return Array.from({ length: k }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]); });
  const dir = o.dir ?? 1, inset = o.inset ?? 0.005, n = pts.length, V2 = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const inner = V2.map((p, i) => { const a = V2[(i + n - 1) % n]!, b = V2[(i + 1) % n]!, t = b.clone().sub(a).normalize(); return new THREE.Vector2(p.x - t.y * inset, p.y + t.x * inset); });
  const out: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }, c = new THREE.Color(color), lo = c.clone().multiplyScalar(0.8);
  const add = (p: V3, nn: V3, k: THREE.Color) => { out.pos.push(...p); out.nor.push(...nn); out.col.push(k.r, k.g, k.b); weigh(out, skin(...p)); };
  V2.forEach((p, i) => { const f = front(s, p.x, p.y, dir), q = inner[i]!, ox = p.x - q.x, oy = p.y - q.y, l = Math.hypot(ox, oy) || 1, nn: V3 = [f.n[0] * 0.5 + (ox / l) * 0.85, f.n[1] * 0.5 + (oy / l) * 0.85, f.n[2] * 0.5]; add(lift(f, -0.004), nn, lo); add(lift(f, h * 0.65), nn, c); });
  inner.forEach((p) => { const f = front(s, p.x, p.y, dir); add(lift(f, h), f.n, c); });
  const tri = (a: number, b: number, d: number) => (dir > 0 ? out.idx.push(a, b, d) : out.idx.push(a, d, b));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(i * 2, j * 2, j * 2 + 1); tri(i * 2, j * 2 + 1, i * 2 + 1); tri(i * 2 + 1, j * 2 + 1, 2 * n + j); tri(i * 2 + 1, 2 * n + j, 2 * n + i); }
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(inner, []) as [number, number, number][]) tri(2 * n + a, 2 * n + b, 2 * n + d);
  return out;
}
export function button(s: Sdf, x: number, y: number, r: number, color: string, skin: Skin): Part {
  const f = front(s, x, y), n = new THREE.Vector3(...f.n), a = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new THREE.Vector3().crossVectors(n, a), rows: V3[][] = [];
  for (const [q, h] of [[1, -0.002], [1, 0.55], [0.72, 0.75], [0.5, 0.5], [0, 0.45]] as const) rows.push(Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * Math.PI * 2, p = new THREE.Vector3(...f.p).addScaledVector(n, h * r * 0.9).addScaledVector(a, Math.cos(t) * r * q).addScaledVector(b, Math.sin(t) * r * q); return [p.x, p.y, p.z] as V3; }));
  return sheet(rows, { loop: true, paint: color, skin, face: () => f.n });
}
/** mirrored copy of a part (x → -x) with new weights */
export function twin(p: Part, skin: Skin): Part[] {
  const q: Part = { pos: p.pos.slice(), nor: p.nor.slice(), col: p.col.slice(), si: [], sw: [], idx: [] };
  for (let i = 0; i < q.pos.length; i += 3) { q.pos[i]! *= -1; q.nor[i]! *= -1; weigh(q, skin(q.pos[i]!, q.pos[i + 1]!, q.pos[i + 2]!)); }
  for (let i = 0; i < p.idx.length; i += 3) q.idx.push(p.idx[i]!, p.idx[i + 2]!, p.idx[i + 1]!);
  return [p, q];
}
/** cloth surface under a point, coming from above */
export function onTop(s: Sdf, x: number, z: number): { p: V3; n: V3 } {
  let y = 1.02; for (let i = 0; i < 48; i++) { const d = s(x, y, z); if (d < 0.0004) break; y -= Math.max(d * 0.8, 0.0008); }
  const e = 0.004, n: V3 = [s(x + e, y, z) - s(x - e, y, z), s(x, y + e, z) - s(x, y - e, z), s(x, y, z + e) - s(x, y, z - e)], l = Math.hypot(...n) || 1;
  return { p: [x, y, z], n: [n[0] / l, n[1] / l, n[2] / l] };
}
const NECK: V3 = [0, 0, -0.004];
/** collar lying on the shoulders: r0 opening radius, w width, gap = opening in radians (front, or centred at `at`) */
export const collar = (s: Sdf, o: Parameters<typeof collarNow>[1]): Part => shape(() => collarNow(s, o));
function collarNow(s: Sdf, o: { r0: number; w: number; gap: number; color: string; skin: Skin; edge?: string; point?: number; n?: number; thick?: number; at?: number }): Part {
  const y0 = (a: number) => onTop(s, NECK[0] + Math.cos(a) * o.r0, NECK[2] + Math.sin(a) * o.r0 * 0.97).p[1], n = o.n ?? 18, th = o.thick ?? 1, rows: V3[][] = Array.from({ length: 9 }, () => []), mid = o.at ?? Math.PI / 2;
  for (let i = 0; i <= n; i++) {
    const a = mid + o.gap / 2 + (i / n) * (Math.PI * 2 - o.gap), e = Math.min(i, n - i) / n, w = o.w + (o.point ?? 0.01) * (1 - ramp(0, 0.14, e));
    ([[-0.006, -0.008], [0, 0.007], [0.007, 0.0135], [w * 0.5, 0.0115], [w - 0.011, 0.0098], [w - 0.011, 0.0098], [w - 0.003, 0.0085], [w, 0.003], [w - 0.002, -0.004]] as const).forEach(([r, h], j) => {
      // where the shoulders fall off steeply the collar turns down with them instead of growing long
      let k = o.r0 + r, q = onTop(s, NECK[0] + Math.cos(a) * k, NECK[2] + Math.sin(a) * k * 0.97); if (Math.sin(a) < 0.5) for (let g = 0; g < 12 && y0(a) - q.p[1] > Math.max(0.004, r) * 1.02; g++) { k -= Math.max(0.0006, (k - o.r0) * 0.09); q = onTop(s, NECK[0] + Math.cos(a) * k, NECK[2] + Math.sin(a) * k * 0.97); }
      rows[j]!.push(lift(q, h * (h > 0 ? th : 1)));
    });
  }
  return sheet(rows, { paint: (r) => (o.edge && r >= 5 ? o.edge : o.color), skin: o.skin, dim: (r) => (r === 0 ? 0.6 : r === 1 ? 0.25 : r === 8 ? 0.35 : 0), probe: 3, face: () => [0, 1, 0] });
}
/** skin that shows inside a round neckline: laid on the cloth, in the shadow of the ring */
export const bare = (s: Sdf, r0: number, skin: Skin, h = 0.003): Part => {
  const rows = [r0 + 0.002, r0 - 0.008, r0 - 0.022, 0.05].map((r) => Array.from({ length: 18 }, (_, i): V3 => { const a = (i / 18) * Math.PI * 2; return lift(onTop(s, Math.cos(a) * r, NECK[2] + Math.sin(a) * r * 0.97), h); }));
  return sheet(rows, { loop: true, paint: SKIN, skin, dim: (r) => [0.45, 0.22, 0.12, 0.25][r]!, probe: 1, face: () => [0, 1, 0] });
};
/** nearest point of the cloth */
export function settle(s: Sdf, p: V3, h: number): V3 {
  const e = 0.003, q: V3 = [...p]; let n: V3 = [0, 0, 1];
  for (let i = 0; i < 8; i++) { const d = s(...q); n = [s(q[0] + e, q[1], q[2]) - s(q[0] - e, q[1], q[2]), s(q[0], q[1] + e, q[2]) - s(q[0], q[1] - e, q[2]), s(q[0], q[1], q[2] + e) - s(q[0], q[1], q[2] - e)]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; q[0] -= n[0] * d * 0.9; q[1] -= n[1] * d * 0.9; q[2] -= n[2] * d * 0.9; }
  return lift({ p: q, n }, h);
}
/** ribbed or plain ring around a round neckline */
export const neckRing = (s: Sdf, r0: number, t: number, color: string, skin: Skin, n = 22): Part => cord(Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2; return lift(onTop(s, Math.cos(a) * r0, NECK[2] + Math.sin(a) * r0 * 0.97), t * 0.35); }), t, color, skin, { loop: true, n, seg: 5 });

/* ---------------- cloth volumes ---------------- */
export interface Ctx { k: Build; d: Dims; s: ReturnType<typeof shapeOf>; T: Sdf; A: Sdf; L: Sdf; F: Sdf; body: Sdf; top: Skin; leg: Skin; head: Skin }
/** like skinTop, but the cloth below the hips only half follows the thighs and never tears between them: the hem keeps its line in every step */
const hang = (d: Dims): Skin => { const f = skinTop(d); return (x, y, z) => { const w = f(x, y, z), low = w[3]![1] + w[4]![1] + w[5]![1], th = 0.42 * (1 - ramp(d.hip - 0.12, d.hip + 0.01, y)), l = ramp(-0.13, 0.13, x); w[3]![1] = low * (1 - th); w[4]![1] = low * th * l; w[5]![1] = low * th * (1 - l); return w; }; };
const ctxs = new Map<Build, Ctx>();
export const ctx = (k: Build): Ctx => {
  let c = ctxs.get(k);
  if (!c) { const d = DIMS[k], T = torsoSdf(k), A = armSdf(k), L = legSdf(k), F = footSdf(k); ctxs.set(k, (c = { k, d, s: shapeOf(k), T, A, L, F, body: blend(0.025, T, A, L, F), top: hang(d), leg: skinLeg(d), head: rigid("head") })); }
  return c;
};
const armDir: V3 = [Math.sin(REST), -Math.cos(REST), 0];
/** cloth thickness from neck to hem */
export const drape = (sh: number, ch: number, hm: number) => (_x: number, y: number) => { const a = ramp(0.6, 0.78, y), b = ramp(0.82, 0.9, y), n = ramp(0.925, 0.965, y); return (hm + (ch - hm) * a + (sh - ch) * b) * (1 - n) + 0.004 * n; };
export interface TopOpts { g: (x: number, y: number, z: number) => number; hem: number; sleeve: number; loose: [number, number, number]; /** radius of the neck opening */ neck?: number; color: string; cell?: number; carve?: Sdf[] }
export interface Top { part: Part; /** the cloth without its openings */ raw: Sdf; sdf: Sdf; /** the sleeves alone, without the trunk */ sleeve: Sdf; cuffAt: V3; cuffUp: V3; hem: number }
export function shirt(c: Ctx, o: TopOpts): Top {
  const { d, s } = c, [r0, r1, r2] = o.loose, end = d.upper + d.fore;
  const sleeve = mirror(blend(0.03, limb(armPoint(d, 1, -0.015), armPoint(d, 1, d.upper), s.arm + 0.004 + r0, s.elbow + r1), limb(armPoint(d, 1, d.upper), armPoint(d, 1, end + 0.05), s.elbow + r1, s.wrist + r2)));
  // over the hips the cloth is cut wide enough for the trousers below it
  const seat = blend(0.07, c.T, egg([0, d.hip - 0.035, 0.002], [d.hipX + s.thigh + 0.012, 0.12, s.thigh + 0.034]));
  const cuffAt = armPoint(d, 1, o.sleeve), trunk = grow(seat, o.g), raw = blend(0.045, trunk, sleeve), short = blend(0.045, trunk, both(0.006, sleeve, mirror(half(cuffAt, armDir))));
  const hole = limb([0, d.shoulderY + 0.03, NECK[2]], [0, 1.2, NECK[2]], o.neck ?? 0.01);
  const sdf0 = both(0.006, short, half([0, o.hem, 0], [0, -1, 0]), half([0, 0.99, 0], [0, 1, 0])), sdf = o.neck || o.carve ? cut(0.006, sdf0, ...(o.neck ? [hole] : []), ...(o.carve ?? [])) : sdf0;
  const cell = o.cell ?? 0.031, X = cell * Math.ceil((cuffAt[0] + 0.075) / cell);
  return { part: slim(flatRim(mesh({ sdf, from: [-X, o.hem - 0.03, -0.2], to: [X, 1.0, 0.2], cell, paint: o.color, skin: c.top, hide: blend(0.02, c.T, c.A), hideDepth: 0.007, occluder: blend(0.02, sdf, c.L), shade: 0.5 }), raw), 0.42), raw, sdf, sleeve, cuffAt, cuffUp: [-armDir[0], -armDir[1], 0], hem: o.hem };
}
export const cuffs = (c: Ctx, t: Top, h: number, th: number, color: string, o: Partial<BandOpts> = {}) => {
  // cuffs belong to the arm alone, also where they brush against the chest
  const skin: Skin = (x, y, z) => { const w = c.top(x, y, z), a = w[6]![1] + w[7]![1] + w[8]![1]; return a > 0.05 ? w.slice(6) : [[w[6]![0], 1]]; };
  return twin(band(grow(t.sleeve, 0.0015), { c: t.cuffAt, up: t.cuffUp, h, t: th, n: 11, color, skin, inside: 0.01, deep: true, ...o }), skin);
};
export const hem = (c: Ctx, t: Top, h: number, th: number, color: string, o: Partial<BandOpts> = {}) => band(t.raw, { c: [0, t.hem, 0], up: [0, 1, 0], h, t: th, n: 24, color, skin: c.top, ...o });

/** arm between the sleeve and the hand */
export const armSkin = (c: Ctx, from: number): Part => slim(mesh({ sdf: both(0.004, c.A, mirror(half(armPoint(c.d, 1, from), [-armDir[0], -armDir[1], 0]))), from: [-0.45, c.d.shoulderY - 0.33, -0.06], to: [0.45, c.d.shoulderY + 0.05, 0.06], cell: 0.026, paint: SKIN, skin: c.top, shade: 0.35 }), 0.5);

export interface PantsOpts { g: number; hem: number; loose: [number, number, number]; color: string; cell?: number; waist?: number; /** what hides this cloth, e.g. the long top above it */ over?: Sdf }
export function trousers(c: Ctx, o: PantsOpts) {
  // shorts hang from the thigh alone, so that a bent knee never pulls their hem along
  const { d, s } = c, skin: Skin = o.hem > d.knee ? (x, y, z) => c.leg(x, Math.max(y, d.knee + 0.06), z) : c.leg, [a, b, e] = o.loose, W = o.waist ?? d.hip + 0.048, xk = d.hipX + 0.004, xh = d.hipX + 0.006;
  const leg = mirror(blend(0.04, limb([d.hipX, d.hip, 0], [xk, d.knee, 0.004], s.thigh + a, s.knee + b), limb([xk, d.knee, 0.004], [xh, 0.03, -0.006], s.knee + b, s.ankle + e), egg([xk, d.knee - 0.085, -0.014], [s.knee + 0.007, 0.095, s.knee + 0.007])));
  const raw = blend(0.035, both(0.02, grow(c.T, o.g), half([0, W, 0], [0, 1, 0])), leg);
  const sdf = both(0.006, raw, half([0, o.hem, 0], [0, -1, 0])), cell = o.cell ?? 0.033, X = cell * Math.ceil(0.2 / cell);
  const part = slim(flatRim(mesh({ sdf, from: [-X, o.hem - 0.03, -0.17], to: [X, W + 0.04, 0.18], cell, paint: o.color, skin, hide: o.over ?? c.body, hideDepth: 0.006, shade: 0.45 }), raw), 0.42);
  const own: Sdf = (x, y, z) => Math.max(leg(x, y, z), 0.004 - x); // never reaches over to the other leg
  const ends = (h: number, t: number, color: string, extra: Partial<BandOpts> = {}) => twin(band(own, { c: [xh, o.hem, -0.004], up: [0, 1, 0], h, t, n: 12, color, skin, inside: 0.012, deep: true, ...extra }), skin);
  return { part, sdf, raw, leg, ends };
}
export const calfSkin = (c: Ctx, from: number, to: number, color = SKIN, g = 0, cell = 0.025): Part => slim(mesh({ sdf: both(0.004, grow(blend(0.02, c.L, c.F), g), half([0, from, 0], [0, 1, 0]), half([0, to, 0], [0, -1, 0])), from: [-cell * Math.ceil(0.15 / cell), to - 0.03, -0.09], to: [0.17, from + 0.03, 0.14], cell, paint: color, skin: footSkin(c), shade: 0.35 }), 0.5);

/* ---------------- shoes ---------------- */
export type ShoeStyle = "slipper" | "sneaker" | "trainer" | "dress";
/** shoes sit on the foot alone, so that a stretched or bent ankle never pulls them out of shape */
export const shoeSkin = (c: Ctx, top = 0.066): Skin => (x, y, z) => c.leg(x, Math.min(y, top), z);
/** socks and bare feet: the instep belongs to the foot, only the shaft follows the shin */
const footSkin = (c: Ctx): Skin => (x, y, z) => c.leg(x, y - ramp(-0.005, 0.045, z) * 0.055 * (1 - ramp(0.12, 0.2, y)), z);
export function shoes(c: Ctx, style: ShoeStyle, color: string, sole: string, trim: string): Part[] {
  const X = c.d.hipX, high = style === "sneaker" ? 0.108 : style === "trainer" ? 0.094 : style === "dress" ? 0.09 : 0.084, narrow = style === "dress" ? 0.9 : style === "slipper" ? 1.1 : 1, w = (r: number) => r * narrow, out: Part[] = [];
  const up = move(blend(0.028,
    limb([0, 0.046, -0.036], [0, 0.047, 0.0], w(0.047), w(0.045)), limb([0, 0.045, 0.0], [0.002, 0.036, 0.085], w(0.043), w(0.037)),
    egg([0.003, 0.034, style === "dress" ? 0.108 : 0.1], [w(0.045), style === "slipper" ? 0.04 : 0.031, style === "dress" ? 0.052 : 0.047]),
    limb([0, 0.05, -0.022], [0, high, -0.012], w(0.047), w(0.045))), [X, 0, 0]);
  const H = style === "sneaker" ? 0.028 : style === "trainer" ? 0.03 : style === "slipper" ? 0.022 : 0.02, K: V3 = [X, 0.036, 0.016], N = 18;
  // directions that split the outline into pieces of equal length: a long toe gets as many corners as it needs. 0 = outside, a quarter turn = toe
  const at = (a: number, e: number, l = 0): V3 => { const v: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], r = reach(up, K, v) + l; return [K[0] + v[0] * r, K[1] + v[1] * r, K[2] + v[2] * r]; };
  const fine = Array.from({ length: 145 }, (_, i) => (i / 144) * Math.PI * 2), pts = fine.map((q) => at(q, 0)), len = [0]; for (let i = 1; i < 145; i++) len.push(len[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![2] - pts[i - 1]![2]));
  const turn = (u: number) => { const L = (u - Math.floor(u)) * len[144]!; let i = 1; while (i < 144 && len[i]! < L) i++; return fine[i - 1]! + (fine[i]! - fine[i - 1]!) * ((L - len[i - 1]!) / (len[i]! - len[i - 1]! || 1)); }, A = Array.from({ length: N }, (_, i) => turn(i / N));
  /** elevation at which the direction a crosses a height (or any plane) */
  const until = (a: number, f: (p: V3) => number, lo = -0.5, hi = 1.5) => { for (let k = 0; k < 15; k++) { const m = (lo + hi) / 2; if (f(at(a, m)) < 0) lo = m; else hi = m; } return lo; };
  const face = (p: V3): V3 => [p[0] - K[0], p[1] - K[1], p[2] - K[2]], skin = shoeSkin(c, style === "slipper" ? 0.05 : 0.066), base = (a: number) => until(a, (p) => p[1] - (H - 0.011));
  const slip = style === "slipper", rim = (p: V3) => p[1] - high + Math.min(0.055, p[2] + 0.012) * 0.28, capped = (p: V3) => p[2] - 0.092 - Math.abs(p[0] - X) * 0.55;
  if (slip) { // open at the heel: only the front half is covered
    const G = 15, Q = 4, S = Array.from({ length: G }, (_, i) => Math.PI / 2 + (i / (G - 1) - 0.5) * 3.2), y1 = (a: number) => until(a, (p) => 0.036 - p[2] + (p[1] - 0.03) * 0.3 > 0 ? 1 : -1, base(a), 1.45);
    const rows = Array.from({ length: Q + 1 }, (_, r) => S.map((a) => at(a, base(a) + (y1(a) - base(a)) * (r / Q))));
    out.push(sheet(rows, { paint: color, skin, probe: 1, face, dim: () => 0 }));
    const edge = S.map((a) => at(a, y1(a), 0.0008)); out.push(cord(edge, 0.0078, trim, skin, { n: 16, seg: 5 }));
  } else {
    const Q = 5, top = A.map((a) => until(a, rim)), rows = Array.from({ length: Q + 1 }, (_, r) => A.map((a, i) => { const e = base(a) + (top[i]! - base(a)) * (r / Q), p = at(a, e); return style !== "dress" && capped(p) > 0.004 ? at(a, e, -0.012) : p; }));
    out.push(sheet(rows, { loop: true, paint: color, skin, probe: 1, face }));
    // padded collar around the ankle
    out.push(cord(A.filter((_, i) => i % 2 === 0).map((a) => at(a, until(a, rim), -0.002)), style === "dress" ? 0.0042 : 0.0068, style === "dress" ? tone(color, -0.25) : trim, skin, { loop: true, n: 11, seg: 4 }));
    out.push(sheet([0, 1].map((j) => A.filter((_, i) => i % 2 === 0).map((a): V3 => { const p = at(a, until(a, rim), -0.002); return j ? [p[0] + (X - p[0]) * 0.35, p[1] - 0.014, p[2] + (-0.012 - p[2]) * 0.35] : p; })), { loop: true, paint: tone(trim, -0.3), skin, probe: 0, face: () => [0, 1, 0] }));
  }
  // sole: a rounded slab that follows the shoe's outline
  const th = style === "dress" ? 0.0045 : slip ? 0.005 : 0.007, grip = (z: number) => (style === "trainer" ? ramp(0.08, 0.16, z) * 0.006 : 0), prof: [number, number][] = [[0.0, -0.01], [0.002, th * 0.5], [H * 0.5, th], [H - 0.001, th * 0.8], [H + 0.001, slip ? -0.012 : -0.011]];
  const rows = prof.map(([y, t]) => A.map((a): V3 => { const v: V3 = [Math.cos(a), 0, Math.sin(a)], r = reach(up, K, v) + t; return [K[0] + v[0] * r, y + grip(K[2] + v[2] * r), K[2] + v[2] * r]; }));
  if (slip) rows.push(A.map((a): V3 => [X, H + 0.0005, K[2] + Math.sin(a) * 0.05]));
  out.push(sheet(rows, { loop: true, paint: (r) => (slip && r > 3 ? tone(color, 0.35) : sole), skin, dim: (r) => (r === 0 ? 0.3 : 0), probe: 2, face: (p) => [p[0] - X, 0, p[2] - K[2]] }));
  const top = (z: number, x: number, q: number): V3 => { let y = 0.13; for (let i = 0; i < 26; i++) { const e = up(X + x, y, z); if (e < 0.0005) break; y -= e * 0.85; } return [X + x, y + q, z]; };
  if (style === "dress") for (const z of [0.044, 0.06]) out.push(cord([-0.016, 0, 0.016].map((x) => top(z + Math.abs(x) * 0.3, x, 0.0015)), 0.0032, tone(color, -0.35), skin, { seg: 3, n: 3 }));
  if (style === "sneaker" || style === "trainer") {
    // toe cap, tongue with laces, side stripe: shells on the same surface, a hair above it
    const G = 9, S = Array.from({ length: G }, (_, i) => Math.PI / 2 + (i / (G - 1) - 0.5) * 2.0), end = (a: number) => until(a, (p) => (capped(p) < 0 ? 1 : -1), base(a), 1.45), l = (i: number, r: number, R: number) => (i === 0 || i === G - 1 || r === R ? -0.003 : 0.0036);
    out.push(sheet(Array.from({ length: 6 }, (_, r) => S.map((a, i) => at(a, base(a) + Math.max(0.05, end(a) - base(a)) * Math.min(1, r / 4), l(i, r, 5)))), { paint: trim, skin, probe: 2, face }));
    out.push(sheet([-0.0205, -0.017, 0, 0.017, 0.0205].map((x, i) => [0.082, 0.066, 0.05, 0.036, 0.026].map((z) => top(z, x, i % 4 ? 0.0032 : -0.002))), { paint: tone(trim, style === "sneaker" ? 0 : 0.35), skin, probe: 2, face: () => [0, 1, 0.3] }));
    for (const z of [0.045, 0.061, 0.077]) out.push(cord([-0.022, 0, 0.022].map((x) => top(z + Math.abs(x) * 0.3, x, 0.0052)), 0.0036, sole, skin, { seg: 3, n: 3 }));
    if (style === "trainer") for (const q of [0, Math.PI]) { const f = (a: number) => (q ? Math.PI - a : a); out.push(cord([[0.62, 0.1], [0.1, 0.32], [-0.5, 0.62]].map(([a, e]) => at(f(a!), e!, 0.0012)), [0.0035, 0.0062, 0.0062], sole, skin, { seg: 4, n: 4 })); }
  }
  return out.flatMap((q) => twin(q, skin));
}
/** a sock: the whole foot, or only what shows above a shoe (from = lowest point) */
const sock = (c: Ctx, top: number, color = "#fbf6ec", from = 0.02, whole = false): Part[] => {
  const cell = 0.026, m = whole ? 0.158 : from > 0.04 ? 0.07 : 0.05;
  return [slim(mesh({ sdf: both(0.004, grow(blend(0.02, c.L, c.F), 0.005), half([0, top, 0], [0, 1, 0]), half([0, whole ? -0.05 : from, 0], [0, -1, 0])), from: [-cell * 6, whole ? -0.02 : from - 0.02, -0.1], to: [cell * 6.5, top + 0.03, m], cell, paint: whole ? (_x, y, z) => (z > 0.095 || (z < -0.035 && y < 0.05) ? tone(color, -0.1) : color) : color, skin: footSkin(c), shade: 0.3 }), 0.6)];
};

/* ---------------- hats ---------------- */
const onHead = (c: Ctx, s: Sdf) => move(s, [0, c.d.head, 0]);
const H3 = (c: Ctx, p: V3): V3 => [p[0], p[1] + c.d.head, p[2]];
/** a hat's crown as an even grid from its edge plane up to the top */
function crownSheet(c: Ctx, s: Sdf, C: V3, line: Sdf, color: string, N: number, K: number): Part {
  const rows: V3[][] = Array.from({ length: K + 1 }, () => []);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, at = (e: number): V3 => { const v: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e)], r = reach(s, C, v); return [C[0] + v[0] * r, C[1] + v[1] * r, C[2] + v[2] * r]; };
    let lo = -0.9, hi = 1.3; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (line(...at(m)) > 0) lo = m; else hi = m; }
    for (let r = 0; r <= K; r++) rows[r]!.push(H3(c, at(hi + (Math.PI / 2 - hi) * (r / K))));
  }
  const o = H3(c, C); return sheet(rows, { loop: true, paint: color, skin: c.head, dim: () => 0, probe: 1, face: (p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]] });
}
/** hair is pressed flat where a hat covers it: it stays below the edge or just inside the crown */
const press = (crown: Sdf, line: Sdf) => (hair: Sdf): Sdf => (x, y, z) => Math.max(hair(x, y, z), crown(x, y, z) + 0.009 - 1.5 * Math.max(0, line(x, y, z) + 0.002));
interface Hat { parts: Part[]; press: (hair: Sdf) => Sdf }
function cap(c: Ctx, main: string, dark: string): Hat {
  // crown close to the head, front panels a little higher and steeper;
  // 小鼠's yellow cap is cut to her smaller head, edge above the brow
  const tuan = c.k === "tuan", edge = tuan ? 0.083 : 0.106;
  const crown = tuan
    ? blend(0.07, egg([0, 0.05, -0.014], [0.214, 0.204, 0.22]), egg([0, 0.125, 0.062], [0.142, 0.115, 0.125]))
    : blend(0.055, egg([0, 0.046, -0.012], [0.172, 0.164, 0.178]), egg([0, 0.118, 0.05], [0.112, 0.094, 0.1]));
  const line = half([0, edge, 0], [0, -1, 0.2]), C: V3 = [0, edge + 0.002, -0.012], out: Part[] = [];
  out.push(crownSheet(c, crown, C, line, main, 26, 7));
  out.push(band(onHead(c, crown), { c: H3(c, [0, edge, 0]), up: [0, 1, -0.2], h: 0.018, t: 0.0032, n: 26, color: tone(main, -0.1), skin: c.head, inside: 0.016 }));
  // brim: only at the front, long in the middle, its sides bent down
  const M = 14, K = 4, A = 1.08, topR: V3[][] = [], botR: V3[][] = [];
  for (let r = 0; r <= K; r++) { topR.push([]); botR.push([]); for (let i = 0; i <= M; i++) {
    const q = (i / M - 0.5) * 2, a = q * A, u = r / K, v: V3 = [Math.sin(a), 0, Math.cos(a)];
    let y0 = edge + 0.032; for (let k = 0; k < 4; k++) { const R = reach(crown, [0, y0, -0.012], v); y0 = edge + 0.2 * (v[2] * R - 0.012); }
    const R = reach(crown, [0, y0, -0.012], v) - 0.006, x0 = v[0] * R, z0 = v[2] * R - 0.012, reachOut = Math.max(0, 1 - q * q) ** 0.42, ext = 0.002 + (tuan ? 0.146 : 0.086) * reachOut * u, x = x0 * (1 + 0.05 * u * reachOut), z = z0 + ext, drop = ((x / 0.18) ** 2 * (tuan ? 0.05 : 0.032) + (tuan ? 0.016 : 0.008) * u) * u * reachOut, t = 0.0062 * (r === K ? 0.1 : 1);
    topR[r]!.push(H3(c, [x, y0 + 0.004 - drop + t, z])); botR[r]!.push(H3(c, [x, y0 + 0.004 - drop - t, z])); } }
  out.push(sheet([...topR, ...botR.reverse()], { paint: dark, skin: c.head, dim: (r) => (r > K ? 0.2 : 0), probe: 2, face: () => [0, 1, 0] }));
  const topY = C[1] + reach(crown, C, [0, 1, 0]), knob: V3[][] = ([[0.016, -0.004], [0.0155, 0.005], [0.009, 0.0095], [0, 0.0105]] as const).map(([r, y]) => Array.from({ length: 10 }, (_, i): V3 => { const a = (i / 10) * Math.PI * 2; return H3(c, [Math.cos(a) * r, topY + y, C[2] + Math.sin(a) * r]); }));
  out.push(sheet(knob, { loop: true, paint: dark, skin: c.head, probe: 1, face: (p) => [p[0], 0.2, p[2] - C[2]] }));
  // stitched seams between the panels
  for (const a of [0, Math.PI / 3, (Math.PI * 2) / 3]) out.push(cord(Array.from({ length: 9 }, (_, i): V3 => { const q = -1.36 + (i / 8) * 2.72, v: V3 = [Math.sin(a) * Math.sin(q), Math.cos(q), Math.cos(a) * Math.sin(q)], r = reach(crown, C, v) + 0.0002; return H3(c, [v[0] * r, C[1] + v[1] * r, C[2] + v[2] * r]); }), 0.0027, tone(main, -0.16), c.head, { seg: 3, n: 12 }));
  return { parts: out, press: press(crown, line) };
}
function nightcap(c: Ctx, main: string, gold: string): Hat {
  // 小鼠's head is smaller: her cap is cut close to the head, not tuan-sized
  const t = c.k === "tuan", dome = t ? egg([0, 0.05, -0.014], [0.218, 0.202, 0.223]) : egg([0, 0.042, -0.012], [0.186, 0.174, 0.192]), line = half([0, t ? 0.075 : 0.062, 0], [0, -1, 0.22]);
  // 小團's falls over to the side, 小鼠's goes up between the ears and folds to the back
  const tail = t ? strand([[0.0, 0.17, -0.03], [0.05, 0.285, -0.05], [0.15, 0.285, -0.075], [0.235, 0.2, -0.09], [0.272, 0.1, -0.095]], [0.13, 0.092, 0.07, 0.052, 0.034], 9)
    : strand([[0.0, 0.128, -0.035], [0.0, 0.196, -0.072], [0.03, 0.21, -0.145], [0.076, 0.156, -0.212], [0.106, 0.076, -0.234]], [0.098, 0.07, 0.057, 0.042, 0.029], 9);
  const tip: V3 = t ? [0.288, 0.045, -0.098] : [0.12, 0.03, -0.243], crown = blend(0.05, both(0.01, dome, line), tail), hi: V3 = t ? [0.34, 0.41, 0.25] : [0.23, 0.36, 0.22], lo: V3 = t ? [-0.26, 0.02, -0.27] : [-0.22, 0.015, -0.3];
  const parts = [
    slim(mesh({ sdf: onHead(c, crown), from: H3(c, lo), to: H3(c, hi), cell: 0.034, paint: main, skin: c.head, hide: onHead(c, egg([0, 0.02, -0.01], [0.2, 0.2, 0.2])), hideDepth: 0.004, shade: 0.5 }), 0.36),
    band(onHead(c, dome), { c: H3(c, [0, t ? 0.062 : 0.052, 0]), up: [0, 1, -0.22], h: t ? 0.046 : 0.038, t: t ? 0.013 : 0.011, n: 28, ribs: true, color: "#f3ecff", skin: c.head, inside: 0.02 }),
    slim(mesh({ sdf: onHead(c, (x, y, z) => ball(tip, t ? 0.047 : 0.04)(x, y, z) + Math.sin(x * 120) * Math.sin(y * 120) * Math.sin(z * 120) * 0.005), from: H3(c, [tip[0] - 0.065, tip[1] - 0.065, tip[2] - 0.065]), to: H3(c, [tip[0] + 0.065, tip[1] + 0.065, tip[2] + 0.065]), cell: 0.026, paint: gold, skin: c.head, shade: 0.3 }), 0.8),
  ];
  return { parts, press: press(dome, line) };
}
function headband(c: Ctx, color: string, stripe: string): Part[] {
  const t = c.k === "tuan", hair = blend(t ? 0.03 : 0.055, hairSdf[c.k], egg([0, 0.012, -0.008], t ? [0.19, 0.19, 0.19] : [0.2, 0.196, 0.201])), S = onHead(c, grow(hair, t ? -0.002 : 0.0012)), up: V3 = [0, 1, -0.42];
  const base = band(S, { c: H3(c, [0, 0.055, 0]), up, h: 0.048, t: 0.009, n: 24, color, skin: c.head, inside: 0.008 }), n = 24, row = (r: number, l: number) => Array.from({ length: n }, (_, i): V3 => { const q = (r * n + i) * 3; return [base.pos[q]! + base.nor[q]! * l, base.pos[q + 1]! + base.nor[q + 1]! * l, base.pos[q + 2]! + base.nor[q + 2]! * l]; });
  const A = row(1, 0), M = row(2, 0.0022), B = row(3, 0), mixP = (p: V3[], q: V3[], k: number) => p.map((e, i): V3 => [e[0] + (q[i]![0] - e[0]) * k, e[1] + (q[i]![1] - e[1]) * k, e[2] + (q[i]![2] - e[2]) * k]);
  return [
    base, sheet([mixP(M, A, 0.34), M, mixP(M, B, 0.3)], { loop: true, paint: stripe, skin: c.head, probe: 1, face: (p) => [p[0], 0, p[2]] }),
  ];
}

/* ---------------- shapes for appliqués ---------------- */
const star = (x: number, y: number, r: number, turn = 0): [number, number][] => Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + turn + (i / 10) * Math.PI * 2, q = i % 2 ? r * 0.52 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
const moon = (x: number, y: number, r: number): [number, number][] => {
  const o: [number, number][] = []; for (let i = 0; i <= 10; i++) { const a = 0.75 + (i / 10) * (Math.PI * 2 - 1.9); o.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  for (let i = 1; i < 7; i++) { const a = -0.95 - (i / 7) * (Math.PI * 2 - 2.05) ; o.push([x + r * 0.46 + Math.cos(a) * r * 0.74, y + r * 0.1 + Math.sin(a) * r * 0.74]); } return o;
};
const flipX = (p: [number, number][]): [number, number][] => p.map(([x, y]): [number, number] => [-x, y]).reverse();

/* ---------------- the wardrobe ---------------- */
const hands = (c: Ctx) => handParts(c.k, SKIN, 0.0135).map((p) => slim(p, 0.5));
const pair = (f: (m: (p: [number, number][]) => [number, number][]) => Part): Part[] => [f((p) => p), f(flipX)];
const heart = (x: number, y: number, r: number): [number, number][] => Array.from({ length: 16 }, (_, i) => { const t = -(i / 16) * Math.PI * 2 + Math.PI; return [x + r * 0.0625 * 16 * Math.sin(t) ** 3, y + r * 0.0625 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
export type Feet = "shoes" | "socks" | "bare";
/** what is on the feet; `usual` are the outfit's own socks and shoes */
const feet = (c: Ctx, f: Feet, top: number, color: string, usual: () => Part[]): Part[] => (f === "shoes" ? usual() : f === "socks" ? sock(c, top, color, 0, true) : [calfSkin(c, top, -0.02)]);
function home(c: Ctx, f: Feet): Dressed {
  const t = c.k === "tuan", main = t ? "#5b7fa6" : "#e58aa5", d = c.d, end = d.upper + d.fore - 0.014, rib = tone(main, -0.08);
  const top = shirt(c, { g: t ? drape(0.012, 0.018, 0.016) : drape(0.014, 0.022, 0.026), hem: t ? 0.53 : 0.515, sleeve: end, loose: [0.008, 0.015, 0.018], color: main });
  const legs = trousers(c, { g: 0.012, hem: 0.085, loose: [0.009, 0.011, 0.019], color: "#5a4632" });
  const out: Part[] = [top.part, bare(top.raw, 0.078, c.top), ...hands(c), legs.part, ...legs.ends(0.026, 0.006, tone("#5a4632", 0.12)), ...feet(c, f, 0.13, "#fbf6ec", () => [...sock(c, 0.12), ...shoes(c, "slipper", t ? "#4a4a55" : "#e58aa5", t ? "#8d8d98" : "#fdeff2", t ? "#6d6d7a" : "#fbd3dd")])];
  out.push(hem(c, top, 0.036, 0.006, rib, { ribs: true, n: 28 }), ...cuffs(c, top, 0.034, 0.005, rib, { ribs: true, n: 12 }));
  out.push(neckRing(top.raw, 0.078, 0.007, t ? "#fbf3e6" : "#fff4f0", c.top, 18));
  if (t) {
    out.push(collar(top.raw, { r0: 0.064, w: 0.044, gap: 0.62, color: "#fbf3e6", skin: c.top, point: 0.012 }));
    out.push(sewn(top.raw, [[-0.015, 0.775], [0.015, 0.775], [0.015, 0.83], [0.015, 0.905], [-0.015, 0.905], [-0.015, 0.83]], 0.009, tone(main, 0.14), c.top, { inset: 0.003 }));
    for (const y of [0.88, 0.838, 0.796]) out.push(button(grow(top.raw, 0.0085), 0, y, 0.009, "#fbf3e6", c.top));
  } else {
    out.push(collar(top.raw, { r0: 0.064, w: 0.046, gap: 0.2, color: "#fff4f0", skin: c.top, point: -0.014 }));
    out.push(sewn(top.raw, heart(0, 0.785, 0.034), 0.006, "#fff4f0", c.top, { inset: 0.004 }));
  }
  return { parts: out, hat: false };
}
function outing(c: Ctx, f: Feet): Dressed {
  const t = c.k === "tuan", main = t ? "#3fa7c9" : "#f2c14e", dark = t ? "#2a7a99" : "#d9a03a", d = c.d, end = d.upper + d.fore - 0.018;
  const top = shirt(c, { g: t ? drape(0.016, 0.026, 0.022) : drape(0.016, 0.026, 0.034), hem: t ? 0.54 : 0.49, sleeve: end, loose: [0.012, 0.02, 0.026], color: main });
  const legs = trousers(c, { g: 0.012, hem: 0.1, loose: [0.009, 0.009, 0.014], color: "#3a4a6b" });
  const out: Part[] = [top.part, ...hands(c), legs.part, ...legs.ends(0.03, 0.006, tone("#3a4a6b", 0.22)), ...feet(c, f, 0.14, "#fbf6ec", () => [...sock(c, 0.17, "#fbf6ec", 0.066), ...shoes(c, "sneaker", t ? "#4a4a55" : "#e58aa5", "#fbf7f0", t ? "#fbf7f0" : "#fde3ea")])];
  const hat = cap(c, main, dark); out.push(...hat.parts);
  if (t) {
    // white tee in the open upper zip
    const V = (u: number, v: number, h: number): V3 => { const a = Math.PI / 2 - u * 0.6, A = front(top.raw, u * 0.005, 0.75).p, B = onTop(top.raw, Math.cos(a) * 0.088, NECK[2] + Math.sin(a) * 0.088 * 0.97).p, q = v * (1 + 0.12 * (1 - v)); return settle(top.raw, [A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * v, A[2] + (B[2] - A[2]) * v + 0.02 * v * (1 - v)], h); };
    out.push(sheet([-1.02, -0.6, 0, 0.6, 1.02].map((u) => Array.from({ length: 7 }, (_, i) => V(u, i / 6, 0.0035))), { paint: "#fbf7f0", skin: c.top, dim: (r) => (r === 0 || r === 4 ? 0.4 : 0.03), face: () => [0, 0.3, 1] }));
    out.push(bare(top.raw, 0.084, c.top, 0.0045), neckRing(top.raw, 0.086, 0.0068, "#ece6dc", c.top));
    const zip = Array.from({ length: 6 }, (_, i) => V(1, i / 5, 0.0035));
    out.push(...twin(cord(zip, 0.0064, "#f4efe6", c.top, { n: 7 }), c.top), cord([0.752, 0.69, 0.63, 0.572].map((y): V3 => lift(front(top.raw, 0, y), 0.0015)), 0.0062, "#f4efe6", c.top, { n: 5 }));
    out.push(sewn(grow(top.raw, 0.005), [[-0.006, 0.722], [0.006, 0.722], [0.0075, 0.742], [0.005, 0.756], [-0.005, 0.756], [-0.0075, 0.742]], 0.006, dark, c.top, { inset: 0.002 }));
    out.push(hem(c, top, 0.034, 0.004, dark, { ribs: true, n: 28 }), ...cuffs(c, top, 0.03, 0.003, dark, { ribs: true, n: 12 }));
    // hood: a soft roll around the neck, its bag hangs on the back
    const roll = [0.62, 0.95, 1.4, 1.9, 2.5, Math.PI].flatMap((q) => [q]), A = [...roll, ...roll.slice(0, -1).reverse().map((q) => Math.PI * 2 - q)].map((q) => q + Math.PI / 2);
    out.push(cord(A.map((a): V3 => { const b = Math.max(0, -Math.sin(a)), r = 0.086 + b * 0.022, p = onTop(top.raw, Math.cos(a) * r, Math.sin(a) * r); return lift(p, 0.008 + b * 0.012); }), [0.008, 0.017, 0.022, 0.025, 0.028, 0.03, 0.028, 0.025, 0.022, 0.017, 0.008], main, c.top, { n: 18, seg: 6 }));
    out.push(mesh({ sdf: cut(0.02, blend(0.03, egg([0, 0.872, -0.128], [0.108, 0.078, 0.044], [0.12, 0, 0]), egg([0, 0.82, -0.135], [0.06, 0.05, 0.034])), egg([0, 0.965, -0.128], [0.07, 0.05, 0.03])), from: [-0.144, 0.75, -0.21], to: [0.144, 0.99, -0.05], cell: 0.033, paint: (_x, y) => tone(main, -0.05 - 0.2 * ramp(0.9, 0.93, y)), skin: c.top, hide: c.T, hideDepth: -0.006, shade: 0.55 }));
    for (const q of [1, -1]) out.push(cord([[0.074, 0.893], [0.079, 0.86], [0.079, 0.825]].map(([x, y]): V3 => lift(front(top.raw, q * x!, y!), 0.004)), [0.0045, 0.0045, 0.0065], "#f4efe6", c.top, { n: 5, seg: 5 }));
  } else {
    out.push(bare(top.raw, 0.08, c.top), neckRing(top.raw, 0.08, 0.007, tone(main, 0.14), c.top, 18), collar(top.raw, { r0: 0.067, w: 0.052, gap: 0.42, color: tone(main, 0.14), skin: c.top, point: 0.01, thick: 1.15 }));
    out.push(sewn(top.raw, [[-0.017, 0.51], [0.017, 0.51], [0.017, 0.6], [0.017, 0.68], [0.017, 0.76], [0.017, 0.84], [0.017, 0.9], [-0.017, 0.9], [-0.017, 0.84], [-0.017, 0.76], [-0.017, 0.68], [-0.017, 0.6]], 0.009, tone(main, 0.12), c.top, { inset: 0.004 }));
    for (const y of [0.852, 0.762, 0.672, 0.582]) out.push(button(grow(top.raw, 0.0085), 0, y, 0.0145, "#8a5a3c", c.top));
    out.push(...pair((f) => sewn(top.raw, f([[0.047, 0.54], [0.08, 0.538], [0.112, 0.545], [0.114, 0.59], [0.114, 0.625], [0.08, 0.627], [0.045, 0.625], [0.045, 0.59]]), 0.007, main, c.top)), ...pair((f) => sewn(grow(top.raw, 0.006), f([[0.04, 0.607], [0.08, 0.599], [0.119, 0.607], [0.119, 0.635], [0.08, 0.637], [0.04, 0.635]]), 0.006, tone(main, 0.14), c.top)));
    out.push(hem(c, top, 0.02, 0.003, dark), ...cuffs(c, top, 0.032, 0.005, tone(main, 0.14)));
  }
  return { parts: out, hat: true, press: hat.press };
}
function sport(c: Ctx, f: Feet): Dressed {
  const t = c.k === "tuan", main = t ? "#93ad8a" : "#ff8fab", d = c.d, trim = "#fbf7f0", sl = t ? 0.122 : 0.112;
  const top = shirt(c, { g: t ? drape(0.012, 0.018, 0.018) : drape(0.011, 0.014, 0.012), hem: t ? 0.52 : 0.545, sleeve: sl, loose: [0.01, 0.024, 0.024], color: main });
  const out: Part[] = [top.part, bare(top.raw, 0.09, c.top), armSkin(c, sl - 0.03), ...hands(c), neckRing(top.raw, 0.09, 0.0085, trim, c.top), hem(c, top, 0.014, 0.002, tone(main, -0.1)), ...cuffs(c, top, 0.018, 0.0035, trim)];
  if (t) {
    const legs = trousers(c, { g: 0.013, hem: 0.395, loose: [0.012, 0.022, 0.022], color: "#2e2e36" });
    out.push(legs.part, ...legs.ends(0.016, 0.0035, "#50505c"), calfSkin(c, 0.45, 0.14, SKIN, 0, 0.028));
    for (const q of [1, -1]) out.push(cord([0.52, 0.47, 0.435, 0.4].map((y): V3 => { const r = reach(legs.leg, [d.hipX, y, 0], [1, 0, 0]); return [q * (d.hipX + r + 0.0005), y, 0]; }), 0.0065, trim, c.leg, { n: 4 }));
    for (const y of [0.0, 0.034]) out.push(sewn(top.raw, [[-0.032, 0.778 + y], [0.0, 0.754 + y], [0.032, 0.778 + y], [0.032, 0.795 + y], [0, 0.771 + y], [-0.032, 0.795 + y]], 0.004, trim, c.top, { inset: 0.003 }));
  } else {
    // running shorts over slim leggings
    const legs = trousers(c, { g: 0.006, hem: 0.2, loose: [0.004, 0.005, 0.009], color: "#2e2e36", waist: 0.57 }), sh = trousers(c, { g: 0.008, hem: 0.445, loose: [0.014, 0.03, 0.03], color: "#4a4a58" , waist: 0.575 });
    out.push(legs.part, ...legs.ends(0.012, 0.003, main), sh.part, ...sh.ends(0.014, 0.0035, main), calfSkin(c, 0.225, 0.13, SKIN, 0, 0.026));
    out.push(sewn(top.raw, star(0.0, 0.785, 0.034), 0.005, trim, c.top, { inset: 0.004 }));
  }
  if (f !== "bare") out.push(...(f === "socks" ? sock(c, 0.155, trim, 0, true) : sock(c, 0.155, trim, 0.062)), ...twin(band(grow(blend(0.02, c.L, c.F), 0.005), { c: [d.hipX, 0.155, 0], up: [0, -1, 0], h: 0.018, t: 0.003, n: 12, color: main, skin: c.leg, inside: 0.008 }), c.leg));
  out.push(...(f === "shoes" ? shoes(c, "trainer", t ? "#4a4a55" : "#ff8fab", trim, t ? main : "#fde3ea") : f === "bare" ? [calfSkin(c, 0.16, -0.02)] : []), ...headband(c, main, trim));
  return { parts: out, hat: false };
}
function pajamas(c: Ctx, f: Feet): Dressed {
  const t = c.k === "tuan", main = t ? "#43307e" : "#8e6cc8", legsC = "#5b4b9e", gold = "#ffd97b", pipe = "#f3ecff", d = c.d, end = d.upper + d.fore - 0.02;
  const top = shirt(c, { g: drape(0.015, 0.022, 0.032), hem: 0.485, sleeve: end, loose: [0.011, 0.022, 0.034], color: main });
  const legs = trousers(c, { g: 0.012, hem: 0.095, loose: [0.01, 0.017, 0.032], color: legsC });
  const out: Part[] = [top.part, bare(top.raw, 0.08, c.top), ...hands(c), legs.part, ...legs.ends(0.018, 0.0045, pipe), ...feet(c, f, 0.14, t ? "#d9d2f2" : "#f3e6fb", () => [...sock(c, 0.13, t ? "#d9d2f2" : "#f3e6fb"), ...shoes(c, "slipper", t ? "#5b4b9e" : "#b79be0", "#f3ecff", "#f3ecff")])];
  const hat = nightcap(c, main, gold); out.push(...hat.parts);
  out.push(neckRing(top.raw, 0.08, 0.007, tone(main, -0.12), c.top, 18), collar(top.raw, { r0: 0.067, w: 0.05, gap: 0.6, color: tone(main, 0.1), edge: pipe, skin: c.top, point: 0.014 }));
  out.push(cord([0.895, 0.85, 0.79, 0.72, 0.65, 0.58, 0.5].map((y): V3 => lift(front(top.raw, 0.02, y), 0.001)), 0.0046, pipe, c.top, { n: 7, seg: 4 }));
  for (const y of [0.845, 0.757, 0.669, 0.581]) out.push(button(top.raw, 0.0, y, 0.0095, gold, c.top));
  out.push(hem(c, top, 0.013, 0.0035, pipe), ...cuffs(c, top, 0.015, 0.004, pipe));
  out.push(sewn(top.raw, moon(-0.07, 0.785, 0.033), 0.007, gold, c.top, { inset: 0.0045 }), sewn(top.raw, star(0.074, 0.82, 0.019, 0.2), 0.006, gold, c.top, { inset: 0.004 }), sewn(top.raw, star(0.066, 0.7, 0.015, -0.2), 0.006, "#ffe9a8", c.top, { inset: 0.0035 }), sewn(top.raw, star(-0.085, 0.675, 0.016, 0.3), 0.006, "#ffe9a8", c.top, { inset: 0.0035 }));
  return { parts: out, hat: true, press: hat.press };
}
function formal(c: Ctx, f: Feet): Dressed {
  const t = c.k === "tuan", main = t ? "#2e2e44" : "#a83a5a", lap = t ? "#45456a" : "#c25476", bow = t ? "#a83a32" : "#ffd97b", d = c.d, end = d.upper + d.fore - 0.032;
  const flare = drape(0.014, 0.012, 0.012), g = t ? drape(0.017, 0.021, 0.02) : (x: number, y: number) => flare(x, y) + 0.034 * (1 - ramp(0.44, 0.66, y));
  const V = 0.745, vx = (y: number) => (y - V) * 0.36, vee: Sdf = (x, y, z) => (z < 0 ? 0.2 : Math.max(Math.abs(x) - vx(y), V - y));
  const top = shirt(c, { g, hem: t ? 0.492 : 0.48, sleeve: end, loose: [0.01, 0.013, 0.016], neck: 0.078, color: main, carve: [vee], cell: 0.03 });
  const legs = trousers(c, { g: 0.011, hem: 0.066, loose: [0.006, 0.006, 0.013], color: "#1c1c22" });
  const tee = grow(c.T, 0.009), white = "#fdfaf4", S = top.raw;
  const out: Part[] = [top.part, ...hands(c), legs.part, ...legs.ends(0.012, 0.0025, "#2b2b34"), ...feet(c, f, 0.12, "#3a3a46", () => shoes(c, "dress", t ? "#33303a" : "#5c2236", "#17161b", main))];
  out.push(mesh({ sdf: both(0.005, tee, half([0, 0.955, 0], [0, 1, 0.2]), half([0, 0.72, 0], [0, -1, 0])), from: [-0.105, 0.7, 0.0], to: [0.105, 0.98, 0.18], cell: 0.03, paint: white, skin: c.top, hide: top.sdf, hideDepth: 0.0015, shade: 0.35 }));
  out.push(collar(tee, { r0: 0.06, w: 0.027, gap: 0.5, color: white, skin: c.top, point: 0.014, thick: 1.0 }));
  // jacket collar behind the neck runs into the lapels
  out.push(collar(S, { r0: 0.077, w: 0.036, gap: 1.75, color: lap, skin: c.top, point: 0.0, n: 14, thick: 0.9 }));
  const e = (y: number) => vx(y) - 0.006;
  out.push(...pair((f) => sewn(S, f([[0.0, V - 0.008], [0.03, 0.772], [0.058, 0.812], [0.082, 0.852], [0.06, 0.861], [0.075, 0.885], [0.078, 0.915], [e(0.915), 0.915], [e(0.87), 0.87], [e(0.82), 0.82], [e(0.775), 0.775]]), 0.0085, lap, c.top, { inset: 0.0045 })));
  out.push(hem(c, top, 0.012, 0.0022, tone(main, -0.08), { inside: 0.016 }));
  // front edge: one side lies over the other, the lower corner is turned away
  const h0 = top.hem; out.push(sewn(S, [[0.004, V - 0.012], [-0.0045, V - 0.03], [-0.0045, 0.65], [-0.0045, 0.58], [0.004, h0 + 0.045], [0.018, h0 + 0.016], [0.036, h0 + 0.004], [0.05, h0 + 0.004], [0.042, h0 + 0.03], [0.032, 0.58], [0.032, 0.65], [0.03, V - 0.03]], 0.0045, main, c.top, { inset: 0.004 }));
  for (const y of t ? [0.71, 0.64] : [0.708, 0.65]) out.push(button(grow(S, 0.005), 0.012, y, 0.0115, t ? "#9a9ac0" : bow, c.top));
  if (t) out.push(sewn(S, [[-0.108, 0.795], [-0.07, 0.798], [-0.07, 0.812], [-0.079, 0.832], [-0.088, 0.815], [-0.098, 0.834], [-0.108, 0.812]], 0.006, white, c.top, { inset: 0.003 }));
  out.push(...pair((f) => sewn(S, f([[0.058, 0.592], [0.09, 0.588], [0.122, 0.594], [0.122, 0.613], [0.09, 0.61], [0.058, 0.613]]), 0.006, lap, c.top, { inset: 0.003 })), ...cuffs(c, top, 0.012, 0.0025, lap));
  const inner = mirror(limb(armPoint(d, 1, d.upper), armPoint(d, 1, d.upper + d.fore + 0.05), c.s.elbow + 0.009, c.s.wrist + 0.01));
  out.push(...twin(band(inner, { c: armPoint(d, 1, end + 0.018), up: top.cuffUp, h: 0.03, t: 0.002, n: 12, color: white, skin: c.top, inside: 0.008 }), c.top));
  const by = 0.893, bz = front(tee, 0, by).p[2] + 0.014, wing = mirror(blend(0.012, egg([0.034, by + 0.009, bz], [0.027, 0.017, 0.012], [0, 0.3, 0.3]), egg([0.034, by - 0.009, bz], [0.027, 0.017, 0.012], [0, 0.3, -0.3])));
  out.push(mesh({ sdf: blend(0.004, wing, egg([0, by, bz + 0.006], [0.0125, 0.0145, 0.0125])), from: [-0.078, by - 0.04, bz - 0.022], to: [0.078, by + 0.04, bz + 0.03], cell: 0.013, paint: (x) => (Math.abs(x) < 0.014 ? tone(bow, -0.15) : bow), skin: c.top, shade: 0.5 }));
  return { parts: out, hat: false };
}
/** 小團: swim shorts and a sleeveless swim top line; 小鼠: a one-piece with a skirt edge */
/** cloth that holds on to the trunk: raised arms never pull it sideways */
const trunk = (c: Ctx): Skin => (x, y, z) => { const w = c.top(x * 0.45, y, z); const l = ramp(-0.03, 0.03, x), th = w[4]![1] + w[5]![1]; return [w[0]!, w[2]!, w[3]!, [w[4]![0], th * l], [w[5]![0], th * (1 - l)]]; };
function swimBase(c: Ctx, covered = false): Part[] {
  const t = c.k === "tuan", d = c.d, main = t ? "#3fa7c9" : "#ff8fab", trim = t ? "#fbf3e6" : "#fff4f0", T = c.T, hold = trunk(c);
  const out: Part[] = [...hands(c), armSkin(c, t ? -0.02 : -0.02)];
  if (t) {
    const legs = trousers(c, { g: 0.013, hem: 0.385, loose: [0.017, 0.026, 0.03], color: main, waist: 0.66 });
    out.push(legs.part, ...legs.ends(0.018, 0.004, trim), band(grow(T, 0.013), { c: [0, 0.657, 0], up: [0, -1, 0], h: 0.028, t: 0.0065, n: 28, color: trim, skin: c.top, inside: 0.01 }));
    for (const s of [1, -1]) out.push(cord([[s * 0.004, 0.642], [s * 0.018, 0.62], [s * 0.022, 0.592]].map(([x, y]): V3 => lift(front(grow(T, 0.013), x!, y!), 0.006)), 0.0035, "#fbf3e6", c.top, { n: 4, seg: 4 }));
    out.push(mesh({ sdf: blend(0.03, T, c.A), from: [-0.24, 0.61, -0.16], to: [0.24, d.neck + 0.05, 0.17], cell: 0.033, paint: SKIN, skin: c.top, hide: both(0, grow(T, 0.013), half([0, 0.645, 0], [0, 1, 0])), hideDepth: 0.004, shade: 0.35 }));
    out.push(calfSkin(c, 0.42, -0.02));
  } else {
    const suit = both(0.006, grow(T, 0.009), half([0, 0.868, 0], [0, 1, -0.15]), half([0, 0.5, 0], [0, -1, 0]));
    const legs = trousers(c, { g: 0.009, hem: 0.44, loose: [0.01, 0.018, 0.02], color: main });
    out.push(slim(mesh({ sdf: suit, from: [-0.17, 0.52, -0.15], to: [0.17, 0.9, 0.16], cell: 0.03, paint: main, skin: hold, hide: T, hideDepth: 0.004, shade: 0.4 }), 0.55), legs.part, ...(covered ? [] : legs.ends(0.014, 0.004, trim)));
    out.push(band(grow(T, 0.009), { c: [0, 0.866, 0], up: [0, -1, 0.15], h: 0.016, t: 0.003, n: 26, color: trim, skin: hold, inside: 0.009 }));
    for (const s of [1, -1]) out.push(cord([[0.072, 0.862, 1], [0.076, 0.91, 1], [0.077, 0.93, 0], [0.074, 0.905, -1], [0.066, 0.872, -1]].map(([x, y, f]): V3 => { if (!f) { let q = 1.0; for (let i = 0; i < 30; i++) { const e = T(x!, q, -0.004); if (e < 0.001) break; q -= e * 0.85; } return [s * x!, q + 0.004, -0.004]; } const p = lift(front(T, x!, y!, f), 0.004); return [s * p[0], p[1], p[2]]; }), 0.009, main, c.top, { n: 9 }));
    // little skirt
    const N = 30, rows: V3[][] = [[], [], [], [], []];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)], w = i % 2 ? 0.007 : -0.004; ([[0.655, 0.008, 0], [0.61, 0.02, 0.4], [0.53, 0.045, 1], [0.526, 0.04, 1], [0.6, 0.012, 0.4]] as const).forEach(([y, r, f], j) => { const R = reach(T, [0, Math.max(y, 0.585), 0], v) + r + w * f; rows[j]!.push([v[0] * R, y, v[2] * R]); }); }
    if (!covered) out.push(sheet(rows, { loop: true, paint: (r) => (r === 2 || r === 3 ? trim : main), skin: hold, dim: (r) => (r === 4 ? 0.5 : 0), probe: 1, face: (p) => [p[0], 0, p[2]] }));
    out.push(slim(mesh({ sdf: blend(0.03, T, c.A), from: [-0.22, 0.8, -0.15], to: [0.22, d.neck + 0.05, 0.15], cell: 0.03, paint: SKIN, skin: c.top, hide: suit, hideDepth: 0.004, shade: 0.35 }), 0.6), calfSkin(c, 0.47, -0.02));
  }
  return out;
}
function towel(c: Ctx): Dressed {
  const t = c.k === "tuan", d = c.d, white = "#fdfaf4", hold = trunk(c), stripe = t ? "#a9cbd9" : "#eab6b4", y1 = t ? 0.675 : 0.862, y0 = t ? 0.3 : 0.375;
  const vol: Sdf = (x, y, z) => { const q = Math.max(y, d.hip + 0.01), k = 1 - ramp(d.hip - 0.24, d.hip + 0.05, y); return blend(0.05, c.T, egg([0, d.hip, 0], [0.155, 0.12, 0.112]))(x, q, z) - 0.024 - k * 0.02; };
  const N = 32, ys: [number, number][] = [[y1 - 0.012, -0.018], [y1, -0.004], [y1 + 0.004, 0.006], [y1 - 0.012, 0.011], [y1 - 0.034, 0.008], [y1 - 0.045, 0.002]], steps = t ? 5 : 7;
  for (let i = 1; i <= steps; i++) ys.push([y1 - 0.045 - ((y1 - 0.045 - y0 - 0.07) * i) / steps, 0]);
  ys.push([y0 + 0.052, 0.003], [y0 + 0.03, 0.003], [y0 + 0.012, 0.001], [y0, 0.0], [y0 + 0.002, -0.009], [y0 + 0.05, -0.014]);
  const L = ys.length, rows = ys.map(([y, r]) => Array.from({ length: N }, (_, i): V3 => { const a = (i / N) * Math.PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)], R = reach(vol, [0, y, 0], v) + r + 0.0035 * Math.sin(a * 5 + y * 4) * (1 - ramp(0.4, 0.7, y)); return [v[0] * R, y, v[2] * R]; }));
  // the skirt of the towel hangs between both thighs: hips above, halfway to the legs below
  const skin: Skin = (x, y, z) => { const w = hold(x, y, z); if (y > d.hip - 0.005) return w; const k = 0.85 * (1 - ramp(y0, d.hip, y)) + 0.1, l = ramp(-0.12, 0.12, x); return [[c.top(0, d.hip, 0)[3]![0], 1 - k], [c.leg(0.1, 0.45, 0)[2]![0], k * l], [c.leg(-0.1, 0.45, 0)[6]![0], k * (1 - l)]]; };
  const out = swimBase(c, true);
  out.push(sheet(rows, { loop: true, paint: (r) => (r >= L - 6 && r <= L - 5 ? stripe : white), skin, dim: (r) => (r === 0 ? 0.5 : r === 5 ? 0.18 : r >= L - 2 ? 0.55 : 0), probe: 6, face: (p) => [p[0], 0, p[2]] }));
  // overlapping end with a tucked corner
  const f = (x: number, y: number) => { const p = front(vol, x, y); return lift(p, 0.008); }, ex = 0.05;
  const col2 = (x: number, up: number): V3[] => [0, 0.2, 0.45, 0.7, 1].map((q) => f(x + q * 0.012, y1 - 0.02 - q * (y1 - y0 - 0.025) + (1 - q) * up));
  const inner2 = col2(ex, 0).map((p): V3 => [p[0] - 0.03, p[1], p[2] - 0.006]);
  out.push(sheet([inner2, col2(ex - 0.012, 0.004), col2(ex, 0), col2(ex + 0.006, 0).map((p): V3 => [p[0], p[1], p[2] - 0.012])], { paint: (_r, i) => (i === 4 ? stripe : white), skin, face: () => [0, 0, 1] }));
  const k0 = f(ex - 0.008, y1 - 0.012); out.push(mesh({ sdf: blend(0.012, egg([k0[0], k0[1], k0[2]], [0.024, 0.013, 0.012], [0, 0.2, 0.4]), egg([k0[0] + 0.012, k0[1] - 0.018, k0[2] + 0.002], [0.012, 0.02, 0.009])), from: [k0[0] - 0.045, k0[1] - 0.055, k0[2] - 0.03], to: [k0[0] + 0.05, k0[1] + 0.035, k0[2] + 0.03], cell: 0.0135, paint: white, skin, shade: 0.4 }));
  return { parts: out, hat: false };
}


/* ---------------- wardrobe look: the exact pieces picked in the wardrobe ----------------
   Recolours the base outfit region by region and adds the visible extras:
   open outer layer, skirt/gown cone, shoe style details, jewellery. */
export type { Look } from "./types";
const isSkinCol = (r: number, g: number, b: number) => r > 0.82 && g > 0.55 && g < 0.85 && b < 0.72 && r > g && g > b;
const isWhiteCol = (r: number, g: number, b: number) => r > 0.9 && g > 0.88 && b > 0.84;
function recolor(parts: Part[], look: Look) {
  const top = look.top ? new THREE.Color(look.top) : null;
  const bottom = look.bottom ? new THREE.Color(look.bottom) : null;
  const shoe = look.shoes ? new THREE.Color(look.shoes.color) : null;
  const skinC = new THREE.Color(SKIN);
  for (const part of parts) {
    for (let i = 0; i < part.pos.length; i += 3) {
      const x = part.pos[i]!, y = part.pos[i + 1]!, z = part.pos[i + 2]!;
      const r = part.col[i]!, g = part.col[i + 1]!, b = part.col[i + 2]!;
      if (y > 1.02) continue; // hat / head area keeps its own colours
      const lum = Math.min(1.25, Math.max(0.45, (0.35 * r + 0.5 * g + 0.15 * b) * 1.55));
      const paint = (c: THREE.Color, k = lum) => { part.col[i] = Math.min(1, c.r * k); part.col[i + 1] = Math.min(1, c.g * k); part.col[i + 2] = Math.min(1, c.b * k); };
      if (look.shoes?.style === "sandals" && y < 0.11 && z > 0.055 && !isSkinCol(r, g, b)) { paint(skinC, 0.98); continue; }
      if (isSkinCol(r, g, b)) continue;
      if (y < 0.13) { if (shoe && !isWhiteCol(r, g, b)) paint(shoe); continue; }
      if (look.skirt && y < 0.62 && y >= 0.1) { paint(new THREE.Color("#f3cdb2"), 0.98); continue; } // stocking legs under a skirt/gown, never black trousers
      if (look.gown && y >= 0.58 && Math.abs(x) > 0.145) { paint(skinC, 0.98); continue; } // bare arms/shoulders, off-shoulder
      if (y < 0.54 && Math.abs(x) > 0.02) { if (bottom && !look.skirt) paint(bottom); continue; }
      if (y >= 0.5) { if (top && !isWhiteCol(r, g, b)) paint(top); else if (top && look.nurse) paint(top); }
    }
  }
}
function skirtCone(c: Ctx, color: string, hemY: number, flare: number): Part[] {
  const N = 30, rows: V3[][] = [];
  const prof: [number, number][] = [[0.7, 0.012], [0.64, 0.03], [(0.64 + hemY) / 2, flare * 0.62], [hemY + 0.012, flare], [hemY, flare * 0.97], [hemY + 0.05, flare * 0.8]];
  for (const [y, extra] of prof) {
    const row: V3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)];
      const base = y > 0.58 ? reach(c.T, [0, y, 0], v) : 0.105;
      const R = base + extra + Math.sin(a * 9) * 0.008 * (extra / 0.1) + (i % 2 ? 0.003 : -0.002);
      row.push([v[0] * R, y, v[2] * R * 0.92]);
    }
    rows.push(row);
  }
  // lower rows follow the thighs more, so sitting drapes the skirt over the legs
  const skin: Skin = (x, y, z) => { const w = c.top(x * 0.4, Math.max(y, 0.58), z); const l = ramp(-0.1, 0.1, x); const k = Math.min(0.75, Math.max(0.15, (0.66 - y) * 1.1)); const legW = (w[4]![1] + w[5]![1]) * k + 0.25 * k; return [[w[0]![0], Math.max(0.05, 1 - legW)], w[2]!, w[3]!, [w[4]![0], legW * l], [w[5]![0], legW * (1 - l)]]; };
  return [sheet(rows, { loop: true, paint: (r, i) => tone(color, [0.06, 0.02, -0.03, -0.1, -0.14, -0.2][r]! + (i % 2 ? 0.03 : -0.03)), skin, dim: (r) => (r === 5 ? 0.45 : 0), probe: 2, face: (p) => [p[0], 0, p[2]] })];
}
function outerLayer(c: Ctx, color: string): Part[] {
  const d = c.d, end = d.upper + d.fore - 0.02;
  const wedge: Sdf = (x, y, z) => (z < 0.015 ? 0.2 : Math.max(Math.abs(x) - (0.045 + Math.max(0, 0.92 - y) * 0.16), 0.4 - y));
  const top = shirt(c, { g: drape(0.03, 0.04, 0.045), hem: 0.455, sleeve: end, loose: [0.02, 0.03, 0.036], neck: 0.088, color, carve: [wedge], cell: 0.032 });
  const out: Part[] = [top.part, hem(c, top, 0.016, 0.004, tone(color, -0.14), { n: 24 }), ...cuffs(c, top, 0.02, 0.004, tone(color, -0.14), { n: 11 })];
  out.push(collar(top.raw, { r0: 0.084, w: 0.04, gap: 1.5, color: tone(color, -0.1), skin: c.top, point: 0.01, n: 14 }));
  for (const q of [1, -1]) out.push(cord([0.9, 0.8, 0.68, 0.56, 0.47].map((y): V3 => lift(front(top.raw, q * (0.05 + Math.max(0, 0.92 - y) * 0.15), y), 0.004)), 0.007, tone(color, 0.14), c.top, { n: 6, seg: 5 }));
  return out;
}
function shoeExtras(c: Ctx, style: NonNullable<Look["shoes"]>["style"], color: string): Part[] {
  const X = c.d.hipX, skin = shoeSkin(c, 0.07), out: Part[] = [];
  const bothFeet = (make: (s: number) => Part[]) => { for (const s of [1, -1]) out.push(...make(s)); };
  if (style === "heels") bothFeet((s) => [
    mesh({ sdf: limb([s * X, 0.055, -0.045], [s * X, -0.005, -0.055], 0.013, 0.008), from: [s * X - 0.03, -0.02, -0.09], to: [s * X + 0.03, 0.08, -0.01], cell: 0.012, paint: tone(color, -0.2), skin, shade: 0.4 }),
    cord([[-0.035, 0.085, -0.01], [0, 0.1, 0.005], [0.035, 0.085, -0.01]].map(([dx, y, z]): V3 => [s * X + dx!, y!, z!]), 0.006, color, skin, { n: 5, seg: 5 }),
  ]);
  else if (style === "sandals") bothFeet((s) => [
    cord([[-0.04, 0.045, 0.075], [0, 0.065, 0.085], [0.04, 0.045, 0.075]].map(([dx, y, z]): V3 => [s * X + dx!, y!, z!]), 0.008, color, skin, { n: 5, seg: 5 }),
    cord([[-0.038, 0.05, 0.03], [0, 0.075, 0.045], [0.038, 0.05, 0.03]].map(([dx, y, z]): V3 => [s * X + dx!, y!, z!]), 0.007, tone(color, -0.12), skin, { n: 5, seg: 5 }),
  ]);
  else if (style === "sneakers") bothFeet((s) => [
    cord(Array.from({ length: 14 }, (_, i): V3 => { const a = (i / 14) * Math.PI * 2; return [s * X + Math.cos(a) * 0.052, 0.016, 0.025 + Math.sin(a) * 0.095]; }), 0.011, "#fbf7f0", skin, { loop: true, n: 14, seg: 5 }),
    cord([[-0.02, 0.075, 0.05], [0, 0.082, 0.055], [0.02, 0.075, 0.05]].map(([dx, y, z]): V3 => [s * X + dx!, y!, z!]), 0.005, "#ffffff", skin, { n: 4, seg: 4 }),
  ]);
  else if (style === "slippers") bothFeet((s) => [
    cord([[-0.042, 0.055, 0.06], [-0.02, 0.085, 0.075], [0.02, 0.085, 0.075], [0.042, 0.055, 0.06]].map(([dx, y, z]): V3 => [s * X + dx!, y!, z!]), 0.016, tone(color, 0.3), skin, { n: 7, seg: 6 }),
  ]);
  return out;
}
function jewelryParts(c: Ctx, items: NonNullable<Look["jewelry"]>): Part[] {
  const d = c.d, out: Part[] = [];
  const ballAt = (p: V3, r: number, color: string, skin: Skin) => mesh({ sdf: ball(p, r), from: [p[0] - r - 0.01, p[1] - r - 0.01, p[2] - r - 0.01], to: [p[0] + r + 0.01, p[1] + r + 0.01, p[2] + r + 0.01], cell: Math.max(0.008, r * 0.55), paint: color, skin, shade: 0.25 });
  for (const j of items) {
    if (j.kind === "項鏈") {
      out.push(cord(Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [Math.cos(a) * 0.078, 0.925 - Math.max(0, Math.sin(a)) * 0.055, Math.sin(a) * 0.075]; }), 0.0055, j.color, c.top, { loop: true, n: 16, seg: 5 }));
      out.push(ballAt([0, 0.855, 0.085], 0.017, j.color, c.top));
    } else if (j.kind === "耳環") {
      for (const s of [1, -1]) { out.push(ballAt([s * 0.172, d.head - 0.015, 0.01], 0.015, j.color, c.head)); out.push(ballAt([s * 0.174, d.head - 0.05, 0.012], 0.011, tone(j.color, -0.1), c.head)); }
    } else if (j.kind === "手鐲" || j.kind === "手鏈" || j.kind === "手錶") {
      const at = armPoint(d, 1, d.upper + d.fore - 0.035);
      out.push(cord(Array.from({ length: 12 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [at[0] + Math.cos(a) * 0.042 * Math.cos(REST), at[1] + Math.cos(a) * 0.042 * Math.sin(REST), Math.sin(a) * 0.042]; }), j.kind === "手錶" ? 0.011 : 0.008, j.color, c.top, { loop: true, n: 12, seg: 5 }));
      if (j.kind === "手錶") out.push(ballAt([at[0] + 0.01, at[1] + 0.038, 0.012], 0.02, "#fbf7f0", c.top));
    } else if (j.kind === "戒指") {
      const at = armPoint(d, 1, d.upper + d.fore + 0.045);
      out.push(ballAt([at[0] + 0.012, at[1] + 0.012, 0.02], 0.013, j.color, c.top));
    } else if (j.kind === "袖扣") {
      for (const s of [1, -1]) { const at = armPoint(d, s as 1 | -1, d.upper + d.fore - 0.01); out.push(ballAt([at[0], at[1], 0.045], 0.013, j.color, c.top)); }
    } else if (j.kind === "髮飾") {
      for (const [dx, dy] of [[0, 0.016], [0.016, 0], [0, -0.016], [-0.016, 0]] as const) out.push(ballAt([0.125 + dx, d.head + 0.145 + dy, 0.085], 0.013, j.color, c.head));
      out.push(ballAt([0.125, d.head + 0.145, 0.098], 0.01, "#f5d67b", c.head));
    } else { // generic 首飾: a pendant so it always shows
      out.push(ballAt([0, 0.87, 0.09], 0.015, j.color, c.top));
    }
  }
  return out;
}
function nurseCap(c: Ctx): Part[] {
  const d = c.d, out: Part[] = [];
  out.push(mesh({ sdf: egg([0, d.head + 0.165, 0.02], [0.115, 0.045, 0.09]), from: [-0.14, d.head + 0.1, -0.09], to: [0.14, d.head + 0.23, 0.13], cell: 0.02, paint: "#ffffff", skin: c.head, shade: 0.3 }));
  out.push(mesh({ sdf: blend(0.004, egg([0, d.head + 0.165, 0.105], [0.011, 0.032, 0.012]), egg([0, d.head + 0.165, 0.105], [0.032, 0.011, 0.012])), from: [-0.05, d.head + 0.12, 0.08], to: [0.05, d.head + 0.21, 0.13], cell: 0.01, paint: "#d45d6a", skin: c.head, shade: 0.3 }));
  return out;
}
/** Off-shoulder bodice: a fitted band below the shoulders with a sweetheart
    dip at the front, a waist sash, and little sparkle dots. Shoulders and
    arms stay bare (recoloured to skin). */
function gownBodice(c: Ctx, color: string): Part[] {
  const N = 30, rows: V3[][] = [];
  const prof: [number, number][] = [[0.885, 0.016], [0.855, 0.02], [0.8, 0.022], [0.74, 0.02], [0.685, 0.024], [0.645, 0.03]];
  for (const [y, extra] of prof) {
    const row: V3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)];
      const dip = y > 0.84 && v[2] > 0.3 ? (1 - Math.abs(v[0])) * 0.035 * v[2] : 0; // sweetheart front
      const R = reach(c.T, [0, Math.min(y, 0.86), 0], v) + extra;
      row.push([v[0] * R, y - dip, v[2] * R * 0.94]);
    }
    rows.push(row);
  }
  const out: Part[] = [sheet(rows, { loop: true, paint: (r, i) => tone(color, [0.1, 0.06, 0, -0.04, -0.02, 0.04][r]! + (i % 3 === 0 ? 0.05 : 0)), skin: c.top, probe: 2, face: (p) => [p[0], 0, p[2]] })];
  // waist sash + bow at the back
  out.push(cord(Array.from({ length: 20 }, (_, i): V3 => { const a = (i / 20) * Math.PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)]; const R = reach(c.T, [0, 0.66, 0], v) + 0.032; return [v[0] * R, 0.66, v[2] * R * 0.94]; }), 0.014, tone(color, -0.22), c.top, { loop: true, n: 20, seg: 6 }));
  out.push(mesh({ sdf: blend(0.01, egg([-0.045, 0.67, -0.145], [0.045, 0.028, 0.02], [0, 0.4, 0.3]), egg([0.045, 0.67, -0.145], [0.045, 0.028, 0.02], [0, -0.4, 0.3])), from: [-0.11, 0.61, -0.19], to: [0.11, 0.73, -0.1], cell: 0.016, paint: tone(color, -0.15), skin: c.top, shade: 0.35 }));
  // sparkles on the bodice front
  for (const [x, y] of [[-0.06, 0.8], [0.0, 0.77], [0.06, 0.81], [-0.035, 0.72], [0.04, 0.71]] as const) {
    const f = front(grow(c.T, 0.024), x, y);
    out.push(mesh({ sdf: ball(lift(f, 0.004), 0.008), from: [x - 0.02, y - 0.02, f.p[2] - 0.01], to: [x + 0.02, y + 0.02, f.p[2] + 0.03], cell: 0.007, paint: "#ffe9a8", skin: c.top, shade: 0.2 }));
  }
  return out;
}
function applyLook(c: Ctx, dressed: Dressed, look: Look): Dressed {
  recolor(dressed.parts, look);
  const extra: Part[] = [];
  if (look.skirt) extra.push(...skirtCone(c, look.skirt.color, look.skirt.hem, look.skirt.flare ?? 0.075));
  if (look.outer) extra.push(...outerLayer(c, look.outer));
  if (look.shoes) extra.push(...shoeExtras(c, look.shoes.style, look.shoes.color));
  if (look.jewelry?.length) extra.push(...jewelryParts(c, look.jewelry));
  if (look.nurse) extra.push(...nurseCap(c));
  if (look.gown && look.skirt) extra.push(...gownBodice(c, look.skirt.color));
  return { ...dressed, parts: [...dressed.parts, ...extra] };
}

/** feet: "socks" or "bare" for beds and deep sofas; swim and towel are always barefoot */
export function dress(kind: Build, id: Wear, o: { feet?: Feet; look?: Look | null } = {}): Dressed {
  const f = o.feet ?? "shoes";
  const c = ctx(kind);
  const base = ((): Dressed => { switch (id) {
    case "home": return home(c, f);
    case "outing": return outing(c, f);
    case "sport": return sport(c, f);
    case "pajamas": return pajamas(c, f);
    case "formal": return formal(c, f);
    case "swim": return { parts: swimBase(c), hat: false };
    case "towel": return towel(c);
  } })();
  return o.look && id !== "swim" && id !== "towel" ? applyLook(c, base, o.look) : base;
}
