/* Extra shape helpers for the "other rooms" part: soft, bevelled and swept shapes that kit.ts doesn't have.
   Everything returns a BufferGeometry with position / normal / uv, so mergeStatic() can merge it. */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Piece } from "../shared/kit";

export type P2 = [number, number];
export type P3 = [number, number, number];
const TAU = Math.PI * 2;
const cache = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };

/** Disc / column with rounded rims (centred like a cylinder). `bevel` is the rim radius. rTop defaults to r. */
export const disc = (r: number, h: number, bevel = 0.02, seg = 28, rTop = r, steps = 3) => memo(`d${[r, h, bevel, seg, rTop, steps]}`, () => {
  const b = Math.min(bevel, h / 2.001, r * 0.95, rTop * 0.95), pts: THREE.Vector2[] = [new THREE.Vector2(0, -h / 2)];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; pts.push(new THREE.Vector2(r - b + Math.sin(a) * b, -h / 2 + b - Math.cos(a) * b)); }
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; pts.push(new THREE.Vector2(rTop - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(0, h / 2));
  return new THREE.LatheGeometry(pts, seg);
});

/** Rounded rectangle outline (XY, centred). r may be one radius or [tl, tr, br, bl]. */
export function rrect(w: number, h: number, r: number | [number, number, number, number]): THREE.Shape {
  const m = Math.min(w, h) / 2.001, [tl, tr, br, bl] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.min(v, m)) as [number, number, number, number];
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + bl, -y); s.lineTo(x - br, -y); s.absarc(x - br, -y + br, br, -Math.PI / 2, 0, false);
  s.lineTo(x, y - tr); s.absarc(x - tr, y - tr, tr, 0, Math.PI / 2, false);
  s.lineTo(-x + tl, y); s.absarc(-x + tl, y - tl, tl, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + bl); s.absarc(-x + bl, -y + bl, bl, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** Extrude an XY outline along Z, centred in depth, with a soft bevel INSIDE the outline (outer size stays exact).
    Good for boards, side panels, screens, shirt shapes. Lay flat with rot [-PI/2,0,0]. */
export function slab(shape: THREE.Shape, depth: number, bevel = 0.012, curve = 5, bevelSeg = 2): THREE.BufferGeometry {
  const b = Math.min(bevel, depth / 2.001);
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: bevelSeg, curveSegments: curve, steps: 1 });
  g.translate(0, 0, -(depth - 2 * b) / 2);
  return smooth(g, 32);
}

/** Puffed cushion / pillow, centred. `puff` 0..1 = how much the big faces swell; corners stay pinched like a real pillow when pinch > 0. */
export const cushion = (w: number, h: number, d: number, puff = 0.5, pinch = 0.08, n = 10) => memo(`cu${[w, h, d, puff, pinch, n]}`, () => {
  // superellipse plan, lens-shaped section; h is the full thickness in the middle, edge thickness = h * (1 - puff)
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], rings = Math.max(3, Math.round(n / 2)), side = n * 4;
  const edge = h * (1 - puff) / 2;
  const plan = (a: number): P2 => { // squircle, optionally pulled in along the sides so corners stick out
    const c = Math.cos(a), s = Math.sin(a), e = 5, k = 1 / Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), 1 / e);
    const inw = 1 - pinch * Math.pow(Math.abs(Math.cos(2 * a)), 1.5);
    return [c * k * inw, s * k * inw];
  };
  const push = (x: number, y: number, z: number) => { pos.push(x, y, z); uv.push(x / w + 0.5, z / d + 0.5); return pos.length / 3 - 1; };
  const half = (sgn: number) => {
    const c0 = push(0, sgn * h / 2, 0); let prev: number[] = [];
    for (let r = 1; r <= rings + 2; r++) {
      const cur: number[] = [];
      // rings 1..rings cover the face to ~0.9, the last two roll over the edge
      const f = r <= rings ? (r / rings) * 0.9 : r === rings + 1 ? 0.975 : 1;
      const y = r <= rings ? edge + (h / 2 - edge) * Math.pow(Math.cos(f * Math.PI / 2), 0.75) : r === rings + 1 ? edge * 0.62 + (h / 2 - edge) * 0.02 : 0;
      for (let i = 0; i < side; i++) { const [px, pz] = plan((i / side) * TAU); cur.push(push(px * f * w / 2, sgn * y, pz * f * d / 2)); }
      for (let i = 0; i < side; i++) {
        const j = (i + 1) % side, a = cur[i]!, b = cur[j]!;
        if (r === 1) sgn > 0 ? idx.push(c0, b, a) : idx.push(c0, a, b);
        else { const p = prev[i]!, q = prev[j]!; sgn > 0 ? idx.push(p, q, a, q, b, a) : idx.push(p, a, q, q, a, b); }
      }
      prev = cur;
    }
  };
  half(1); half(-1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return weldSmooth(g);
});

