/* 客房衣櫃: built-in wardrobe, 1.9 wide, four doors with arched, reeded panels.
   animate(k) opens all four doors (children "mv-door-1" … "mv-door-4", left to right); p.userData.parts.door(i, k) turns one (i = 0..3).
   Inside: rail with clothes on the left, shelves with folded piles and two boxes on the right. The contents are the child
   "mv-inside"; it is hidden while every door is shut, so a closed wardrobe costs only its shell. */
import * as THREE from "three";
import { mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { board, corners, trim } from "./entrance";
import { clamp01, tube, type P2, type P3 } from "./soft";

const W = 1.9, D = 0.6, H = 1.55, BASE = 0.09, CROWN = 0.05, T = 0.03;
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Arched panel outline, bottom centre at the origin. */
function archPts(w: number, h: number, rise: number, n = 12): P2[] {
  const p: P2[] = [[-w / 2, 0], [w / 2, 0]];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; p.push([Math.cos(a) * w / 2, h - rise + Math.sin(a) * rise]); }
  return p;
}
/** Reeded panel: half-round staves, front only, w × h, bottom at y = 0. */
function reeds(w: number, h: number, n: number, depth: number) {
  const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], per = 4, idx: number[] = [], rw = w / n, full = Math.cos(Math.PI * 0.06); // staves touch: nothing shows between them
  for (let i = 0; i < n; i++) for (let j = 0; j <= per; j++) {
    const a = Math.PI * (0.06 + 0.88 * j / per), x = -w / 2 + rw * (i + 0.5) - (Math.cos(a) / full) * rw / 2, z = Math.sin(a) * depth;
    for (const y of [0, h]) { pos.push(x, y, z); nor.push(-Math.cos(a), 0, Math.sin(a)); }
    if (j < per) { const b = (i * (per + 1) + j) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  return g;
}

/** Something hanging from a hanger: rings from the neck (y = 0) down, each [y, half width, half thickness, wave]. Width runs along X. */
function hanging(rings: [number, number, number, number][], folds = 5, seg = 12) {
  const pos: number[] = [], idx: number[] = [];
  rings.forEach(([y, hw, ht, wave]) => { for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = Math.sign(c) * Math.pow(Math.abs(c), 0.8); pos.push(e * hw, y + (Math.abs(c) > 0.9 ? 0.006 * wave : 0), s * ht * (1 + wave * 0.55 * Math.cos(a * folds))); } });
  const n = seg; for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
/** Sleeve: slightly bent tube from the shoulder. The one at the back of the wardrobe (side 1) hardly shows and is plainer. */
function sleeve(side: number, len: number, r: number) {
  const pts: P3[] = [[side * 0.16, -0.055, 0], [side * 0.205, -0.12, 0.004], [side * 0.222, -len * 0.6, 0.01], [side * 0.215, -len, 0.022]];
  const g = tube(pts, r, side > 0 ? { seg: 3, radial: 4 } : { seg: 4, radial: 6 }), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 0.8);
  g.computeVertexNormals(); return g;
}
type Kind = "shirt" | "dress" | "coat";
function garment(kind: Kind, color: ColorName) {
  const g = new THREE.Group(), m = mat(color, "fabric"), brass = mat("brass", "metal");
  put(g, tube([[0, -0.004, 0], [0, 0.028, 0], [0.018, 0.05, 0], [0.004, 0.072, 0], [-0.014, 0.058, 0]], 0.0045, { seg: 6, radial: 3 }), brass, { shadow: false });
  const neck: [number, number, number, number][] = [[0, 0.034, 0.02, 0], [-0.03, 0.12, 0.036, 0], [-0.062, 0.18, 0.04, 0], [-0.11, 0.185, 0.045, 0.05]];
  if (kind === "shirt") put(g, hanging([...neck, [-0.28, 0.165, 0.046, 0.2], [-0.47, 0.17, 0.046, 0.45]], 5), m);
  if (kind === "coat") put(g, hanging([...neck, [-0.33, 0.17, 0.055, 0.15], [-0.78, 0.2, 0.06, 0.4]], 4), m);
  if (kind === "dress") put(g, hanging([[0, 0.05, 0.014, 0], [-0.01, 0.09, 0.028, 0], [-0.09, 0.105, 0.036, 0], [-0.24, 0.092, 0.036, 0.05], [-0.42, 0.14, 0.05, 0.4], [-0.72, 0.2, 0.062, 0.75]], 6, 16), m);
  if (kind !== "dress") for (const s of [-1, 1]) put(g, sleeve(s, kind === "coat" ? 0.47 : 0.36, kind === "coat" ? 0.038 : 0.034), m);
  return g;
}
/** Neat pile of folded clothes, each with a rounded fold in front. */
function pile(colors: ColorName[], w = 0.27, d = 0.3, h = 0.042) {
  const g = new THREE.Group(), r = h / 2 - 0.001;
  const prof: P2[] = [[-d / 2, -r], ...[0, 1, 2, 3].map((i): P2 => { const a = (i / 3 - 0.5) * Math.PI; return [d / 2 - r + Math.cos(a) * r, Math.sin(a) * r]; }), [-d / 2, r]];
  // no back and no underside: a shelf or the next cloth is right there
  colors.forEach((c, i) => { const k = 1 - 0.05 * ((i * 7) % 3); put(g, trim(board(prof, w * k, 0.007), (n) => n.x < -0.6 || n.y < -0.95), mat(c, "fabric"), { at: [((i * 5) % 3 - 1) * 0.004, h * (i + 0.5), 0], rot: [0, -Math.PI / 2, 0] }); });
  return g;
}
function storageBox(color: ColorName, w = 0.36, h = 0.19, d = 0.36) {
  const g = new THREE.Group();
  // open where nothing shows: the back, and the top under the lid
  put(g, trim(board(corners(w - 0.012, h - 0.04, [0, 0, 0.02, 0.02], [0, 0, 3, 3]), d - 0.012, 0.008, { back: "none", backSteps: 0 }), (n) => n.y > 0.5), mat(color, "fabric"), { at: [0, (h - 0.04) / 2, 0] });
  put(g, board(corners(w, 0.05, [0.012, 0.012, 0.012, 0.012], [2, 2, 1, 1]), d, 0.008, { back: "none", backSteps: 0 }), mat(color, "fabric"), { at: [0, h - 0.025, 0] });
  put(g, board(corners(0.075, 0.042, [0.01, 0.01, 0.01, 0.01], [1, 1, 1, 1]), 0.003, 0, { back: "none" }), mat("cream", "fabric"), { at: [0, h * 0.42, d / 2 - 0.0045], shadow: false });
  return g;
}

