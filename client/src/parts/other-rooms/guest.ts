/* 客房 guest room: bed, nightstand, rug, pictures. The desk is in guestDesk.ts, the wardrobe in guestWardrobe.ts.
   - buildGuestBed: animate(k) folds the duvet back towards the foot (one sheet rolling over a moving fold line).
     The turned-back flap reaches 0.07 past the footprint on both sides.
     p.userData.parts.sleeper(v) 0..1 swells the duvet over a body lying at the "lie" anchor; use it with k = 0.
     Lying: `at` is the point under the hips, feet towards +Z (facing 0), head on the pillow at -Z.
   - buildNightstand: animate(k) pulls the drawer out. p.userData.lampMaterial is the lamp shade: set emissiveIntensity (0 off, 0.8 on),
     or call p.userData.parts.lamp(v). The right half of the top is free, for the cupping tray (拔罐).  */
import * as THREE from "three";
import { C, lathe, mat, mergeStatic, piece, put, rbox, sph, type Piece } from "../shared/kit";
import { clamp01, lerp, rrect, slab, type P3 } from "./soft";
export { buildComputerDesk } from "./guestDesk";
export { buildGuestWardrobe } from "./guestWardrobe";

const FLAT: P3 = [-Math.PI / 2, 0, 0];
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Tapered open post, splayed by [dx, dz] at the foot; origin under its top. */
const post = (h: number, rTop: number, rBot: number, dx = 0, dz = 0, seg = 10) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) + dx); p.setZ(i, p.getZ(i) + dz); }
  g.translate(0, h / 2, 0); return g;
};

/* ------------------------------------------------ bed ------------------------------------------------ */
const BW = 1.25, BL = 2.0, BED = 0.42;

