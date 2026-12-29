/* The building of the office: floor, cut-away walls, window, glass meeting room, entrance. Not interactive except the two doors. */
import * as THREE from "three";
import { cyl, mat, piece, put, rbox, SIZE, type ColorName, type Piece } from "./lod";
import { anchor, ease, finish, mover, own, pad, rnd, sheet, tube, upright } from "./util";

/** inner size of the floor */
export const W = 17.6, D = 12;
export const X0 = -W / 2, X1 = W / 2, Z0 = -D / 2, Z1 = D / 2;
/** the glass meeting room: inner corner lines */
export const ROOM = { x0: 2.75, x1: X1, z0: Z0, z1: -0.1, doorZ: -1.2, doorW: 1.15 };
/** the entrance in the front wall */
export const ENTRY = { x: 1.2, w: 1.9 };
const T = 0.16;

const bar = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, at: [number, number, number], r = 0.02) => put(g, rbox(w, h, d, r, 2), m, { at });

/** Floor tile: a flat top with a bevelled rim, nothing below (nobody sees it). Top at y = 0.006. */
function floorTile(w: number, d: number): THREE.BufferGeometry {
  const x = w / 2, z = d / 2, b = 0.006, p: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  const quad = (v: number[][], n: number[]) => { const o = p.length / 3; for (const q of v) { p.push(...q); nor.push(...n); uv.push(0, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  quad([[-x + b, 0.006, z - b], [x - b, 0.006, z - b], [x - b, 0.006, -z + b], [-x + b, 0.006, -z + b]], [0, 1, 0]);
  const c = [[-x, z], [x, z], [x, -z], [-x, -z]], i = [[-x + b, z - b], [x - b, z - b], [x - b, -z + b], [-x + b, -z + b]], ns = [[0, 0.6, 0.8], [0.8, 0.6, 0], [0, 0.6, -0.8], [-0.8, 0.6, 0]];
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; quad([[c[k]![0]!, -0.006, c[k]![1]!], [c[n]![0]!, -0.006, c[n]![1]!], [i[n]![0]!, 0.006, i[n]![1]!], [i[k]![0]!, 0.006, i[k]![1]!]], ns[k]!); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function floor(g: THREE.Group) {
  // toy base with a soft rim
  const b = pad(W + 0.62, D + 0.62, 0.26, 0.34, 0.07, { n: 8, edgeSeg: 4 }); put(g, b, mat("honey", "satin"), { at: [0, -0.143, 0] });
  put(g, new THREE.BoxGeometry(W, 0.004, D), mat("stone", "fabric"), { at: [0, -0.0135, 0], shadow: false });
  // pantry: big tiles in two quiet tones, real joints
  const tile = floorTile;
  const px0 = X0, px1 = ROOM.x0, pz0 = Z0, pz1 = ROOM.z1, nx = 14, nz = 7, tw = (px1 - px0) / nx, td = (pz1 - pz0) / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) put(g, tile(tw - 0.014, td - 0.014), mat((i + j) % 2 ? "cream" : "sage", "satin"), { at: [px0 + tw * (i + 0.5), -0.006, pz0 + td * (j + 0.5)], shadow: false });
  // open-plan floor: large carpet tiles in one quiet colour, joints only
  const z0 = pz1, gx = 1.1, gz = (Z1 - z0) / 6;
  for (let j = 0; j < 6; j++) { const n = Math.round(W / gx); for (let i = 0; i < n; i++) put(g, tile(W / n - 0.01, gz - 0.01), mat("stone", "fabric"), { at: [X0 + (W / n) * (i + 0.5), -0.006, z0 + gz * (j + 0.5)], shadow: false }); }
  // meeting room: one soft carpet
  put(g, pad(ROOM.x1 - ROOM.x0 - 0.02, ROOM.z1 - ROOM.z0 - 0.02, 0.012, 0.03, 0.004, { n: 2 }), mat("denim", "fabric"), { at: [(ROOM.x0 + ROOM.x1) / 2, -0.006, (ROOM.z0 + ROOM.z1) / 2], shadow: false });
}

/** Low wall with an oak cap and a skirting; along x or z. */
function lowWall(g: THREE.Group, a: [number, number], b: [number, number], inside: [number, number]) {
  const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), l = alongX ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, h = SIZE.wallCutH;
  const dim = (len: number, hh: number, t: number): [number, number, number] => (alongX ? [len, hh, t] : [t, hh, len]);
  bar(g, mat("cream"), ...dim(l, h - 0.04, T), [cx, (h - 0.04) / 2, cz], 0.012);
  bar(g, mat("oak", "satin"), ...dim(l + 0.02, 0.05, T + 0.05), [cx, h - 0.02, cz], 0.022);
  bar(g, mat("pine", "satin"), ...dim(l + (alongX ? 0 : 0.02), 0.3, 0.02), [cx - inside[0] * (T / 2 + 0.006), 0.15, cz - inside[1] * (T / 2 + 0.006)], 0.008);
  bar(g, mat("linen", "satin"), ...dim(l - 0.02, 0.1, 0.02), [cx + inside[0] * (T / 2 + 0.008), 0.05, cz + inside[1] * (T / 2 + 0.008)], 0.008);
}

function walls(g: THREE.Group) {
  const H = SIZE.wallFullH, zb = Z0 - T / 2;
  // back wall; the part behind the meeting room is a calm accent, the pantry part has a painted dado
  bar(g, mat("cream"), W + 2 * T, H - 0.04, T, [0, (H - 0.04) / 2, zb], 0.012);
  bar(g, mat("oak", "satin"), W + 2 * T + 0.06, 0.055, T + 0.06, [0, H - 0.02, zb], 0.024);
  bar(g, mat("pine"), ROOM.x1 - ROOM.x0 - 0.06, H - 0.1, 0.02, [(ROOM.x0 + ROOM.x1) / 2, (H - 0.1) / 2, Z0 + 0.004], 0.008);
  bar(g, mat("linen", "satin"), ROOM.x0 - X0 - 0.02, 0.1, 0.02, [(X0 + ROOM.x0) / 2, 0.05, Z0 + 0.008], 0.008);
  lowWall(g, [X0 - T / 2, Z0], [X0 - T / 2, Z1 + T], [1, 0]); lowWall(g, [X1 + T / 2, Z0], [X1 + T / 2, Z1 + T], [-1, 0]);
  const e0 = ENTRY.x - ENTRY.w / 2, e1 = ENTRY.x + ENTRY.w / 2;
  lowWall(g, [X0, Z1 + T / 2], [e0 - 0.09, Z1 + T / 2], [0, -1]); lowWall(g, [e1 + 0.09, Z1 + T / 2], [X1, Z1 + T / 2], [0, -1]);
}

/** Sky for the window: soft clouds and a rounded skyline; at night a dark one with lit windows. */
function drawSky(c: CanvasRenderingContext2D, w: number, h: number, night: number) {
  const n = night > 0, gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, n ? "#262b4a" : "#8fc4e2"); gr.addColorStop(1, n ? "#54598a" : "#e6f3f2"); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  if (n) { c.fillStyle = "#fff6da"; for (let i = 0; i < 26; i++) { c.globalAlpha = 0.4 + rnd(i, 2) * 0.6; c.beginPath(); c.arc(rnd(i) * w, rnd(i, 4) * h * 0.55, 1 + rnd(i, 9) * 1.6, 0, 7); c.fill(); } c.globalAlpha = 1; c.beginPath(); c.arc(w * 0.76, h * 0.22, h * 0.09, 0, 7); c.fill(); c.fillStyle = "#2c3153"; c.beginPath(); c.arc(w * 0.735, h * 0.195, h * 0.08, 0, 7); c.fill(); }
  else { c.fillStyle = "#fff3d2"; c.beginPath(); c.arc(w * 0.78, h * 0.2, h * 0.085, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.92)"; for (const [x, y, s] of [[0.22, 0.26, 1], [0.55, 0.4, 0.7]] as const) for (const [dx, dy, r] of [[-0.09, 0.012, 0.045], [-0.03, -0.018, 0.062], [0.045, -0.004, 0.052], [0.1, 0.016, 0.036]] as const) { c.beginPath(); c.arc((x + dx * s) * w, (y + dy * s) * h, r * s * w, 0, 7); c.fill(); } }
  const layer = (col: string, base: number, k: number, lit: string) => { let x = -10, i = k; while (x < w) { const bw = w * (0.07 + rnd(i, k) * 0.07), bh = h * (base + rnd(i, k + 1) * 0.2); c.fillStyle = col; c.beginPath(); c.roundRect(x, h - bh, bw, bh + 12, [9, 9, 0, 0]); c.fill(); if (lit) { c.fillStyle = lit; for (let a = 0; a < 3; a++) for (let b = 0; b < 6; b++) if (rnd(i * 31 + a * 7 + b, k) > (n ? 0.4 : 0)) { const s = bw / 7; if (h - bh + (b + 1) * s * 2 < h - 4) c.fillRect(x + s * (1 + a * 2), h - bh + (b + 0.7) * s * 2, s, s * 1.1); } } x += bw + w * 0.012; i++; } };
  layer(n ? "#3a3f69" : "#b9d3dc", 0.3, 3, n ? "#c9b98a" : ""); layer(n ? "#2a2e50" : "#8fb3bd", 0.14, 11, n ? "#ffd9a0" : "#d8e9ea");
}
export function buildWindow(w = 1.55, h = 1.2, sill = 0.82): Piece {
  const g = new THREE.Group(), y = sill + h / 2, oak = mat("oak", "satin");
  const sky = sheet(g, w - 0.08, h - 0.08, 512, (c, a, b, n) => drawSky(c, a, b, n ?? 0), true, [0, y, 0.012]);
  for (const s of [-1, 1]) { put(g, rbox(0.075, h + 0.02, 0.09, 0.025), oak, { at: [s * (w / 2 - 0.0), y, 0.035] }); put(g, rbox(w + 0.07, 0.075, 0.09, 0.025), oak, { at: [0, y + s * h / 2, 0.036] }); }
  put(g, rbox(0.045, h, 0.05, 0.016), oak, { at: [0, y, 0.03] }); put(g, rbox(w, 0.035, 0.04, 0.012), oak, { at: [0, y + h * 0.2, 0.029] });
  put(g, pad(w + 0.22, 0.24, 0.045, 0.04, 0.02), oak, { at: [0, sill - 0.055, 0.12] });
  // three little pots on the sill
  for (const [x, col, r] of [[-0.5, "blush", 0.05], [-0.33, "denim", 0.038], [0.52, "butter", 0.046]] as [number, ColorName, number][]) {
    put(g, cyl(r, r * 0.78, r * 1.7, 14), mat(col, "satin"), { at: [x, sill - 0.032 + r * 0.85, 0.13] }); put(g, cyl(r * 0.86, r * 0.86, 0.006, 14), mat("soil"), { at: [x, sill - 0.03 + r * 1.7, 0.13] });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, t = 0.35 + (i % 3) * 0.28; const l = new THREE.SphereGeometry(1, 6, 3).scale(r * 0.33, r * 0.15, r * 0.78); l.translate(0, 0, r * 0.75); put(g, l, mat(i % 2 ? "leaf" : "sage"), { at: [x + Math.sin(a) * r * 0.15, sill - 0.03 + r * 1.75, 0.13 + Math.cos(a) * r * 0.15], rot: [-t * 1.3, a, 0, ] as [number, number, number] }); }
  }
  finish(g); let was = 0;
  return piece("window", g, { footprint: [0, 0], height: sill + h, mount: "wall", anchors: [] }, (k) => { const n = k > 0.5 ? 1 : 0; if (n !== was) { was = n; sky.redraw(n); } });
}

/** Glass partition around the meeting room. Frames in oak, low enough to look over, a frosted band so that nobody walks into it. */
function glassWalls(g: THREE.Group) {
  const h = 1.5, oak = mat("oak", "satin"), gl = mat("glass", "glass"), fr = own("porcelain", "matte", { transparent: true, opacity: 0.34, depthWrite: false });
  const run = (a: [number, number], b: [number, number], panes: number) => {
    const ax = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), l = ax ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, sx = Math.min(a[0], b[0]), sz = Math.min(a[1], b[1]);
    const dim = (len: number, hh: number, t: number): [number, number, number] => (ax ? [len, hh, t] : [t, hh, len]);
    bar(g, oak, ...dim(l, 0.1, 0.09), [cx, 0.05, cz], 0.02); bar(g, oak, ...dim(l, 0.06, 0.09), [cx, h - 0.03, cz], 0.025);
    for (let i = 0; i <= panes; i++) { const u = 0.0275 + (i / panes) * (l - 0.055); bar(g, oak, ...dim(0.055, h - 0.12, 0.07), [ax ? sx + u : cx, h / 2 + 0.02, ax ? cz : sz + u], 0.02); }
    for (let i = 0; i < panes; i++) { const pw = (l - 0.055) / panes - 0.06, u = 0.0275 + ((i + 0.5) / panes) * (l - 0.055), at: [number, number, number] = [ax ? sx + u : cx, h / 2 + 0.02, ax ? cz : sz + u];
      const m = put(g, new THREE.BoxGeometry(...dim(pw, h - 0.17, 0.012)), gl, { at, shadow: false }); m.receiveShadow = false;
      for (const [y, t] of [[0.84, 0.05], [0.93, 0.02]] as const) { const q = put(g, new THREE.BoxGeometry(...dim(pw - 0.01, t, 0.018)), fr, { at: [at[0], y, at[2]], shadow: false }); q.receiveShadow = false; } }
  };
  run([ROOM.x0, ROOM.z1], [ROOM.x1, ROOM.z1], 5);
  const d0 = ROOM.doorZ - ROOM.doorW / 2, d1 = ROOM.doorZ + ROOM.doorW / 2;
  run([ROOM.x0, ROOM.z0], [ROOM.x0, d0 - 0.04], 3); run([ROOM.x0, d1 + 0.04], [ROOM.x0, ROOM.z1 + 0.035], 1);
}
/** Sliding glass door of the meeting room, seen from the corridor (front +Z); slides behind the fixed panes. k = 1 open. */
export function buildMeetingDoor(): Piece {
  const g = new THREE.Group(), w = ROOM.doorW, H = SIZE.doorH, oak = mat("oak", "satin");
  for (const s of [-1, 1]) put(g, rbox(0.075, H, 0.12, 0.025), oak, { at: [s * (w / 2 + 0.035), H / 2, 0] });
  put(g, rbox(w + 0.15, 0.085, 0.13, 0.03), oak, { at: [0, H, 0] }); put(g, rbox(w * 2 + 0.05, 0.03, 0.035, 0.012), mat("charcoal", "satin"), { at: [-w / 2, H - 0.075, -0.085] });
  // room plate above the door
  put(g, upright(pad(0.52, 0.2, 0.035, 0.09, 0.012)), mat("pine", "satin"), { at: [0, H + 0.15, 0.0] });
  sheet(g, 0.46, 0.15, 256, (c, a, b) => { c.fillStyle = "#5f8a78"; c.fillRect(0, 0, a, b); c.fillStyle = "#fdf8ee"; c.font = `700 ${b * 0.66}px "PingFang TC","Noto Sans TC","WenQuanYi Zen Hei",sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("會議室", a / 2, b * 0.54); }, false, [0, H + 0.15, 0.0205]);
  const m = mover(g, "door", [0, 0, -0.085]), gl = mat("glass", "glass");
  for (const s of [-1, 1]) put(m, rbox(0.05, H - 0.14, 0.03, 0.012), oak, { at: [s * (w / 2 - 0.005), (H - 0.14) / 2 + 0.02, 0] });
  for (const y of [0.055, H - 0.13]) put(m, rbox(w + 0.03, 0.07, 0.03, 0.012), oak, { at: [0, y, 0] });
  put(m, new THREE.BoxGeometry(w - 0.06, H - 0.24, 0.01), gl, { at: [0, H / 2 - 0.03, 0], shadow: false });
  put(m, tube([[w / 2 - 0.1, 0.72, 0.012], [w / 2 - 0.1, 0.725, 0.045], [w / 2 - 0.1, 0.8, 0.05], [w / 2 - 0.1, 1.0, 0.05], [w / 2 - 0.1, 1.075, 0.045], [w / 2 - 0.1, 1.08, 0.012]], 0.012, 16, 8), mat("brass", "metal"));
  finish(g);
  return piece("meeting-door", g, { label: "會議室門", footprint: [0, 0], height: H + 0.25, anchors: [anchor("through", "stand", [0, 0, 0.6], Math.PI, [0, 0.8])] }, (k) => { m.position.x = -ease(k) * (w - 0.06); });
}

/** Entrance: a rounded oak portal with two glass leaves that slide apart, and a small canopy; the company sign hangs on it (added by the place). */
export function buildEntrance(): Piece {
  const g = new THREE.Group(), w = ENTRY.w, H = 1.95, oak = mat("oak", "satin"), gl = mat("glass", "glass");
  // portal: one bent band, rounded shoulders
  const s = new THREE.Shape(), o = w / 2 + 0.11, i = w / 2 - 0.02, R = 0.34, r = 0.22;
  s.moveTo(-o, 0); s.lineTo(-o, H + 0.09 - R); s.absarc(-o + R, H + 0.09 - R, R, Math.PI, Math.PI / 2, true); s.lineTo(o - R, H + 0.09); s.absarc(o - R, H + 0.09 - R, R, Math.PI / 2, 0, true); s.lineTo(o, 0);
  s.lineTo(i, 0); s.lineTo(i, H - r); s.absarc(i - r, H - 0.04 - r, r, 0, Math.PI / 2, false); s.lineTo(-i + r, H - 0.04); s.absarc(-i + r, H - 0.04 - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-i, 0); s.closePath();
  const pg = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, bevelOffset: -0.02, curveSegments: 7 }); pg.translate(0, 0, -0.1); put(g, pg, oak);
  put(g, rbox(w - 0.06, 0.014, 0.22, 0.006), mat("steel", "metal"), { at: [0, 0.004, 0] });
  const leaves = [-1, 1].map((q) => { const m = mover(g, q < 0 ? "left" : "right", [q * (w / 4 - 0.02), 0, -0.02 * q]), lw = w / 2 - 0.03, lh = H - 0.12;
    for (const e of [-1, 1]) put(m, rbox(0.045, lh, 0.028, 0.012), mat("charcoal", "satin"), { at: [e * (lw / 2 - 0.02), lh / 2 + 0.02, 0] }); for (const y of [0.05, lh]) put(m, rbox(lw, 0.05, 0.028, 0.012), mat("charcoal", "satin"), { at: [0, y, 0] });
    const p = put(m, new THREE.BoxGeometry(lw - 0.06, lh - 0.08, 0.01), gl, { at: [0, lh / 2 + 0.03, 0], shadow: false }); p.receiveShadow = false;
    put(m, tube([[-q * (lw / 2 - 0.1), 0.72, 0.012], [-q * (lw / 2 - 0.1), 0.73, 0.05], [-q * (lw / 2 - 0.1), 0.85, 0.055], [-q * (lw / 2 - 0.1), 1.0, 0.055], [-q * (lw / 2 - 0.1), 1.12, 0.05], [-q * (lw / 2 - 0.1), 1.13, 0.012]], 0.013, 14, 8), mat("brass", "metal")); return { m, q, x: m.position.x }; });
  finish(g);
  return piece("entrance", g, { label: "公司大門", footprint: [0, 0], height: H + 0.1, anchors: [anchor("out", "stand", [0, 0, 0.7], Math.PI, [0, 0.9]), anchor("in", "stand", [0, 0, -0.8], Math.PI, [0, -0.9])] }, (k) => { for (const { m, q, x } of leaves) m.position.x = x + q * ease(k) * (w / 2 - 0.2); });
}

export function buildShell(): THREE.Group { const g = new THREE.Group(); g.name = "office-shell"; floor(g); walls(g); glassWalls(g); finish(g); return g; }
