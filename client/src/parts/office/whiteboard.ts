/* Back wall of the meeting room: the whiteboard with bars, flow chart and sticky notes, and the pull-down projector screen with its slides.
   Both hang on the wall: back at z = 0, y = 0 is the floor. */
import * as THREE from "three";
import { C, mat, put, cyl, lathe, piece, type Anchor, type ColorName, type Piece } from "./lod";
import { anchor, ease, finish, FONT, mover, pad, rnd, sheet, tube, upright } from "./util";
import { skin } from "./tallkit";

type P3 = [number, number, number];
type Ctx = CanvasRenderingContext2D;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Small flat body standing up, seen from the front: w wide, h high, d deep, back open. */
const plate = (w: number, h: number, d: number, corner: number, edge: number, n = 3, edgeSeg = 2) => upright(pad(w, h, d, corner, edge, { n, edgeSeg }));

/* ------------------------------------------------------------ whiteboard */
/** Line by hand: slightly bent, slightly off, thick marker. */
function stroke(c: Ctx, pts: [number, number][], seed: number, close = false) {
  const q = pts.map(([x, y], i) => [x + (rnd(i, seed) - 0.5) * 6, y + (rnd(i, seed + 7) - 0.5) * 6] as const); if (close) q.push([q[0]![0] + 3, q[0]![1] - 4]);
  c.beginPath(); c.moveTo(q[0]![0], q[0]![1]);
  for (let i = 1; i < q.length; i++) { const [x0, y0] = q[i - 1]!, [x1, y1] = q[i]!, b = (rnd(i, seed + 3) - 0.5) * 9, l = Math.hypot(x1 - x0, y1 - y0) || 1; c.quadraticCurveTo((x0 + x1) / 2 - ((y1 - y0) / l) * b, (y0 + y1) / 2 + ((x1 - x0) / l) * b, x1, y1); }
  c.stroke();
}
/** Word in marker strokes. */
function word(c: Ctx, s: string, x: number, y: number, size: number) { c.font = `700 ${size}px ${FONT}`; c.fillStyle = c.strokeStyle = C.ink; c.lineWidth = size * 0.055; c.lineJoin = "round"; c.strokeText(s, x, y); c.fillText(s, x, y); }
const BARS: { v: number; c: ColorName }[] = [{ v: 0.34, c: "denim" }, { v: 0.62, c: "pine" }, { v: 0.48, c: "butter" }, { v: 0.76, c: "rose" }, { v: 0.52, c: "apricot" }];
/** grow 0..1 raises the last bar. */
function drawBoard(c: Ctx, W: number, H: number, grow: number) {
  c.fillStyle = C.porcelain; c.fillRect(0, 0, W, H); c.lineCap = "round"; c.lineJoin = "round"; c.textAlign = "center"; c.textBaseline = "middle";
  // bar chart on the left
  const x0 = 78, y0 = H - 92, top = 130;
  BARS.forEach(({ v, c: col }, i) => {
    const h = (i === 4 ? v + (0.98 - v) * grow : v) * (y0 - top), x = x0 + 34 + i * 84, w = 54;
    c.save(); c.beginPath(); c.rect(x, y0 - h, w, h); c.clip(); c.fillStyle = C[col]; c.globalAlpha = 0.5; c.fillRect(x, y0 - h, w, h); c.globalAlpha = 1; c.strokeStyle = C[col]; c.lineWidth = 11; // marker hatching
    for (let y = y0 + 40; y > y0 - h - 60; y -= 21) { c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + w + 6, y - 40); c.stroke(); } c.restore();
    c.strokeStyle = C.charcoal; c.lineWidth = 6; stroke(c, [[x, y0], [x, y0 - h], [x + w, y0 - h], [x + w, y0]], 20 + i);
  });
  c.strokeStyle = C.ink; c.lineWidth = 8; stroke(c, [[x0, top - 34], [x0, y0], [x0 + 462, y0]], 3); stroke(c, [[x0 - 15, top - 14], [x0, top - 36], [x0 + 16, top - 14]], 5); stroke(c, [[x0 + 442, y0 - 15], [x0 + 464, y0], [x0 + 442, y0 + 15]], 6);
  c.save(); c.translate(x0 + 232, 68); c.rotate(-0.03); word(c, "進度", 0, 0, 74); c.restore();
  // flow chart, lower right
  const y = H - 128, box = (x: number, w: number, s: string, col: ColorName, seed: number) => {
    c.fillStyle = C[col]; c.globalAlpha = 0.42; c.beginPath(); c.roundRect(x, y - 50, w, 100, 22); c.fill(); c.globalAlpha = 1; c.strokeStyle = C.charcoal; c.lineWidth = 6;
c.save(); c.translate(x + w / 2, y); c.rotate((rnd(seed, 2) - 0.5) * 0.05); c.beginPath(); c.roundRect(-w / 2, -50, w, 100, 26); c.stroke(); c.restore(); word(c, s, x + w / 2, y + 2, 58);
  };
  box(606, 176, "測試", "denim", 41); box(858, 176, "上線", "pine", 43);
  c.strokeStyle = C.terracotta; c.lineWidth = 8; stroke(c, [[796, y], [844, y]], 50); stroke(c, [[828, y - 16], [847, y], [828, y + 16]], 51); c.lineWidth = 7; c.beginPath(); c.moveTo(944, y + 64); c.quadraticCurveTo(820, y + 122, 706, y + 66); c.stroke(); stroke(c, [[718, y + 87], [705, y + 66], [730, y + 62]], 53);
}
/** Sticky note: a thin square whose lower corner has come loose. Hangs from its top edge (y = 0). */
function note(size: number, curl: number): THREE.BufferGeometry {
  const n = 4, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const add = (dz: number) => { for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n, d = Math.max(0, u * 0.55 + v * 0.95 - 0.78); pos.push((u - 0.5) * size - d * d * curl * 0.5, -v * size + d * d * curl * 0.7, dz + 0.012 * v * v + d * d * curl * 1.5); uv.push(u, 1 - v); } };
  add(0.0035); add(0); const m = n + 1, o = m * m, q = (a: number, b: number, c: number, d: number) => idx.push(a, c, b, b, c, d);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i; q(a, a + 1, a + m, a + m + 1); q(o + a + 1, o + a, o + a + m + 1, o + a + m); }
  for (let i = 0; i < n; i++) { const b = n * m + i; q(b, b + 1, o + b, o + b + 1); const r = i * m + n; q(r, o + r, r + m, o + r + m); const l = i * m; q(o + l, l, o + l + m, l + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Whiteboard, 1.7 x 1.0, lower edge at 0.85. */
export function buildWhiteboard(notes: [ColorName, ColorName, ColorName] = ["butter", "rose", "denim"]): Piece {
  const g = new THREE.Group(), frame = mat("oak", "satin"), dark = mat("charcoal", "satin"), W = 1.7, H = 1.0, yc = 0.85 + H / 2;
  // sheet and a frame that stands proud of it
  const board = sheet(g, W - 0.06, H - 0.06, 1100, drawBoard, false, [0, yc, 0.0275], [0, 0, 0], 0.035);
  put(g, new THREE.PlaneGeometry(W - 0.06, H - 0.06).rotateY(Math.PI), mat("cream", "satin"), { at: [0, yc, 0.012] }); // back of the board, so that it throws a full shadow
  put(g, skin(W, H, [[0, 0], [0, 0.032], [0.0036, 0.0404], [0.012, 0.044], [0.0255, 0.044], [0.034, 0.0404], [0.0375, 0.032], [0.0375, 0.02]], { r: 0.067, n: 5 }), frame, { at: [0, yc, 0] });
  // pen tray with markers and eraser
  const ty = 0.852; put(g, pad(0.78, 0.085, 0.014, 0.03, 0.005, { n: 3, edgeSeg: 1 }), frame, { at: [-0.22, ty, 0.078] }); put(g, plate(0.78, 0.03, 0.012, 0.014, 0.004, 2, 1), frame, { at: [-0.22, ty + 0.012, 0.117] });
  (["denim", "pine", "rose", "charcoal"] as ColorName[]).forEach((c, i) => {
    const x = -0.52 + i * 0.128, r = 0.0135, m = mat(c, "satin"), z = 0.072 + (i % 2) * 0.014, y = ty + 0.0075 + r, w: P3 = [0, (rnd(i, 4) - 0.5) * 0.16, Math.PI / 2], pen = new THREE.Group(); pen.position.set(x, y, z); pen.rotation.set(...w); g.add(pen);
    put(pen, cyl(r, r, 0.062, 10, true), mat("cream", "satin"), { at: [0, 0.02, 0] }); put(pen, lathe([[r * 1.12, -0.012], [r * 1.12, 0.02], [r * 0.8, 0.03], [0, 0.031]], 9).clone().rotateX(Math.PI), m); put(pen, cyl(r * 0.96, r * 0.96, 0.007, 8), m, { at: [0, 0.0555, 0] });
  });
  put(g, pad(0.115, 0.05, 0.03, 0.014, 0.008, { n: 2, edgeSeg: 2 }), mat("denim", "satin"), { at: [0.07, ty + 0.031, 0.077], rot: [0, 0.12, 0] }); put(g, pad(0.108, 0.044, 0.012, 0.01, 0.002, { n: 2, edgeSeg: 1 }), mat("cream", "satin"), { at: [0.07, ty + 0.0125, 0.077], rot: [0, 0.12, 0] });
  // six sticky notes, 3 x 2, upper right; the last one is the loose one
  const S = 0.186, cols = [0, 1, 2, 2, 0, 1].map((i) => notes[i]!); let flap!: THREE.Group;
  cols.forEach((c, i) => {
    const x = 0.2 + (i % 3) * 0.225 + (rnd(i, 2) - 0.5) * 0.022, y = yc + 0.415 - Math.floor(i / 3) * 0.235 + (rnd(i, 3) - 0.5) * 0.02, tilt = (rnd(i, 9) - 0.5) * 0.2;
    const n = i === 5 ? (flap = mover(g, "note", [x, y, 0.031])) : new THREE.Group(); if (i !== 5) { n.position.set(x, y, 0.031); g.add(n); } n.rotation.z = tilt;
    put(n, note(S, 0.1 + rnd(i, 5) * 0.12), mat(c, "satin"));
    for (let l = 0; l < 2 + (i % 2); l++) { const w = S * [0.66, 0.44, 0.3][l]!; put(n, new THREE.PlaneGeometry(w, 0.011), dark, { at: [-S * 0.34 + w / 2, -0.046 - l * 0.034, 0.0078 + l * 0.0025], rot: [-0.03 - l * 0.03, 0, (rnd(l, i) - 0.5) * 0.05], shadow: false }); }
  });
  // magnets
  ([[-0.76, 0.425, "rose"], [-0.15, 0.42, "pine"], [0.765, -0.41, "denim"]] as [number, number, ColorName][]).forEach(([x, y, c]) => put(g, lathe([[0.025, 0], [0.025, 0.007], [0.018, 0.016], [0, 0.0185]], 14).clone().rotateX(Math.PI / 2), mat(c, "satin"), { at: [x, yc + y, 0.0285] }));
  finish(g);
  const tilt5 = flap.rotation.z; let shown = 0, at = -9;
  return piece("whiteboard", g, { footprint: [0, 0], height: 0.85 + H, mount: "wall", anchors: [anchor("write", "stand", [-0.35, 0, 0.46], Math.PI, [-0.35, 0.8])] }, (k, t) => {
    // the last bar climbs in small steps, as if somebody keeps colouring it in (at most 4 redraws a second)
    const e = ease(clamp(k)), want = Math.round(e * (0.86 + 0.14 * Math.sin(t * 0.7)) * 14) / 14;
    if (want !== shown && Math.abs(t - at) >= 0.25) { const step = 3 / 14; shown += Math.max(-step, Math.min(step, want - shown)); if (Math.abs(want - shown) < 1e-6) shown = want; at = t; board.redraw(shown); }
    // the loose note breathes in the draught
    const w = Math.max(0, Math.sin(t * 0.9)) ** 2; flap.rotation.set(-e * w * (0.24 + Math.sin(t * 11) * 0.09), 0, tilt5 + e * w * Math.sin(t * 7) * 0.05);
  });
}

/* ------------------------------------------------------ projector screen */
const SW = 1.88, SH = 1.0575, SLIDE = 6, WIPE = 0.7; // picture 16:9, seconds per slide, seconds of the wipe
const CODE: [number, ColorName, number][][] = Array.from({ length: 23 }, (_, i) => {
  const ind = [0, 1, 1, 2, 2, 3, 2, 1, 1, 0, 0, 0, 1, 2, 2, 3, 3, 2, 1, 1, 2, 1, 0][i]!, row: [number, ColorName, number][] = []; if (i === 10) return row; let x = ind;
  const n = 1 + Math.floor(rnd(i, 21) * 3.4); for (let j = 0; j < n; j++) { const w = 46 + Math.floor(rnd(i * 5 + j, 23) * 130); row.push([x * 44 + row.reduce((s, r) => s + r[2] + 16, 0), (["sky", "butter", "sage", "rose", "apricot", "lilac"] as ColorName[])[Math.floor(rnd(i * 7 + j, 29) * 6)]!, w]); } x = 0; return row;
});
/** One slide at `s` seconds after it came up. */
function drawSlide(c: Ctx, W: number, H: number, n: number, s: number) {
  const u = W / 1024; c.save(); c.scale(u, u); const h = H / u, go = (d: number, l = 0.9) => ease(clamp((s - d) / l)); c.textBaseline = "middle"; c.lineCap = "round";
  if (n === 2) { // code view: a dark window whose lines move up one by one
    c.fillStyle = C.ink; c.fillRect(0, 0, 1024, h); c.fillStyle = C.charcoal; c.fillRect(0, 0, 1024, 58); (["rose", "butter", "sage"] as ColorName[]).forEach((k, i) => { c.fillStyle = C[k]; c.beginPath(); c.arc(38 + i * 34, 29, 10, 0, 7); c.fill(); });
    const off = Math.floor(Math.max(0, s) * 2.5), rows = 11;
    for (let r = 0; r < rows; r++) { const y = 98 + r * 43, line = CODE[(r + off) % CODE.length]!, last = r === rows - 1; c.fillStyle = C.charcoal; c.beginPath(); c.roundRect(28, y - 7, 34, 14, 7); c.fill(); if (r === 6) { c.globalAlpha = 0.45; c.fillRect(80, y - 20, 944, 40); c.globalAlpha = 1; }
      line.forEach(([x, col, w], j) => { if (last && j > 1) return; c.fillStyle = C[col]; c.beginPath(); c.roundRect(104 + x, y - 10, w, 20, 10); c.fill(); }); }
    c.restore(); return;
  }
  c.fillStyle = C.cream; c.fillRect(0, 0, 1024, h);
  if (n === 0) { // title and progress ring
    c.fillStyle = C.sage; c.beginPath(); c.arc(1000, h + 30, 210, 0, 7); c.fill(); c.fillStyle = C.butter; c.beginPath(); c.arc(884, -28, 92, 0, 7); c.fill();
    c.fillStyle = C.ink; c.textAlign = "left"; c.font = `800 104px ${FONT}`; c.fillText("專案進度", 78, h * 0.4); c.fillStyle = C.apricot; c.beginPath(); c.roundRect(82, h * 0.53, 64 + 196 * go(0.1), 16, 8); c.fill();
    (["denim", "pine", "rose"] as ColorName[]).forEach((k, i) => { c.fillStyle = C[k]; c.beginPath(); c.arc(102 + i * 56, h * 0.7, 20, 0, 7); c.fill(); });
    const x = 742, y = h * 0.52, p = 0.72 * go(0.25, 1.5); c.lineWidth = 50; c.strokeStyle = C.linen; c.beginPath(); c.arc(x, y, 138, 0, 7); c.stroke(); c.strokeStyle = C.denim; c.beginPath(); c.arc(x, y, 138, -Math.PI / 2, -Math.PI / 2 + Math.max(0.01, p) * Math.PI * 2); c.stroke();
    c.fillStyle = C.ink; c.textAlign = "center"; c.font = `800 76px ${FONT}`; c.fillText(`${Math.round(p * 100)}%`, x + 4, y + 4);
  } else { // rising bars
    c.fillStyle = C.denim; c.fillRect(0, 0, 1024, 128); c.fillStyle = C.cream; c.textAlign = "left"; c.font = `800 72px ${FONT}`; c.fillText("本週成果", 64, 67); c.fillStyle = C.butter; c.beginPath(); c.arc(940, 64, 28, 0, 7); c.fill();
    const y0 = h - 62; c.fillStyle = C.stone; c.beginPath(); c.roundRect(70, y0, 884, 8, 4); c.fill();
    const v = [0.26, 0.43, 0.35, 0.6, 0.74, 0.98], pts: [number, number][] = [];
    v.forEach((q, i) => { const e = go(0.15 + i * 0.13, 0.6), H1 = q * 335 * (e + Math.sin(e * Math.PI) * 0.08), x = 108 + i * 142; c.fillStyle = C[(["sky", "sky", "sage", "sage", "butter", "apricot"] as ColorName[])[i]!]; c.beginPath(); c.roundRect(x, y0 - H1, 92, H1, [16, 16, 0, 0]); c.fill(); pts.push([x + 46, y0 - H1 - 32]); });
    const l = go(1.1, 0.7) * (pts.length - 1); if (l > 0.02) { c.strokeStyle = C.terracotta; c.lineWidth = 10; c.lineJoin = "round"; c.beginPath(); c.moveTo(...pts[0]!); for (let i = 1; i < pts.length; i++) { const f = clamp(l - i + 1); if (f <= 0) break; const a = pts[i - 1]!, b = pts[i]!; c.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); } c.stroke(); }
  }
  c.restore();
}

/** Where the presenter stands beside the screen, relative to it: right of the picture, 0.55 in front of the wall, looking into the room. */
export const presenterSpot: Anchor = anchor("present", "stand", [1.36, 0, 0.55], 0, [1.36, 1.2]);
/** The same spot on the other side (-1), for a room where the whiteboard hangs on the right. */
export const presenterSpotAt = (side: 1 | -1): Anchor => ({ ...presenterSpot, at: [side * 1.36, 0, 0.55], approach: [side * 1.36, 1.2] });

/** Pull-down projector screen: casing at the top, bordered cloth about 2.0 x 1.2, weighted bar with a pull tab. The slides change by themselves; k = 1 makes the picture brighter. */
export function buildProjectorScreen(): Piece {
  const g = new THREE.Group(), dark = mat("charcoal", "satin"), cream = mat("cream", "satin"), top = 1.99, y1 = 1.94, y0 = 0.76, yc = 1.365;
  // casing with end caps and wall brackets
  put(g, upright(pad(2.06, 0.115, 0.1, 0.045, 0.034, { n: 4, edgeSeg: 3 })), cream, { at: [0, top, 0.075] });
  for (const s of [-1, 1]) { put(g, upright(pad(0.05, 0.13, 0.115, 0.024, 0.014, { n: 3, edgeSeg: 2 })), mat("oak", "satin"), { at: [s * 1.03, top, 0.0755] }); put(g, plate(0.075, 0.19, 0.018, 0.03, 0.006), dark, { at: [s * 0.9, top + 0.01, 0.0095] }); }
  // cloth with a black border, bar and tab
  put(g, plate(2.0, y1 - y0, 0.01, 0.012, 0.003, 2, 1), dark, { at: [0, (y1 + y0) / 2, 0.066] });
  put(g, upright(pad(2.05, 0.046, 0.046, 0.022, 0.02, { n: 3, edgeSeg: 3 })), cream, { at: [0, y0 - 0.008, 0.066] });
  put(g, tube([[-0.045, y0 - 0.026, 0.066], [-0.045, y0 - 0.085, 0.07], [0.045, y0 - 0.085, 0.07], [0.045, y0 - 0.026, 0.066]], 0.0085, 14, 6), dark);
  // two pictures: the one that stands, and the next one that is wiped over it
  const px = 960, a = sheet(g, SW, SH, px, (c, W, H, s = 0, n = 0) => drawSlide(c, W, H, n, s), true, [0, yc, 0.0745]);
  const wipe = mover(g, "wipe", [-SW / 2, yc, 0.078]), b = sheet(wipe, SW, SH, px, (c, W, H, s = 0, n = 1) => drawSlide(c, W, H, n, s), true, [SW / 2, 0, 0]);
  const edge = mover(g, "wipe-edge", [0, yc, 0.0815]); put(edge, new THREE.PlaneGeometry(0.022, SH), mat("apricot", "satin"), { shadow: false });
  const ma = a.mesh.material as THREE.MeshBasicMaterial, mb = b.mesh.material as THREE.MeshBasicMaterial;
  finish(g);
  let keyA = "", keyB = "", last = -9;
  return piece("projector-screen", g, { footprint: [0, 0], height: 2.06, mount: "wall", anchors: [presenterSpot] }, (k, t) => {
    const T = Math.max(0, t), n = Math.floor(T / SLIDE), s = T - n * SLIDE, cur = n % 3, w = s < WIPE && n > 0 ? s / WIPE : 1, v = 0.8 + 0.2 * ease(clamp(k));
    ma.color.setScalar(v); mb.color.setScalar(v);
    // while wiping: the old slide stands behind, the new one opens from the left; afterwards the back sheet shows the new one
    const wiping = w < 1; wipe.visible = edge.visible = wiping;
    if (wiping) {
      const q = ease(w), prev = (cur + 2) % 3, kb = `${n}`; if (keyB !== kb) { b.redraw(0, cur); keyB = kb; } if (!keyA.startsWith(`${prev}|`)) { a.redraw(SLIDE, prev); keyA = `${prev}|end`; last = t; }
      wipe.scale.x = Math.max(0.001, q); b.tex.repeat.x = q; edge.position.x = -SW / 2 + SW * q; edge.scale.x = Math.min(1, Math.sin(Math.PI * q) * 3 + 0.01);
      return;
    }
    const own = s - (n > 0 ? WIPE : 0), moving = cur === 2 || own < 2.2, key = `${cur}|${cur === 2 ? Math.floor(own * 2.5) : moving ? Math.floor(own * 6) : "still"}`;
    if (key !== keyA && (!keyA.startsWith(`${cur}|`) || Math.abs(t - last) >= 1 / 6.2)) { a.redraw(own, cur); keyA = key; last = t; }
  });
}