/** Loaf outline: straight sides up to `ys`, then one full curve to `yt` in the middle. */
const loaf = (x: number, w: number, ys: number, yt: number, e = 2.7) => ys + (yt - ys) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (w / 2), e)), 1 / e);
function loafShape(w: number, y0: number, ys: number, yt: number, n = 20) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(-w / 2 + 0.02, y0), new THREE.Vector2(w / 2 - 0.02, y0), new THREE.Vector2(w / 2, y0 + 0.02)];
  for (let i = 0; i <= n; i++) { const x = Math.cos((i / n) * Math.PI) * w / 2; pts.push(new THREE.Vector2(x, loaf(x, w, ys, yt))); }
  pts.push(new THREE.Vector2(-w / 2, y0 + 0.02));
  return new THREE.Shape(pts);
}
/** Upholstered front of the headboard: soft upright channels, rolled rim. Back at z = 0. */
function channels(w: number, y0: number, ys: number, yt: number, th: number, n: number) {
  const us: number[] = [0, 0.006, 0.02], per = 4, pos: number[] = [], idx: number[] = [];
  for (let i = 1; i < n * per; i++) us.push(i / (n * per)); us.push(0.98, 0.994, 1);
  const vs = [0, 0.08, 0.3, 0.6, 0.82, 0.92, 0.975, 1];
  const round = (d: number, r: number) => { const q = Math.min(1, d / r); return Math.sqrt(1 - (1 - q) * (1 - q)); };
  for (const u of us) for (const v of vs) {
    const x = (u - 0.5) * w, top = loaf(x, w, ys, yt), y = y0 + (top - y0) * v, c = Math.pow(Math.abs(Math.sin(u * n * Math.PI)), 0.42);
    pos.push(x, y, th * Math.min(round(Math.min(u, 1 - u) * w, 0.05), round((1 - v) * (top - y0), 0.055)) * (0.3 + 0.7 * c));
  }
  const m = vs.length;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

/** Bed pillow with real corners: a stuffed square, sides drawn in a little, sewn edge all round. `dent` presses the middle in. */
function pillow(w: number, h: number, d: number, dent = 0) {
  const us = [-1, -0.94, -0.78, -0.42, 0, 0.42, 0.78, 0.94, 1], vs = [-1, -0.92, -0.68, -0.25, 0.25, 0.68, 0.92, 1], m = vs.length, pos: number[] = [], idx: number[] = [];
  const f = (t: number) => Math.pow(1 - Math.pow(Math.abs(t), 2.8), 0.55);
  for (const s of [1, -1]) for (const u of us) for (const v of vs) {
    const x = u * (1 - 0.045 * (1 - v * v)) * Math.sqrt(1 - 0.13 * v * v * v * v), z = v * (1 - 0.07 * (1 - u * u)) * Math.sqrt(1 - 0.16 * u * u * u * u);
    pos.push(x * w / 2, s * (h / 2) * f(u) * f(v) * (1 - (s > 0 ? dent : 0) * Math.exp(-(u * u * 6 + v * v * 3))) + 0.012 * Math.sin(u * 2.6 + v) * f(v), z * d / 2);
  }
  const off = us.length * m;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, e = c + 1; idx.push(a, b, c, b, e, c, a + off, c + off, b + off, b + off, c + off, e + off); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

/** The duvet: one thick sheet, laid from the foot (s = 0) over the mattress, then folded over a line that moves with k. */
function duvet() {
  const R = 0.043, HALF = 0.034, A = 0.5, RC = 0.075, DROP = 0.13, Y0 = BED + 0.042, ZF = 0.885, RF = 0.06;
  const LEN = 1.72; // material from the foot hem to the head hem
  // across: x samples as arc length from the middle
  const S1 = A + RC * Math.PI / 2, S2 = S1 + DROP, across: number[] = [];
  for (const a of [0, 0.09, 0.18, 0.27, 0.36, 0.44, A, A + 0.04, A + 0.08, S1, S1 + 0.06, S2 - 0.012, S2]) { across.push(a); if (a) across.unshift(-a); }
  const n = across.length;
  const prof = (a: number) => { // point, normal, "side" 0..1 = how far down the flank
    const s = Math.sign(a) || 1, q = Math.abs(a);
    if (q <= A) return { x: a, y: Y0, nx: 0, ny: 1, side: 0 };
    if (q <= S1) { const t = (q - A) / RC; return { x: s * (A + Math.sin(t) * RC), y: Y0 - RC + Math.cos(t) * RC, nx: s * Math.sin(t), ny: Math.cos(t), side: 0.5 * (t / (Math.PI / 2)) }; }
    return { x: s * (A + RC), y: Y0 - RC - (q - S1), nx: s, ny: 0, side: 0.5 + 0.5 * (q - S1) / DROP };
  };
  const P = across.map(prof);
  const PITCH = 0.284, STEP = PITCH / 4, LOW = 20, BEND = 6, FLAP = 12; // rows; they sit at fixed places in the cloth, so nothing swims
  const rowsTop = LOW + BEND + 4, rowsUnder = BEND + FLAP + 1;
  const make = (rows: number, flip: boolean) => {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rows * n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(rows * n * 2), 2));
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    g.setIndex(idx); return g;
  };
  const top = make(rowsTop, false), under = make(rowsUnder, true);
  const puff = (a: number, s: number, side: number) => { // soft baffles and sleep wrinkles, fixed to the cloth
    const baffle = 0.034 * Math.pow(Math.abs(Math.sin(Math.PI * s / PITCH)), 0.6);
    const wrinkle = 0.007 * Math.sin(7.5 * a + 4.2 * s + 0.6) * Math.sin(3 * a - 6.5 * s) + 0.005 * Math.sin(15 * a - 9 * s + 1.7);
    return (baffle - 0.012) * (1 - 0.55 * side) + wrinkle + side * 0.009 * Math.sin(s * 19 + Math.sin(s * 6) * 1.4);
  };
  let k = 0, body = 0;
  const v = new THREE.Vector3();
  const at = (s: number, j: number, sb: number, r: number, upper: boolean) => {
    const p = P[j]!, a = across[j]!, hem = Math.min(1, Math.min(LEN - s, S2 - Math.abs(a)) / 0.035), th = HALF * (0.22 + 0.78 * Math.sqrt(Math.max(0, 1 - (1 - hem) * (1 - hem))));
    let z: number, h: number, nz: number, nh: number, down = 0;
    if (s <= sb) {
      nz = 0; nh = 1; h = 0; z = ZF - (s - RF * Math.PI / 2);
      if (s < RF * Math.PI / 2 && sb > 0) { const t = 1 - s / (RF * Math.PI / 2), q = t * Math.PI / 2; z = ZF + Math.sin(q) * RF; down = (1 - Math.cos(q)) * RF * 1.5 * (1 - p.side); nz = Math.sin(q); nh = Math.cos(q); }
    } else {
      const zb = ZF - (sb - RF * Math.PI / 2), f = (s - sb) / r;
      if (f < Math.PI) { z = zb - Math.sin(f) * r; h = r - Math.cos(f) * r; nz = Math.sin(f); nh = Math.cos(f); }
      else { z = zb + (s - sb - Math.PI * r); h = 2 * r - (2 * r - HALF * 1.05) * Math.pow(clamp01(1 - (LEN - s) / 0.13), 1.5); nz = 0; nh = -1; }
    }
    const d = th + puff(a, s, p.side) * (upper ? 1 : 0.8) * hem, o = upper ? d : -d;
    // the layers press together on the flank
    const hh = (h * (1 - 0.42 * p.side) + nh * o), zz = z + nz * o;
    // a sleeper under it: chest, hips, narrowing to the feet
    let lift = 0;
    if (body > 0) { const w = zz < 0.1 ? 0.3 : lerp(0.3, 0.2, clamp01((zz - 0.1) / 0.5)), tall = zz < 0.1 ? 0.27 : lerp(0.27, 0.17, clamp01((zz - 0.1) / 0.45)); lift = body * tall * Math.exp(-Math.pow(Math.abs(p.x) / w, 3)) * clamp01((0.8 - zz) / 0.16); }
    v.set(p.x + p.nx * hh, p.y + p.ny * hh - down + lift + (p.side > 0.5 ? (p.side - 0.5) * 0.03 * Math.sin(s * 11 + 1) : 0), zz);
    return v;
  };
  const update = () => {
    const e = k * k * (3 - 2 * k), r = R + 0.055 * Math.sin(Math.PI * k) * (1 - 0.3 * k), zb = lerp(-0.37, 0.14, e), sb = ZF + RF * Math.PI / 2 - zb, end = sb + Math.PI * r;
    const rowS: number[] = [];
    for (let i = 0; i <= LOW; i++) rowS.push(i === LOW ? sb : Math.min(i * STEP, sb));
    for (let i = 1; i <= BEND; i++) rowS.push(sb + (i / BEND) * Math.PI * r);
    const underS = rowS.slice(LOW), topS = [...rowS, LEN - 0.09, LEN - 0.02, LEN]; // the bend's first row is shared
    const back = [0, 0.014, 0.04]; for (let i = 1; back.length < FLAP; i++) back.push(0.04 + i * STEP);
    for (let i = FLAP - 1; i >= 0; i--) underS.push(Math.max(end, LEN - back[i]!));
    for (const [g, S, up] of [[top, topS, true], [under, underS, false]] as const) {
      const q = g.attributes.position as THREE.BufferAttribute;
      S.forEach((s, i) => { for (let j = 0; j < n; j++) { const w = at(s, j, sb, r, up); q.setXYZ(i * n + j, w.x, w.y, w.z); } });
      q.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    }
  };
  update();
  return { top, under, set: (nk: number, nb: number) => { if (Math.abs(nk - k) < 1e-4 && Math.abs(nb - body) < 1e-4) return; k = nk; body = nb; update(); } };
}