/** Round tube through points (smooth curve). closed = loop. */
export function tube(pts: P3[], r = 0.012, opt: { seg?: number; radial?: number; closed?: boolean; tension?: number; sharp?: boolean } = {}): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p));
  let curve: THREE.Curve<THREE.Vector3>;
  if (opt.sharp) { const c = new THREE.CurvePath<THREE.Vector3>(); for (let i = 1; i < v.length; i++) c.add(new THREE.LineCurve3(v[i - 1]!, v[i]!)); curve = c; }
  else curve = new THREE.CatmullRomCurve3(v, opt.closed ?? false, "catmullrom", opt.tension ?? 0.5);
  return new THREE.TubeGeometry(curve, opt.seg ?? Math.max(8, pts.length * 5), r, opt.radial ?? 7, opt.closed ?? false);
}
/** Straight bars joined by rounded elbows of radius `bend` (frames, rails, taps). */
export function pipe(pts: P3[], r = 0.012, bend = 0.05, radial = 8, arc = 5): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p)), out: THREE.Vector3[] = [v[0]!];
  for (let i = 1; i < v.length - 1; i++) {
    const p = v[i]!, a = v[i - 1]!.clone().sub(p), b = v[i + 1]!.clone().sub(p), k = Math.min(bend, a.length() / 2.01, b.length() / 2.01);
    const s = p.clone().add(a.setLength(k)), e = p.clone().add(b.setLength(k)), q = new THREE.QuadraticBezierCurve3(s, p, e);
    for (let j = 0; j <= arc; j++) out.push(q.getPoint(j / arc));
  }
  out.push(v[v.length - 1]!);
  const g = sweep(Array.from({ length: radial }, (_, i) => [Math.cos((i / radial) * TAU) * r, Math.sin((i / radial) * TAU) * r] as P2), out);
  return g;
}

/** Sweep a closed 2D profile (counter-clockwise, [side, up]) along a path. scale(u) 0..1 shrinks it, e.g. to round off the ends. Ends are capped. */
export function sweep(profile: P2[], path: THREE.Vector3[], scale?: (u: number) => number | P2, up?: THREE.Vector3): THREE.BufferGeometry {
  const n = profile.length, m = path.length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let side = new THREE.Vector3(), nor = new THREE.Vector3();
  const tan = path.map((_, i) => path[Math.min(m - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize());
  for (let i = 0; i < m; i++) {
    const t = tan[i]!;
    if (up) { side.crossVectors(up, t).normalize(); nor.crossVectors(t, side).normalize(); }
    else if (i === 0) { const ref = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1); side = new THREE.Vector3().crossVectors(ref, t).normalize(); nor = new THREE.Vector3().crossVectors(t, side).normalize(); }
    else { const q = new THREE.Quaternion().setFromUnitVectors(tan[i - 1]!, t); side.applyQuaternion(q); nor.applyQuaternion(q); }
    const s = scale ? scale(m > 1 ? i / (m - 1) : 0) : 1, [sx, sy] = Array.isArray(s) ? s : [s, s];
    for (let j = 0; j < n; j++) { const [a, b] = profile[j]!; const p = path[i]!.clone().addScaledVector(side, a * sx).addScaledVector(nor, b * sy); pos.push(p.x, p.y, p.z); uv.push(j / n, i / Math.max(1, m - 1)); }
  }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, e = b + n; idx.push(a, b, c, b, e, c); }
  for (const [ring, flip] of [[0, true], [m - 1, false]] as const) {
    const c = pos.length / 3, q = path[ring]!; pos.push(q.x, q.y, q.z); uv.push(0.5, 0.5);
    for (let j = 0; j < n; j++) { const a = ring * n + j, b = ring * n + ((j + 1) % n); flip ? idx.push(c, b, a) : idx.push(c, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g, 50);
}
/** Closed rounded-rectangle profile for sweep(): [side, up] points, counter-clockwise, centred. */
export function rprofile(w: number, h: number, r: number, k = 3): P2[] {
  const q = Math.min(r, w / 2.001, h / 2.001), out: P2[] = [];
  ([[w / 2 - q, h / 2 - q, 0], [-w / 2 + q, h / 2 - q, 1], [-w / 2 + q, -h / 2 + q, 2], [w / 2 - q, -h / 2 + q, 3]] as const).forEach(([cx, cy, o]) => {
    for (let i = 0; i <= k; i++) { const a = (o + i / k) * Math.PI / 2; out.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  });
  return out;
}
/** Horizontal arc path at height y; angles measured from +Z towards +X, so 0 is the front and PI the back. */
export const arcPath = (r: number, a0: number, a1: number, n = 24, y = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); });
/** scale() for sweep(): rounds both ends off over the share `e` of the length. */
export const roundEnds = (e = 0.08) => (u: number) => { const d = Math.min(u, 1 - u) / e; return d >= 1 ? 1 : Math.max(0.02, Math.sqrt(1 - (1 - d) * (1 - d))); };

/** Cloth lying over / hanging: a w × d sheet (XZ, centred), y = f(x, z), with real thickness `th`. */
export function cloth(w: number, d: number, f: (x: number, z: number) => number | P3, nx = 16, nz = 12, th = 0.014): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], P: THREE.Vector3[][] = [];
  for (let i = 0; i <= nx; i++) { P.push([]); for (let j = 0; j <= nz; j++) { const x = (i / nx - 0.5) * w, z = (j / nz - 0.5) * d, r = f(x, z); P[i]!.push(typeof r === "number" ? new THREE.Vector3(x, r, z) : new THREE.Vector3(...r)); } }
  const N = (i: number, j: number) => { const a = P[Math.min(nx, i + 1)]![j]!.clone().sub(P[Math.max(0, i - 1)]![j]!), b = P[i]![Math.min(nz, j + 1)]!.clone().sub(P[i]![Math.max(0, j - 1)]!); return b.cross(a).normalize(); };
  const at = (i: number, j: number, s: number) => s * (nx + 1) * (nz + 1) + i * (nz + 1) + j;
  for (const s of [0, 1]) for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const p = P[i]![j]!.clone().addScaledVector(N(i, j), s ? -th : 0); pos.push(p.x, p.y, p.z); uv.push(i / nx, j / nz); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = at(i, j, 0), b = at(i + 1, j, 0), c = at(i, j + 1, 0), e = at(i + 1, j + 1, 0), A = at(i, j, 1), B = at(i + 1, j, 1), Cc = at(i, j + 1, 1), E = at(i + 1, j + 1, 1);
    idx.push(a, c, b, b, c, e, A, B, Cc, B, E, Cc);
  }
  const rim = (p: number, q: number, P0: number, Q0: number) => idx.push(p, q, P0, q, Q0, P0);
  for (let i = 0; i < nx; i++) { rim(at(i, 0, 0), at(i + 1, 0, 0), at(i, 0, 1), at(i + 1, 0, 1)); rim(at(i + 1, nz, 0), at(i, nz, 0), at(i + 1, nz, 1), at(i, nz, 1)); }
  for (let j = 0; j < nz; j++) { rim(at(0, j + 1, 0), at(0, j, 0), at(0, j + 1, 1), at(0, j, 1)); rim(at(nx, j, 0), at(nx, j + 1, 0), at(nx, j, 1), at(nx, j + 1, 1)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g, 60);
}

