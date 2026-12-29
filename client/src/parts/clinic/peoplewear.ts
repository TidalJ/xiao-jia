// @ts-nocheck -- a few names are left unused; runs as is
/* Faces, hair and clothes of the clinic's people. Everything is laid on the shapes of the characters module (skull, torso, arms, legs),
   so that it fits every pose. people.ts puts it together and moves it. Heads are modelled around the head joint, clothes in the resting body. */
import * as THREE from "three";
import { armSdf, footSdf, handParts, legSdf, shapeOf, torsoSdf, type Build } from "../characters/body";
import { ears, onFace, skull, type Face } from "../characters/head";
import { blend, both, cut, egg, grow, half, limb, mesh as meshNow, mirror, move, ramp, type Part, type Sdf, type Skin, type V3 } from "../characters/sdf";
import { armPoint, DIMS, J, REST, rigid, skinLeg, skinTop, type Dims } from "../characters/skeleton";
import { C } from "../shared/kit";

const PI = Math.PI, RAD = PI / 180;

/* ---- the same work in short turns: a turn stops after the first shape that ends later than SHARE ms; the next turn goes through the recipe again and finds the shapes made so far ---- */
const PAUSE = Symbol("pause"), SHARE = 10; let done: Map<number, { r: unknown; next: number }> | null = null, turn = 0, since = 0;
/** marks a shape that a turn may end after. What a cache decides must lie inside one of these, or the next turn takes another way through the recipe; what it returns must not be changed afterwards */
export function once<T>(make: () => T): T {
  if (!done) return make(); const i = turn++, was = done.get(i); if (was) { turn = was.next; return was.r as T; }
  const r = make(); done.set(i, { r, next: turn }); if (performance.now() - since > SHARE) throw PAUSE; return r;
}
export function* inTurns<T>(recipe: () => T): Generator<void, T, void> {
  const mine: NonNullable<typeof done> = new Map();
  for (;;) { done = mine; turn = 0; since = performance.now(); try { return recipe(); } catch (e) { if (e !== PAUSE) throw e; } finally { done = null; } yield; }
}
const mesh: typeof meshNow = (o) => once(() => meshNow(o));
export const tone = (hex: string, k: number) => { const c = new THREE.Color(hex); return `#${(k > 0 ? c.lerp(new THREE.Color("#ffffff"), k) : c.multiplyScalar(1 + k)).getHexString()}`; };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const empty = (): Part => ({ pos: [], nor: [], col: [], si: [], sw: [], idx: [] });

/* ================================================================== meshes */
/** fewer corners where a surface is flat; bends, colour borders and open edges keep theirs */
export const slim: typeof slimNow = (...a) => once(() => slimNow(...a));
function slimNow(p: Part, keep: number): Part {
  const n = p.pos.length / 3, F = Int32Array.from(p.idx), nf = F.length / 3, dead = new Uint8Array(nf), of: number[][] = Array.from({ length: n }, () => []), P = Float64Array.from(p.pos), N = Float64Array.from(p.nor), col = Float64Array.from(p.col), si = Int32Array.from(p.si), sw = Float64Array.from(p.sw);
  const Q = new Float64Array(n * 10), lock = new Uint8Array(n), ec = new Map<number, number>(), m = [0, 0, 0], m2 = [0, 0, 0];
  const nrm = (a: number, b: number, c: number, out: number[]) => {
    const ux = P[b * 3]! - P[a * 3]!, uy = P[b * 3 + 1]! - P[a * 3 + 1]!, uz = P[b * 3 + 2]! - P[a * 3 + 2]!, vx = P[c * 3]! - P[a * 3]!, vy = P[c * 3 + 1]! - P[a * 3 + 1]!, vz = P[c * 3 + 2]! - P[a * 3 + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); out[0] = x / (l || 1); out[1] = y / (l || 1); out[2] = z / (l || 1); return l;
  };
  for (let f = 0; f < nf; f++) {
    const a = F[f * 3]!, b = F[f * 3 + 1]!, c = F[f * 3 + 2]!; nrm(a, b, c, m);
    const d = -(m[0]! * P[a * 3]! + m[1]! * P[a * 3 + 1]! + m[2]! * P[a * 3 + 2]!), q = [m[0]! * m[0]!, m[0]! * m[1]!, m[0]! * m[2]!, m[0]! * d, m[1]! * m[1]!, m[1]! * m[2]!, m[1]! * d, m[2]! * m[2]!, m[2]! * d, d * d];
    for (const v of [a, b, c]) { of[v]!.push(f); for (let i = 0; i < 10; i++) Q[v * 10 + i]! += q[i]!; }
    for (const [u, v] of [[a, b], [b, c], [c, a]] as const) { const k = Math.min(u, v) * n + Math.max(u, v); ec.set(k, (ec.get(k) ?? 0) + 1); }
  }
  for (const [k, c] of ec) if (c !== 2) { lock[Math.floor(k / n)] = 1; lock[k % n] = 1; }
  const at = (o: number, x: number, y: number, z: number) => Q[o]! * x * x + Q[o + 4]! * y * y + Q[o + 7]! * z * z + Q[o + 9]! + 2 * (Q[o + 1]! * x * y + Q[o + 2]! * x * z + Q[o + 3]! * x + Q[o + 5]! * y * z + Q[o + 6]! * y + Q[o + 8]! * z);
  const err = (a: number, b: number, v: number) => { const x = P[v * 3]!, y = P[v * 3 + 1]!, z = P[v * 3 + 2]!; return Math.max(0, at(a * 10, x, y, z) + at(b * 10, x, y, z)); };
  const differ = (a: number, b: number) => {
    let w = 0; for (let i = 0; i < 4; i++) { const j = si[a * 4 + i]!, q = sw[a * 4 + i]!; let r = 0; for (let k = 0; k < 4; k++) if (si[b * 4 + k] === j) r += sw[b * 4 + k]!; w += Math.abs(q - r); }
    const c = Math.abs(col[a * 3]! - col[b * 3]!) + Math.abs(col[a * 3 + 1]! - col[b * 3 + 1]!) + Math.abs(col[a * 3 + 2]! - col[b * 3 + 2]!); return w * w * 0.03 + c * c * 0.12;
  };
  let live = nf; const goal = nf * keep, touched = new Int32Array(n).fill(-1), seen = new Int32Array(n); let stamp = 0;
  for (let pass = 0; pass < 14 && live > goal; pass++) {
    const list: [number, number, number][] = [];
    for (let v = 0; v < n; v++) if (!lock[v] && of[v]!.length) {
      let best = Infinity, to = -1; stamp++;
      for (const f of of[v]!) for (let i = 0; i < 3; i++) { const u = F[f * 3 + i]!; if (u === v) continue; if (seen[u] === stamp) continue; seen[u] = stamp; const dx = P[u * 3]! - P[v * 3]!, dy = P[u * 3 + 1]! - P[v * 3 + 1]!, dz = P[u * 3 + 2]! - P[v * 3 + 2]!, l2 = dx * dx + dy * dy + dz * dz, e0 = err(v, u, u) + l2 * 0.004; if (e0 >= best) continue; const e = e0 + l2 * differ(v, u); if (e < best) { best = e; to = u; } }
      if (to >= 0) list.push([best, v, to]);
    }
    list.sort((a, b) => a[0] - b[0]); const cap = list[Math.floor(list.length * 0.45)]?.[0] ?? 0;
    for (const [e, v, u] of list) {
      if (live <= goal || e > cap) break; if (touched[v] === pass || touched[u] === pass) continue;
      const near = new Set<number>(); for (const f of of[u]!) for (let i = 0; i < 3; i++) near.add(F[f * 3 + i]!);
      const both2 = new Set<number>(); for (const f of of[v]!) for (let i = 0; i < 3; i++) { const q = F[f * 3 + i]!; if (q !== u && q !== v && near.has(q)) both2.add(q); }
      if (both2.size !== 2) continue; let ok = true;
      for (const f of of[v]!) {
        const a = F[f * 3]!, b = F[f * 3 + 1]!, c = F[f * 3 + 2]!; if (a === u || b === u || c === u) continue; nrm(a, b, c, m); const w = [a === v ? u : a, b === v ? u : b, c === v ? u : c], ar = nrm(w[0]!, w[1]!, w[2]!, m2);
        if (m[0]! * m2[0]! + m[1]! * m2[1]! + m[2]! * m2[2]! < 0.72 || ar < 1e-7) { ok = false; break; }
        for (let i = 0; i < 3 && ok; i++) { const q = w[i]! * 3, r = w[(i + 1) % 3]! * 3; if (Math.hypot(P[q]! - P[r]!, P[q + 1]! - P[r + 1]!, P[q + 2]! - P[r + 2]!) > 0.13 || N[q]! * m2[0]! + N[q + 1]! * m2[1]! + N[q + 2]! * m2[2]! < 0.35) ok = false; }
        if (!ok) break;
      }
      if (!ok) continue;
      for (const f of of[v]!) { let has = false; for (let i = 0; i < 3; i++) if (F[f * 3 + i] === u) has = true; for (let i = 0; i < 3; i++) touched[F[f * 3 + i]!] = pass; if (has) { dead[f] = 1; live--; for (let i = 0; i < 3; i++) { const q = F[f * 3 + i]!; if (q !== v) of[q] = of[q]!.filter((g) => g !== f); } } else { for (let i = 0; i < 3; i++) if (F[f * 3 + i] === v) F[f * 3 + i] = u; of[u]!.push(f); } }
      of[v] = []; for (let i = 0; i < 10; i++) Q[u * 10 + i]! += Q[v * 10 + i]!; touched[u] = pass;
    }
  }
  return pack(p, F, (f) => !dead[f]);
}
/** a part with only some of its triangles, unused corners dropped */
function pack(p: Part, F: ArrayLike<number>, use: (f: number) => boolean): Part {
  const map = new Int32Array(p.pos.length / 3).fill(-1), out = empty();
  for (let f = 0; f < F.length / 3; f++) if (use(f)) for (let i = 0; i < 3; i++) {
    const v = F[f * 3 + i]!;
    if (map[v]! < 0) { map[v] = out.pos.length / 3; for (let q = 0; q < 3; q++) { out.pos.push(p.pos[v * 3 + q]!); out.nor.push(p.nor[v * 3 + q]!); out.col.push(p.col[v * 3 + q]!); } for (let q = 0; q < 4; q++) { out.si.push(p.si[v * 4 + q]!); out.sw.push(p.sw[v * 4 + q]!); } }
    out.idx.push(map[v]!);
  }
  return out;
}
/** without the triangles whose three corners are all hidden */
const without = (p: Part, hidden: (x: number, y: number, z: number) => boolean): Part => { const h: boolean[] = []; for (let i = 0; i < p.pos.length; i += 3) h.push(hidden(p.pos[i]!, p.pos[i + 1]!, p.pos[i + 2]!)); return pack(p, p.idx, (f) => !(h[p.idx[f * 3]!] && h[p.idx[f * 3 + 1]!] && h[p.idx[f * 3 + 2]!])); };
const merge = (...ps: Part[]): Part => { const o = empty(); for (const p of ps) { const b = o.pos.length / 3; for (const k of ["pos", "nor", "col", "si", "sw"] as const) for (const v of p[k]) o[k].push(v); for (const v of p.idx) o.idx.push(v + b); } return o; };

