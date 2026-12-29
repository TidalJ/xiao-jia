/* Helpers of the office part, on top of ../shared/kit. */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { cloud } from "./vapor";
import { C, type ColorName, type Finish, mat, mergeStatic, put, quarter, round, cyl, type Anchor, type PoseName } from "./lod";

type P3 = [number, number, number];
export const anchor = (name: string, pose: PoseName, at: P3, facing: number, approach: [number, number]): Anchor => ({ name, at, facing, pose, approach });

let batch = false;
/** While a whole place is being built, finish() only marks the parts that keep still; fuse() joins them all in one go. */
export const setBatch = (v: boolean) => { batch = v; };
/** Merge a finished piece: every "mv-" child is merged inside itself, then the still rest. */
export function finish(g: THREE.Group): THREE.Group {
  if (batch) { g.traverse((o) => { if (o instanceof THREE.Mesh && !o.geometry.attributes.color) o.userData.fixed = true; }); return g; }
  const mv: THREE.Object3D[] = [];
  g.traverse((o) => { if (o !== g && o.name.startsWith("mv-") && !(o instanceof THREE.Mesh)) mv.push(o); });
  for (const o of mv.reverse()) {
    // merge in the child's own space, whatever its current pose
    const p = o.parent!, pos = o.position.clone(), q = o.quaternion.clone(), s = o.scale.clone();
    p.remove(o); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
    mergeStatic(o as THREE.Group);
    o.position.copy(pos); o.quaternion.copy(q); o.scale.copy(s); p.add(o);
  }
  return mergeStatic(g);
}
/** A group for something that moves; the pivot is its own origin. */
export function mover(parent: THREE.Object3D, name: string, at: P3 = [0, 0, 0]): THREE.Group {
  const g = new THREE.Group(); g.name = `mv-${name}`; g.position.set(...at); parent.add(g); return g;
}
/** A private copy of a kit material, for one whose opacity or glow is animated. */
export function own(color: ColorName, finishName: Finish = "matte", extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = mat(color, finishName).clone(); m.setValues(extra); m.name = `${m.name}|own`; return m;
}

/* ---------- shapes ---------- */
/** Tube through points: handles, faucets, cables, lamp arms, mug handles. */
export function tube(pts: P3[], r: number, seg = 18, rs = 8, closed = false): THREE.TubeGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, "centripetal"); let turn = 0, a = c.getTangent(0), len = 0, p = c.getPoint(0);
  for (let i = 1; i <= 24; i++) { const b = c.getTangent(i / 24), q = c.getPoint(i / 24); turn += a.angleTo(b); len += p.distanceTo(q); a = b; p = q; }
  return new THREE.TubeGeometry(c, Math.min(seg, Math.max(2, Math.ceil(turn / (len < 0.25 ? 0.42 : 0.3)) + 1)), r, round(r, rs, 4), closed);
}
/** Rounded rectangle as a flat shape, centred. */
export function rrect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, q = Math.min(r, x, y);
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -Math.PI / 2, 0, false); s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, Math.PI / 2, false);
  s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** Slab with a soft bevel, outline in XY, thickness along Z, centred. Good for screens, doors with holes, signs, table tops (turn by -PI/2 around x). */
export function slab(shape: THREE.Shape, depth: number, bevel = 0.01, curve = 6, bevelSeg = 2): THREE.ExtrudeGeometry {
  const b = Math.min(bevel, depth / 2.01);
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: bevelSeg, curveSegments: curve });
  g.translate(0, 0, -(depth - 2 * b) / 2);
  return g;
}
/** Round-cornered table top or tray lying flat: w along x, d along z, h thick, centred. */
export function top(w: number, d: number, h: number, corner = 0.12, bevel = 0.015): THREE.BufferGeometry {
  const g = slab(rrect(w, d, corner), h, bevel, 8, 3); g.rotateX(-Math.PI / 2); return g;
}
export interface PadOpts { /** rings of the underside, when nobody sees it: 1 = plain */ under?: number; /** dome height of the top / bottom face */ puff?: number; puffBottom?: number; /** points per corner */ n?: number; /** extra points along each straight side (needed only for bending) */ side?: number; /** rings between centre and rim (more = smoother dome or bend) */ rings?: number; /** steps of the rounded edge */ edgeSeg?: number; /** drop (or lift) as a function of x, z in units: waterfall fronts, scoops */ shape?: (x: number, z: number) => number }
/** THE shape for cushions, seats, table tops, doors, bodies, trays, phones: a slab with a rounded outline AND rounded edges, one smooth skin without seams.
    Lies flat: w along x, d along z, h along y, centred. Stand it up with `upright()` for backs, doors and screens. */
