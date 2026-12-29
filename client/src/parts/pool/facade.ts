// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* Swimming pool: the pool-house front, low walls, the entrance gate and the hedges. */
import { finish } from "./dims";
import * as THREE from "three";
import { SIZE, lathe, mat, mergeStatic, piece, put, torus } from "../shared/kit";
import type { Piece } from "../shared/kit";
import { arc, bar, bend, pad, pedestal, round, rrect, shell, sweep, v3 } from "./guard";

type P2 = [number, number];

/** A plate cut from an outline (counter-clockwise) with holes (clockwise). The front face is at z1, its edges and the
    edges of the holes are softly rounded, sides run back to z0. Corners sharper than 50 degrees stay crisp. */
function plate(outline: P2[], holes: P2[][], z0: number, z1: number, soft = 0.03, steps = 1): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], face: THREE.Vector2[][] = [];
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { pos.push(x, y, z); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  for (const loop of [outline, ...holes]) {
    const n = loop.length, en = loop.map((p, i) => { const q = loop[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l] as P2; });
    const miter = loop.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i], k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k] as P2; });
    const vn = (i: number, e: number): P2 => { const a = en[(i + n - 1) % n], b = en[i]; if (a[0] * b[0] + a[1] * b[1] < 0.64) return en[e]; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    face.push(loop.map((p, i) => new THREE.Vector2(p[0] - miter[i][0] * soft, p[1] - miter[i][1] * soft)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = vn(i, i), B = vn(j, i); let last: P2 | null = null;
      for (let s = 0; s <= steps + 1; s++) {
        const a = (Math.min(s, steps) / steps) * (Math.PI / 2), ins = soft * (1 - Math.sin(a)), z = s > steps ? z0 : z1 - soft * (1 - Math.cos(a)), c = Math.cos(a), k = Math.sin(a);
        const row: P2 = [push(loop[i][0] - miter[i][0] * ins, loop[i][1] - miter[i][1] * ins, z, A[0] * k, A[1] * k, c), push(loop[j][0] - miter[j][0] * ins, loop[j][1] - miter[j][1] * ins, z, B[0] * k, B[1] * k, c)];
        if (last) idx.push(last[0], row[0], last[1], last[1], row[0], row[1]);
        last = row;
      }
    }
  }
  const flat = face.flat(), base = pos.length / 3; for (const q of flat) push(q.x, q.y, z1, 0, 0, 1);
  for (const t of THREE.ShapeUtils.triangulateShape(face[0], face.slice(1))) { const [a, b, c] = t.map((k) => flat[k]); const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); area > 0 ? idx.push(base + t[0], base + t[1], base + t[2]) : idx.push(base + t[0], base + t[2], base + t[1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx);
  return g;
}
/** Opening with an arched top, counter-clockwise from the bottom left. ry < w / 2 gives a shallow arch; low = corner radius at the foot. */
function arch(x: number, y0: number, w: number, h: number, ry: number, n = 8, low = 0): P2[] {
  const a = w / 2, spring = y0 + h - ry, out: P2[] = [];
  if (low > 0) { for (let i = 0; i <= 2; i++) { const t = Math.PI + (i / 2) * (Math.PI / 2); out.push([x - a + low + Math.cos(t) * low, y0 + low + Math.sin(t) * low]); } for (let i = 0; i <= 2; i++) { const t = -Math.PI / 2 + (i / 2) * (Math.PI / 2); out.push([x + a - low + Math.cos(t) * low, y0 + low + Math.sin(t) * low]); } }
  else out.push([x - a, y0], [x + a, y0]);
  // superellipse: fuller shoulders than a plain ellipse
  for (let i = 0; i <= n; i++) { const u = i / n, t = Math.PI * (ry < a * 0.7 ? (u + 0.5 - 0.5 * Math.cos(Math.PI * u)) / 2 : u), c = Math.cos(t), s = Math.sin(t), e = 0.88; out.push([x + Math.sign(c) * Math.abs(c) ** e * a, spring + s ** e * ry]); }
  return out;
}
const flip = (p: P2[]): P2[] => [...p].reverse();
/** Rounded tile lying against the wall. */
const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, soft: number) => plate([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [], z0, z1, soft);

/** One flat face from an outline (counter-clockwise), looking along +Z, or along -Z when back is set. */
function flat(o: P2[], z: number, back = false): THREE.BufferGeometry {
  const pts = o.map(([x, y]) => new THREE.Vector2(x, y)), idx: number[] = [];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) { const up = (pts[b].x - pts[a].x) * (pts[c].y - pts[a].y) - (pts[b].y - pts[a].y) * (pts[c].x - pts[a].x) > 0; up !== back ? idx.push(a, b, c) : idx.push(a, c, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(o.flatMap(([x, y]) => [x, y, z]), 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(o.flatMap(() => [0, 0, back ? -1 : 1]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(o.length * 2).fill(0), 2)); g.setIndex(idx);
  return g;
}
/** Soft raised button on a wall, looking along +Z: half an ellipsoid (or a slice of it from a0 to a1). */
function boss(rx: number, ry: number, h: number, seg = 10, rows = 2, a0 = 0, a1 = Math.PI * 2): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], m = seg + 1;
  for (let r = 0; r <= rows; r++) for (let i = 0; i < (r === rows ? 1 : m); i++) { const b = (r / rows) * (Math.PI / 2), a = a0 + ((a1 - a0) * i) / seg, x = Math.cos(a) * Math.cos(b), y = Math.sin(a) * Math.cos(b), z = Math.sin(b), n = v3(x / rx, y / ry, z / h).normalize(); pos.push(x * rx, y * ry, z * h); nor.push(n.x, n.y, n.z); }
  for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) { const a = r * m + i; r === rows - 1 ? idx.push(a, a + 1, rows * m) : idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx);
  return g;
}
const circle = (x: number, y: number, r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]);