const col = new THREE.Color(), WARM = new THREE.Color("#8a4a3a"), va = new THREE.Vector3(), vb = new THREE.Vector3();
function weigh(out: Part, q: [number, number][]) {
  const w = q.filter((e) => e[1] > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = w.reduce((x, e) => x + e[1], 0) || 1;
  for (let i = 0; i < 4; i++) { out.si.push(w[i]?.[0] ?? 0); out.sw.push((w[i]?.[1] ?? 0) / sum); }
}
type Tint = string | ((r: number, c: number, p: V3) => string | THREE.Color);
interface SheetOpts { loop?: boolean; paint: Tint; skin: Skin; /** warm shadow 0..1 per row */ dim?: (r: number) => number; /** rough outward direction, decides which side is visible */ face: (p: V3) => V3; probe?: number }
/** a grid of points turned into a smooth skin; rows run along the strip's profile, columns along its length */
const sheet: typeof sheetNow = (...a) => once(() => sheetNow(...a));
function sheetNow(rows: V3[][], o: SheetOpts): Part {
  const R = rows.length, K = rows[0]!.length, out = empty();
  const at = (r: number, c: number) => rows[Math.max(0, Math.min(R - 1, r))]![o.loop ? (c + K) % K : Math.max(0, Math.min(K - 1, c))]!;
  const cross = (r: number, c: number) => { const u0 = at(r, c - 1), u1 = at(r, c + 1), v0 = at(r - 1, c), v1 = at(r + 1, c); va.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); vb.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); return va.cross(vb); };
  let vote = 0; const pr = o.probe ?? R >> 1; for (let c = 0; c < K; c++) { const f = o.face(at(pr, c)); cross(pr, c).normalize(); vote += va.x * f[0] + va.y * f[1] + va.z * f[2]; }
  const flip = vote < 0, same = (a: V3, b: V3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
  for (let r = 0; r < R; r++) for (let c = 0; c < K; c++) {
    const p = at(r, c); if (cross(r, c).lengthSq() < 1e-13) va.set(...o.face(p)).normalize(); else { va.normalize(); if (flip) va.negate(); }
    out.pos.push(...p); out.nor.push(va.x, va.y, va.z); col.set((typeof o.paint === "string" ? o.paint : o.paint(r, c, p)) as THREE.ColorRepresentation); const s = o.dim?.(r) ?? 0;
    out.col.push(col.r * (1 - s + s * WARM.r), col.g * (1 - s + s * WARM.g), col.b * (1 - s + s * WARM.b)); weigh(out, o.skin(...p));
    if (r < R - 1 && (o.loop || c < K - 1)) {
      const c1 = (c + 1) % K, i = r * K + c, j = r * K + c1, k = i + K, l = j + K, A = at(r, c), B = at(r, c + 1), D = at(r + 1, c), E = at(r + 1, c + 1);
      if (!same(A, B)) flip ? out.idx.push(i, k, j) : out.idx.push(i, j, k); if (!same(D, E)) flip ? out.idx.push(j, k, l) : out.idx.push(j, l, k);
    }
  }
  for (const r of [0, R - 1]) if (R > 2 && rows[r]!.every((p) => same(p, rows[r]![0]!))) { // a row drawn together to one point takes its direction from the ring next to it
    va.set(0, 0, 0); const q = r ? r - 1 : 1; for (let c = 0; c < K; c++) va.add(vb.fromArray(out.nor, (q * K + c) * 3)); if (va.lengthSq() < 1e-6) continue; va.normalize(); for (let c = 0; c < K; c++) va.toArray(out.nor, (r * K + c) * 3);
  }
  return out;
}
/** soft contact shadows, the same recipe as the module's own meshes */
const bake: typeof bakeNow = (...a) => once(() => bakeNow(...a));
function bakeNow(p: Part, occ: Sdf, shade: number): Part {
  for (let i = 0; i < p.pos.length; i += 3) {
    let ao = 0; for (const [h, w] of [[0.015, 0.3], [0.04, 0.4], [0.085, 0.3]] as const) ao += w * Math.max(0, 1 - Math.max(0, occ(p.pos[i]! + p.nor[i]! * h, p.pos[i + 1]! + p.nor[i + 1]! * h, p.pos[i + 2]! + p.nor[i + 2]! * h)) / h);
    const s = Math.min(0.85, ao * shade); p.col[i] = p.col[i]! * (1 - s + s * WARM.r); p.col[i + 1] = p.col[i + 1]! * (1 - s + s * WARM.g); p.col[i + 2] = p.col[i + 2]! * (1 - s + s * WARM.b);
  } return p;
}
/** distance from c along direction v to where the shape ends */
function reach(s: Sdf, c: V3, v: V3, max = 0.45): number {
  let t = 0.004; for (let i = 0; i < 40; i++) { const d = s(c[0] + v[0] * t, c[1] + v[1] * t, c[2] + v[2] * t); if (d > -0.0005) break; t -= d * 0.85; if (t > max) return max; } return t;
}
interface BandOpts { /** centre and axis of the opening, the axis points away from the edge into the cloth */ c: V3; up: V3; h: number; t: number; n: number; color: string; skin: Skin; inside?: number; ribs?: boolean; /** the inside can be seen */ deep?: boolean }
/** the finished edge of a garment: hem, cuff, belt, turned trouser end */
const band: typeof bandNow = (...a) => once(() => bandNow(...a));
function bandNow(s: Sdf, o: BandOpts): Part {
  const up = new THREE.Vector3(...o.up).normalize(), e1 = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), e2 = new THREE.Vector3().crossVectors(e1, up), c = new THREE.Vector3(...o.c), ins = o.inside ?? 0.012;
  const prof: [number, number][] = [[o.h, -0.003], [o.h - Math.min(0.004, o.h * 0.25), o.t], [Math.min(0.004, o.h * 0.25), o.t], [0.0, -ins * 0.5]]; if (o.deep) prof.push([o.h * 0.6, -ins]);
  const rows: V3[][] = prof.map(() => []);
  for (let i = 0; i < o.n; i++) {
    const a = (i / o.n) * PI * 2, v = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
    prof.forEach(([y, r], j) => { const q = c.clone().addScaledVector(up, y), R = reach(s, [q.x, q.y, q.z], [v.x, v.y, v.z]) + r + (o.ribs && (j === 1 || j === 2) ? (i % 2 ? 0.0018 : -0.0018) : 0); q.addScaledVector(v, R); rows[j]!.push([q.x, q.y, q.z]); });
  }
  const lo = tone(o.color, -0.1);
  return sheet(rows, { loop: true, paint: o.ribs ? (_r, i) => (i % 2 ? o.color : lo) : o.color, skin: o.skin, dim: (r) => [0.12, 0, 0, 0.4, 0.75][r]!, probe: 1, face: (p) => { const v = new THREE.Vector3(...p).sub(c); v.addScaledVector(up, -v.dot(up)); return [v.x, v.y, v.z]; } });
}
/** round cord through points: piping, laces, straps, tubes, soft rolls. r may change along the way */
const cord: typeof cordNow = (...a) => once(() => cordNow(...a));
function cordNow(pts: V3[], r: number | number[], color: string, skin: Skin, o: { loop?: boolean; seg?: number; n?: number } = {}): Part {
  const k = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.loop, "centripetal"), n = o.n ?? pts.length, seg = o.seg ?? 5, rows: V3[][] = Array.from({ length: seg + 1 }, () => []), F = k.computeFrenetFrames(n, !!o.loop), mid: V3[] = [];
  const rad = (t: number) => { if (typeof r === "number") return r; const f = t * (r.length - 1), a = Math.min(r.length - 2, Math.floor(f)); return r[a]! + (r[a + 1]! - r[a]!) * (f - a); };
  for (let i = 0; i < (o.loop ? n : n + 1); i++) {
    const p = k.getPoint(i / n), end = !o.loop && (i === 0 || i === n) ? 0.3 : 1; mid.push([p.x, p.y, p.z]);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * PI * 2, q = p.clone().addScaledVector(F.normals[i]!, Math.cos(a) * rad(i / n) * end).addScaledVector(F.binormals[i]!, Math.sin(a) * rad(i / n) * end); rows[j]!.push([q.x, q.y, q.z]); }
  }
  // round normals straight from the cord's own middle
  const p = sheet(rows, { loop: o.loop, paint: color, skin, probe: seg >> 1, face: (q) => { const c = mid[rows[seg >> 1]!.findIndex((e) => e[0] === q[0] && e[1] === q[1] && e[2] === q[2])] ?? mid[0]!; return [q[0] - c[0], q[1] - c[1], q[2] - c[2]]; } }), K = rows[0]!.length;
  for (let i = 0; i < p.pos.length / 3; i++) { const c = mid[i % K]!, x = p.pos[i * 3]! - c[0], y = p.pos[i * 3 + 1]! - c[1], z = p.pos[i * 3 + 2]! - c[2], l = Math.hypot(x, y, z) || 1; p.nor[i * 3] = x / l; p.nor[i * 3 + 1] = y / l; p.nor[i * 3 + 2] = z / l; }
  return p;
}
interface Hit { p: V3; n: V3 }
const grad = (s: Sdf, p: V3, e = 0.003): V3 => { const n: V3 = [s(p[0] + e, p[1], p[2]) - s(p[0] - e, p[1], p[2]), s(p[0], p[1] + e, p[2]) - s(p[0], p[1] - e, p[2]), s(p[0], p[1], p[2] + e) - s(p[0], p[1], p[2] - e)], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
/** point of the cloth seen from the front (dir 1) or the back (dir -1) */
function front(s: Sdf, x: number, y: number, dir = 1): Hit { let z = 0.34; for (let i = 0; i < 36; i++) { const d = s(x, y, z * dir); if (d < 0.0004) break; z -= d * 0.85; } const p: V3 = [x, y, z * dir]; return { p, n: grad(s, p) }; }
/** cloth surface under a point, coming from above */
function onTop(s: Sdf, x: number, z: number): Hit { let y = 1.02; for (let i = 0; i < 48; i++) { const d = s(x, y, z); if (d < 0.0004) break; y -= Math.max(d * 0.8, 0.0008); } const p: V3 = [x, y, z]; return { p, n: grad(s, p, 0.004) }; }
const lift = (q: Hit, h: number): V3 => [q.p[0] + q.n[0] * h, q.p[1] + q.n[1] * h, q.p[2] + q.n[2] * h];
/** flat piece of cloth sewn on: lapel, pocket, badge. Outline in x, y seen from the front, counter-clockwise */
const sewn: typeof sewnNow = (...a) => once(() => sewnNow(...a));
function sewnNow(s: Sdf, shape: [number, number][], h: number, color: string, skin: Skin, o: { inset?: number; dir?: number; step?: number } = {}): Part {
  const pts = shape.flatMap((p, i): [number, number][] => { const q = shape[(i + 1) % shape.length]!, k = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (o.step ?? 0.045))); return Array.from({ length: k }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]); });
  const dir = o.dir ?? 1, inset = o.inset ?? 0.005, n = pts.length, V2 = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const inner = V2.map((p, i) => { const a = V2[(i + n - 1) % n]!, b = V2[(i + 1) % n]!, t = b.clone().sub(a).normalize(); return new THREE.Vector2(p.x - t.y * inset, p.y + t.x * inset); });
  const out = empty(), c = new THREE.Color(color), lo = c.clone().multiplyScalar(0.82), add = (p: V3, nn: V3, k: THREE.Color) => { out.pos.push(...p); out.nor.push(...nn); out.col.push(k.r, k.g, k.b); weigh(out, skin(...p)); };
  V2.forEach((p, i) => { const f = front(s, p.x, p.y, dir), q = inner[i]!, ox = p.x - q.x, oy = p.y - q.y, l = Math.hypot(ox, oy) || 1; add(lift(f, -0.003), [f.n[0] * 0.5 + (ox / l) * 0.85, f.n[1] * 0.5 + (oy / l) * 0.85, f.n[2] * 0.5], lo); });
  inner.forEach((p) => { const f = front(s, p.x, p.y, dir); add(lift(f, h), f.n, c); });
  const tri = (a: number, b: number, d: number) => (dir > 0 ? out.idx.push(a, b, d) : out.idx.push(a, d, b));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(i, j, n + j); tri(i, n + j, n + i); }
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(inner, []) as [number, number, number][]) tri(n + a, n + b, n + d);
  return out;
}
function button(s: Sdf, x: number, y: number, r: number, color: string, skin: Skin, h = 0.7): Part {
  const f = front(s, x, y), n = new THREE.Vector3(...f.n), a = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new THREE.Vector3().crossVectors(n, a);
  return sheet(([[1, -0.1], [0.86, h * 0.85], [0, h]] as const).map(([q, e]) => Array.from({ length: 8 }, (_, i): V3 => { const t = (i / 8) * PI * 2, p = new THREE.Vector3(...f.p).addScaledVector(n, e * r).addScaledVector(a, Math.cos(t) * r * q).addScaledVector(b, Math.sin(t) * r * q); return [p.x, p.y, p.z]; })), { loop: true, paint: color, skin, face: () => f.n });
}
/** a part and its mirror image (x → -x), weights worked out anew */
function twin(p: Part, skin: Skin): Part[] {
  const q: Part = { pos: p.pos.slice(), nor: p.nor.slice(), col: p.col.slice(), si: [], sw: [], idx: [] };
  for (let i = 0; i < q.pos.length; i += 3) { q.pos[i]! *= -1; q.nor[i]! *= -1; weigh(q, skin(q.pos[i]!, q.pos[i + 1]!, q.pos[i + 2]!)); }
  for (let i = 0; i < p.idx.length; i += 3) q.idx.push(p.idx[i]!, p.idx[i + 2]!, p.idx[i + 1]!);
  return [p, q];
}
/** small raised emblem lying on a surface: a star or a plus */
function emblem(at: Hit, r: number, color: string, skin: Skin, plus = false, h = 0.005): Part {
  const pts: [number, number][] = plus ? [[1, 0.34], [0.34, 0.34], [0.34, 1], [-0.34, 1], [-0.34, 0.34], [-1, 0.34], [-1, -0.34], [-0.34, -0.34], [-0.34, -1], [0.34, -1], [0.34, -0.34], [1, -0.34]] : Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + (i / 10) * PI * 2, q = i % 2 ? 0.5 : 1; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const n = new THREE.Vector3(...at.n), a = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new THREE.Vector3().crossVectors(n, a), o = empty(), c = new THREE.Color(color), d = c.clone().multiplyScalar(0.72), w = skin(...at.p);
  const add = (x: number, y: number, z: number, side: number, k: THREE.Color) => { const p = new THREE.Vector3(...at.p).addScaledVector(a, x).addScaledVector(b, y).addScaledVector(n, z), m = n.clone().multiplyScalar(1 - side).addScaledVector(a, (x / r) * side).addScaledVector(b, (y / r) * side).normalize(); o.pos.push(p.x, p.y, p.z); o.nor.push(m.x, m.y, m.z); o.col.push(k.r, k.g, k.b); weigh(o, w); };
  add(0, 0, h * (plus ? 1 : 1.5), 0, c); for (const [x, y] of pts) { add(x * r * 0.93, y * r * 0.93, h, 0.2, c); add(x * r, y * r, -0.003, 0.7, d); }
  const m = pts.length; for (let i = 0; i < m; i++) { const j = (i + 1) % m, A = 1 + i * 2, B = 1 + j * 2; o.idx.push(0, A, B, A, A + 1, B + 1, A, B + 1, B); }
  return o;
}