export function pad(w: number, d: number, h: number, corner = 0.08, edge = 0.02, o: PadOpts = {}): THREE.BufferGeometry {
  const big = Math.max(w, d), side = o.side ?? 0, R = Math.min(o.rings ?? (o.puff || o.puffBottom || o.shape || side ? 4 : 1), big < 0.12 ? 2 : big < 0.3 ? 3 : 9), n = quarter(corner, o.n ?? 6), E = quarter(edge, o.edgeSeg ?? 3, 0.003), e = Math.min(edge, h / 2.001, w / 2.01, d / 2.01), cr = Math.min(Math.max(corner, 0.0005), w / 2 - 0.0001, d / 2 - 0.0001);
  const ring = (inset: number, s: number): [number, number][] => {
    const hx = w / 2 - inset, hz = d / 2 - inset, q = Math.min(Math.max(cr - inset, 0.0004), hx, hz), out: [number, number][] = [];
    const cs: [number, number, number][] = [[hx - q, hz - q, 0], [-hx + q, hz - q, 1], [-hx + q, -hz + q, 2], [hx - q, -hz + q, 3]];
    cs.forEach(([cx, cz, i], k) => {
      for (let j = 0; j <= n; j++) { const a = (i + j / n) * (Math.PI / 2); out.push([(cx + Math.cos(a) * q) * s, (cz + Math.sin(a) * q) * s]); }
      const nx = cs[(k + 1) % 4]!, a1 = (i + 1) * (Math.PI / 2), p0 = [cx + Math.cos(a1) * q, cz + Math.sin(a1) * q] as const, p1 = [nx[0] + Math.cos(a1) * q, nx[1] + Math.sin(a1) * q] as const;
      for (let j = 1; j <= side; j++) { const u = j / (side + 1); out.push([(p0[0] + (p1[0] - p0[0]) * u) * s, (p0[1] + (p1[1] - p0[1]) * u) * s]); }
    });
    return out;
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], M = ring(0, 1).length;
  const push = (x: number, y: number, z: number) => { pos.push(x, y + (o.shape ? o.shape(x, z) : 0), z); uv.push(x / w + 0.5, z / d + 0.5); };
  const half = (sgn: number, puff: number, R1 = R) => { // rows from the centre outwards
    const rows: [number, number, number][] = []; for (let r = 0; r <= R1; r++) { const s = r / R1; rows.push([e, s, sgn * (h / 2 + puff * (1 - s * s))]); }
    for (let j = 1; j <= E; j++) { const a = (j / E) * (Math.PI / 2); rows.push([e * (1 - Math.sin(a)), 1, sgn * (h / 2 - e * (1 - Math.cos(a)))]); } return rows;
  };
  const up = half(1, o.puff ?? 0), dn = half(-1, o.puffBottom ?? 0, Math.min(R, o.under ?? R)), rows = [...up, ...dn.reverse().slice(h / 2 - e < 1e-4 ? 1 : 0)];
  rows.forEach(([inset, s, y], r) => { if (r === 0 || r === rows.length - 1) push(0, y, 0); else for (const [x, z] of ring(inset, s)) push(x, y, z); });
  const at = (r: number, i: number) => (r === 0 ? 0 : r === rows.length - 1 ? pos.length / 3 - 1 : 1 + (r - 1) * M + (i % M));
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < M; i++) { const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i), f = at(r + 1, i + 1); if (r > 0) idx.push(a, b, c); if (r < rows.length - 2) idx.push(b, f, c); else if (r === rows.length - 2) { /* closing fan is the first triangle */ } if (r === 0) { /* opening fan is the second triangle */ } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
/** Stand a pad up: its top face looks along +Z, w stays x, d becomes the height. */
export function upright(g: THREE.BufferGeometry): THREE.BufferGeometry { g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g; }
/** Smooth normals across the seams of a box-made geometry (keeps position, drops real UVs). */
export function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = new THREE.BufferGeometry(); c.setAttribute("position", g.attributes.position!); if (g.index) c.setIndex(g.index); const m = mergeVertices(c, 1e-4); m.computeVertexNormals();
  m.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(m.attributes.position!.count * 2), 2)); return m;
}
/** Evenly divided rounded box, so that it can be bent or puffed smoothly. */
export function softBox(w: number, h: number, d: number, r = 0.05, nx = 8, ny = 4, nz = 6): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, nx, ny, nz), p = g.attributes.position as THREE.BufferAttribute;
  const q = Math.min(r, w / 2.01, h / 2.01, d / 2.01), v = new THREE.Vector3(), c = new THREE.Vector3();
  const hx = w / 2 - q, hy = h / 2 - q, hz = d / 2 - q;
  // pull the grid lines next to the faces onto the start of the rounding, so flat faces stay flat
  const snap = (a: number, half: number, inner: number, cells: number) => { const step = (half * 2) / cells, k = Math.round((a + half) / step); if (cells < 3) return a; if (k === 1) return -inner - q * 0.29; if (k === cells - 1) return inner + q * 0.29; return a; };
  for (let i = 0; i < p.count; i++) {
    v.set(snap(p.getX(i), w / 2, hx, nx), snap(p.getY(i), h / 2, hy, ny), snap(p.getZ(i), d / 2, hz, nz));
    c.set(THREE.MathUtils.clamp(v.x, -hx, hx), THREE.MathUtils.clamp(v.y, -hy, hy), THREE.MathUtils.clamp(v.z, -hz, hz));
    v.sub(c); if (v.lengthSq() > 1e-9) v.normalize().multiplyScalar(q);
    v.add(c); p.setXYZ(i, v.x, v.y, v.z);
  }
  return weld(g);
}
/** Bulge a softBox outwards on ±Y (pillows, seats, bread, bags). */
export function puffY(g: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  g.computeBoundingBox(); const b = g.boundingBox!, p = g.attributes.position as THREE.BufferAttribute, hx = b.max.x, hz = b.max.z;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / hx, z = p.getZ(i) / hz; p.setY(i, p.getY(i) + Math.sign(p.getY(i)) * amount * Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z)); }
  g.computeVertexNormals(); return g;
}
/** Bend a shape that lies along x around the Y axis: edges come towards +Z. radius = distance to the bending centre (smaller = more bend). */
export function bendX(g: THREE.BufferGeometry, radius: number): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i) / radius, d = radius - p.getZ(i); p.setX(i, Math.sin(a) * d); p.setZ(i, radius - Math.cos(a) * d); }
  g.computeVertexNormals(); return g;
}
/** Bend a shape that stands along y: top and bottom go towards +Z. */
export function bendY(g: THREE.BufferGeometry, radius: number): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const a = p.getY(i) / radius, d = radius - p.getZ(i); p.setY(i, Math.sin(a) * d); p.setZ(i, radius - Math.cos(a) * d); }
  g.computeVertexNormals(); return g;
}
/** Tapered leg from a point at the top to a point on the floor. */
export function leg(parent: THREE.Object3D, m: THREE.Material, from: P3, to: P3, rTop = 0.026, rBottom = 0.016, seg = 12): THREE.Mesh {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), l = a.distanceTo(b), mesh = put(parent, cyl(rTop, rBottom, 1, seg), m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.scale.set(1, l, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); return mesh;
}