export function buildGuestWardrobe(): Piece {
  const g = new THREE.Group();
  const oak = mat("oak", "satin"), sage = mat("sage", "satin"), brass = mat("brass", "metal"), cream = mat("cream", "fabric");
  const y0 = BASE, y1 = H - CROWN, ih = y1 - y0, front = D / 2 - 0.045; // doors sit in front of the carcass
  // plinth set back, carcass, crown with a soft overhang
  put(g, box(W - 0.06, BASE, D - 0.1), oak, { at: [0, BASE / 2, -0.03] });
  for (const s of [-1, 1]) put(g, box(T, ih, D - 0.045), sage, { at: [s * (W / 2 - T / 2), y0 + ih / 2, -0.0225] });
  put(g, board(corners(W, D, [0.006, 0.006, 0.05, 0.05], [1, 1, 5, 5]), CROWN, 0.016, { steps: 2, backSteps: 2 }), oak, { at: [0, H - CROWN / 2, 0], rot: [-Math.PI / 2, 0, 0] });
  put(g, box(W - 0.02, T, D - 0.05), oak, { at: [0, y0 + T / 2, -0.025] });
  put(g, box(W - 0.02, ih, 0.014), cream, { at: [0, y0 + ih / 2, -D / 2 + 0.012] });
  put(g, box(T, ih - 0.03, D - 0.07), cream, { at: [0, y0 + ih / 2, -0.03] });

  // contents
  const inside = new THREE.Group(); inside.name = "mv-inside"; g.add(inside);
  const bay = W / 2 - T * 1.5;
  put(inside, tube([[-W / 2 + T, 1.36, -0.02], [-T / 2, 1.36, -0.02]], 0.013, { seg: 1, radial: 8 }), brass);
  const clothes: [Kind, ColorName, number][] = [["coat", "denim", 0.1], ["shirt", "cream", 0.225], ["shirt", "apricot", 0.35], ["dress", "blush", 0.5], ["shirt", "linen", 0.635], ["coat", "sage", 0.765]];
  clothes.forEach(([kind, color, x], i) => { const c = garment(kind, color); c.position.set(-W / 2 + T + x, 1.302, -0.02); c.rotation.y = Math.PI / 2 - 0.42 + (i % 3 - 1) * 0.07; inside.add(c); });
  // right bay: three shelves
  const sx = W / 4 - T / 4;
  for (const y of [1.17, 0.83, 0.49]) put(inside, trim(box(bay, 0.024, D - 0.1), (n) => !!n.x || n.z < 0), oak, { at: [sx, y, -0.045] });
  const place = (o: THREE.Object3D, x: number, y: number, z = -0.03, ry = 0) => { o.position.set(sx + x, y, z); o.rotation.y = ry; inside.add(o); };
  place(storageBox("linen"), -0.21, 1.182); place(storageBox("linen"), 0.21, 1.182);
  place(pile(["sage", "cream", "blush", "apricot"]), -0.21, 0.842, 0.02, 0.05); place(pile(["linen", "denim", "cream"]), 0.2, 0.842, 0.02, -0.04);
  place(pile(["denim", "linen", "cream"], 0.3), -0.2, 0.502, 0.02, -0.03); place(pile(["cream", "denim", "linen", "sage", "blush"], 0.28), 0.21, 0.502, 0.02, 0.05);
  mergeStatic(inside);

  // doors
  const knob = trim(new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.72)); // open at the door side
  const doors: THREE.Group[] = [], gap = 0.006, dw = (W - 0.012 - gap * 3) / 4, dh = ih - 0.014, dt = 0.034;
  for (let i = 0; i < 4; i++) {
    const right = i % 2 === 1, x0 = -W / 2 + 0.006 + i * (dw + gap), d = new THREE.Group(); d.name = `mv-door-${i + 1}`;
    d.position.set(right ? x0 + dw : x0, y0 + 0.007, front + 0.004); g.add(d);
    const c = right ? -dw / 2 : dw / 2, sgn = right ? 1 : -1, stile = 0.06, pw = dw - 2 * stile, ph = dh - 0.17;
    const hole = archPts(pw, ph, pw * 0.5).map(([x, y]): P2 => [x, y - dh / 2 + 0.085]);
    put(d, board(corners(dw, dh, [0.014, 0.014, 0.014, 0.014], [1, 1, 1, 1]), dt, 0.009, { hole }), sage, { at: [c, dh / 2, dt / 2] });
    put(d, reeds(pw + 0.02, ph + 0.01, 8, 0.013), sage, { at: [c, 0.08, 0.012], shadow: false });
    put(d, new THREE.PlaneGeometry(dw - 0.03, dh - 0.03), sage, { at: [c, dh / 2, 0.004], rot: [0, Math.PI, 0] }); // seen from behind only
    const kx = c - sgn * (dw / 2 - stile / 2);
    put(d, knob, brass, { at: [kx, dh * 0.5, dt + 0.016], scale: [0.034, 0.0248, 0.034], rot: [Math.PI / 2, 0, 0], shadow: false });
    mergeStatic(d); doors.push(d);
  }
  mergeStatic(g);
  const open = [0, 0, 0, 0];
  const turn = (i: number, k: number) => {
    open[i] = clamp01(k);
    const e = open[i]!, a = e * (i === 0 || i === 3 ? 1.62 : 1.5); // built in: wider would hit a side wall, and the middle pair would touch
    doors[i]!.rotation.y = i % 2 === 1 ? a : -a;
    inside.visible = open.some((v) => v > 0.004);
  };
  for (let i = 0; i < 4; i++) turn(i, 0);
  const p = piece("guestWardrobe", g, {
    label: "客房衣櫃", footprint: [W, D], height: H,
    anchors: [{ name: "use", at: [0, 0, D / 2 + 0.55], facing: Math.PI, pose: "stand", approach: [0, D / 2 + 0.6] }],
  }, (k) => { for (let i = 0; i < 4; i++) turn(i, k); });
  p.userData.parts = { door: turn };
  return p;
}