/* ================================================================== face */
export interface FaceLook { skin: string; brow: string; iris: string; /** long lashes */ lash?: boolean; /** thickness of the brows, 1 = normal */ heavy?: number; freckles?: boolean; /** size of the eyes, 1 = normal */ eye?: number; /** laughter and worry lines */ old?: boolean }
export interface ClinicFace extends Face { /** a mood's face laid over the usual one: k = how much. tilt -1 angry … +1 worried brows */ over: { k: number; open: number; smile: number; mouth: number; brow: number; tilt: number } }
const faceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, name: "clinic-face" });
interface Bit { o: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; n: THREE.Vector3; from: number; to: number; pts: number[]; bend?: number[] }
/** eyes, brows and mouth as one light mesh; blinking, looking and talking move its corners */
export function makeClinicFace(L: FaceLook): ClinicFace {
  const pos: number[] = [], nor: number[] = [], cols: number[] = [], idx: number[] = [], bits: Bit[] = []; let bit: Bit;
  const lum = new THREE.Color(L.skin).getHSL({ h: 0, s: 0, l: 0 }).l, deep = lum < 0.5, dark = deep ? "#170d0b" : "#291913", lip = deep ? "#6f2c28" : "#b5574d";
  const begin = (x: number, y: number) => { const f = onFace(x, y, 0), n = f.n, ax = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(); bit = { o: f.p, x: ax, y: new THREE.Vector3().crossVectors(n, ax), n, from: pos.length / 3, to: 0, pts: [] }; bits.push(bit); };
  /** height of the face above the flat frame of a feature */
  const rise = (x: number, y: number) => { let h = 0; for (let i = 0; i < 5; i++) { va.copy(bit.o).addScaledVector(bit.x, x).addScaledVector(bit.y, y).addScaledVector(bit.n, h); h -= skull(va.x, va.y, va.z) * 0.95; } return h; };
  const vert = (x: number, y: number, h: number, nx: number, ny: number, c: THREE.Color, k = 1) => { bit.pts.push(x, y, h + rise(x, y)); va.copy(bit.n).addScaledVector(bit.x, nx).addScaledVector(bit.y, ny).normalize(); nor.push(va.x, va.y, va.z); cols.push(c.r * k, c.g * k, c.b * k); pos.push(0, 0, 0); return pos.length / 3 - 1; };
  /** flat dome; shape bends the outline */
  const dome = (cx: number, cy: number, rx: number, ry: number, h0: number, h: number, color: string, seg: number, k = 1, shape?: (x: number, y: number) => [number, number]) => {
    const c = new THREE.Color(color), mid = vert(cx, cy, h0 + h, 0, 0, c, k), R = h > 0.003 ? [[0.62, 0.8], [1, 0]] : [[1, 0]]; let prev = -1;
    for (const [q, e] of R) { const s0 = pos.length / 3; for (let i = 0; i < seg; i++) { const a = (i / seg) * PI * 2; let x = Math.cos(a) * q!, y = Math.sin(a) * q!; if (shape) [x, y] = shape(x, y); vert(cx + x * rx, cy + y * ry, h0 + h * e!, Math.cos(a) * q! * 0.7, Math.sin(a) * q! * 0.7, c, k); } for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; if (prev < 0) idx.push(mid, s0 + i, s0 + j); else idx.push(prev + i, s0 + i, s0 + j, prev + i, s0 + j, prev + j); } prev = s0; }
  };
  /** soft line through points with a ridge along its middle */
  const line = (pts: [number, number][], r: number[], h: number, color: string, h0 = 0.0004) => {
    const c = new THREE.Color(color), n = pts.length, s0 = pos.length / 3;
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, ux = -ty / l, uy = tx / l, w = r[Math.min(r.length - 1, Math.round((i / (n - 1)) * (r.length - 1)))]!; for (const [q, e] of [[1, 0], [0, 1], [-1, 0]] as const) vert(p[0] + ux * w * q, p[1] + uy * w * q, h0 + h * e, ux * q * 0.8, uy * q * 0.8, c); });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 2; j++) { const a = s0 + i * 3 + j, b = a + 1, d = a + 3, e = d + 1; idx.push(a, b, d, b, e, d); }
  };
  const q9 = [-1, -0.75, -0.4, 0, 0.4, 0.75, 1], arc = (mid: number, h: number) => q9.flatMap((q) => [0, 1, 2].map(() => (q * q - mid) * h)), EX = 0.074, EY = -0.012, k = L.eye ?? 1, EW = 0.0245 * k, EH = 0.0345 * k, shuts: Bit[] = [], opens: Bit[] = [], pupils: Bit[] = [], brows: Bit[] = [];
  for (const s of [-1, 1]) {
    begin(s * EX, EY); dome(0, 0, EW, EH, -0.0012, 0.0062, dark, 14);
    if (L.lash) for (const [x, y, dx, dy] of [[0.78, 0.66, 0.3, 0.2], [0.98, 0.3, 0.33, 0.06]] as const) line([[s * EW * x, EH * y], [s * EW * (x + dx), EH * (y + dy)]], [0.0026, 0.0009], 0.0016, dark, 0.0006);
    opens.push(bit!); begin(s * EX, EY); dome(0, -EH * 0.34, EW * 0.76, EH * 0.52, 0.0036, 0.0021, L.iris, 10); dome(0, -EH * 0.56, EW * 0.5, EH * 0.24, 0.0045, 0.0012, L.iris, 9, 1.55);
    dome(EW * 0.3, EH * 0.42, EW * 0.36, EH * 0.27, 0.0052, 0.0012, "#ffffff", 8, 1.35); dome(-EW * 0.34, -EH * 0.32, EW * 0.17, EH * 0.13, 0.0058, 0.0006, "#ffffff", 6, 1.35); pupils.push(bit!);
    begin(s * EX, EY); line(q9.map((q) => [q * EW * 1.06, 0]), [0.0018, 0.0042, 0.0046, 0.0042, 0.0018], 0.0028, dark); bit!.bend = arc(0.5, 0.0145 * k); shuts.push(bit!);
    begin(s * 0.077, 0.053); const w = 0.0052 * (L.heavy ?? 1); line([-1, -0.55, 0, 0.55, 1].map((q) => [s * q * 0.0245, (1 - q * q) * 0.0068 - (q > 0 ? q * 0.0035 : 0)]), [w * 0.55, w, w * 1.05, w * 0.8, w * 0.25], 0.004, L.brow); brows.push(bit!);
  }
  const MY = -0.093; begin(0, MY); line(q9.map((q) => [q * 0.027, 0]), [0.0022, 0.0036, 0.0038, 0.0036, 0.0022], 0.0026, lip); const mouth = bit!; mouth.bend = arc(0.55, 0.0135);
  begin(0, MY - 0.001); const D = (x: number, y: number): [number, number] => [x, y > 0 ? y * 0.4 : y]; dome(0, 0, 0.027, 0.026, 0.0012, 0.0012, "#7d2f2c", 16, 1, D); dome(0, -0.0165, 0.0135, 0.0072, 0.0026, 0.0009, "#ea8078", 9); const hole = bit!; hole.bend = hole.pts.filter((_, i) => i % 3 === 1).map((y) => Math.max(0, y) * 1.3); begin(0, MY - 0.001); line([[-0.018, 0.0052], [0, 0.006], [0.018, 0.0052]], [0.0032, 0.0036, 0.0032], 0.0008, "#fffaf2", 0.0028); const teeth = bit!;
  begin(0, -0.047); dome(0, 0, 0.0145, 0.0112, -0.0015, 0.0095, `#${new THREE.Color(L.skin).lerp(new THREE.Color("#d9694e"), 0.13).getHexString()}`, 10); const nose = bit!; // small round nose
  begin(0, 0); if (L.freckles) for (const s of [-1, 1]) for (const [x, y] of [[0.092, -0.056], [0.107, -0.046], [0.121, -0.057]] as const) { const f = onFace(s * x, y, 0.0005), from = pos.length / 3; for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; va.copy(f.p).add(vb.set(Math.cos(a) * 0.0032, Math.sin(a) * 0.0032, -s * Math.cos(a) * 0.002)); pos.push(va.x, va.y, va.z); nor.push(f.n.x, f.n.y, f.n.z); const c = new THREE.Color(L.skin).lerp(new THREE.Color("#9c4a22"), 0.5); cols.push(c.r, c.g, c.b); } idx.push(from, from + 1, from + 2, from, from + 2, from + 3, from, from + 3, from + 4); } bits.pop();
  if (L.old) for (const s of [-1, 1]) { begin(s * 0.108, -0.028); line([[s * 0.008, 0.02], [s * 0.017, 0.016]], [0.0016, 0.0008], 0.0009, tone(L.skin, -0.32)); line([[s * 0.009, 0.012], [s * 0.018, 0.006]], [0.0016, 0.0008], 0.0009, tone(L.skin, -0.32)); }
  bits.forEach((b) => (b.to = b.from + b.pts.length / 3));
  const g = new THREE.BufferGeometry(), P = new THREE.Float32BufferAttribute(pos, 3); P.setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", P); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.02, 0.13), 0.16);
  const m = new THREE.Mesh(g, faceMat); m.name = "face"; m.castShadow = m.receiveShadow = false; const group = new THREE.Group(); group.name = "face"; group.add(m);
  const A = P.array as Float32Array;
  const write = (b: Bit, dx: number, dy: number, sx: number, sy: number, rot: number, bend = 0) => {
    const cs = Math.cos(rot), sn = Math.sin(rot); for (let i = b.from, j = 0, q = 0; i < b.to; i++, j += 3, q++) { const u = b.pts[j]! * sx, v = (b.pts[j + 1]! + (b.bend ? b.bend[q]! * bend : 0)) * sy, x = u * cs - v * sn + dx, y = u * sn + v * cs + dy, h = sx === 0 ? -0.02 : b.pts[j + 2]!; A[i * 3] = b.o.x + b.x.x * x + b.y.x * y + b.n.x * h; A[i * 3 + 1] = b.o.y + b.x.y * x + b.y.y * y + b.n.y * h; A[i * 3 + 2] = b.o.z + b.x.z * x + b.y.z * y + b.n.z * h; }
  };
  const last = [9, 9, 9, 9, 9, 9, 9], over = { k: 0, open: 1, smile: 0, mouth: 0, brow: 0, tilt: 0 };
  const set = (open: number, smile: number, mo: number, brow: number, lx: number, ly: number) => {
    const e = over.k; let tilt = Math.min(0, brow) * 0.35; if (e > 0) { open = mix(open, Math.min(over.open, Math.max(open, 0) * 1.4 + (over.open > 0.9 ? 0.0 : 0)), e); smile = mix(smile, over.smile, e); mo = mix(mo, over.mouth, e); brow = mix(brow, over.brow, e); tilt = mix(tilt, over.tilt, e); }
    const now = [open, smile, mo, brow, lx, ly, tilt]; if (now.every((v, i) => Math.abs(v - last[i]!) < 0.006)) return; now.forEach((v, i) => (last[i] = v));
    const o = Math.max(0, Math.min(1.16, open)), on = o > 0.3, sy = Math.max(0.3, o), dy = on ? -(1 - Math.min(1, o)) * EH * 0.3 : 0;
    for (let i = 0; i < 2; i++) {
      write(opens[i]!, 0, dy, on ? 1 + (1 - o) * 0.06 : 0, sy, 0); write(pupils[i]!, lx * 0.004, dy + ly * 0.004, on ? 1 : 0, sy, 0); write(shuts[i]!, 0, smile > 0.55 ? -0.002 : -0.005, on ? 0 : 1, 1, 0, smile > 0.55 ? -0.9 : 0.8);
      const s = i ? 1 : -1; write(brows[i]!, -s * Math.max(0, -tilt) * 0.006, brow * 0.012 - Math.max(0, -tilt) * 0.009 - (1 - Math.min(1, o)) * 0.003, 1, 1, -s * tilt * 0.42);
    }
    const w = Math.max(0, Math.min(1.25, mo)); write(mouth, 0, 0, w > 0.13 ? 0 : 1, 1, 0, Math.max(-1, Math.min(1.1, smile))); const round = (1 - ramp(0.1, 0.6, smile)) * (1 - ramp(0.65, 0.95, w)), wide = w > 0.13 ? mix(0.66 + w * 0.4, 0.38 + w * 0.42, round) : 0; write(hole, 0, 0, wide, Math.max(0.24, w), 0, round); write(teeth, 0, 0, w > 0.62 ? wide : 0, Math.min(1, w), 0);
    P.needsUpdate = true;
  };
  write(nose, 0, 0, 1, 1, 0); for (const b of bits) if (!opens.includes(b) && !pupils.includes(b) && !shuts.includes(b) && !brows.includes(b) && b !== mouth && b !== hole && b !== teeth) write(b, 0, 0, 1, 1, 0);
  set(1, 1, 0, 0, 0, 0); return { group, set, over };
}

/* ================================================================== head and hair */
const O: V3 = [0, 0.012, -0.014], K: Skin = rigid("head");
/** direction from the middle of the head: az 0 = front, + = the person's left (+X); el = up. Degrees */
const dirOf = (az: number, el: number): V3 => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD)];
const along = (s: Sdf, v: V3, up = 0): V3 => { const r = reach(s, O, v) + up; return [O[0] + v[0] * r, O[1] + v[1] * r, O[2] + v[2] * r]; };
const over = (s: Sdf, az: number, el: number, up = 0): V3 => along(s, dirOf(az, el), up);
const angles = (x: number, y: number, z: number): [number, number] => { const a = x - O[0], b = y - O[1], c = z - O[2]; return [Math.atan2(a, c) / RAD, Math.atan2(b, Math.hypot(a, c)) / RAD]; };

const SKULL: Sdf = blend(0.012, skull, ears); let skullPart: Part | null = null;
/** a part made in white, in another colour: the baked shading stays */
const dye = (p: Part, c: (i: number) => THREE.Color): Part => { const out = p.col.slice(); for (let i = 0; i < out.length; i += 3) { const k = c(i); out[i] = out[i]! * k.r; out[i + 1] = out[i + 1]! * k.g; out[i + 2] = out[i + 2]! * k.b; } return { ...p, col: out }; };
/** skin of the head: the module's skull with a blush that suits the tone; the nose belongs to the face */
export function headSkin(skin: string, hidden: (x: number, y: number, z: number) => boolean): Part {
  const c = new THREE.Color(skin), l = c.getHSL({ h: 0, s: 0, l: 0 }).l, b = c.clone().lerp(new THREE.Color(l > 0.7 ? "#f0776c" : l > 0.5 ? "#dd6a50" : "#a23c28"), l > 0.7 ? 0.5 : 0.42), o = new THREE.Color();
  const p = once(() => skullPart ??= mesh({ sdf: SKULL, from: [-0.25, -0.24, -0.23], to: [0.25, 0.23, 0.23], cell: 0.0285, skin: K, shade: 0.3, paint: "#ffffff" }));
  return slim(without(dye(p, (i) => { const x = p.pos[i]!, y = p.pos[i + 1]!, d = Math.hypot((Math.abs(x) - 0.118) / 0.052, (y + 0.07) / 0.036), k = p.pos[i + 2]! > 0 ? 1 - ramp(0.3, 1.2, d) : 0; return o.copy(c).lerp(b, Math.max(k * 0.9, Math.abs(x) > 0.2 ? 0.3 : 0)); }), hidden), 0.52);
}

export interface Lock { /** middle and half width in degrees round the head */ az: number; w: number; /** height angle of its tip */ tip: number; /** degrees the tip swings sideways */ lean?: number; /** lighter or darker */ tone?: number; /** other colour, a grey streak */ color?: string; /** tip stands off the head */ off?: number }
export interface Cap { /** volume the hair follows */ vol: Sdf; /** where the locks start from, [az, el]: crown, parting or the root of a tail */ pole: [number, number]; locks: Lock[]; color: string; /** relief between locks */ depth?: number; /** how pointed the ends are, degrees */ notch?: number; rows?: number; /** 1: the ends lie on the skin, 0: they hang at the volume */ tuck?: number; /** thickness at the ends */ rim?: number; /** clean hairline without points (hair combed back) */ straight?: boolean }
export interface Hair { parts: Part[]; /** true for points of the skull under this hair */ covers: (x: number, y: number, z: number) => boolean }

/** lighter where the light falls, darker towards the neck and between locks */
const hairTint = (hex: string) => { const c = new THREE.Color(hex), hi = c.clone().multiplyScalar(1.28).lerp(new THREE.Color("#c98a55"), Math.min(0.04, c.r * 0.4)), lo = c.clone().multiplyScalar(0.72), o = new THREE.Color(); return (x: number, y: number, z: number) => { const h = Math.hypot(x, z); return o.copy(lo).lerp(c, ramp(-0.17, 0.02, y)).lerp(hi, ramp(0.04, 0.13, y) * (1 - ramp(0.18, 0.225, y)) * ramp(0.02, 0.12, h) * (z > -0.05 ? 1 : 0.6)); }; };