/* ------------------------------------------------ pool house ------------------------------------------------ */
export function buildFacade(w = 20): Piece { return finish(facadeSteps(w)); }
/** The same front in small steps. */
export function* facadeSteps(w = 20): Generator<void, Piece> {
  const g = new THREE.Group(), k = w / 20, T = 0.22, W2 = w / 2 - 0.046, UZ = v3(0, 0, 1);
  const cream = mat("cream", "matte"), linen = mat("linen", "matte"), sky = mat("sky", "matte"), apricot = mat("apricot", "matte"), sage = mat("sage", "satin"), blush = mat("blush", "satin"), brass = mat("brass", "metal"), glow = mat("glowWarm", "glow");
  const LOW = 2.34, RISE = 0.3, BW = 3.4 * k, DW = 1.0, DH = 1.86, NW = 2.5, r = 0.16;
  const doorX = [-6.25 * k - 0.7, -6.25 * k + 0.7], nicheX = [0, 3.55 * k, 7.1 * k];
  // plaster front: one plate with the door openings and niches cut out, softly rounded at every cut
  const door = doorX.flatMap((x) => { const o = arch(x, 0, DW, DH, 0.42); return [o[0], ...flip(o.slice(2)), o[1]] as P2[]; });
  const crown = (n: number, m: number): P2[] => [[W2, LOW - r], ...arc([W2 - r, LOW - r], r, 90 / m, 90, m - 1).map((p) => [p.x, p.y] as P2), ...Array.from({ length: n + 1 }, (_, i) => { const x = BW - (i / n) * 2 * BW; return [x, LOW + RISE * (0.5 + 0.5 * Math.cos((Math.PI * x) / BW))] as P2; }), ...arc([-W2 + r, LOW - r], r, 90, 180 - 90 / m, m - 1).map((p) => [p.x, p.y] as P2), [-W2, LOW - r]];
  const nicheY = 0.62, nicheH = 1.32, niche = (x: number, grow = 0) => arch(x, nicheY - grow, NW + grow * 2, nicheH + grow * 2, 0.74, 18, 0.12);
  const top = crown(12, 3);
  put(g, plate([[-W2, 0], ...door, [W2, 0], ...top], nicheX.map((x) => flip(niche(x))), 0.09, T, 0.04), cream);
  put(g, flat([[-W2, 0], [W2, 0], ...crown(8, 2)], 0.0, true), cream);
  for (const x of doorX) put(g, flat(arch(x, 0, DW + 0.06, DH + 0.03, 0.42), 0.095), apricot);
  yield;
  // coping: runs up one side, over the crown and down the other
  put(g, sweep([v3(-W2, 0, 0.11), ...top.slice().reverse().map(([x, y]) => v3(x, y, 0.11)), v3(W2, 0, 0.11)], rrect(0.3, 0.09, 0.038), { up: v3(-1, 0, 0) }), linen);
  yield;
  // niches: a deeper tone behind, white stucco relief inside, a rounded sill below
  nicheX.forEach((x, i) => { put(g, flat(niche(x, 0.045), 0.11), [sage, sky, apricot][i]); put(g, bar(v3(x - NW / 2 - 0.07, nicheY - 0.015, 0.235), v3(x + NW / 2 + 0.07, nicheY - 0.015, 0.235), 0.09, 0.075, { r: 0.032, cap: 0.026 }), linen); });
  yield;
  // 1. wall clock under the crown
  const cx = nicheX[0], cy = 1.3, R = 0.49;
  put(g, lathe([[R + 0.06, 0], [R + 0.055, 0.06], [R + 0.02, 0.085], [R - 0.02, 0.055]], 25), linen, { at: [cx, cy, 0.11], rot: [Math.PI / 2, 0, 0] });
  put(g, flat(circle(cx, cy, R, 25), 0.168), cream);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, big = i % 3 === 0, rr = R - (big ? 0.105 : 0.085); put(g, boss(big ? 0.02 : 0.021, big ? 0.055 : 0.021, 0.016, 8), brass, { at: [cx + Math.sin(a) * rr, cy + Math.cos(a) * rr, 0.166], rot: [0, 0, -a] }); }
  const hand = (name: string, len: number, wd: number, z: number) => { const h = new THREE.Group(); h.name = name; h.position.set(cx, cy, z); g.add(h); put(h, sweep([v3(0, -0.075, 0), v3(0, len, 0)], rrect(wd, 0.02, 0.009), { up: UZ, cap: 0.009, size: (t) => [1.15 - 0.5 * t, 1] }), brass); return h; };
  const hour = hand("mv-hour", 0.23, 0.056, 0.192), minute = hand("mv-minute", 0.36, 0.04, 0.212);
  put(minute, boss(0.04, 0.04, 0.026, 12), brass);
  yield;
  // 2. three wave lines
  ([[0.96, 0.9, 0.3], [1.28, 0.74, 1.6], [1.59, 0.46, 0.3]] as const).forEach(([y, half, ph]) => { const n = Math.round(half * 14.5), p = Array.from({ length: n + 1 }, (_, i) => { const x = -half + (2 * half * i) / n; return v3(nicheX[1] + x, y + Math.sin(x * 8.2 + ph) * 0.066, 0.118); }); put(g, sweep(p, round(0.056, 6), { up: UZ, cap: 0.03 }), cream); });
  yield;
  // 3. half sun rising from the sill, rays fanning out to the arch
  const sx = nicheX[2], sy = nicheY + 0.02;
  put(g, boss(0.42, 0.42, 0.1, 15, 3, 0, Math.PI), cream, { at: [sx, sy, 0.108] });
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI, c = Math.cos(a), s = Math.sin(a), out = 1 / Math.hypot(c / 1.06, s / 1.14), mid = (out + 0.53) / 2; put(g, boss((out - 0.53) / 2, 0.058, 0.05, 8), cream, { at: [sx + c * mid, sy + s * mid, 0.108], rot: [0, 0, a] }); }
  yield;
  // skirting: a few large tiles, none in front of the doors
  const jamb = DW / 2 + 0.1, runs: P2[] = [[-W2 + 0.05, doorX[0] - jamb], [doorX[0] + jamb, doorX[1] - jamb], [doorX[1] + jamb, W2 - 0.05]];
  for (const [a, b] of runs) { const n = Math.max(1, Math.round((b - a) / 1.15)), s = (b - a) / n; for (let i = 0; i < n; i++) put(g, slab(a + i * s + 0.01, a + (i + 1) * s - 0.01, 0, 0.28, 0.2, 0.256, 0.022), sky); }
  yield;
  // changing rooms: frame, threshold, leaf with porthole
  const leaf = (name: string, x: number, side: number, m: THREE.Material) => {
    const f = arch(x, 0, DW + 0.09, DH + 0.045, 0.46);
    put(g, sweep([f[1], ...f.slice(2), f[0]].map(([a, b]) => v3(a, b, 0.225)), rrect(0.1, 0.1, 0.034), { up: UZ }), linen);
    put(g, pad(DW + 0.34, 0.46, 0.05, 0.08, 0.022, 0, 1, false), linen, { at: [x, 0, 0.31] });
    const d = new THREE.Group(); d.name = name; d.position.set(x + side * (DW / 2 - 0.02), 0, 0.17); g.add(d);
    const lx = -side * (DW / 2 - 0.02), o = arch(lx, 0.055, DW - 0.05, DH - 0.085, 0.4);
    put(d, plate(o, [], -0.03, 0.03, 0.02), m); put(d, flat(o, -0.03, true), m);
    put(d, plate(rrect(DW - 0.34, 0.58, 0.12, 2).map((q) => [lx + q.x, 0.52 + q.y] as P2), [], 0.02, 0.052, 0.018), m);
    put(d, torus(0.17, 0.036, 5, 16), linen, { at: [lx, 1.28, 0] , scale: [1, 1, 1.5] });
    for (const s of [0, 1]) put(d, flat(circle(lx, 1.28, 0.16, 16), s ? -0.036 : 0.036, !!s), glow, { shadow: false });
    const hx = lx - side * (DW / 2 - 0.115);
    put(d, sweep(bend([v3(hx, 0.8, 0.02), v3(hx, 0.8, 0.09), v3(hx, 1.04, 0.09), v3(hx, 1.04, 0.02)], 0.035, 2), round(0.019, 6), { up: v3(1, 0, 0) }), brass);
    mergeStatic(d); return d;
  };
  const da = leaf("mv-door-a", doorX[0], -1, sage); yield; const db = leaf("mv-door-b", doorX[1], 1, blush);
  yield;
  // striped awning over both doors
  const ax = (doorX[0] + doorX[1]) / 2, AW = 3.3, N = 11, s0 = AW / N, y1 = 2.27, y0 = 2.03, out = 0.46, Q = Math.PI * 0.42;
  const slope = (x: number, q: number, up: number) => v3(x, y1 - ((y1 - y0) * (1 - Math.cos(q * Q))) / (1 - Math.cos(Q)) + up, T - 0.02 + (out * Math.sin(q * Q)) / Math.sin(Q) + up);
  for (let i = 0; i < N; i++) {
    const m = i % 2 ? cream : apricot, x0 = ax - AW / 2 + i * s0, puff = (u: number) => Math.sin(Math.PI * u) * 0.014;
    put(g, shell(2, 4, (u, q) => slope(x0 + u * s0, 1 - q, puff(u)), 0.014, "", false), m);
    put(g, shell(4, 1, (u, q) => v3(x0 + u * s0, y0 + puff(u) - (1 - q) * (0.045 + 0.06 * Math.sin(Math.PI * u)), T - 0.02 + out + puff(u)), 0.014, "v0", false), m);
  }
  put(g, shell(1, 4, (u, q) => slope(ax + (u - 0.5) * (AW - 0.01), q, -0.014), 0.01, "", false), cream);
  for (const s of [-1, 1]) { const x = ax + s * (AW / 2 - 0.006), o: P2[] = [[T - 0.02, y0], ...[1, 0.75, 0.5, 0.25, 0].map((q) => { const p = slope(x, q, -0.004); return [p.z, p.y] as P2; })]; put(g, flat(o, 0, s > 0), apricot, { at: [x, 0, 0], rot: [0, -Math.PI / 2, 0] }); }
  put(g, bar(v3(ax - AW / 2 - 0.05, y1 + 0.01, T + 0.01), v3(ax + AW / 2 + 0.05, y1 + 0.01, T + 0.01), 0.09, 0.07, { r: 0.03, cap: 0.024 }), linen);
  yield;
  // round lamps
  for (const x of [-8.95 * k, -3.05 * k, 9.2 * k]) {
    put(g, lathe([[0.15, 0], [0.152, 0.026], [0.11, 0.046]], 14), brass, { at: [x, 1.56, T - 0.004], rot: [Math.PI / 2, 0, 0] });
    put(g, boss(0.12, 0.12, 0.135, 13, 3), glow, { at: [x, 1.56, T + 0.025], shadow: false });
  }
  yield; mergeStatic(g); yield; mergeStatic(hour); mergeStatic(minute);
  const turn = (t: number) => { const m = 10 / 60 + t / 240; minute.rotation.z = -m * Math.PI * 2; hour.rotation.z = -((10 + m) / 12) * Math.PI * 2; };
  turn(0);
  return piece("pool-house", g, { footprint: [w, 0.54], height: LOW + RISE + 0.05, anchors: [
    { name: "door-a", at: [doorX[0], 0, 1.4], facing: Math.PI, pose: "stand", approach: [doorX[0], 1.4] },
    { name: "door-b", at: [doorX[1], 0, 1.4], facing: Math.PI, pose: "stand", approach: [doorX[1], 1.4] },
  ] }, (q, t) => { const a = (80 * Math.PI) / 180, e = q * q * (3 - 2 * q); da.rotation.y = -a * e; db.rotation.y = a * e; turn(t); });
}

