/* Small night lights in the home's toy style. Their glowing parts use the shared "glowWarm|glow" material, so Night.scan() finds them by itself. */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, rbox, sph, torus, type Piece } from "../shared/kit";

const soft = (s: THREE.Shape, depth: number, bevel: number, seg = 10) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: seg, steps: 1 }); g.translate(0, 0, -depth / 2); return g; };
function star(R: number, r: number, n = 5): THREE.Shape { // rounded points
  const s = new THREE.Shape(), P = (i: number): [number, number] => { const a = Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; }, mid = (a: [number, number], b: [number, number], k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  for (let i = 0; i < n * 2; i++) { const a = P(i - 1), b = P(i), c = P(i + 1), k = i % 2 ? 0.25 : 0.38, p = mid(b, a, k), q = mid(b, c, k); if (!i) s.moveTo(...p); else s.lineTo(...p); s.quadraticCurveTo(b[0], b[1], q[0], q[1]); } s.closePath(); return s;
}
/** Plug-in light for a wall: back at z = 0, origin at its middle. Hang it at y = 0.3 to 0.45, beside a door or in a passage. */
export function buildPlugLight(kind: "moon" | "cloud" | "star" = "moon"): Piece {
  const g = new THREE.Group(), glow = mat("glowWarm", "glow"), white = mat("porcelain", "satin");
  put(g, rbox(0.13, 0.17, 0.035, 0.017, 3), white, { at: [0, 0, 0.018] }); put(g, cyl(0.016, 0.016, 0.03, 10), white, { at: [0, 0, 0.045], rot: [Math.PI / 2, 0, 0] });
  if (kind === "moon") {
    const s = new THREE.Shape(); s.absarc(0, 0, 0.105, Math.PI * 0.30, Math.PI * 1.72, false); s.absarc(0.052, -0.004, 0.083, Math.PI * 1.60, Math.PI * 0.42, true); s.closePath();
    put(g, soft(s, 0.012, 0.012, 18), glow, { at: [0, 0.01, 0.078], shadow: false }); put(g, soft(star(0.034, 0.017), 0.004, 0.008, 4), mat("butter", "satin"), { at: [0.062, 0.018, 0.078], rot: [0, 0, 0.2], shadow: false });
  } else if (kind === "cloud") for (const [x, y, r] of [[-0.075, -0.018, 0.048], [-0.02, 0.022, 0.066], [0.052, 0.004, 0.054], [0.098, -0.026, 0.036], [0, -0.028, 0.044]] as const) put(g, sph(r, 14, 10), glow, { at: [x, y, 0.078], scale: [1, 1, 0.55], shadow: false });
  else put(g, soft(star(0.112, 0.06), 0.012, 0.016, 5), glow, { at: [0, 0, 0.078], shadow: false });
  mergeStatic(g); return piece(`plug-light-${kind}`, g, { footprint: [0, 0], height: 0.24, anchors: [], mount: "wall" });
}
/** Mushroom lamp for a floor corner or a low table, 0.36 high. */
export function buildMushroomLamp(): Piece {
  const g = new THREE.Group(), glow = mat("glowWarm", "glow");
  put(g, lathe([[0, 0], [0.085, 0], [0.098, 0.012], [0.095, 0.03], [0.052, 0.075], [0.043, 0.13], [0.047, 0.19], [0.05, 0.215]], 18), mat("cream", "satin"));
  put(g, lathe([[0.0, 0.198], [0.07, 0.2], [0.128, 0.196], [0.146, 0.208], [0.148, 0.226], [0.136, 0.268], [0.106, 0.312], [0.062, 0.342], [0.0, 0.354]], 24), glow, { shadow: false });
  for (const [a, h, r] of [[0.3, 0.3, 0.024], [1.5, 0.265, 0.02], [2.6, 0.306, 0.018], [3.7, 0.27, 0.025], [4.9, 0.3, 0.02], [5.7, 0.25, 0.016]] as const) { const q = h > 0.29 ? 0.112 : h > 0.262 ? 0.137 : 0.143; put(g, sph(r, 10, 6), mat("porcelain", "satin"), { at: [Math.cos(a) * q, h, Math.sin(a) * q], rot: [0, -a, 0], scale: [0.45, 1, 1], shadow: false }); }
  for (const x of [-0.2, 0.55, 1.2]) put(g, sph(0.012 + 0.004 * Math.abs(x), 7, 5), mat("leaf", "satin"), { at: [0.075 * Math.cos(x * 2), 0.014, 0.075 * Math.sin(x * 2)] });
  mergeStatic(g); return piece("mushroom-lamp", g, { footprint: [0.3, 0.3], height: 0.36, anchors: [] });
}
/** Low light beside a garden path or on a terrace, 0.46 high. */
export function buildPathLight(): Piece {
  const g = new THREE.Group(), body = mat("pine", "satin");
  put(g, lathe([[0, 0], [0.075, 0], [0.08, 0.012], [0.05, 0.034], [0.024, 0.05], [0.021, 0.3], [0.05, 0.318], [0.052, 0.33], [0, 0.332]], 14), body);
  put(g, lathe([[0.0, 0.33], [0.05, 0.332], [0.058, 0.365], [0.052, 0.4], [0, 0.402]], 14), mat("glowWarm", "glow"), { shadow: false });
  put(g, lathe([[0, 0.395], [0.112, 0.392], [0.12, 0.4], [0.115, 0.412], [0.07, 0.436], [0.02, 0.452], [0.014, 0.468], [0, 0.472]], 18), body);
  mergeStatic(g); return piece("path-light", g, { footprint: [0.24, 0.24], height: 0.47, anchors: [] });
}
/** String of bulbs from (0, 0, 0) to (len, 0, 0), hanging down by `sag`. Balcony rail, terrace, shop front. */
export function buildStringLights(len = 4, sag = 0.28): Piece {
  const g = new THREE.Group(), n = Math.max(3, Math.round(len / 0.42)), y = (u: number) => -sag * 4 * u * (1 - u), pts = Array.from({ length: n * 2 + 1 }, (_, i) => new THREE.Vector3((i / (n * 2)) * len, y(i / (n * 2)), 0));
  put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 3, 0.008, 5), mat("charcoal"), { shadow: false });
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = u * len, h = y(u); put(g, cyl(0.017, 0.02, 0.036, 9), mat("charcoal"), { at: [x, h - 0.02, 0], shadow: false }); put(g, lathe([[0.012, 0], [0.03, -0.02], [0.038, -0.045], [0.031, -0.07], [0.012, -0.084], [0, -0.086]].map(([a, b]) => [a!, b!] as [number, number]).reverse(), 12), mat("glowWarm", "glow"), { at: [x, h - 0.034, 0], shadow: false }); }
  void torus; mergeStatic(g); return piece("string-lights", g, { footprint: [0, 0], height: sag + 0.12, anchors: [], mount: "wall" });
}