/** a whole head of hair as one grid of locks that run from the crown to their pointed ends */
export function capHair(o: Cap): Hair {
  const L = [...o.locks].sort((a, b) => a.az - b.az), n = L.length, V = o.rows ?? 7, dep = o.depth ?? 0.013, notch = o.notch ?? 11, tuck = o.tuck ?? 0.85, pole = new THREE.Vector3(...dirOf(...o.pole));
  const near = (i: number, d: number) => { const j = i + d, q = L[((j % n) + n) % n]!; return { ...q, az: q.az + (j < 0 ? -360 : j >= n ? 360 : 0) }; };
  const cols: { az: number; el: number; lean: number; g: number; lock: Lock; off: number; up: number }[] = [];
  L.forEach((q, i) => {
    const p = near(i, -1), e0 = (p.az + p.w + q.az - q.w) / 2, x = near(i, 1), e1 = (q.az + q.w + x.az - x.w) / 2, h0 = Math.max(p.tip, q.tip) + (o.straight ? 0 : notch), h1 = Math.max(x.tip, q.tip) + (o.straight ? 0 : notch), l0 = ((p.lean ?? 0) + (q.lean ?? 0)) / 2, l1 = ((x.lean ?? 0) + (q.lean ?? 0)) / 2;
    const S = o.straight || Math.abs(q.az) > 85 ? [0, 0.36, 0.64] : [0, 0.25, 0.5, 0.75], a0 = tuck < 0.4 && h0 - q.tip > 34, a1 = tuck < 0.4 && h1 - q.tip > 34; // the back of the head gets along with fewer corners, a long edge beside the face needs more
    if (a0) S.push(0.11, 0.37); if (a1) S.push(0.63, 0.89); S.sort((m, l) => m - l);
    for (const s of S) {
      const u = Math.abs(2 * s - 1), side = s < 0.5 ? h0 : h1, sl = s < 0.5 ? l0 : l1;
      cols.push({ az: e0 + (e1 - e0) * s, el: o.straight ? mix(q.tip, (s < 0.5 ? (p.tip + q.tip) : (x.tip + q.tip)) / 2, u) : mix(q.tip, side, Math.pow(u, 1.25)), lean: mix(q.lean ?? 0, sl, u), g: Math.pow(Math.sin(PI * s), 0.62), lock: q, off: (q.off ?? 0) * (1 - u), up: (a0 && s < 0.5) || (a1 && s >= 0.5) ? 0.005 : 0 });
    }
  });
  const rows: V3[][] = Array.from({ length: V + 3 }, () => []), v = new THREE.Vector3(), h = new THREE.Vector3();
  for (const c of cols) {
    const dir = (t: number): V3 => { // great circle from the crown to the tip; the lean comes in towards the end
      h.set(...dirOf(c.az + c.lean * t * t, c.el)); const a = Math.acos(Math.max(-1, Math.min(1, pole.dot(h)))), s = Math.sin(a) || 1; v.copy(pole).multiplyScalar(Math.sin((1 - t) * a) / s).addScaledVector(h, Math.sin(t * a) / s).normalize(); return [v.x, v.y, v.z]; };
    for (let j = 0; j <= V; j++) {
      const t = j === 0 ? 0 : Math.pow(j / V, 0.9), d = dir(t), R = reach(o.vol, O, d), S = reach(skull, O, d), low = ramp(0.66, 1, t) * tuck, base = mix(R, Math.min(R, S + 0.0075), low);
      const r = base + dep * (c.g - 0.35) * ramp(0, 0.3, t) * (1 - 0.35 * ramp(0.75, 1, t)) + c.off * ramp(0.4, 1, t) + c.up; rows[j]!.push([O[0] + d[0] * r, O[1] + d[1] * r, O[2] + d[2] * r]);
      if (j === V) { const rim = o.rim ?? 0.014; for (const [k, q] of [[1, rim], [2, rim + 0.012]] as const) { const e = k === 2 ? dir(0.94) : d, r2 = Math.max(k === 2 ? S - 0.022 : S - 0.012, r - q); rows[V + k]!.push([O[0] + e[0] * r2, O[1] + e[1] * r2, O[2] + e[2] * r2]); } }
    }
  }
  const tints = new Map<string, ReturnType<typeof hairTint>>(), tint = (hex: string) => { let t = tints.get(hex); if (!t) tints.set(hex, (t = hairTint(hex))); return t; };
  const part = sheet(rows, { loop: true, skin: K, probe: 3, face: (p) => [p[0] - O[0], p[1] - O[1], p[2] - O[2]], paint: (r, i, p) => { const c = cols[i]!, k = r > V ? 0.42 : (0.6 + 0.45 * mix(1, c.g, ramp(0, 2.5, r))) * (1 + (c.lock.tone ?? 0)) * (r === V ? 0.86 : 1); return tint(c.lock.color ?? o.color)(...p).clone().multiplyScalar(k); } });
  const edge = (az: number) => { let el = -90; for (const c of cols) { const d = Math.abs((((az - c.az - c.lean) % 360) + 540) % 360 - 180); if (d < 11 && c.el > el) el = c.el; } return el < -89 ? 60 : el; };
  return { parts: [part], covers: (x, y, z) => { const [a, e] = angles(x, y, z); return e > edge(a) + 10; } };
}
/** single lock lying on a shape: [az, el, half width, height] from root to tip */
export function tress(on: Sdf, p: [number, number, number, number][], color: string, o: { n?: number; tone?: number; skin?: Skin } = {}): Part {
  const L = p.length - 1, N = o.n ?? 6, W = [-1, -0.55, 0, 0.55, 1], c = new THREE.CatmullRomCurve3(p.map(([a, e]) => new THREE.Vector3(...over(on, a, e))), false, "centripetal"), rows: V3[][] = [], paint = hairTint(color), tn = 1 + (o.tone ?? 0);
  for (let j = 0; j <= N; j++) {
    const k = j / N, f = k * L, a = Math.min(L - 1, Math.floor(f)), u = f - a, q = u * u * (3 - 2 * u), w = mix(p[a]![2], p[a + 1]![2], a === L - 1 ? u ** 1.4 : q), h = mix(p[a]![3], p[a + 1]![3], q), m = c.getPoint(k), v: V3 = [m.x - O[0], m.y - O[1], m.z - O[2]], l = Math.hypot(...v);
    const mid = along(on, [v[0] / l, v[1] / l, v[2] / l]), n = new THREE.Vector3(...grad(on, mid)), side = new THREE.Vector3().crossVectors(c.getTangent(k), n).normalize();
    rows.push(W.map((s): V3 => { const x = mid[0] + side.x * w * s, y = mid[1] + side.y * w * s, z = mid[2] + side.z * w * s, r = Math.hypot(x - O[0], y - O[1], z - O[2]), g = along(on, [(x - O[0]) / r, (y - O[1]) / r, (z - O[2]) / r]), e = Math.abs(s) === 1 ? -0.004 : h * (s === 0 ? 1 : 0.8); return [g[0] + n.x * e, g[1] + n.y * e, g[2] + n.z * e]; }));
  }
  return sheet(rows, { skin: o.skin ?? K, probe: 2, face: (q) => [q[0] - O[0], q[1] - O[1], q[2] - O[2]], paint: (r, i, q) => paint(...q).clone().multiplyScalar(tn * [0.6, 0.94, 1.08, 0.94, 0.6][i]! * (1 - 0.16 * ramp(0.75, 1, r / N))) });
}
/** hanging hair: a tail or a braid through points, with grooves (lobes) that may wind around it */
export function tail(pts: V3[], r: number[], color: string, o: { n: number; seg: number; lobes: number; groove: number; wind?: number; /** beads of a braid along the way */ beads?: number; skin?: Skin }): Part {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), rows: V3[][] = [], paint = hairTint(color), shade: number[][] = [], q = new THREE.Vector3(0, 0, 1);
  for (let j = 0; j <= o.n; j++) {
    const t = j / o.n, f = t * (r.length - 1), a = Math.min(r.length - 2, Math.floor(f)), u = f - a, m = c.getPoint(t), T = c.getTangent(t), x = new THREE.Vector3().crossVectors(q, T).normalize(), y = new THREE.Vector3().crossVectors(T, x), row: V3[] = [], sh: number[] = [];
    let R = mix(r[a]!, r[a + 1]!, u * u * (3 - 2 * u)); const b = o.beads ? Math.abs(Math.sin(t * PI * o.beads)) : 1; R *= o.beads ? 0.64 + 0.42 * Math.pow(b, 0.55) : 1;
    for (let i = 0; i < o.seg; i++) { const g = (i / o.seg) * PI * 2, w = Math.abs(Math.cos((g * o.lobes) / 2 + t * (o.wind ?? 0))), k = R * (1 - o.groove * (1 - Math.pow(w, 0.6))); row.push([m.x + (x.x * Math.cos(g) + y.x * Math.sin(g)) * k, m.y + (x.y * Math.cos(g) + y.y * Math.sin(g)) * k, m.z + (x.z * Math.cos(g) + y.z * Math.sin(g)) * k]); sh.push((0.62 + 0.42 * w) * (o.beads ? 0.5 + 0.56 * Math.pow(b, 0.7) : 1)); }
    rows.push(row); shade.push(sh);
  }
  const end = c.getPoint(1); rows.push(rows[0]!.map((): V3 => [end.x, end.y - 0.004, end.z])); shade.push(rows[0]!.map(() => 0.7));
  return sheet(rows, { loop: true, skin: o.skin ?? K, probe: 1, face: (p) => { const m = c.getPoint(1 / o.n); return [p[0] - m.x, p[1] - m.y, p[2] - m.z]; }, paint: (j, i, p) => paint(p[0], Math.max(p[1], -0.12) + 0.03, p[2]).clone().multiplyScalar(shade[j]![i]!) });
}
/** ring of cloth around a tail */
export const tie = (p: V3, axis: V3, r: number, t: number, color: string, skin: Skin = K, N = 10, seg = 4): Part => { const n = new THREE.Vector3(...axis).normalize(), a = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new THREE.Vector3().crossVectors(n, a); return cord(Array.from({ length: N }, (_, i): V3 => { const q = (i / N) * PI * 2; return [p[0] + (a.x * Math.cos(q) + b.x * Math.sin(q)) * r, p[1] + (a.y * Math.cos(q) + b.y * Math.sin(q)) * r, p[2] + (a.z * Math.cos(q) + b.z * Math.sin(q)) * r]; }), t, color, skin, { loop: true, n: N, seg }); };
/** round tight curls all over, on a cap of hair that closes the gaps between them */
export function curlyHair(color: string, hem: (az: number) => number): Hair {
  const vol = grow(egg([0, 0.02, -0.018], [0.198, 0.194, 0.192]), 0.016), c: [number, number, number, number][] = [], G = PI * (3 - Math.sqrt(5)), N = 74;
  for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 1.6, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * G, el = Math.asin(Math.max(-1, y)) / RAD, az = Math.atan2(Math.sin(a) * r, Math.cos(a) * r) / RAD; if (el < hem(az) + 3) continue; const p = over(vol, az, el, -0.016 + 0.004 * Math.sin(i * 7.7)); c.push([p[0], p[1], p[2], 0.0415 + 0.005 * Math.sin(i * 12.9)]); }
  const under = grow(skull, 0.012), rim: Sdf = (x, y, z) => { const [a, e] = angles(x, y, z); return (hem(a) - e) * RAD * 0.19; };
  const sdf: Sdf = (x, y, z) => { let d = 0.07, e = 0.07; for (const q of c) { const dx = x - q[0], dy = y - q[1], dz = z - q[2], m = dx * dx + dy * dy + dz * dz, far = e + q[3]; if (m > far * far) continue; const v = Math.sqrt(m) - q[3]; if (v < d) { e = d; d = v; } else if (v < e) e = v; } const k = Math.max(0.012 - (e - d), 0) / 0.012; return Math.min(d - k * k * 0.003, Math.max(under(x, y, z), rim(x, y, z))); };
  const tint = hairTint(color);
  return { parts: [slim(mesh({ sdf, from: [-0.27, -0.16, -0.27], to: [0.27, 0.29, 0.25], cell: 0.0245, skin: K, hide: skull, hideDepth: 0.0, shade: 0.7, paint: (x, y, z) => tint(x, y, z) }), 0.5)], covers: (x, y, z) => { const [a, e] = angles(x, y, z); return e > hem(a) + 12; } };
}
/** a pointed tuft that stands off the hair */
export const tuft = (on: Sdf, a: [number, number], b: [number, number, number], r: number, color: string): Part => { const p = over(on, a[0], a[1], -0.012), q = over(on, b[0], b[1], b[2]), m: V3 = [mix(p[0], q[0], 0.35), mix(p[1], q[1], 0.6) + 0.006, mix(p[2], q[2], 0.35)]; return tail([p, m, q], [r, r * 0.8, 0.003], color, { n: 4, seg: 6, lobes: 1, groove: 0 }); };

