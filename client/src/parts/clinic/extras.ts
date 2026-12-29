/* What makes the big rooms feel lived in without standing in the way: coloured floor zones, guide lines, a handrail. All flat or on the wall. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { cyl, sph } from "./fit";

type P2 = [number, number];
const PI = Math.PI;
const tint = new Map<string, THREE.MeshStandardMaterial>();
/** palette colour thinned with another one, for large calm surfaces */
export function wash(a: ColorName, b: ColorName, k: number): THREE.MeshStandardMaterial {
  const id = `${a}|${b}|${k}`; let m = tint.get(id); if (!m) { m = mat(a, "matte").clone(); m.name = `wash-${id}`; m.color.set(C[a]).lerp(new THREE.Color(C[b]), k); tint.set(id, m); } return m;
}
const rounded = (w: number, d: number, r: number, path: THREE.Path | THREE.Shape) => { const x = w / 2, y = d / 2; path.moveTo(-x + r, -y); path.lineTo(x - r, -y); path.absarc(x - r, -y + r, r, -PI / 2, 0, false); path.lineTo(x, y - r); path.absarc(x - r, y - r, r, 0, PI / 2, false); path.lineTo(-x + r, y); path.absarc(-x + r, y - r, r, PI / 2, PI, false); path.lineTo(-x, -y + r); path.absarc(-x + r, -y + r, r, PI, PI * 1.5, false); return path; };
const lay = (g: THREE.Group, s: THREE.Shape, m: THREE.Material, y: number) => put(g, new THREE.ShapeGeometry(s, 10), m, { at: [0, y, 0], rot: [-PI / 2, 0, 0], shadow: false });

/** a tinted area with a thin border, inlaid in the floor (no thickness to trip over) */
export function buildZone(w = 4, d = 3, color: ColorName = "sage", o: { round?: number; thin?: number } = {}): Piece {
  const g = new THREE.Group(), r = o.round ?? 0.5, s = rounded(w, d, r, new THREE.Shape()) as THREE.Shape, ring = rounded(w - 0.16, d - 0.16, r - 0.08, new THREE.Shape()) as THREE.Shape; ring.holes.push(rounded(w - 0.26, d - 0.26, r - 0.13, new THREE.Path()) as THREE.Path);
  lay(g, s, wash(color, "cream", o.thin ?? 0.55), 0.003); lay(g, ring, wash(color, "cream", 0.1), 0.006);
  return piece("clinic-zone", mergeStatic(g), { footprint: [0, 0], height: 0.006, anchors: [] });
}

/** one guide line on the floor along points [x, z], round corners, a round badge with a word at its end */
export function buildGuide(points: P2[] = [[0, 2], [0, 0], [2, 0]], color: ColorName = "sage", word = "前台"): Piece {
  const g = new THREE.Group(), W = 0.045, m = wash(color, "cream", 0.38), badge = wash(color, "cream", 0), v = points.map(([x, z]) => new THREE.Vector2(x, z)), R = 0.32, path: THREE.Vector2[] = [v[0]!];
  for (let i = 1; i < v.length - 1; i++) { const p = v[i]!, a = v[i - 1]!.clone().sub(p).normalize(), b = v[i + 1]!.clone().sub(p).normalize(), q = p.clone().addScaledVector(a, R), e = p.clone().addScaledVector(b, R); for (let k = 0; k <= 8; k++) { const t = k / 8; path.push(q.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(e, t * t)); } }
  path.push(v[v.length - 1]!);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  path.forEach((p, i) => { const d = (path[i + 1] ?? p).clone().sub(path[i - 1] ?? p).normalize(); for (const s of [1, -1]) { pos.push(p.x + d.y * W * s, 0.007, p.y - d.x * W * s); uv.push(s > 0 ? 1 : 0, i / path.length); } if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(idx); 
  const strip = put(g, geo, m, { shadow: false }); const n = new THREE.Vector3().crossVectors(new THREE.Vector3(pos[3]! - pos[0]!, 0, pos[5]! - pos[2]!), new THREE.Vector3(pos[6]! - pos[0]!, 0, pos[8]! - pos[2]!)); if (n.y < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!]; strip.geometry.setIndex(idx); }
  const end = v[v.length - 1]!; put(g, new THREE.CircleGeometry(0.36, 36), badge, { at: [end.x, 0.009, end.y], rot: [-PI / 2, 0, 0], shadow: false });
  const c = document.createElement("canvas"); c.width = 192; c.height = 96; const x = c.getContext("2d"); if (x) { x.fillStyle = "#ffffff"; x.font = "900 82px 'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(word, 96, 52, 184); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; put(g, new THREE.PlaneGeometry(0.58, 0.29), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { at: [end.x, 0.013, end.y], rot: [-PI / 2, 0, 0], shadow: false });
  return piece("clinic-guide", mergeStatic(g), { footprint: [0, 0], height: 0.013, anchors: [] });
}

/** oak handrail on steel brackets for the corridor wall; back at z = 0, runs along x */
export function buildHandrail(length = 4): Piece {
  const g = new THREE.Group(), n = Math.max(2, Math.round(length / 1.3)); put(g, cyl(0.034, 0.034, length - 0.07, 14), mat("oak", "satin"), { at: [0, 0.66, 0.1], rot: [0, 0, PI / 2] });
  for (const s of [-1, 1]) put(g, sph(0.034, 14, 8), mat("oak", "satin"), { at: [(s * (length - 0.07)) / 2, 0.66, 0.1] });
  for (let i = 0; i < n; i++) { const x = -length / 2 + 0.3 + (i * (length - 0.6)) / (n - 1); put(g, cyl(0.013, 0.013, 0.1, 8), mat("steel", "metal"), { at: [x, 0.625, 0.05], rot: [PI / 2 - 0.35, 0, 0] }); put(g, cyl(0.035, 0.035, 0.012, 14), mat("steel", "metal"), { at: [x, 0.6, 0.008], rot: [PI / 2, 0, 0] }); }
  return piece("clinic-handrail", mergeStatic(g), { footprint: [0, 0], height: 0.7, mount: "wall", anchors: [] });
}