/* ------------------------------------------------ low wall, gate, hedge ------------------------------------------------ */
export function buildLowWall(len = 4): Piece {
  const g = new THREE.Group(), h = SIZE.wallCutH * 0.62, l = len / 2;
  put(g, sweep([v3(-l + 0.012, (h - 0.05) / 2, 0), v3(l - 0.012, (h - 0.05) / 2, 0)], rrect(0.18, h - 0.05, 0.03), { cap: 0.03 }), mat("cream", "matte"));
  put(g, sweep([v3(-l, h - 0.045, 0), v3(l, h - 0.045, 0)], rrect(0.235, 0.09, 0.042, 2), { cap: 0.04, capSeg: 2 }), mat("linen", "matte"));
  put(g, sweep([v3(-l + 0.004, 0.045, 0), v3(l - 0.004, 0.045, 0)], rrect(0.206, 0.09, 0.022), { cap: 0.02 }), mat("linen", "matte"));
  mergeStatic(g);
  return piece("low-wall", g, { footprint: [len, 0.235], height: h, anchors: [] });
}

export function buildGate(w = 1.6): Piece {
  const g = new THREE.Group(), cream = mat("cream", "matte"), linen = mat("linen", "matte"), sky = mat("sky", "satin"), blue = mat("denim", "satin"), white = mat("porcelain", "satin");
  const px = w / 2 + 0.16, H = 1.24, Z = v3(0, 0, 1);
  for (const s of [-1, 1]) {
    put(g, pedestal(rrect(0.28, 0.28, 0.075, 2), [[0, 1.14, 1.14], [0.09, 1.14, 1.14], [0.125, 1, 1], [H - 0.05, 0.9, 0.9]]), cream, { at: [s * px, 0, 0] });
    put(g, pad(0.35, 0.35, 0.09, 0.085, 0.036, 0.004, 2, false), linen, { at: [s * px, H - 0.055, 0] });
    put(g, lathe([[0.082, 0], [0.084, 0.022], [0.05, 0.048], [0.036, 0.075]], 11), sky, { at: [s * px, H + 0.033, 0] });
    // light double arch, each half runs from its post into the medallion
    const el = (rx: number, ry: number, a0: number, a1: number, n: number) => arc([0, H + 0.05], rx, a0, a1, n, 0, ry).map((p) => v3(p.x * s, p.y, 0));
    put(g, sweep(el(px, 0.58, 0, 79, 7), round(0.032, 7), { up: Z }), sky);
    put(g, sweep(el(px - 0.02, 0.43, 3, 79, 7), round(0.018, 5), { up: Z }), sky);
    for (const a of [32, 55]) { const t = (a * Math.PI) / 180; put(g, bar(v3(s * Math.cos(t) * (px - 0.02), H + 0.05 + Math.sin(t) * 0.43, 0), v3(s * Math.cos(t) * px, H + 0.05 + Math.sin(t) * 0.58, 0), 0.026, 0.026), sky); }
  }
  // medallion with two rolling waves
  const cy = H + 0.05 + 0.5, R = 0.215;
  put(g, torus(R, 0.036, 6, 22), sky, { at: [0, cy, 0] });
  put(g, boss(R, R, 0.036, 18, 2), white, { at: [0, cy, 0] }); put(g, boss(R, R, 0.036, 12, 1), white, { at: [0, cy, 0], rot: [0, Math.PI, 0] });
  ([[0.056, 0.128], [-0.06, 0.128]] as const).forEach(([y, half]) => put(g, sweep(Array.from({ length: 9 }, (_, i) => { const x = -half + (2 * half * i) / 8; return v3(x, cy + y + Math.sin(x * 26) * 0.03, 0.036); }), round(0.023, 6), { up: Z, cap: 0.014 }), blue));
  mergeStatic(g);
  return piece("pool-gate", g, { footprint: [px * 2 + 0.35, 0.35], height: cy + R + 0.036, anchors: [{ name: "enter", at: [0, 0, 0], facing: Math.PI, pose: "stand", approach: [0, 0.6] }] });
}