/* ================================================================== things worn on the head */
/** round glasses that sit on the nose and the ears */
export function glasses(color: string, r = 0.046, skin: Skin = K): Part[] {
  const out: Part[] = [], z0 = onFace(0.074, -0.014, 0.014).p.z; for (const s of [1, -1]) out.push(cord(Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * PI * 2, x = s * 0.075 + Math.cos(a) * r, y = -0.014 + Math.sin(a) * r * 0.95; return [x, y, Math.max(onFace(x, y, 0.007).p.z, z0 - Math.abs(x) * 0.5 + 0.034)]; }), 0.0046, color, skin, { loop: true, n: 16, seg: 3 }));
  const z = onFace(0, -0.012, 0.016).p.z; out.push(cord([[-0.031, -0.008, z0 + 0.018], [0, 0.001, z + 0.003], [0.031, -0.008, z0 + 0.018]], 0.0042, color, skin, { n: 3, seg: 3 }));
  for (const s of [1, -1]) out.push(cord([[s * 0.12, -0.006, z0 - 0.026], [s * 0.18, -0.002, 0.092], [s * 0.207, -0.002, 0.004]], 0.0042, color, skin, { n: 2, seg: 3 }));
  return out;
}
/** lid of a hat as rows [radius x, radius z, height, shift z] around the head, tilted back a little */
const lidOf = (prof: [number, number, number, number][], n: number, tilt: number, at: V3, color: Tint): Part => { const s = Math.sin(tilt), c = Math.cos(tilt); return sheet(prof.map(([rx, rz, y, z]) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * PI * 2, x = Math.cos(a) * rx, w = z - Math.sin(a) * rz; return [at[0] + x, at[1] + y * c - w * s, at[2] + y * s + w * c]; })), { loop: true, paint: color, skin: K, probe: 1, face: (p) => [p[0] - at[0], p[1] - at[1], p[2] - at[2]] }); };
/** curved peak in front of a hat; R = the hat's front radius */
function peak(R: number, len: number, y: number, z0: number, sag: number, color: string): Part {
  const M = 12, A = 1.06, rows: V3[][] = [[], [], [], [], []];
  for (let i = 0; i <= M; i++) { const q = (i / M - 0.5) * 2, a = q * A, e = len * Math.max(0, 1 - q * q) ** 0.45; ([[0, 0.005], [0.5, 0.006], [1, 0.0], [0.97, -0.006], [0.1, -0.007]] as const).forEach(([u, t], j) => { const x = Math.sin(a) * (R + e * u * 0.25), z = Math.cos(a) * R + z0 + e * u; rows[j]!.push([x, y + 0.13 * (Math.cos(a) - 1) * R - sag * u * u - (x / 0.2) ** 2 * 0.026 * u + t, z]); }); }
  return sheet(rows, { paint: color, skin: K, dim: (r) => (r > 2 ? 0.25 : 0), probe: 1, face: () => [0, 1, 0] });
}
export interface Hat { parts: Part[]; /** hair above this plane is pressed flat */ line: number }
/** officer's cap: dark band, wide flat top, shiny peak, badge */
export function officerCap(top: string, dark: string, star: string): Hat {
  const at: V3 = [0, 0.088, -0.012], t = -0.09;
  return { line: 0.1, parts: [lidOf([[0.214, 0.221, -0.004, 0], [0.222, 0.229, 0.002, 0], [0.222, 0.229, 0.044, 0], [0.216, 0.223, 0.05, 0]], 22, t, at, dark), lidOf([[0.216, 0.223, 0.046, 0], [0.234, 0.241, 0.064, 0.002], [0.252, 0.259, 0.088, 0.006], [0.249, 0.256, 0.103, 0.006], [0.2, 0.206, 0.117, 0.004], [0, 0, 0.121, 0]], 22, t, at, top),
    peak(0.216, 0.088, 0.108, -0.008, 0.03, "#23212b"), emblem({ p: [0, 0.137, 0.2215], n: [0, 0.02, 1] }, 0.026, star, K)] };
}
/** round soft cap with a curved peak */
export function roundCap(main: string, dark: string, sign?: string): Hat {
  const at: V3 = [0, 0.085, -0.014], t = -0.16, tint = tone(main, -0.1);
  return { line: 0.09, parts: [lidOf([[0.214, 0.22, -0.006, 0], [0.222, 0.228, 0.0, 0], [0.223, 0.229, 0.022, 0], [0.219, 0.226, 0.028, 0]], 24, t, at, dark), lidOf([[0.2195, 0.2265, 0.02, 0], [0.2215, 0.2325, 0.062, 0.003], [0.2, 0.212, 0.115, 0.006], [0.148, 0.158, 0.16, 0.006], [0.074, 0.079, 0.187, 0.003], [0, 0, 0.194, 0]], 24, t, at, (_r, i) => (i % 4 === 2 ? tint : main)),
    peak(0.213, 0.135, 0.12, -0.008, 0.032, dark), lidOf([[0.017, 0.017, 0.187, 0], [0.015, 0.015, 0.197, 0], [0, 0, 0.201, 0]], 8, t, at, dark), ...(sign ? [emblem({ p: [0, 0.171, 0.2165], n: [0, 0.16, 1] }, 0.03, sign, K, true)] : [])] };
}
/** the nurse's little folded cap */
export function nurseCap(hairTop: number, color: string, cross: string): Part[] {
  const y = hairTop - 0.034, F = (h: number, a: number) => h * (1 + 0.32 * -Math.sin(a)), n = 20, rows = ([[0.098, 0.07, -0.012], [0.106, 0.077, 0.0], [0.121, 0.086, 0.054], [0.118, 0.083, 0.062], [0.104, 0.071, 0.058], [0.05, 0.034, 0.05], [0, 0, 0.05]] as const).map(([rx, rz, h]) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * PI * 2 + PI, z = -Math.sin(a) * rz; return [Math.cos(a) * rx * (1 - 0.1 * Math.max(0, z / (rz || 1))), y + F(h, a) - (z * z + (Math.cos(a) * rx) ** 2 * 0.55) * (h < 0.03 ? 1.5 : 0.9), z + 0.062 + h * 0.25]; }));
  const f = rows[1]!.reduce((a, b) => (b[2] > a[2] ? b : a)), g = rows[2]!.reduce((a, b) => (b[2] > a[2] ? b : a)), m: V3 = [0, (f[1] + g[1]) / 2, (f[2] + g[2]) / 2], d: V3 = [0, -(g[2] - f[2]), g[1] - f[1]], l = Math.hypot(...d);
  return [sheet(rows, { loop: true, paint: color, skin: K, dim: (r) => (r === 0 ? 0.3 : r > 4 ? 0.12 : 0), probe: 1, face: (p) => [p[0], 0, p[2] - 0.062] }), emblem({ p: m, n: [0, d[1] / l, d[2] / l] }, 0.02, cross, K, true)];
}
/** cloth band from ear to ear over the hair, with a small bow */
export function hairBand(on: Sdf, color: string, bow: string, lay = 0.012): Part[] {
  const N = 20, prof: [number, number][] = [[-0.0195, -0.012], [-0.017, 0.003], [0, 0.0075], [0.017, 0.003], [0.0195, -0.012]], rows: V3[][] = prof.map(() => []);
  for (let i = 0; i <= N; i++) { const a = (i / N - 0.5) * 212 * RAD, d: V3 = [Math.sin(a), Math.cos(a) * 0.97, Math.cos(a) * 0.24 - 0.02], l = Math.hypot(...d), v: V3 = [d[0] / l, d[1] / l, d[2] / l], p = along(on, v, lay - 0.03 * ramp(72, 104, Math.abs(a / RAD))); prof.forEach(([w, h], j) => rows[j]!.push([p[0] + v[0] * h, p[1] + v[1] * h + w * -0.24, p[2] + v[2] * h + w * 0.97])); }
  const bd: V3 = [Math.sin(0.72), Math.cos(0.72) * 0.97, Math.cos(0.72) * 0.24 - 0.02], bl = Math.hypot(...bd), b = along(on, [bd[0] / bl, bd[1] / bl, bd[2] / bl], lay + 0.012), knot = (dx: number, dy: number, r: V3, z: number): Part => sheet(([-1, -0.55, 0.1, 0.7, 1] as const).map((q) => Array.from({ length: 8 }, (_, i): V3 => { const a = (i / 8) * PI * 2, e = Math.sqrt(Math.max(0, 1 - q * q)), u = q * r[0], v = Math.cos(a) * r[1] * e * (0.75 + 0.35 * q), w = Math.sin(a) * r[2] * e, cs = Math.cos(z), sn = Math.sin(z); return [b[0] + dx + u * cs - v * sn, b[1] + dy + u * sn + v * cs, b[2] + w - (dx + u * cs) * 0.75]; })), { loop: true, paint: bow, skin: K, probe: 2, face: (p) => [p[0] - b[0] - dx, p[1] - b[1] - dy, p[2] - b[2] + dx * 0.75] });
  return [sheet(rows, { paint: (r) => (r === 2 ? color : tone(color, -0.06)), skin: K, probe: 2, face: (p) => p }), knot(0.032, 0.008, [0.035, 0.029, 0.016], 0.3), knot(-0.028, 0.014, [0.035, 0.029, 0.016], PI + 0.1), knot(0.002, 0.011, [0.013, 0.014, 0.017], 0)];
}
/** short full beard with a moustache */
export function beard(color: string, grey: string): Part[] {
  const N = 20, tint = hairTint(color), g = new THREE.Color(grey), low = (a: number) => mix(-64, -30, ramp(52, 84, Math.abs(a))), rows: V3[][] = [[], [], [], [], []];
  for (let i = 0; i <= N; i++) { const az = (i / N - 0.5) * 164, b = Math.abs(az), hi = b < 26 ? mix(-37.5, -33, ramp(8, 26, b)) : mix(-33, 2, ramp(26, 82, b)), lo = low(az), th = 0.013 * (1 - 0.5 * ramp(60, 82, b)); ([[0, -0.003], [0.08, 0.7], [0.45, 1], [0.88, 0.8], [1, -0.2]] as const).forEach(([u, h], j) => rows[j]!.push(over(skull, az, mix(hi, lo, u), j ? th * h : -0.002))); }
  const ink = (_r: number, i: number, p: V3) => tint(p[0], 0.02, 0).clone().lerp(g, i > 7 && i < 13 ? 0.62 : i % 4 === 1 ? 0.22 : 0.04);
  const m = ([1, -1] as const).map((s) => { const raw = tress(skull, [[s * -1.5, -23, 0.009, 0.01], [s * 6, -23.2, 0.0125, 0.016], [s * 13.5, -26, 0.0105, 0.0125], [s * 19.5, -30.5, 0.002, 0.003]], color, { n: 4 }), q = { ...raw, col: raw.col.slice() }; const c = new THREE.Color(grey); for (let i = 0; i < q.col.length; i += 3) { q.col[i] = mix(q.col[i]!, c.r, 0.22); q.col[i + 1] = mix(q.col[i + 1]!, c.g, 0.22); q.col[i + 2] = mix(q.col[i + 2]!, c.b, 0.22); } return q; });
  return [sheet(rows, { paint: ink, skin: K, dim: (r) => (r === 4 ? 0.3 : 0), probe: 2, face: (p) => [p[0], p[1] - 0.02, p[2]] }), ...m];
}
/** strips of gauze wound over whatever hair there is, with a tiny cross; made from the finished head */
export function bandage(head: Part[]): Part {
  const P: [number, number, number][] = []; for (const p of head) for (let i = 0; i < p.pos.length; i += 3) { const x = p.pos[i]! - O[0], y = p.pos[i + 1]! - O[1], z = p.pos[i + 2]! - O[2]; if (y > -0.09) P.push([x, y, z]); }
  const out = (v: V3) => { let r = reach(skull, O, v) + 0.002; for (const q of P) { const l = Math.hypot(...q), c = (q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) / l; if (c > 0.982 && l < 0.262) r = Math.max(r, l * c + 0.0015); } return r; };
  const wrap = (h0: number, tilt: number, roll: number, w: number, lay: number): Part => { const N = 26, rows: V3[][] = [[], [], [], []]; const radii: number[] = [], ds: V3[][] = []; for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2, e = (h0 + tilt * Math.cos(a) + roll * Math.sin(a)) * RAD, d = (k: number): V3 => { const q = e + k * w; return [Math.sin(a) * Math.cos(q), Math.sin(q), Math.cos(a) * Math.cos(q)]; }; ds.push([d(-1), d(-0.86), d(0.86), d(1)]); radii.push(Math.max(out(d(-0.7)), out(d(0)), out(d(0.7)))); } for (let i = 0; i < N; i++) { const r = Math.max(radii[i]!, (radii[(i + 1) % N]! + radii[(i + N - 1) % N]!) / 2) + lay; ds[i]!.forEach((d, j) => { const q = r + (j === 1 || j === 2 ? 0.004 : -0.012); rows[j]!.push([O[0] + d[0] * q, O[1] + d[1] * q, O[2] + d[2] * q]); }); } return sheet(rows, { loop: true, paint: (r) => (r === 0 ? "#efe9df" : "#fdfbf6"), skin: K, dim: (r) => (r === 0 ? 0.25 : 0), probe: 1, face: (p) => p }); };
  const a = wrap(26, 1, 0, 0.115, 0), b = wrap(28, 1.5, 5.5, 0.095, 0.0032), v = dirOf(-20, 26.5); let r = 0; for (const q of [a, b]) for (let i = 0; i < q.pos.length; i += 3) { const x = q.pos[i]! - O[0], y = q.pos[i + 1]! - O[1], z = q.pos[i + 2]! - O[2], l = Math.hypot(x, y, z); if ((x * v[0] + y * v[1] + z * v[2]) / l > 0.965) r = Math.max(r, l); } r += 0.0015; return merge(a, b, emblem({ p: [O[0] + v[0] * r, O[1] + v[1] * r, O[2] + v[2] * r], n: v }, 0.0175, C.rose, K, true, 0.0025));
}
/** one small flat mark on the forehead */
export function wound(): Part {
  const f = onFace(0.058, 0.088, 0.001), n = f.n, a = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new THREE.Vector3().crossVectors(n, a);
  return sheet([1, 0.7, 0].map((q, j) => Array.from({ length: 12 }, (_, i): V3 => { const t = (i / 12) * PI * 2, r = q * (1 + 0.1 * Math.sin(t * 3)), p = f.p.clone().addScaledVector(a, Math.cos(t) * 0.0165 * r).addScaledVector(b, Math.sin(t) * 0.0115 * r).addScaledVector(n, j ? 0.0012 : -0.001); return [p.x, p.y, p.z]; })), { loop: true, paint: (r) => (r ? "#c65662" : C.rose), skin: K, face: () => [n.x, n.y, n.z] });
}

/* ================================================================== cloth */
export interface Ctx { k: Build; d: Dims; s: ReturnType<typeof shapeOf>; T: Sdf; A: Sdf; L: Sdf; F: Sdf; body: Sdf; top: Skin; leg: Skin; skin: string }
/** like skinTop, but cloth below the hips only half follows the thighs and never tears between them */
const hang = (d: Dims): Skin => { const f = skinTop(d); return (x, y, z) => { const w = f(x, y, z), low = w[3]![1] + w[4]![1] + w[5]![1], th = 0.42 * (1 - ramp(d.hip - 0.12, d.hip + 0.01, y)), l = ramp(-0.13, 0.13, x); w[3]![1] = low * (1 - th); w[4]![1] = low * th * l; w[5]![1] = low * th * (1 - l); return w; }; };
const bodies = new Map<Build, Omit<Ctx, "skin">>();
export const ctx = (k: Build, skin: string): Ctx => { let c = bodies.get(k); if (!c) { const d = DIMS[k], T = torsoSdf(k), A = armSdf(k), L = legSdf(k), F = footSdf(k); bodies.set(k, (c = { k, d, s: shapeOf(k), T, A, L, F, body: blend(0.025, T, A, L, F), top: hang(d), leg: skinLeg(d) })); } return { ...c, skin }; };
/** skirts, coats and aprons: hangs over both thighs, follows them when sitting and drops over the knees; `back` = how much the back follows */
const overLegs = (c: Ctx, y0: number, back = 0.9): Skin => (x, y, z) => { if (y > c.d.hip - 0.005) return c.top(x, y, z); const k = (0.92 * (1 - ramp(mix(y0, c.d.hip, 0.35), c.d.hip + 0.01, y)) + 0.06) * mix(back, 1, ramp(-0.08, 0.04, z)), l = ramp(-0.1, 0.1, x), q = 0.85 * (1 - ramp(c.d.knee + 0.025, c.d.knee + 0.13, y)); return [[J.hipsD, 1 - k], [J.legL, k * l * (1 - q)], [J.legR, k * (1 - l) * (1 - q)], [J.shinL, k * l * q], [J.shinR, k * (1 - l) * q]].sort((a, b) => b[1]! - a[1]!) as [number, number][]; };