/** Tapered round leg from floor (y=0) to height h, splayed by [dx, dz] at the foot. Origin = top joint projected to the floor. */
export function leg(h: number, rTop = 0.028, rBot = 0.018, dx = 0, dz = 0, seg = 10): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry([[0, 0], [rBot * 0.7, 0], [rBot, 0.008], [rTop, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)), seg), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i) / h; p.setX(i, p.getX(i) + dx * k); p.setZ(i, p.getZ(i) + dz * k); }
  g.computeVertexNormals(); return g;
}

/** Crease-aware normals: faces meeting under `deg` degrees shade smooth, sharper edges stay crisp. */
export function smooth(g: THREE.BufferGeometry, deg = 40): THREE.BufferGeometry {
  const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position!, n = p.count, cos = Math.cos((deg * Math.PI) / 180);
  const fn: THREE.Vector3[] = [], map = new Map<string, number[]>(), key = (i: number) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < n / 3; f++) { a.fromBufferAttribute(p, f * 3); b.fromBufferAttribute(p, f * 3 + 1); c.fromBufferAttribute(p, f * 3 + 2); fn.push(b.clone().sub(a).cross(c.clone().sub(a))); for (let k = 0; k < 3; k++) { const q = key(f * 3 + k); (map.get(q) ?? map.set(q, []).get(q)!).push(f); } }
  const un = fn.map((v) => v.clone().normalize()), out = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const f = Math.floor(i / 3); v.set(0, 0, 0); for (const o of map.get(key(i))!) if (un[f]!.dot(un[o]!) >= cos || o === f) v.add(fn[o]!); v.normalize(); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  s.setAttribute("normal", new THREE.BufferAttribute(out, 3));
  return s;
}
function weldSmooth(g: THREE.BufferGeometry) { const uv = g.attributes.uv!; g.deleteAttribute("uv"); const m = mergeVertices(g, 1e-5); m.computeVertexNormals(); const p = m.attributes.position!; const u = new Float32Array(p.count * 2); void uv; m.computeBoundingBox(); const bb = m.boundingBox!; for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x); u[i * 2 + 1] = (p.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z); } m.setAttribute("uv", new THREE.BufferAttribute(u, 2)); return m; }

/** Bend any geometry in place-safe copy: fn gets and mutates each vertex. Recomputes normals. */
export function warp(g: THREE.BufferGeometry, fn: (v: THREE.Vector3) => void, deg = 50): THREE.BufferGeometry {
  const c = g.clone(), p = c.attributes.position!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  return smooth(c, deg);
}
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Find a named child of a piece ("mv-door", "screen"…). */
export const part = (p: Piece | THREE.Object3D, name: string) => p.getObjectByName(name);
/** Put a finished piece into its k = 0 state (taps off, doors shut), so that it looks right before the first animate(). */
export const atRest = (p: Piece): Piece => { p.userData.animate?.(0, 0); return p; };