/* ---------- living effects ---------- */
/** Steam of hot food and drinks: `update(k, t)` with k 0..1. Puffs rise, widen and fade, each with its own phase. */
export const steam = (parent: THREE.Object3D, at: P3, n = 4, size = 0.045, rise = 0.34) => cloud(parent, "steam", at, { n, size, rise, w: 9 });
/** Falling liquid between two heights: `update(k, t)`; k also grows it from the tap down. */
export function stream(parent: THREE.Object3D, x: number, yTop: number, yBottom: number, z: number, r = 0.012, color: ColorName = "water", opacity = 0.85) {
  const g = mover(parent, "stream", [x, yTop, z]); const m = own(color, "gloss", { transparent: true, opacity, depthWrite: false }), len = yTop - yBottom;
  const s = put(g, cyl(r, r * 0.72, 1, 10), m, { shadow: false });
  return { group: g, update(k: number, t: number) { g.visible = k > 0.03; const l = len * Math.min(1, k * 1.6), w = 1 + Math.sin(t * 23) * 0.07; s.scale.set(w, l, w); s.position.y = -l / 2; } };
}

/* ---------- screens and print: canvases on flat planes with their own 0..1 UVs ---------- */
export interface Sheet { mesh: THREE.Mesh; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; redraw: (...a: number[]) => void }
/** Flat canvas facing +Z. `lit` = a screen that shines by itself; otherwise paper or print that takes the room's light. */
export function sheet(parent: THREE.Object3D, w: number, h: number, px: number, draw: (c: CanvasRenderingContext2D, W: number, H: number, ...a: number[]) => void, lit: boolean, at: P3 = [0, 0, 0], rot: P3 = [0, 0, 0], corner = 0): Sheet {
  const canvas = document.createElement("canvas"); canvas.width = px; canvas.height = Math.round((px * h) / w);
  const ctx = canvas.getContext("2d")!, tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = lit ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  let geo: THREE.BufferGeometry = new THREE.PlaneGeometry(w, h);
  if (corner > 0) { geo = new THREE.ShapeGeometry(rrect(w, h, corner), 5); const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); }
  const mesh = put(parent, geo, m, { at, rot, shadow: false }); mesh.receiveShadow = !lit;
  const redraw = (...a: number[]) => { draw(ctx, canvas.width, canvas.height, ...a); tex.needsUpdate = true; };
  redraw(0); return { mesh, canvas, ctx, tex, redraw };
}
export const FONT = `"PingFang TC","Noto Sans TC","Microsoft JhengHei","PingFang SC","WenQuanYi Zen Hei",system-ui,sans-serif`;
export const css = (c: ColorName) => C[c];
/** Repeatable 0..1 noise, so that a picture looks the same on every start. */
export const rnd = (i: number, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
export const ease = (k: number) => k * k * (3 - 2 * k);