const armDir: V3 = [Math.sin(REST), -Math.cos(REST), 0], NECK: V3 = [0, 0, -0.004];
/** cloth thickness from neck to hem */
const drape = (sh: number, ch: number, hm: number) => (_x: number, y: number) => { const a = ramp(0.6, 0.78, y), b = ramp(0.82, 0.9, y), n = ramp(0.925, 0.965, y); return (hm + (ch - hm) * a + (sh - ch) * b) * (1 - n) + 0.004 * n; };
/** cut edges keep the cloth's own direction, so that no dark wedge climbs up from a hem */
const flatRim = (p: Part, raw: Sdf): Part => { for (let i = 0; i < p.pos.length; i += 3) { const q: V3 = [p.pos[i]!, p.pos[i + 1]!, p.pos[i + 2]!]; if (Math.abs(raw(...q)) > 0.008) continue; const n = grad(raw, q, 0.004); p.nor[i] = n[0]; p.nor[i + 1] = n[1]; p.nor[i + 2] = n[2]; } return p; };

export interface TopOpts { color: string; /** thickness at shoulder, chest, hem */ g?: [number, number, number]; hem?: number; sleeve?: number; loose?: [number, number, number]; neck?: number; carve?: Sdf[]; cuff?: string; cuffH?: number; hemColor?: string; hemH?: number; ribs?: boolean; cell?: number; keep?: number; bareHem?: boolean }
export interface Top { parts: Part[]; /** the cloth without its openings */ raw: Sdf; sdf: Sdf; hem: number }
export function top(c: Ctx, o: TopOpts): Top {
  const { d, s } = c, [r0, r1, r2] = o.loose ?? [0.009, 0.014, 0.018], end = d.upper + d.fore, H = o.hem ?? 0.525, sl = o.sleeve ?? end - 0.016, g = drape(...(o.g ?? [0.012, 0.018, 0.018]));
  const sleeve = mirror(blend(0.03, limb(armPoint(d, 1, -0.015), armPoint(d, 1, d.upper), s.arm + 0.004 + r0, s.elbow + r1), limb(armPoint(d, 1, d.upper), armPoint(d, 1, end + 0.05), s.elbow + r1, s.wrist + r2)));
  const seat = blend(0.07, c.T, egg([0, d.hip - 0.035, 0.002], [d.hipX + s.thigh + 0.012, 0.12, s.thigh + 0.034])), at = armPoint(d, 1, sl), trunk = grow(seat, g), raw = blend(0.045, trunk, sleeve), short = blend(0.045, both(0.006, trunk, half([0, H, 0], [0, -1, 0])), both(0.006, sleeve, mirror(half(at, armDir))));
  const hole = limb([0, d.shoulderY + 0.03, NECK[2]], [0, 1.2, NECK[2]], o.neck ?? 0.01), sdf0 = both(0.006, short, half([0, 0.99, 0], [0, 1, 0])), sdf = o.neck || o.carve ? cut(0.006, sdf0, ...(o.neck ? [hole] : []), ...(o.carve ?? [])) : sdf0;
  const cell = o.cell ?? 0.0375, X = cell * Math.ceil((at[0] + 0.075) / cell);
  const parts = [slim(flatRim(mesh({ sdf, from: [-X, Math.min(H, at[1] - 0.035) - 0.03, -0.2], to: [X, 1.0, 0.2], cell, paint: o.color, skin: c.top, hide: blend(0.02, c.T, c.A), hideDepth: 0.007, occluder: blend(0.02, sdf, c.L), shade: 0.5 }), raw), o.keep ?? 0.42)];
  // cuffs belong to the arm alone, also where they brush against the chest
  const cs: Skin = (x, y, z) => { const w = c.top(x, y, z), a = w[6]![1] + w[7]![1] + w[8]![1]; return a > 0.05 ? w.slice(6) : [[w[6]![0], 1]]; };
  parts.push(...twin(band(raw, { c: at, up: [-armDir[0], -armDir[1], 0], h: o.cuffH ?? 0.022, t: 0.0045, n: 9, color: o.cuff ?? tone(o.color, -0.08), skin: cs, inside: 0.01, deep: true }), cs));
  if (!o.bareHem) parts.push(band(raw, { c: [0, H, 0], up: [0, 1, 0], h: o.hemH ?? 0.02, t: 0.0045, n: o.ribs ? 24 : 20, color: o.hemColor ?? tone(o.color, -0.08), skin: c.top, ribs: o.ribs }));
  return { parts, raw, sdf, hem: H };
}
/** skin inside a neckline and a ring of cloth around it */
export function neckline(c: Ctx, s: Sdf, r: number, ring: string, o: { t?: number; fill?: string; n?: number } = {}): Part[] {
  const n = 12, rows = [r + 0.002, r - 0.02, 0.05].map((q) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * PI * 2; return lift(onTop(s, Math.cos(a) * q, NECK[2] + Math.sin(a) * q * 0.97), 0.003); }));
  const m = o.n ?? 12, t = o.t ?? 0.007;
  return [sheet(rows, { loop: true, paint: o.fill ?? c.skin, skin: c.top, dim: (i) => [0.4, 0.14, 0.25][i]!, probe: 1, face: () => [0, 1, 0] }), cord(Array.from({ length: m }, (_, i): V3 => { const a = (i / m) * PI * 2; return lift(onTop(s, Math.cos(a) * r, NECK[2] + Math.sin(a) * r * 0.97), t * 0.35); }), t, ring, c.top, { loop: true, n: m, seg: 4 })];
}
/** collar lying on the shoulders: r0 opening radius, w width, gap = opening at the front in radians, point = length of its corners */
export function collar(c: Ctx, s: Sdf, o: { r0: number; w: number; gap: number; color: string; edge?: string; point?: number; n?: number; thick?: number; round?: boolean }): Part {
  const y0 = (a: number) => onTop(s, Math.cos(a) * o.r0, NECK[2] + Math.sin(a) * o.r0 * 0.97).p[1], n = o.n ?? 12, th = o.thick ?? 1, rows: V3[][] = Array.from({ length: 6 }, () => []);
  for (let i = 0; i <= n; i++) {
    const a = PI / 2 + o.gap / 2 + (i / n) * (PI * 2 - o.gap), e = Math.min(i, n - i) / n, w = o.w * (o.round ? 0.45 + 0.55 * ramp(-0.02, 0.1, e) : 1) + (o.point ?? 0.01) * (1 - ramp(0, 0.14, e));
    ([[-0.005, -0.006], [0.002, 0.0115], [w * 0.5, 0.012], [w - 0.009, 0.0098], [w, 0.004], [w - 0.002, -0.004]] as const).forEach(([r, h], j) => {
      let k = o.r0 + r, q = onTop(s, Math.cos(a) * k, NECK[2] + Math.sin(a) * k * 0.97); if (Math.sin(a) < 0.5) for (let g = 0; g < 12 && y0(a) - q.p[1] > Math.max(0.004, r) * 1.02; g++) { k -= Math.max(0.0006, (k - o.r0) * 0.09); q = onTop(s, Math.cos(a) * k, NECK[2] + Math.sin(a) * k * 0.97); }
      rows[j]!.push(lift(q, h * (h > 0 ? th : 1)));
    });
  }
  return sheet(rows, { paint: (r) => (o.edge && r >= 4 ? o.edge : o.color), skin: c.top, dim: (r) => (r === 0 ? 0.5 : r === 5 ? 0.35 : 0), probe: 2, face: () => [0, 1, 0] });
}
const handCache = new Map<Build, Part[]>();
export const hands = (c: Ctx): Part[] => { const h = once(() => { let q = handCache.get(c.k); if (!q) { const raw = once(() => handParts(c.k, "#ffffff", 0.0158)); handCache.set(c.k, (q = raw.map((p) => slim(p, 0.43)))); } return q; }); const t = new THREE.Color(c.skin); return h.map((p) => dye(p, () => t)); };

export interface PantsOpts { color: string; g?: number; hem?: number; loose?: [number, number, number]; waist?: number; cuff?: string; cuffH?: number; over?: Sdf; keep?: number }
export function trousers(c: Ctx, o: PantsOpts): { parts: Part[]; raw: Sdf } {
  const { d, s } = c, [a, b, e] = o.loose ?? [0.008, 0.01, 0.015], W = o.waist ?? d.hip + 0.045, xk = d.hipX + 0.004, xh = d.hipX + 0.006, H = o.hem ?? 0.086, cell = 0.0385, X = cell * Math.ceil(0.2 / cell);
  const leg = mirror(blend(0.04, limb([d.hipX, d.hip, 0], [xk, d.knee, 0.004], s.thigh + a, s.knee + b), limb([xk, d.knee, 0.004], [xh, 0.03, -0.006], s.knee + b, s.ankle + e), egg([xk, d.knee - 0.085, -0.014], [s.knee + 0.007, 0.095, s.knee + 0.007])));
  const raw = blend(0.035, both(0.02, grow(c.T, o.g ?? 0.012), half([0, W, 0], [0, 1, 0])), leg), sdf = both(0.006, raw, half([0, H, 0], [0, -1, 0]));
  return { raw, parts: [slim(flatRim(mesh({ sdf, from: [-X, H - 0.03, -0.17], to: [X, W + 0.04, 0.19], cell, paint: o.color, skin: c.leg, hide: o.over ?? c.body, hideDepth: 0.006, shade: 0.45 }), raw), o.keep ?? 0.37), ...twin(band(leg, { c: [xh, H, -0.004], up: [0, 1, 0], h: o.cuffH ?? 0.018, t: 0.0055, n: 9, color: o.cuff ?? tone(o.color, -0.1), skin: c.leg, inside: 0.012, deep: true }), c.leg)] };
}
/** stockings or bare calves between a skirt and the shoes */
export const calves = (c: Ctx, from: number, to: number, color: string, g = 0.003): Part => { const rows: V3[][] = [], n = 9, S = grow(c.L, g), m = 4; for (let j = 0; j <= m; j++) { const y = mix(from, to, j / m), k = 1 - ramp(c.d.knee - 0.05, c.d.knee + 0.05, y); rows.push(Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * PI * 2, v: V3 = [Math.cos(a), 0, -Math.sin(a)], o: V3 = [c.d.hipX, y, -0.004 * k], r = reach(S, o, v); return [o[0] + v[0] * r, y, o[2] + v[2] * r]; })); } return merge(...twin(sheet(rows, { loop: true, paint: color, skin: c.leg, probe: 2, face: (p) => [p[0] - c.d.hipX, 0, p[2]], dim: (r) => (r === 0 ? 0.3 : r === m ? 0.2 : 0) }), c.leg)); };

/** one grid for the upper, one for the sole: sneaker (laces, white toe), loafer (low, dark), boot (higher), sock (no sole) */
export function shoes(c: Ctx, kind: "sneaker" | "loafer" | "boot" | "sock", color: string, sole: string, trim = "#fbf7f0", stocking = "#fbf6ec"): Part[] {
  const X = c.d.hipX, high = kind === "boot" ? 0.128 : kind === "sneaker" ? 0.1 : kind === "sock" ? 0.15 : 0.082, w = kind === "sock" ? 0.9 : kind === "loafer" ? 0.96 : 1.02, out: Part[] = [];
  const up = move(blend(0.028, limb([0, 0.046, -0.036], [0, 0.047, 0], 0.047 * w, 0.045 * w), limb([0, 0.045, 0], [0.002, 0.036, 0.085], 0.043 * w, 0.038 * w), egg([0.003, 0.034, 0.1], [0.046 * w, 0.033, 0.049]), limb([0, 0.05, -0.022], [0, high, -0.012], 0.047 * w, (kind === "boot" ? 0.052 : kind === "sock" ? c.s.ankle + 0.005 : 0.046))), [X, 0, 0]);
  const M: V3 = [X, 0.036, 0.016], N = 12, at = (a: number, e: number, l = 0): V3 => { const v: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], r = reach(up, M, v) + l; return [M[0] + v[0] * r, M[1] + v[1] * r, M[2] + v[2] * r]; };
  // corners at even distances round the outline, so that the toe is as round as the heel
  const fine = Array.from({ length: 97 }, (_, i) => (i / 96) * PI * 2), pts = fine.map((q) => at(q, 0)), len = [0]; for (let i = 1; i < 97; i++) len.push(len[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![2] - pts[i - 1]![2]));
  const A = Array.from({ length: N }, (_, q) => { const l = (q / N) * len[96]!; let i = 1; while (i < 96 && len[i]! < l) i++; return fine[i - 1]! + (fine[i]! - fine[i - 1]!) * ((l - len[i - 1]!) / (len[i]! - len[i - 1]! || 1)); });
  const until = (a: number, f: (p: V3) => number) => { let lo = -0.5, hi = 1.5; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (f(at(a, m)) < 0) lo = m; else hi = m; } return lo; }, H = kind === "sock" ? 0.004 : kind === "loafer" ? 0.017 : 0.028, rim = (p: V3) => p[1] - high + Math.min(0.055, p[2] + 0.012) * 0.28;
  const base = A.map((a) => until(a, (p) => p[1] - (H - 0.012))), rise = A.map((a) => until(a, rim)), Q = kind === "loafer" ? 3 : 4, rows = Array.from({ length: Q + 1 }, (_, r) => A.map((a, i) => at(a, mix(base[i]!, rise[i]!, r / Q))));
  // the edge of the opening, and the ankle in its sock standing in it
  const leg = grow(c.L, 0.001), ankle = (y: number): V3[] => A.map((a): V3 => { const v: V3 = [Math.cos(a), 0, Math.sin(a)], r = reach(leg, [X, Math.max(y, 0.075), -0.004], v); return [X + v[0] * r, y, -0.004 + v[2] * r]; });
  rows.push(A.map((a, i) => at(a, rise[i]!, 0.004)), ankle(high - 0.018), ankle(high + 0.03)); if (kind === "sock" || kind === "boot") rows.length = Q + 2; if (kind === "sock") rows.unshift(A.map((): V3 => [X, 0.001, M[2]]));
  const face = (p: V3): V3 => [p[0] - M[0], p[1] - M[1], p[2] - M[2]];
  const skin: Skin = kind === "sock" ? c.leg : (x, y, z) => { const t = ramp(0.055, 0.1, z), u = ramp(high + 0.012, high + 0.028, y), l = x > 0; return [[l ? J.footL : J.footR, (1 - t) * (1 - u)], [l ? J.toeL : J.toeR, t * (1 - u)], [l ? J.shinL : J.shinR, u]]; };
  out.push(sheet(rows, { loop: true, paint: (r) => (kind === "sock" ? color : r > Q + 1 ? stocking : r > Q ? trim : color), skin, probe: kind === "sock" ? 2 : 1, face, dim: (r) => (r === Q + 2 ? 0.4 : 0) }));
  if (kind !== "sock") {
    const th = kind === "loafer" ? 0.004 : 0.0075; out.push(sheet(([[0.0005, -1], [0, -0.007], [0.003, th * 0.8], [H - 0.003, th], [H + 0.001, -0.02]] as const).map(([y, t]) => A.map((a): V3 => { const v: V3 = [Math.cos(a), 0, Math.sin(a)], r = t < -0.5 ? 0 : reach(up, M, v) + t; return [M[0] + v[0] * r, y, M[2] + v[2] * r]; })), { loop: true, paint: sole, skin, dim: (r) => (r < 2 ? 0.25 : 0), probe: 2, face: (p) => [p[0] - X, 0, p[2] - M[2]] }));
    const onUp = (z: number, x: number, h: number): V3 => { let y = 0.14; for (let i = 0; i < 26; i++) { const e = up(X + x, y, z); if (e < 0.0005) break; y -= e * 0.85; } return [X + x, y + h, z]; };
    if (kind !== "loafer") for (const z of [0.05, 0.071]) out.push(cord([-0.022, 0, 0.022].map((x) => onUp(z + Math.abs(x) * 0.3, x, 0.0022)), 0.0042, trim, skin, { seg: 3, n: 2 }));
    else out.push(sheet([-0.012, -0.009, 0.009, 0.012].map((dz, j) => [-0.03, -0.015, 0, 0.015, 0.03].map((x) => onUp(0.056 + dz + Math.abs(x) * 0.25, x, j % 3 ? 0.004 : -0.002))), { paint: trim, skin, probe: 1, face: () => [0, 1, 0.3] }));
  }
  return out.flatMap((q) => twin(q, skin));
}