export function buildGuestBed(): Piece {
  const g = new THREE.Group();
  const oak = mat("oak", "satin"), sage = mat("sage", "fabric"), cream = mat("cream", "fabric"), linen = mat("linen", "fabric");
  // headboard: bent oak rim around an upholstered, channelled pad
  put(g, slab(loafShape(BW, 0.13, 0.52, 0.98, 22), 0.05, 0.016, 1, 2), oak, { at: [0, 0, -BL / 2 + 0.03] });
  put(g, channels(BW - 0.07, 0.3, 0.51, 0.945, 0.075, 7), sage, { at: [0, 0, -BL / 2 + 0.054] });
  // low footboard in the same line
  put(g, slab(loafShape(BW, 0.13, 0.3, 0.455, 16), 0.045, 0.016, 1, 2), oak, { at: [0, 0, BL / 2 - 0.0225] });
  // rails, slats deck, legs
  for (const s of [-1, 1]) put(g, rbox(0.036, 0.105, BL - 0.07, 0.014, 1), oak, { at: [s * (BW / 2 - 0.03), 0.215, 0] });
  put(g, box(BW - 0.09, 0.03, BL - 0.09), oak, { at: [0, 0.2, 0] });
  for (const s of [-1, 1]) for (const f of [-1, 1]) put(g, post(0.16, 0.033, 0.02, s * 0.012, f * 0.0, 10), oak, { at: [s * (BW / 2 - 0.07), 0, f * (BL / 2 - 0.034)] });
  // mattress
  put(g, rbox(1.07, 0.21, 1.86, 0.055, 2), cream, { at: [0, BED - 0.105, 0.005] });
  // pillows: one propped against the headboard, one to lie on
  put(g, pillow(0.76, 0.17, 0.42), linen, { at: [0.02, 0.605, -0.782], rot: [1.14, 0, 0.02] });
  put(g, pillow(0.8, 0.18, 0.44, 0.22), cream, { at: [0, BED + 0.066, -0.6], rot: [0.1, 0.03, 0] });

  const d = duvet(), blanket = new THREE.Group(); blanket.name = "mv-blanket"; g.add(blanket);
  for (const [geo, m] of [[d.top, linen], [d.under, sage]] as const) put(blanket, geo, m);

  mergeStatic(g);
  let k = 0, body = 0;
  const p = piece("guestBed", g, {
    label: "客床", footprint: [BW, BL], height: 0.98,
    anchors: [
      { name: "lie", at: [0, BED, 0.1], facing: 0, pose: "sleep", approach: [1.0, -0.05] },
      { name: "sit-side", at: [0.47, 0.47, 0.2], facing: Math.PI / 2, pose: "sit", approach: [1.02, 0.2] },
    ],
  }, (nk) => { k = clamp01(nk); d.set(k, body); });
  p.userData.parts = { blanket: (v: number) => { k = clamp01(v); d.set(k, body); }, sleeper: (v: number) => { body = clamp01(v); d.set(k, body); } };
  return p;
}
/* -------------------------------------------- nightstand -------------------------------------------- */
export function buildNightstand(): Piece {
  const g = new THREE.Group(), w = 0.5, d = 0.4, y0 = 0.11, y1 = 0.46, h = y1 - y0, yc = (y0 + y1) / 2, t = 0.03;
  const oak = mat("oak", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal");
  // the body is one bent shell with an open shelf above and the drawer below
  const shell = rrect(w, h, 0.065), hole = (hh: number, cy: number, r: [number, number, number, number]) => { const q = rrect(w - 2 * t, hh, r); shell.holes.push(new THREE.Path(q.getPoints(2).map((p) => new THREE.Vector2(p.x, p.y + cy)))); };
  const nh = 0.115, dh = h - 3 * t - nh, ny = h / 2 - t - nh / 2, dy = -h / 2 + t + dh / 2;
  hole(nh, ny, [0.04, 0.04, 0.012, 0.012]); hole(dh, dy, [0.012, 0.012, 0.04, 0.04]);
  put(g, slab(shell, d - 0.02, 0.012, 3, 1), oak, { at: [0, yc, -0.01] });
  put(g, box(w - 0.04, h - 0.05, 0.012), oak, { at: [0, yc, -d / 2 + 0.014] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, post(y0 + 0.015, 0.024, 0.015, sx * 0.02, sz * 0.02, 8), oak, { at: [sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.075)] });
  // two books on the shelf
  put(g, box(0.2, 0.026, 0.15), mat("sage", "satin"), { at: [-0.06, yc + ny - nh / 2 + 0.013, 0.06], rot: [0, 0.06, 0] });
  put(g, box(0.17, 0.022, 0.135), cream, { at: [-0.05, yc + ny - nh / 2 + 0.037, 0.06], rot: [0, -0.12, 0] });

  // drawer
  const dr = new THREE.Group(); dr.name = "mv-drawer"; g.add(dr);
  const fw = w - 2 * t - 0.008, fh = dh - 0.008, fz = d / 2 - 0.026, cy = yc + dy;
  put(dr, slab(rrect(fw, fh, [0.012, 0.012, 0.037, 0.037]), 0.022, 0.007, 2, 1), cream, { at: [0, cy, fz] });
  put(dr, box(fw - 0.03, 0.01, 0.3), oak, { at: [0, cy - fh / 2 + 0.03, fz - 0.16] });
  for (const sx of [-1, 1]) put(dr, box(0.01, fh - 0.06, 0.3), oak, { at: [sx * (fw / 2 - 0.02), cy, fz - 0.16] });
  put(dr, box(fw - 0.03, fh - 0.06, 0.01), oak, { at: [0, cy, fz - 0.305] });
  put(dr, sph(0.5, 10, 6), brass, { at: [0, cy, fz + 0.018], scale: [0.036, 0.036, 0.026] });
  mergeStatic(dr);

  // mushroom lamp, at the back left
  const lx = -0.115, lz = -0.055, shade = new THREE.MeshStandardMaterial({ color: C.glowWarm, emissive: C.glowWarm, emissiveIntensity: 0, roughness: 0.45 }); shade.name = "nightstand-lamp";
  put(g, lathe([[0.066, 0], [0.068, 0.008], [0.058, 0.02], [0.034, 0.05], [0.026, 0.09], [0.03, 0.15], [0.034, 0.17]], 14), cream, { at: [lx, y1, lz] });
  put(g, lathe([[0, 0.142], [0.118, 0.128], ...Array.from({ length: 8 }, (_, i): [number, number] => { const a = -0.12 + (i / 7) * (Math.PI / 2 + 0.12); return [Math.cos(a) * 0.132, 0.146 + Math.sin(a) * 0.104]; })], 22), shade, { at: [lx, y1, lz] });
  mergeStatic(g);
  const p = piece("nightstand", g, {
    label: "", footprint: [w, d], height: y1 + 0.25,
    anchors: [{ name: "use", at: [0, 0, d / 2 + 0.36], facing: Math.PI, pose: "stand", approach: [0, d / 2 + 0.4] }],
  }, (k) => { dr.position.z = clamp01(k) * 0.2; });
  delete (p.userData.piece as { label?: string }).label;
  p.userData.lampMaterial = shade; p.userData.lampAt = [lx, y1 + 0.2, lz];
  p.userData.parts = { drawer: (v: number) => { dr.position.z = clamp01(v) * 0.2; }, lamp: (v: number) => { shade.emissiveIntensity = clamp01(v) * 0.8; } };
  return p;
}

/* ------------------------------------------------ rug ------------------------------------------------ */
/** Rounded rectangle whose edge is a row of even scallops, corners included. */
function scallops(w: number, d: number, r: number, n: number, seg = 4) {
  const base = rrect(w, d, r).getSpacedPoints(n * 6), closed = base.length - 1, pts: THREE.Vector2[] = [];
  // even spacing along the outline
  const len = [0]; for (let i = 1; i <= closed; i++) len.push(len[i - 1]! + base[i]!.distanceTo(base[i - 1]!));
  const at = (u: number) => { const L = u * len[closed]!; let i = 1; while (i < closed && len[i]! < L) i++; return base[i - 1]!.clone().lerp(base[i]!, (L - len[i - 1]!) / Math.max(1e-6, len[i]! - len[i - 1]!)); };
  for (let i = 0; i < n; i++) {
    const p = at(i / n), q = at((i + 1) / n), c = p.clone().add(q).multiplyScalar(0.5), t = q.clone().sub(p).multiplyScalar(0.5), o = new THREE.Vector2(t.y, -t.x);
    for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI; pts.push(c.clone().addScaledVector(t, -Math.cos(a)).addScaledVector(o, Math.sin(a) * 0.78)); }
  }
  return new THREE.Shape(pts);
}
export function buildGuestRug(): Piece {
  const g = new THREE.Group(), w = 2.1, d = 1.45, sage = mat("sage", "fabric");
  put(g, slab(scallops(w - 0.165, d - 0.165, 0.2, 30, 5), 0.016, 0.006, 1, 1), sage, { at: [0, 0.008, 0], rot: FLAT, shadow: false });
  put(g, slab(rrect(w - 0.25, d - 0.25, 0.13), 0.012, 0.005, 3, 1), mat("cream", "fabric"), { at: [0, 0.016, 0], rot: FLAT, shadow: false });
  // one woven line inside the field
  const line = rrect(w - 0.45, d - 0.45, 0.07); line.holes.push(new THREE.Path(rrect(w - 0.475, d - 0.475, 0.058).getPoints(3)));
  put(g, new THREE.ShapeGeometry(line, 3), sage, { at: [0, 0.0232, 0], rot: FLAT, shadow: false });
  mergeStatic(g);
  return piece("guestRug", g, { footprint: [0, 0], height: 0.023, anchors: [], mount: "floor" });
}

