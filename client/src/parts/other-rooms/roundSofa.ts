/* 大圓真皮轉椅: the big round leather swivel sofa where both sit side by side with the cat.
   Everything above the foot turns: child "mv-spin". The game may turn it itself (rotation.y of "mv-spin", or of the
   whole piece); animate(k, t) does it with k = speed, 1 = 1.5 rad/s (the game's "fast"), 0.25 = its slow turn.
   The anchors turn with it: rotate them by the same angle. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, torus, type Piece } from "../shared/kit";
import { cloth, cushion, disc, rprofile, smooth, type P2 } from "./soft";

const SEAT_Y = 0.42, R = 0.94, A = Math.PI * 0.67; // the back wraps from -A to +A around the rear
/** Top line of the back: tall behind, one long slope down to low arms. */
const topAt = (u: number) => { const d = Math.min(1, Math.abs(u - 0.5) * 2); return 0.55 + 0.33 * Math.pow(0.5 + 0.5 * Math.cos(d * Math.PI), 0.85); };

export function buildRoundSofa(): Piece {
  const g = new THREE.Group();
  const shell = mat("walnut", "satin"), leather = mat("honey", "satin");
  // foot: brass ring on a dark plate, set back so that the body floats
  put(g, disc(0.6, 0.03, 0.01, 28, 0.6, 1), mat("charcoal", "satin"), { at: [0, 0.015, 0] });
  put(g, cyl(0.5, 0.54, 0.05, 28), mat("brass", "metal"), { at: [0, 0.055, 0] });

  const spin = new THREE.Group(); spin.name = "mv-spin"; g.add(spin);
  put(spin, bowl(), shell);

  // outer shell: a thick upholstered band; its rounded arms melt into the bowl
  const W = 0.18, LIP = 0.33, us = spread(36), arm = (u: number) => { const d = Math.min(u, 1 - u) / 0.055; return d >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d) ** 2)); };
  put(spin, band(us, (u) => { const k = arm(u), y1 = LIP + (topAt(u) - LIP) * k; return [Math.PI - A + 2 * A * u, R - W, R - 0.012 + 0.012 * k, 0.2, y1]; }, W / 2, 3), shell);

  // padded inside, stitched into upright channels that follow the same slope
  const ch = 11, per = 5, A2 = A * 0.93;
  const puff = (u: number) => Math.pow(Math.abs(Math.sin(Math.PI * u * ch)), 0.55);
  put(spin, band(Array.from({ length: ch * per + 1 }, (_, i) => i / (ch * per)), (u) => {
    const v = 0.5 + (u - 0.5) * (A2 / A), p = puff(u);
    return [Math.PI - A2 + 2 * A2 * u, R - W - 0.02 - 0.075 * p, R - 0.075, 0.34, topAt(v) - 0.055 + 0.022 * p];
  }, 0.075, 2), leather);

  // seat: one deep round cushion with a gentle crown and piping
  put(spin, seat(0.745, 0.2, 0.075), leather, { at: [0, SEAT_Y - 0.1, 0] });
  put(spin, torus(0.748, 0.011, 5, 40), shell, { at: [0, SEAT_Y - 0.075, 0], rot: [Math.PI / 2, 0, 0], shadow: false });

  // scatter cushions leaning on the back, a throw over one arm
  put(spin, cushion(0.46, 0.19, 0.46, 0.7, 0.05, 7), mat("linen", "fabric"), { at: [-0.31, 0.635, -0.5], rot: [1.16, 0, -0.5], });
  put(spin, cushion(0.38, 0.17, 0.38, 0.7, 0.05, 7), mat("sage", "fabric"), { at: [0.36, 0.6, -0.46], rot: [1.12, 0, 0.62] });
  put(spin, cushion(0.36, 0.15, 0.24, 0.7, 0.04, 7), mat("linen", "fabric"), { at: [0.04, 0.545, -0.55], rot: [1.2, 0, 0.03] });
  spin.add(throwOver());

  mergeStatic(spin); mergeStatic(g);
  let last: number | null = null;
  return piece("roundSofa", g, {
    label: "大圓真皮轉椅", footprint: [R * 2, R * 2], height: 0.88,
    anchors: [
      { name: "seat-left", at: [-0.27, SEAT_Y, 0.2], facing: 0, pose: "sit", approach: [-0.3, 1.28] },
      { name: "seat-right", at: [0.27, SEAT_Y, 0.2], facing: 0, pose: "sit", approach: [0.3, 1.28] },
      { name: "cat", at: [0, SEAT_Y, 0.52], facing: 0, pose: "sleep", approach: [0, 1.28] },
    ],
  }, (k, t) => { // the angle is kept between calls, so it never jumps; animate(0, 0) turns the front back to +Z
    if (k === 0 && t === 0) { spin.rotation.y = 0; last = null; return; }
    if (last !== null) spin.rotation.y += Math.min(0.1, Math.max(0, t - last)) * k * 1.5;
    last = t;
  });
}