/* ---- pieces that make a uniform ---- */
const quad = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const pair = (f: (m: (p: [number, number][]) => [number, number][]) => Part): Part[] => [f((p) => p), f((p) => p.map(([x, y]): [number, number] => [-x, y]).reverse())];
const soft = (x0: number, y0: number, x1: number, y1: number, r = 0.01): [number, number][] => [[x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1], [x0, y1], [x0, y0 + r]];
const around = (c: Ctx, on: Sdf, y: number, h: number, color: string, t = 0.004, n = 22): Part => band(on, { c: [0, y, 0], up: [0, 1, 0], h, t, n, color, skin: c.top, inside: 0.004 });
const armBand = (c: Ctx, on: Sdf, at: number, h: number, color: string): Part[] => twin(band(on, { c: armPoint(c.d, 1, at), up: [-armDir[0], -armDir[1], 0], h, t: 0.004, n: 10, color, skin: c.top, inside: 0.004 }), c.top);
const line = (c: Ctx, on: Sdf, ys: number[], x: number, r: number, color: string, h = 0.001): Part => cord(ys.map((y) => lift(front(on, x, y), h)), r, color, c.top, { n: ys.length, seg: 4 });
/** open front of a coat or cardigan */
const opening = (half0: number, y0: number, k: number): Sdf => (x, y, z) => (z < 0 ? 0.2 : Math.abs(x) - half0 - Math.max(0, y - y0) * k);
/** what the clothes under an open front show, with its own collar */
function under(c: Ctx, color: string, y0: number, hide: Sdf, o: { collar?: string; g?: number; w?: number } = {}): Part[] {
  const tee = grow(c.T, o.g ?? 0.009), W = o.w ?? 0.085, n = 6, ys = [0.94, 0.9, 0.85, 0.78, 0.7, y0];
  return [bake(sheet(ys.map((y) => Array.from({ length: n + 1 }, (_, i): V3 => lift(front(tee, ((i / n) * 2 - 1) * W, y), 0))), { paint: color, skin: c.top, face: () => [0, 0, 1] }), hide, 0.5), collar(c, tee, { r0: 0.06, w: 0.03, gap: 0.5, color: o.collar ?? tone(color, 0.18), point: 0.014, n: 10 })];
}
/** turned edge that runs up an open front, around the neck and down again */
function lapelEdge(c: Ctx, on: Sdf, half0: number, y0: number, k: number, y1: number, r: number, color: string): Part {
  const L: V3[] = [y1, (y1 + y0) / 2, y0, y0 + (0.88 - y0) * 0.5, 0.88].map((y) => lift(front(on, half0 + Math.max(0, y - y0) * k + 0.002, y), 0.001)), B = [40, 90].map((a): V3 => { const g = -a * RAD; return lift(onTop(on, Math.cos(g) * 0.088, NECK[2] + Math.sin(g) * 0.088), 0.002); }), S = lift(onTop(on, 0.09, 0.0), 0.002);
  const left = [...L, S, B[0]!], pts = [...left, B[1]!, ...left.slice().reverse().map((p): V3 => [-p[0], p[1], p[2]])]; return cord(pts, r, color, c.top, { n: 26, seg: 5 });
}
/** cloth below the hips as one hanging grid: a skirt, or the tails of a coat when gap > 0 */
function hanging(c: Ctx, o: { y1: number; y0: number; r1: number; r0: number; color: string; gap?: number; gap0?: number; wave?: number; n?: number; edge?: string; edgeH?: number; back?: number; /** cloth above, which the first rows cover */ over?: Sdf; /** the first row slips this far under the cloth above */ tuck?: number }): Part {
  const N = o.n ?? 22, vol = blend(0.05, c.T, egg([0, c.d.hip, 0], [0.152, 0.12, 0.112])) , S = 4, ys: [number, number][] = [], open = !!o.gap, eh = o.edgeH ?? 0.018;
  for (let i = 0; i <= S; i++) { const u = i / S; ys.push([mix(o.y1, o.y0 + eh, u), mix(o.r1, o.r0, u ** 1.2)]); } if (o.tuck) ys.unshift([o.y1 + 0.02, o.r1 - o.tuck]); if (o.edge) ys.push([o.y0 + eh - 0.0015, o.r0 + 0.0025]); ys.push([o.y0 + 0.003, o.r0 + 0.002], [o.y0, o.r0 - 0.006], [o.y0 + 0.02, o.r0 - 0.013], [o.y1 - 0.05, o.r1 - 0.014]);
  const rows = ys.map(([y, r], j) => Array.from({ length: open ? N + 1 : N }, (_, i): V3 => { const g = open ? mix(o.gap!, o.gap0 ?? o.gap!, ramp(o.y1, o.y0, y)) / 2 : 0, a = open ? PI / 2 + g + (i / N) * (PI * 2 - g * 2) : (i / N) * PI * 2, v: V3 = [Math.cos(a), 0, Math.sin(a)], R0 = reach(vol, [0, Math.max(y, c.d.hip + 0.01), 0], v) + r + (o.wave ?? 0) * Math.sin(a * 7 + 0.4) * ramp(o.y1, o.y0, y), R = o.over && j === 1 ? Math.max(R0, reach(o.over, [0, y, 0], v) + 0.0035) : R0; return [v[0] * R, y, v[2] * R]; }));
  return bake(sheet(rows, { loop: !open, paint: (r) => { const q = r - (o.tuck ? 1 : 0), e = o.edge ? 1 : 0; return q > S + e + 1 ? tone(o.color, -0.2) : q > S && e ? o.edge! : o.color; }, skin: overLegs(c, o.y0, o.back), probe: 1, face: (p) => [p[0], 0, p[2]] }), blend(0.02, c.L, c.A), 0.35);
}
/** front panel with a slightly raised edge: apron, bib. w(y) = half width */
function panel(c: Ctx, on: Sdf, w: (y: number) => number, ys: number[], color: string, h: number, skin: Skin): Part {
  const n = 6, rows = ys.map((y) => Array.from({ length: n + 3 }, (_, i): V3 => { const u = Math.max(-1, Math.min(1, ((i - 1) / n) * 2 - 1)); return lift(front(on, u * w(y), y), i === 0 || i === n + 2 ? -0.004 : h); })), a = rows[0]!, b = rows[rows.length - 1]!;
  return sheet([a.map((p): V3 => [p[0], p[1] + 0.001, p[2] - h - 0.004]), ...rows, b.map((p): V3 => [p[0], p[1] - 0.001, p[2] - h - 0.004])], { paint: color, skin, probe: 2, face: () => [0, 0, 1] });
}