/** Clipped hedge in a long rounded trough, along x. Leaves lie like shingles on a soft body, tips up and out. */
export function buildHedge(len = 2): Piece {
  const g = new THREE.Group(), cream = mat("cream", "matte"), linen = mat("linen", "matte"), leaf = mat("leaf", "matte"), dark = mat("leafDark", "matte");
  const l = len / 2, rz = 0.15, base = 0.12, ry = 0.32, end = 0.16;
  put(g, pedestal(rrect(len - 0.06, 0.34, 0.15, 3), [[0, 0.985, 0.88], [0.14, 1, 1.02]]), cream);
  put(g, sweep([...arc([l - 0.195, 0], 0.165, -90, 90, 5).map((p) => v3(p.x, 0.145, p.y)), ...arc([-l + 0.195, 0], 0.165, 90, 270, 5).map((p) => v3(p.x, 0.145, p.y))], rrect(0.05, 0.05, 0.02), { closed: true }), linen);
  let seed = 7 + Math.round(len * 100); const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wave = (x: number) => 1 + 0.035 * Math.sin(x * 4.6) + 0.02 * Math.sin(x * 10.3 + 1);
  // a = 0 at the front foot, PI at the back foot; the plan is a long oval
  const body = (x: number, a: number, k = 1) => { const q = Math.max(0, Math.abs(x) - (l - 0.05 - end)) / end, s = Math.sqrt(Math.max(1e-4, 1 - q * q)), c = Math.cos(a), n = Math.max(0, Math.sin(a)); return v3(x, base + ry * wave(x) * s ** 0.5 * n ** 0.5 * k, Math.sign(c) * Math.abs(c) ** 0.5 * rz * s * k); };
  // even steps along the cross-section, so sides and top get the same cover
  const run = [0]; for (let i = 1; i <= 90; i++) run.push(run[i - 1] + body(0, (i / 90) * Math.PI).distanceTo(body(0, ((i - 1) / 90) * Math.PI)));
  const along = (t: number) => { const q = t * run[90]; let i = 1; while (i < 90 && run[i] < q) i++; return ((i - 1 + (q - run[i - 1]) / (run[i] - run[i - 1])) / 90) * Math.PI; };
  put(g, shell(Math.max(5, Math.round(len * 4) + 2), 6, (u, w) => body((u - 0.5) * (len - 0.1), along(w), 0.92), 0.01, "", false), dark);
  put(g, flat(rrect(len - 0.1, 0.3, 0.13, 2).map((q) => [q.x, q.y] as P2), 0), dark, { at: [0, 0.135, 0], rot: [-Math.PI / 2, 0, 0] });
  // leaf tufts: rosettes of folded leaves, staggered over the body, plus two on each end
  const pos: number[][] = [[], []], nor: number[][] = [[], []], rows = 5, cols = Math.max(3, Math.round(len * 5.5)), e = 0.01;
  const tuft = (p: THREE.Vector3, n: THREE.Vector3, size: number, o: number) => {
    const a = v3(0, 0, 0).crossVectors(n, Math.abs(n.x) > 0.8 ? v3(0, 1, 0) : v3(1, 0, 0)).normalize(), b = v3(0, 0, 0).crossVectors(n, a), turn = rnd() * 6.28, count = 5;
    const at = (r: number, th: number, h: number) => p.clone().addScaledVector(a, Math.cos(th) * r * size).addScaledVector(b, Math.sin(th) * r * size).addScaledVector(n, h * size);
    for (let c = 0; c < count; c++) {
      const th = turn + ((c + (rnd() - 0.5) * 0.3) / count) * Math.PI * 2, lift = 0.24 + (c % 2) * 0.2 + rnd() * 0.08, L = 1 - (c % 2) * 0.14;
      const root = at(0, th, 0.08), tl = at(L, th + 0.2, lift), tr = at(L, th - 0.2, lift), left = at(0.6 * L, th + 0.7, lift * 0.45), right = at(0.6 * L, th - 0.7, lift * 0.45);
      for (const t of [[root, tl, left], [root, tr, tl], [root, right, tr]]) { const f = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])); const q = f.dot(n) < 0 ? [t[0], t[2], t[1]] : t; if (f.dot(n) < 0) f.negate(); f.normalize().addScaledVector(n, 0.35).normalize(); for (const v of q) { pos[o].push(v.x, v.y, v.z); nor[o].push(f.x, f.y, f.z); } }
    }
  };
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
    const x = ((i + (r % 2 ? 0.75 : 0.25) + (rnd() - 0.5) * 0.3) / cols - 0.5) * (len - 0.2), a = along(0.13 + ((r + 0.5 + (rnd() - 0.5) * 0.25) / rows) * 0.74);
    tuft(body(x, a, 0.93), body(x + e, a).sub(body(x - e, a)).cross(body(x, a + e).sub(body(x, a - e))).normalize(), 0.122 + rnd() * 0.02, rnd() < 0.32 ? 1 : 0);
  }
  for (const sx of [-1, 1]) for (const [y, o] of [[0.25, 1], [0.36, 0]] as const) tuft(v3(sx * (l - 0.1), y, (o - 0.5) * 0.11), v3(sx, 0.25, 0).normalize(), 0.12, o);
  pos.forEach((q, i) => { const h = new THREE.BufferGeometry(); h.setAttribute("position", new THREE.Float32BufferAttribute(q, 3)); h.setAttribute("normal", new THREE.Float32BufferAttribute(nor[i], 3)); h.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((q.length / 3) * 2).fill(0), 2)); put(g, h, i ? dark : leaf); });
  mergeStatic(g);
  return piece("hedge", g, { footprint: [len, 0.4], height: 0.52, anchors: [] });
}