/** Upright rounded bar bent around the sofa. at(u) = [angle, inner radius, outer radius, bottom, top]. */
function band(us: number[], at: (u: number) => [number, number, number, number, number], r: number, k: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let n = 0;
  us.forEach((u, i) => {
    const [a, r0, r1, y0, y1] = at(u), w = Math.max(0.004, r1 - r0), h = Math.max(0.004, y1 - y0), prof = rprofile(w, h, Math.min(r, w / 2, h / 2), k);
    n = prof.length;
    prof.forEach(([x, y], j) => { const q = (r0 + r1) / 2 + x; pos.push(Math.sin(a) * q, (y0 + y1) / 2 + y, Math.cos(a) * q); uv.push(j / n, i / us.length); });
  });
  const m = us.length;
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, e = b + n; idx.push(a, c, b, b, c, e); }
  for (const i of [0, m - 1]) for (let j = 1; j < n - 1; j++) { const a = i * n; i ? idx.push(a, a + j, a + j + 1) : idx.push(a, a + j + 1, a + j); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g, 62);
}
/** 0..1 with more samples near both ends, where the arms round off. */
const spread = (n: number) => { const e = [0, 0.004, 0.012, 0.024, 0.04, 0.058], mid = n - e.length * 2; return [...e, ...Array.from({ length: mid }, (_, i) => 0.058 + (0.884 * (i + 1)) / (mid + 1)), ...e.map((v) => 1 - v).reverse()]; };

const lathe = (pts: P2[], seg: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const bowl = () => lathe([[0, 0.08], [0.5, 0.08], [0.66, 0.09], [0.78, 0.125], [0.88, 0.175], [0.932, 0.24], [0.928, 0.3], [0.88, 0.338], [0.76, 0.345], [0, 0.345]], 40);
function seat(r: number, h: number, b: number): THREE.BufferGeometry {
  const p: P2[] = [[0, -h / 2], [r - 0.02, -h / 2], [r, -h / 2 + 0.03]];
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; p.push([r - b + Math.cos(a) * b, h / 2 - b - 0.018 + Math.sin(a) * b]); }
  p.push([r * 0.66, h / 2 - 0.006], [r * 0.33, h / 2 - 0.001], [0, h / 2]);
  return lathe(p, 40);
}
/** Soft throw folded over the arm on the +X side, with a fringe. */
function throwOver() {
  const g = new THREE.Group(), u0 = 0.235, a = Math.PI - A + 2 * A * u0, w = 0.34, half = 0.115;
  const at = (x: number, s: number): [number, number, number] => { // s: -1 inside hem .. +1 outside hem
    const ang = a + x / R, u = u0 + x / R / (2 * A), top = topAt(u) + 0.014, L = s < 0 ? 0.2 : 0.36, c = half / (half + L), q = Math.abs(s);
    const over = Math.min(1, q / c), down = Math.max(0, (q - c) / (1 - c));
    const out = Math.sign(s) * half * Math.sin(over * Math.PI / 2), y = top - 0.075 * (1 - Math.cos(over * Math.PI / 2)) - down * L;
    const rr = R - 0.085 + out + Math.sign(s) * down * (0.006 + 0.012 * Math.sin(x * 34 + 1));
    return [Math.sin(ang) * rr, y, Math.cos(ang) * rr];
  };
  put(g, cloth(w, 2, (x, z) => at(x, z), 8, 16, 0.016), mat("cream", "fabric"));
  return g;
}