export interface Outfit { parts: Part[]; /** where a badge, cuff or strap may sit */ on: Sdf }
const BUTTON = "#fdfcfa";
export const WARDROBE = {
  receptionist(c: Ctx): Part[] {
    const knit = "#efd6a8", t = top(c, { color: knit, carve: [opening(0.03, 0.7, 0.16)], neck: 0.08, hem: 0.505, g: [0.016, 0.022, 0.024], loose: [0.011, 0.018, 0.02], cuff: tone(knit, -0.09), hemColor: tone(knit, -0.09), hemH: 0.028 }), p = trousers(c, { color: C.charcoal, loose: [0.007, 0.008, 0.011] });
    return [...t.parts, ...under(c, "#86b9d0", 0.615, t.sdf), lapelEdge(c, t.raw, 0.03, 0.7, 0.16, 0.51, 0.0088, tone(knit, -0.07)), ...[0.86, 0.79, 0.72, 0.65].map((y) => button(grow(c.T, 0.009), 0, y, 0.0072, BUTTON, c.top)), ...[0.63, 0.57].map((y) => button(t.raw, 0.041, y, 0.0085, C.honey, c.top)),
      sewn(t.raw, soft(-0.12, 0.768, -0.07, 0.803, 0.006), 0.006, C.porcelain, c.top, { inset: 0.003 }), sewn(grow(t.raw, 0.0055), quad(-0.114, 0.789, -0.076, 0.797), 0.0016, C.rose, c.top, { inset: 0.001 }), sewn(grow(t.raw, 0.0055), quad(-0.11, 0.776, -0.082, 0.781), 0.0014, C.stone, c.top, { inset: 0.001 }), ...hands(c), ...p.parts, ...shoes(c, "loafer", "#8a5a3c", "#4b3226", "#a8744f")];
  },
  doctor(c: Ctx): Part[] {
    const coat = "#fbfaf7", t = top(c, { color: coat, carve: [opening(0.028, 0.72, 0.26)], neck: 0.078, hem: 0.565, bareHem: true, g: [0.018, 0.025, 0.028], loose: [0.012, 0.018, 0.022], cuff: "#eeebe5", keep: 0.33 }), S = t.raw, p = trousers(c, { color: "#565d74", loose: [0.007, 0.008, 0.012], keep: 0.3 });
    const f = (x: number, y: number) => lift(front(S, x, y), 0.0085), b = [35, 90].map((a) => lift(onTop(S, Math.cos(-a * RAD) * 0.098, NECK[2] + Math.sin(-a * RAD) * 0.094), 0.02)), side = [f(0.05, 0.75), f(0.074, 0.815), lift(front(S, 0.088, 0.87), 0.012), lift(onTop(S, 0.1, 0.012), 0.017), b[0]!], m = side.map((q): V3 => [-q[0], q[1], q[2]]);
    const tubes = "#3f4a63", end = f(-0.05, 0.7);
    return [...t.parts, ...under(c, "#86b9d0", 0.615, t.sdf, { collar: "#a3cadb" }), ...[0.85, 0.77, 0.69].map((y) => button(grow(c.T, 0.009), 0, y, 0.0068, BUTTON, c.top)), hanging(c, { y1: 0.578, y0: 0.375, r1: 0.031, r0: 0.04, color: coat, gap: 0.4, gap0: 0.62, back: 0.8, edge: "#f1eee8", tuck: 0.012, over: S, n: 16 }),
      collar(c, S, { r0: 0.077, w: 0.036, gap: 1.5, color: coat, n: 12, point: 0 }), ...pair((q) => sewn(S, q([[0.032, 0.722], [0.052, 0.752], [0.088, 0.83], [0.069, 0.84], [0.083, 0.868], [0.08, 0.9], [0.063, 0.885], [0.046, 0.8]]), 0.0065, "#f3f0ea", c.top, { inset: 0.003, step: 0.06 })), ...pair((q) => sewn(S, q(soft(0.062, 0.588, 0.122, 0.642)), 0.006, "#f0ede6", c.top)), sewn(S, soft(0.078, 0.735, 0.118, 0.775), 0.005, "#f0ede6", c.top),
      cord([side[0]!, ...side.slice(1), b[1]!, ...m.slice().reverse()], 0.0068, tubes, c.top, { n: 17, seg: 3 }), cord([m[0]!, f(-0.052, 0.725), end], 0.006, tubes, c.top, { n: 3, seg: 4 }), button(grow(S, 0.005), -0.05, 0.693, 0.0195, C.steel, c.top, 0.5), button(grow(S, 0.005), 0.05, 0.742, 0.0085, C.steel, c.top), sewn(S, quad(0.09, 0.768, 0.097, 0.797), 0.0085, C.rose, c.top, { inset: 0.001 }), ...hands(c), ...p.parts, ...shoes(c, "loafer", "#5b4636", "#33261d", "#6f5745", "#474d61")];
  },
  nurse(c: Ctx): Part[] {
    const main = "#df9092", white = "#fdfaf6", y0 = 0.452, t = top(c, { color: main, hem: 0.575, bareHem: true, g: [0.011, 0.015, 0.011], cuff: white, cuffH: 0.026, sleeve: 0.2, loose: [0.014, 0.02, 0.016] }), S = t.raw, sk = overLegs(c, y0), vol = blend(0.05, c.T, egg([0, c.d.hip, 0], [0.152, 0.12, 0.112]));
    const on: Sdf = (x, y, z) => (y > 0.62 ? S(x, y, z) : vol(x, Math.max(y, c.d.hip + 0.01), z) - mix(0.014, 0.044, Math.min(1, Math.max(0, (0.62 - y) / 0.15)) ** 1.2)), p = trousers(c, { color: "#f3e7df", loose: [0.008, 0.011, 0.017], hem: 0.09, cuff: "#e8d6cc", keep: 0.32 });
    return [...t.parts, hanging(c, { y1: 0.62, y0, r1: 0.011, r0: 0.038, color: main, wave: 0.003, n: 18 }), panel(c, on, (y) => 0.1 + (0.6 - y) * 0.16, [0.6, 0.55, 0.51, 0.472], white, 0.006, sk), panel(c, S, (y) => 0.066 + (0.8 - y) * 0.06, [0.8, 0.75, 0.7, 0.64], white, 0.006, c.top), around(c, S, 0.612, 0.034, white, 0.0095, 18), ...twin(cord([lift(front(S, 0.062, 0.795), 0.007), lift(front(S, 0.072, 0.86), 0.005), lift(onTop(S, 0.08, 0.005), 0.007), lift(front(S, 0.07, 0.86, -1), 0.005), lift(front(S, 0.03, 0.66, -1), 0.007)], 0.0088, white, c.top, { n: 6, seg: 3 }), c.top),
      collar(c, S, { r0: 0.066, w: 0.046, gap: 0.24, color: white, point: 0, n: 14, round: true }), emblem(front(grow(S, 0.0062), 0, 0.745), 0.02, C.rose, c.top, true, 0.003), ...pair((q) => sewn(grow(on, 0.006), q(soft(0.02, 0.503, 0.08, 0.553)), 0.005, "#efe6dc", sk)), foreArm(c, 0.19), ...hands(c), ...p.parts, ...shoes(c, "sneaker", white, "#fbf7f0", main)];
  },
  paramedic(c: Ctx): Part[] {
    const main = "#e08040", t = top(c, { color: main, hem: 0.52, g: [0.018, 0.026, 0.024], loose: [0.013, 0.02, 0.024], cuff: C.charcoal, hemColor: C.charcoal, hemH: 0.026 }), S = t.raw, sil = "#eef0f1", p = trousers(c, { color: C.charcoal, loose: [0.01, 0.013, 0.018], hem: 0.1 });
    return [...t.parts, ...neckline(c, S, 0.08, tone(main, -0.1), { fill: "#f4efe6" }), collar(c, S, { r0: 0.068, w: 0.044, gap: 0.55, color: C.charcoal, point: 0.012 }), around(c, S, 0.615, 0.03, sil, 0.0045), around(c, S, 0.7, 0.03, sil, 0.0045), ...armBand(c, S, 0.262, 0.028, sil), line(c, S, [0.895, 0.82, 0.74, 0.66, 0.58, 0.525], 0, 0.0062, "#f4efe6", 0.004), emblem(front(S, 0.074, 0.8), 0.026, "#fdfcfa", c.top, true), sewn(S, soft(-0.108, 0.783, -0.05, 0.812, 0.006), 0.0055, "#fdfcfa", c.top, { inset: 0.003 }), ...hands(c), ...p.parts, ...pair((q) => sewn(p.raw, q(soft(0.09, 0.395, 0.135, 0.45)), 0.006, tone(C.charcoal, 0.1), c.leg)), ...shoes(c, "boot", "#34313b", "#201e26", "#5d5966")];
  },
  officer(c: Ctx): Part[] {
    const main = "#5a85ad", navy = "#33435b", t = top(c, { color: main, hem: 0.622, bareHem: true, g: [0.013, 0.018, 0.012], cuff: tone(main, -0.14) }), S = t.raw, p = trousers(c, { color: navy, waist: 0.665, g: 0.0165, over: c.T, loose: [0.008, 0.01, 0.014] }), belt = grow(c.T, 0.021);
    return [...t.parts, ...neckline(c, S, 0.078, tone(main, -0.12), { fill: "#f4efe6" }), collar(c, S, { r0: 0.066, w: 0.043, gap: 0.5, color: tone(main, -0.16), point: 0.014 }), sewn(S, [[-0.015, 0.7], [0, 0.682], [0.015, 0.7], [0.011, 0.862], [0.016, 0.888], [-0.016, 0.888], [-0.011, 0.862]], 0.0085, navy, c.top, { inset: 0.003, step: 0.07 }), emblem(front(S, 0.07, 0.808), 0.026, C.butter, c.top), sewn(S, soft(-0.11, 0.797, -0.05, 0.82, 0.004), 0.005, "#dfe5ea", c.top, { inset: 0.002 }), ...pair((q) => sewn(S, q(soft(0.047, 0.715, 0.104, 0.768)), 0.005, tone(main, -0.09), c.top)),
      ...twin(sheet([-0.017, -0.014, 0.014, 0.017].map((z, j) => [0.098, 0.12, 0.145, 0.165].map((x) => lift(onTop(S, x, z), j % 3 ? 0.007 : -0.002))), { paint: navy, skin: c.top, probe: 1, face: () => [0, 1, 0] }), c.top), around(c, belt, 0.632, 0.036, "#2b2932", 0.0045, 22), sewn(grow(belt, 0.0045), soft(-0.022, 0.633, 0.022, 0.667, 0.004), 0.006, C.brass, c.top, { inset: 0.004 }), ...[-0.108, 0.118].map((x) => sewn(grow(belt, 0.004), soft(x - 0.02, 0.612, x + 0.02, 0.664, 0.006), 0.017, "#33313b", c.top, { inset: 0.005, dir: 1 })), ...p.parts, ...shoes(c, "loafer", "#2f2d37", "#1f1d25", "#413e4a", "#2b3244")];
  },
  visitor(c: Ctx): Part[] {
    const main = "#9880bf", t = top(c, { color: main, hem: 0.515, g: [0.017, 0.028, 0.025], loose: [0.014, 0.022, 0.024], ribs: true, hemH: 0.034, cuffH: 0.03, hemColor: tone(main, -0.1), cuff: tone(main, -0.1) }), S = t.raw, p = trousers(c, { color: C.charcoal, loose: [0.01, 0.014, 0.02], hem: 0.09 });
    return [...t.parts, ...neckline(c, S, 0.082, "#f4efe6"), ...hood(c, S, main), sewn(S, [[-0.082, 0.562], [0.082, 0.562], [0.09, 0.585], [0.055, 0.66], [-0.055, 0.66], [-0.09, 0.585]], 0.008, tone(main, -0.13), c.top, { step: 0.06 }), ...hands(c), ...p.parts, ...shoes(c, "sneaker", "#f4efe6", "#fbf7f0", tone(main, -0.1))];
  },
  "patient-a"(c: Ctx): Part[] {
    const main = "#d97a45", t = top(c, { color: main, hem: 0.525, g: [0.014, 0.022, 0.021], loose: [0.011, 0.017, 0.02], ribs: true, hemH: 0.032, cuffH: 0.03 }), S = t.raw, p = trousers(c, { color: "#7d5a42", loose: [0.009, 0.012, 0.017] });
    return [...t.parts, ...neckline(c, S, 0.082, tone(main, -0.1), { fill: "#fbf3e6", t: 0.0085 }), collar(c, S, { r0: 0.062, w: 0.032, gap: 0.55, color: "#fbf3e6", point: 0.012, n: 12, thick: 1.3 }), ...[0.0, 0.026].flatMap((e) => [zig(c, S, 0.742 - e, e ? tone(main, 0.45) : "#fbf3e6")]), ...hands(c), ...p.parts, ...shoes(c, "loafer", "#6b4a36", "#3f2b20", "#83603f", "#d9b48a")];
  },
  "patient-b"(c: Ctx): Part[] {
    const main = "#a68cc9", white = "#fdf8f2", t = top(c, { color: main, hem: 0.6, bareHem: true, g: [0.012, 0.016, 0.012], cuff: white, loose: [0.013, 0.018, 0.02] }), S = t.raw;
    return [...t.parts, hanging(c, { y1: 0.65, y0: 0.355, r1: 0.013, r0: 0.062, color: main, wave: 0.01, n: 22, edge: "#f6ecf6", edgeH: 0.016 }), around(c, S, 0.63, 0.024, tone(main, -0.16), 0.0075, 18), ...neckline(c, S, 0.076, tone(main, 0.2)), collar(c, S, { r0: 0.066, w: 0.05, gap: 0.2, color: white, point: 0, n: 14, round: true }), ...[0.84, 0.782, 0.724].map((y) => button(S, 0, y, 0.0092, white, c.top)), ...hands(c), calves(c, 0.43, 0.075, "#f7ecdf"), ...shoes(c, "loafer", "#9a5f55", "#5d3a35", "#b87a6d")];
  },
  "patient-c"(c: Ctx): Part[] {
    const sky = "#8fbdd2", den = "#4a739b", t = top(c, { color: sky, hem: 0.675, bareHem: true, g: [0.013, 0.017, 0.006], cuff: tone(sky, -0.1), loose: [0.011, 0.017, 0.02], cuffH: 0.028 }), S = t.raw, p = trousers(c, { color: den, waist: 0.712, g: 0.0225, over: c.T, loose: [0.01, 0.013, 0.02], hem: 0.1, cuff: "#c9dbe8", cuffH: 0.028 }), on = blend(0.02, p.raw, S);
    const strap = (x: number, y: number, d: number) => lift(front(S, x, y, d), 0.006);
    return [...t.parts, ...neckline(c, S, 0.08, tone(sky, -0.12)), around(c, grow(c.T, 0.0225), 0.69, 0.024, tone(den, -0.12), 0.0035), panel(c, S, (y) => 0.078 + (0.83 - y) * 0.09, [0.828, 0.79, 0.745, 0.698], den, 0.0085, c.top), sewn(grow(S, 0.0085), soft(-0.04, 0.735, 0.04, 0.792), 0.005, tone(den, 0.1), c.top), emblem(front(grow(S, 0.0135), 0, 0.763), 0.017, C.butter, c.top, false, 0.003),
      ...twin(cord([strap(0.062, 0.818, 1), strap(0.074, 0.868, 1), lift(onTop(S, 0.082, 0.004), 0.007), strap(0.066, 0.86, -1), strap(0.04, 0.77, -1), strap(0.028, 0.7, -1)], 0.0098, tone(den, -0.08), c.top, { n: 8, seg: 4 }), c.top), ...pair((q) => { const s = q([[1, 0]])[0]![0]; return button(grow(S, 0.0105), 0.061 * s, 0.812, 0.0105, C.brass, c.top); }), ...pair((q) => sewn(on, q(soft(0.055, 0.575, 0.11, 0.62)), 0.005, tone(den, 0.1), c.leg)), ...hands(c), ...p.parts, ...shoes(c, "sneaker", C.rose, "#fbf7f0", "#fbf7f0")];
  },
  "patient-d"(c: Ctx): Part[] {
    const main = "#e9b94c", t = top(c, { color: main, hem: 0.53, g: [0.013, 0.021, 0.021], loose: [0.006, 0.012, 0.018], ribs: true, hemH: 0.034, cuffH: 0.03 }), S = t.raw, p = trousers(c, { color: "#4c6b92", loose: [0.008, 0.011, 0.016], cuff: "#a9c0d6", cuffH: 0.024, hem: 0.095 });
    return [...t.parts, ...neckline(c, S, 0.084, tone(main, -0.1), { t: 0.0095 }), sewn(S, quad(0.05, 0.76, 0.098, 0.812), 0.006, tone(main, -0.16), c.top, { inset: 0.003 }), ...hands(c), ...p.parts, ...shoes(c, "sneaker", C.sage, "#fbf7f0", "#fbf7f0")];
  },
  "patient-e"(c: Ctx): Part[] {
    const main = "#94c0d6", pipe = "#fdfcfa", t = top(c, { color: main, hem: 0.5, g: [0.013, 0.017, 0.014], loose: [0.011, 0.018, 0.026], cuff: pipe, cuffH: 0.014, hemColor: pipe, hemH: 0.013 }), S = t.raw, p = trousers(c, { color: main, loose: [0.01, 0.016, 0.026], cuff: pipe, cuffH: 0.014, hem: 0.08 });
    return [...t.parts, ...neckline(c, S, 0.08, tone(main, -0.1)), collar(c, S, { r0: 0.066, w: 0.048, gap: 0.6, color: tone(main, 0.12), edge: pipe, point: 0.014 }), line(c, S, [0.89, 0.8, 0.7, 0.6, 0.512], 0.02, 0.0045, pipe), ...[0.835, 0.745, 0.655, 0.565].map((y) => button(S, 0, y, 0.0092, C.denim, c.top)), sewn(S, soft(0.05, 0.735, 0.102, 0.79), 0.005, tone(main, 0.12), c.top), ...hands(c), ...p.parts, ...shoes(c, "sock", "#fbf6ec", "#fbf6ec", "#e9e1d2")];
  },
};
/** forearm between a short sleeve and the hand */
const foreArm = (c: Ctx, from: number): Part => { const n = 9, rows: V3[][] = [], end = c.d.upper + c.d.fore + 0.012, u: V3 = [Math.cos(REST), Math.sin(REST), 0]; for (let j = 0; j <= 4; j++) { const p = armPoint(c.d, 1, mix(from, end, j / 4)); rows.push(Array.from({ length: n }, (_, i): V3 => { const q = (i / n) * PI * 2, v: V3 = [u[0] * Math.cos(q), u[1] * Math.cos(q), Math.sin(q)], r = reach(c.A, p, v); return [p[0] + v[0] * r, p[1] + v[1] * r, v[2] * r]; })); } return merge(...twin(sheet(rows, { loop: true, paint: c.skin, skin: c.top, probe: 1, face: (p) => { const m = armPoint(c.d, 1, mix(from, end, 0.25)); return [p[0] - m[0], p[1] - m[1], p[2]]; }, dim: (r) => (r === 0 ? 0.35 : 0) }), c.top)); };
/** knitted zigzag line across the chest */
const zig = (c: Ctx, on: Sdf, y: number, color: string): Part => cord(Array.from({ length: 13 }, (_, i): V3 => lift(front(on, (i / 12 - 0.5) * 0.25, y + (i % 2 ? 0.013 : 0)), 0.002)), 0.0048, color, c.top, { n: 24, seg: 3 });
/** hood lying on the back: a soft roll around the neck, its bag behind, two strings */
function hood(c: Ctx, on: Sdf, color: string): Part[] {
  const roll = [0.62, 1.0, 1.5, 2.1, PI], A = [...roll, ...roll.slice(0, -1).reverse().map((q) => PI * 2 - q)].map((q) => q + PI / 2);
  return [cord(A.map((a): V3 => { const b = Math.max(0, -Math.sin(a)), r = 0.086 + b * 0.022, p = onTop(on, Math.cos(a) * r, Math.sin(a) * r); return lift(p, 0.008 + b * 0.012); }), [0.008, 0.018, 0.023, 0.027, 0.03, 0.027, 0.023, 0.018, 0.008], color, c.top, { n: 14, seg: 5 }),
    slim(mesh({ sdf: cut(0.02, blend(0.03, egg([0, 0.872, -0.128], [0.108, 0.078, 0.044], [0.12, 0, 0]), egg([0, 0.82, -0.135], [0.06, 0.05, 0.034])), egg([0, 0.965, -0.128], [0.07, 0.05, 0.03])), from: [-0.144, 0.75, -0.21], to: [0.144, 0.99, -0.05], cell: 0.034, paint: (_x, y) => tone(color, -0.05 - 0.2 * ramp(0.9, 0.93, y)), skin: c.top, hide: c.T, hideDepth: -0.006, shade: 0.55 }), 0.7),
    ...[1, -1].map((q) => cord([[0.066, 0.888], [0.07, 0.85], [0.069, 0.808]].map(([x, y]): V3 => lift(front(on, q * x!, y!), 0.004)), [0.0046, 0.0046, 0.0068], "#f4efe6", c.top, { n: 4, seg: 4 }))];
}