/* ---------------------------------------------- pictures ---------------------------------------------- */
/** Frame w × h, back at z = 0, with a cream sheet; `art` draws on the sheet (its own z grows by a hair per layer). */
function frame(w: number, h: number, art: (add: (s: THREE.Shape, m: THREE.Material, x?: number, y?: number, rot?: number) => void) => void) {
  const g = new THREE.Group(), rim = 0.026, o = rrect(w, h, 0.016), q = rrect(w - 2 * rim, h - 2 * rim, 0.004);
  o.holes.push(new THREE.Path(q.getPoints(1)));
  put(g, slab(o, 0.034, 0.008, 2, 2), mat("oak", "satin"), { at: [0, 0, 0.017] });
  put(g, new THREE.PlaneGeometry(w - 2 * rim + 0.004, h - 2 * rim + 0.004), mat("cream", "matte"), { at: [0, 0, 0.012], shadow: false });
  let z = 0.014;
  art((s, m, x = 0, y = 0, rot = 0) => { put(g, new THREE.ShapeGeometry(s, 12), m, { at: [x, y, (z += 0.002)], rot: [0, 0, rot], shadow: false }); });
  return g;
}
const arch = (w: number, h: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0); return s; };
const round = (r: number) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); return s; };
const leafShape = (l: number, w: number) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w, l * 0.45, 0, l); s.quadraticCurveTo(-w, l * 0.45, 0, 0); return s; };
export function buildPicture(): Piece {
  const g = new THREE.Group(), sage = mat("sage", "matte"), pine = mat("pine", "matte"), apricot = mat("apricot", "matte"), blush = mat("blush", "matte");
  // large: sun behind two hills, seen through an arch
  const a = frame(0.5, 0.68, (add) => {
    add(arch(0.34, 0.5), blush, 0, -0.25); add(round(0.075), apricot, 0.045, 0.045);
    const hill = (y0: number, y1: number, y2: number, ym: number) => { const s = new THREE.Shape(); s.moveTo(-0.17, -0.25); s.lineTo(0.17, -0.25); s.lineTo(0.17, y1); s.bezierCurveTo(0.08, ym, -0.04, y2, -0.17, y0); s.lineTo(-0.17, -0.25); return s; };
    add(hill(0.03, -0.08, -0.02, -0.11), sage); add(hill(-0.15, -0.02, -0.17, -0.04), pine);
  });
  a.position.set(-0.23, 0, 0); g.add(a);
  // small ones: a sprig and two stones
  const b = frame(0.36, 0.36, (add) => {
    const stem = new THREE.Shape(); stem.moveTo(-0.004, -0.115); stem.lineTo(0.004, -0.115); stem.lineTo(0.003, 0.06); stem.lineTo(-0.003, 0.06); stem.lineTo(-0.004, -0.115);
    add(stem, pine); add(leafShape(0.085, 0.034), pine, 0, 0.045);
    [[-0.06, 1], [-0.06, -1], [-0.005, 1], [-0.005, -1]].forEach(([y, s], i) => add(leafShape(0.088 - i * 0.004, 0.034), i % 2 ? sage : pine, 0, y!, -s! * 0.95));
  });
  b.position.set(0.25, 0.16, 0); g.add(b);
  const c = frame(0.36, 0.26, (add) => {
    const half = new THREE.Shape(); half.absarc(0, 0, 0.078, 0, Math.PI, false); half.lineTo(0.078, 0);
    add(half, apricot, -0.045, -0.055); add(half, sage, 0.05, -0.055); add(round(0.026), pine, 0.05, 0.053);
  });
  c.position.set(0.25, -0.21, 0); g.add(c);
  mergeStatic(g);
  return piece("picture", g, { footprint: [0, 0], height: 0.68, anchors: [], mount: "wall" });
}
