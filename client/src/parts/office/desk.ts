/* Desks where people write code. Labels: "小團工位" (buildTuanDesk), none for the colleagues' desks.
   All main screens share one scrolling code texture; the side screens share a second one. The front (+Z) is the sitter's side. */
import * as THREE from "three";
import { quarter, C, mat, put, cyl, sph, lathe, torus, piece, type ColorName, type Piece } from "./lod";
import { anchor, bendX, ease, finish, FONT, leg, mover, own, rnd, sheet, tube, type Sheet } from "./util";

type P3 = [number, number, number];
type Ctx = CanvasRenderingContext2D;
type M = THREE.Material;
/** Part of a canvas in pixels: x, y, w, h. */
type Rect = [number, number, number, number];

/* =============== canvases: one for code, one for the side screens, one for paper =============== */
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, low = r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, low); c.arcTo(x, y + h, x, y, low); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); };
const bar = (c: Ctx, x: number, y: number, w: number, h: number, col: string, r = h / 2) => { c.fillStyle = col; w = Math.max(w, 1); box(c, x, y, w, h, Math.min(r, w / 2, h / 2)); };
const dot = (c: Ctx, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const NIGHT = { page: "#262833", strip: "#343747", line: "#31344a", dim: "#6d7288", faint: "#4b5068" };

/** The program on the screens: indent, then coloured words (k keyword, f function, s text, n number, v name, c comment, t tag, p property). */
const TOK: Record<string, string> = { k: C.lilac, f: C.sky, s: C.butter, n: C.apricot, v: C.cream, c: "#7f927d", t: C.rose, p: "#93c67f" };
const PROGRAM = `0 k6 t5 k4 s10|0 k6 f8 k4 s7|0|0 c17|0 k7 k5 f9 v4|1 k5 v6 f8 n2|1 k5 v4 f6 s8|1 k3 v5 k2 v7|2 f9 v5 s5|2 k2 p6 n3|3 v5 f7 s9|3 k6 v4|1 f7 p5 v6|0|0 c12|0 k5 f7 p5 v3|1 v6 f5 n3 n2|1 k2 v7 k3 v4|2 f8 s11|2 v4 p6 n2|1 k6 t4 p5 s6|2 t6 p4 s8|3 t5 f7 v5|3 t5 p7 s5|2 t6|0|0 k6 k5 f10|1 f6 v5 n3|1 k5 v8 f4 s4|2 v6 p5 k3|2 f9 n2 n3|1 k6 v7`
  .split("|").map((l) => { const [i, ...w] = l.trim().split(" "); return { indent: +i!, words: w.map((q) => ({ col: TOK[q[0]!]!, len: +q.slice(1) })) }; });
/** One step per word, plus one for the new line: the program is typed, and scrolls up a row when a line is done. */
const STEPS = PROGRAM.flatMap((l, line) => Array.from({ length: l.words.length + 1 }, (_, n) => ({ line, n })));

interface CodeOpts { pitch: number; thick: number; unit: number; left: number; rows: number; numbers: boolean }
function drawLines(c: Ctx, x: number, y: number, w: number, step: number, o: CodeOpts) {
  const now = STEPS[((step % STEPS.length) + STEPS.length) % STEPS.length]!, N = PROGRAM.length, base = Math.floor(step / STEPS.length) * N + now.line;
  c.font = `600 ${Math.round(o.thick * 1.25)}px ui-monospace, Menlo, "DejaVu Sans Mono", monospace`; c.textAlign = "right"; c.textBaseline = "middle";
  for (let r = 0; r < o.rows; r++) {
    const i = (((now.line - (o.rows - 1) + r) % N) + N) % N, L = PROGRAM[i]!, cy = y + (r + 0.5) * o.pitch, live = r === o.rows - 1;
    if (live) bar(c, x + 4, cy - o.pitch * 0.47, w - 8, o.pitch * 0.94, NIGHT.line, 8);
    if (o.numbers) { c.fillStyle = live ? C.cream : NIGHT.dim; c.fillText(String(10 + (((base - (o.rows - 1) + r) % 90) + 90) % 90), x + o.left - o.unit * 1.4, cy + 1); }
    let px = x + o.left + L.indent * o.unit * 2.6;
    L.words.slice(0, live ? now.n : 99).forEach((q) => { const l = Math.min(q.len * o.unit, x + w - 14 - px); if (l > 6) bar(c, px, cy - o.thick / 2, l, o.thick, q.col); px += q.len * o.unit + o.unit * 0.9; });
    if (live) {
      bar(c, Math.min(px, x + w - 20), cy - o.pitch * 0.34, o.unit * 0.42, o.pitch * 0.68, C.cream, 2);
      for (let b = L.indent - 1, d = 1; b >= 0; b--, d++) bar(c, x + o.left + b * o.unit * 2.6, cy + d * o.pitch - o.thick / 2, o.unit * 1.1, o.thick, NIGHT.dim);
    }
  }
}
/** The game's drawCode(offset): editor window with title bar, files, line numbers, coloured words and a cursor. */
function drawCode(c: Ctx, W: number, H: number, offset = 0) {
  const bar0 = 46, side = 118;
  c.fillStyle = NIGHT.page; c.fillRect(0, 0, W, H); c.fillStyle = NIGHT.strip; c.fillRect(0, 0, W, bar0);
  [C.rose, C.butter, C.leaf].forEach((q, i) => dot(c, 26 + i * 26, bar0 / 2, 8, q));
  c.fillStyle = NIGHT.page; box(c, side + 8, 8, 170, bar0, 12, 0);
  dot(c, side + 32, 28, 6, C.sky); c.fillStyle = C.cream; c.font = `600 21px ${FONT}`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText("小家.ts", side + 46, 29);
  bar(c, side + 206, 22, 82, 11, NIGHT.dim); bar(c, side + 322, 22, 64, 11, NIGHT.dim);
  c.fillStyle = "#2c2f3d"; c.fillRect(0, bar0, side, H - bar0);
  for (let i = 0; i < 10; i++) { const y = bar0 + 24 + i * 34, sub = i % 5 ? 16 : 0; if (i === 2) bar(c, 8, y - 14, side - 16, 28, NIGHT.faint, 7); dot(c, 22 + sub, y, 5, [C.butter, C.sky, C.sky, C.rose, C.leaf][i % 5]!); bar(c, 34 + sub, y - 5, 28 + rnd(i, 3) * 30, 10, i === 2 ? C.cream : NIGHT.dim); }
  drawLines(c, side, bar0 + 10, W - side - 66, offset, { pitch: 37, thick: 15, unit: 11.5, left: 62, rows: 8, numbers: true });
  for (let i = 0; i < 30; i++) bar(c, W - 54 + (i % 4) * 6, bar0 + 14 + i * 10, 10 + rnd(i, 7) * 22, 4, [C.sky, C.lilac, C.butter, C.rose, C.leaf][i % 5]! + "88", 2);
  c.fillStyle = C.pine; c.fillRect(0, H - 26, W, 26); bar(c, 16, H - 17, 70, 8, C.cream); bar(c, 100, H - 17, 44, 8, C.cream + "aa"); bar(c, W - 90, H - 17, 70, 8, C.cream + "aa");
}

/* side screens: five pictures on one canvas */
const SIDE_W = 660, SIDE_H = 708;
const SIDE = { web: [2, 2, 380, 232], chat: [2, 238, 380, 232], term: [2, 474, 380, 232], tall: [386, 2, 272, 478], plan: [386, 484, 272, 166] } satisfies Record<string, Rect>;
function drawSide(c: Ctx, _W: number, _H: number, n = 0) {
  const inside = (r: Rect, bg: string, f: (w: number, h: number) => void) => { c.save(); c.beginPath(); c.rect(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2); c.clip(); c.fillStyle = bg; c.fillRect(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2); c.translate(r[0], r[1]); f(r[2], r[3]); c.restore(); };
  // browser preview: the little home page
  inside(SIDE.web, "#cfe3ea", (w, h) => {
    c.fillStyle = C.cream; c.fillRect(0, 0, w, 30); [C.rose, C.butter, C.leaf].forEach((q, i) => dot(c, 16 + i * 16, 15, 5, q)); bar(c, 72, 7, 230, 16, C.linen);
    dot(c, 318, 74, 20, C.butter); bar(c, 40 + (n % 12) * 3, 58, 62, 18, C.porcelain); bar(c, 210 + (n % 12) * 2, 46, 48, 14, C.porcelain);
    c.fillStyle = C.sage; c.beginPath(); c.ellipse(80, h + 40, 190, 92, 0, 0, 7); c.ellipse(330, h + 46, 170, 88, 0, 0, 7); c.fill();
    bar(c, 138, 112, 104, 78, C.cream, 6); c.fillStyle = C.terracotta; c.beginPath(); c.moveTo(122, 118); c.lineTo(190, 66); c.lineTo(258, 118); c.closePath(); c.fill();
    bar(c, 180, 146, 26, 44, C.honey, 6); bar(c, 150, 134, 20, 20, C.glowWarm, 4); bar(c, 214, 134, 18, 20, C.glowWarm, 4);
  });
  // chat
  inside(SIDE.chat, C.cream, (w, h) => {
    c.fillStyle = C.linen; c.fillRect(0, 0, 92, h); for (let i = 0; i < 4; i++) { if (i === 1) bar(c, 8, 12 + i * 54, 76, 46, C.porcelain, 10); dot(c, 46, 35 + i * 54, 16, [C.sage, C.apricot, C.sky, C.lilac][i]!); }
    c.font = `600 21px ${FONT}`; c.textAlign = "left"; c.textBaseline = "middle";
    const say = (x: number, y: number, bw: number, col: string, ink: string, s: string) => { bar(c, x, y, bw, 42, col, 15); c.fillStyle = ink; c.fillText(s, x + 16, y + 22); };
    say(108, 18, 176, C.linen, C.ink, "中午吃什麼？"); say(238, 76, 124, C.denim, C.porcelain, "吃壽司！"); say(108, 134, 134, C.linen, C.ink, "好耶好耶");
    bar(c, 108, 194, w - 124, 26, C.porcelain, 13); for (let i = 0; i < 3; i++) dot(c, 128 + i * 14, 207, n % 3 === i ? 5 : 3.5, C.stone);
  });
  // terminal: tests that pass one by one
  inside(SIDE.term, "#2b3a38", (w) => {
    c.fillStyle = "#3a4d49"; c.fillRect(0, 0, w, 26); [C.rose, C.butter, C.leaf].forEach((q, i) => dot(c, 16 + i * 16, 13, 5, q));
    const done = n % 9; for (let i = 0; i < 6; i++) { const y = 48 + i * 25; if (i < done) { c.strokeStyle = "#93c67f"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(18, y); c.lineTo(24, y + 6); c.lineTo(34, y - 7); c.stroke(); bar(c, 48, y - 5, 90 + rnd(i, 5) * 150, 10, "#a9c3b4"); bar(c, 316, y - 5, 38, 10, C.butter); } else if (i === done) { bar(c, 18, y - 9, 10, 18, C.cream, 2); } }
    bar(c, 18, 204, w - 36, 12, "#3a4d49"); bar(c, 18, 204, (w - 36) * Math.min(1, done / 6), 12, "#93c67f");
  });
  // tall code window
  inside(SIDE.tall, NIGHT.page, (w, h) => {
    c.fillStyle = NIGHT.strip; c.fillRect(0, 0, w, 30); [C.rose, C.butter, C.leaf].forEach((q, i) => dot(c, 18 + i * 17, 15, 5.5, q)); bar(c, 92, 10, 90, 10, NIGHT.dim);
    drawLines(c, 0, 38, w, n + 37, { pitch: 27, thick: 11.5, unit: 7.6, left: 20, rows: 14, numbers: false });
    c.fillStyle = C.denim; c.fillRect(0, h - 18, w, 18);
  });
  // plan board
  inside(SIDE.plan, C.linen, (w, h) => {
    ["待辦", "進行", "完成"].forEach((s, i) => { const x = 8 + i * 88; bar(c, x, 8, 80, h - 16, C.cream, 9); c.font = `600 17px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = C.charcoal; c.fillText(s, x + 40, 23);
      const cols = [[C.apricot, C.sky, C.blush], [C.butter, C.lilac], [C.sage, C.sage, C.sage]][i]!; cols.forEach((q, j) => bar(c, x + 8, 38 + j * 37, 64, 30, q, 6)); });
    void w;
  });
}

/* paper: the cat portrait, a holiday photo, two sticky notes */
const PAPER = { cat: [0, 0, 212, 256], photo: [218, 0, 180, 128], note1: [218, 134, 118, 118], note2: [342, 134, 118, 118] } satisfies Record<string, Rect>;
function drawPaper(c: Ctx, W: number, H: number) {
  c.fillStyle = C.cream; c.fillRect(0, 0, W, H);
  // cat: ginger with a white blaze, muzzle and bib
  const gin = "#e9a765", dark = "#cf8443", white = "#fffaf1";
  c.save(); c.beginPath(); c.rect(0, 0, 212, 256); c.clip(); c.fillStyle = "#b9d3cf"; c.fillRect(0, 0, 212, 256); dot(c, 106, 128, 96, "#cde1dc");
  c.fillStyle = gin; c.beginPath(); c.ellipse(106, 262, 74, 72, 0, 0, 7); c.fill(); c.fillStyle = white; c.beginPath(); c.ellipse(106, 256, 42, 58, 0, 0, 7); c.fill();
  for (const s of [-1, 1]) { const ear = (k: number, col: string) => { c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 12 * k; c.lineJoin = "round"; c.beginPath(); c.moveTo(106 + s * (30 + 6 * (1 - k)), 88); c.lineTo(106 + s * (64 - 2 * (1 - k)), 46 + 22 * (1 - k)); c.lineTo(106 + s * (74 - 7 * (1 - k)), 104); c.closePath(); c.fill(); c.stroke(); }; ear(1, gin); ear(0.5, C.blush); }
  c.fillStyle = gin; c.beginPath(); c.ellipse(106, 134, 80, 66, 0, 0, 7); c.fill();
  c.save(); c.beginPath(); c.ellipse(106, 134, 80, 66, 0, 0, 7); c.clip(); c.fillStyle = white; c.beginPath(); c.moveTo(106, 58); c.bezierCurveTo(122, 100, 128, 118, 168, 162); c.lineTo(160, 220); c.lineTo(52, 220); c.lineTo(44, 162); c.bezierCurveTo(84, 118, 90, 100, 106, 58); c.fill(); c.restore();
  c.strokeStyle = dark; c.lineWidth = 7; c.lineCap = "round"; for (const s of [-1, 1]) for (const [x, y, l] of [[60, 118, 18], [62, 134, 15]] as const) { c.beginPath(); c.moveTo(106 + s * (x + 14), y); c.lineTo(106 + s * (x + 14 - l), y + 3); c.stroke(); }
  for (const s of [-1, 1]) { c.fillStyle = "#3b332f"; c.beginPath(); c.ellipse(106 + s * 36, 134, 13, 15, 0, 0, 7); c.fill(); dot(c, 106 + s * 36 + 5, 128, 5, "#fff"); dot(c, 106 + s * 36 - 4, 140, 2.5, "#fff"); c.globalAlpha = 0.75; c.fillStyle = C.blush; c.beginPath(); c.ellipse(106 + s * 54, 158, 13, 8, 0, 0, 7); c.fill(); c.globalAlpha = 1; }
  c.fillStyle = C.rose; c.beginPath(); c.ellipse(106, 151, 8, 5.5, 0, 0, 7); c.fill(); c.strokeStyle = "#6b4b40"; c.lineWidth = 4; c.beginPath(); c.arc(96, 159, 10, 0.15, 2.6); c.stroke(); c.beginPath(); c.arc(116, 159, 10, 0.55, 3); c.stroke();
  c.strokeStyle = C.pine; c.lineWidth = 11; c.beginPath(); c.arc(106, 128, 82, 0.95, 2.19); c.stroke(); dot(c, 106, 214, 11, C.butter); dot(c, 106, 217, 3, "#8a6a2c"); c.restore();
  // photo: two friends by the sea
  c.save(); c.beginPath(); c.rect(218, 0, 180, 128); c.clip(); c.fillStyle = C.sky; c.fillRect(218, 0, 180, 128); dot(c, 362, 28, 14, C.butter); c.fillStyle = C.water; c.fillRect(218, 66, 180, 30); c.fillStyle = C.sand; c.fillRect(218, 90, 180, 40);
  for (const [x, hair, shirt] of [[288, "#5a3f31", C.apricot], [330, "#2f2a2e", C.sage]] as const) { bar(c, x - 21, 84, 42, 60, shirt, 18); dot(c, x, 62, 24, hair); c.fillStyle = "#f6d3b8"; c.beginPath(); c.ellipse(x, 67, 18, 17, 0, 0, 7); c.fill(); dot(c, x - 7, 67, 2.5, C.ink); dot(c, x + 7, 67, 2.5, C.ink); }
  c.restore();
  // sticky notes
  const note = (r: Rect, bg: string, f: () => void) => { c.save(); c.beginPath(); c.rect(...r); c.clip(); c.fillStyle = bg; c.fillRect(...r); c.translate(r[0], r[1]); f(); c.restore(); };
  c.textAlign = "center"; c.textBaseline = "middle";
  note(PAPER.note1, C.butter, () => { c.fillStyle = "#6d5426"; c.font = `700 40px ${FONT}`; c.fillText("喝水", 59, 48); bar(c, 28, 82, 62, 7, "#c9a24f"); });
  note(PAPER.note2, C.blush, () => { c.fillStyle = C.rose; c.beginPath(); c.moveTo(59, 88); c.bezierCurveTo(12, 56, 28, 24, 59, 44); c.bezierCurveTo(90, 24, 106, 56, 59, 88); c.fill(); });
}

let codeSheet: Sheet | null = null, sideSheet: Sheet | null = null, paperSheet: Sheet | null = null, codeMat: THREE.MeshBasicMaterial | null = null;
const nowhere = new THREE.Group();
const code = () => (codeSheet ??= sheet(nowhere, 0.72, 0.42, 768, drawCode, true));
const side = () => (sideSheet ??= sheet(nowhere, SIDE_W, SIDE_H, SIDE_W, drawSide, true));
const paper = () => (paperSheet ??= sheet(nowhere, 460, 256, 460, drawPaper, false));
const print = () => { const m = paper().mesh.material as THREE.MeshStandardMaterial; m.userData.common = true; return m; };
/** The shared scrolling code picture for any plane with 0..1 UVs (picture format 0.72 : 0.42), for example the projector. */
export function codeScreenMaterial(): THREE.MeshBasicMaterial { return (codeMat ??= code().mesh.material as THREE.MeshBasicMaterial); }
let lastFrame = -1, lastSide = -1;
/** Call with the clock from anywhere, as often as you like: draws only when a new frame is due (2.2 a second). */
export function updateCodeScreens(t: number): void {
  const f = Math.floor(t * 2.2); if (f === lastFrame) return; lastFrame = f;
  code().redraw(f);
  const n = Math.floor(f / 3); if (n !== lastSide && sideSheet) { lastSide = n; sideSheet.redraw(n); }
}
/** Screens that are always on share the material of the picture, so that all of them are one draw. */
const shared = (s: Sheet) => { const m = s.mesh.material as THREE.MeshBasicMaterial; m.userData.common = true; return m; };
/** A desk's own screen: same picture, own brightness. */
const screenMat = (s: Sheet) => new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false });

/* =============== shapes =============== */
/** Upright plate with a rounded outline and rounded edges, front +Z, centred. Built from vertical strips, so that it bends cleanly around y (nx = strips along the straight part). */
function plate(w: number, h: number, d: number, corner = 0.03, edge = 0.008, o: { n?: number; nx?: number; edgeSeg?: number; back?: boolean } = {}): THREE.BufferGeometry {
  const n = quarter(corner, o.n ?? 4), nx = o.nx ?? 1, E = quarter(edge, o.edgeSeg ?? 2, 0.003), e = Math.min(edge, d / 2.001), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const half = (inset: number) => halfOutline(w, h, corner, inset, n, nx), rows: [number, number][] = [];
  for (let j = 0; j <= E; j++) { const a = (j / E) * (Math.PI / 2); rows.push([e * (1 - Math.sin(a)), d / 2 - e * (1 - Math.cos(a))]); }
  const flat = d / 2 - e < 1e-4; if (o.back !== false) for (let j = E - (flat ? 1 : 0); j >= 0; j--) rows.push([rows[j]![0], -rows[j]![1]]); else rows.push([0, -d / 2]);
  let T = 0; for (const [inset, z] of rows) { const top = half(inset); T = top.length; for (const [x, y] of [...top, ...top.map(([x, y]) => [x, -y] as const).reverse()]) { pos.push(x, y, z); uv.push(x / w + 0.5, y / h + 0.5); } }
  const L = 2 * T, R = rows.length, bot = (r: number, i: number) => r * L + L - 1 - i;
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < L; i++) { const a = r * L + i, b = r * L + ((i + 1) % L), c = a + L, f = b + L; idx.push(a, c, f, a, f, b); }
  for (let i = 0; i < T - 1; i++) { idx.push(i, i + 1, bot(0, i + 1), i, bot(0, i + 1), bot(0, i)); if (o.back !== false) { const q = (R - 1) * L; idx.push(q + i, bot(R - 1, i + 1), q + i + 1, q + i, bot(R - 1, i), bot(R - 1, i + 1)); } }
  return mesh3(pos, uv, idx);
}
/** The same lying flat, top up: w along x, d along z. For table tops, trays, books, feet. */
const flat = (w: number, d: number, h: number, corner = 0.03, edge = 0.008, o: Parameters<typeof plate>[5] = {}) => plate(w, d, h, corner, edge, o).rotateX(-Math.PI / 2);
/** Thin strip for vent lines, hinges and lights. */
const strip = (w: number, h: number, d: number, nx = 1) => new THREE.BoxGeometry(w, h, d, nx);
function halfOutline(w: number, h: number, corner: number, inset: number, n: number, nx: number): [number, number][] {
  const hx = w / 2 - inset, hy = h / 2 - inset, q = Math.min(Math.max(corner - inset, 0.0004), hx, hy), out: [number, number][] = [];
  for (let j = 0; j <= n; j++) { const a = (j / n) * (Math.PI / 2); out.push([hx - q + Math.cos(a) * q, hy - q + Math.sin(a) * q]); }
  for (let j = 1; j < nx; j++) out.push([(hx - q) * (1 - (2 * j) / nx), hy]);
  for (let j = 0; j <= n; j++) { const a = (1 + j / n) * (Math.PI / 2); out.push([-hx + q + Math.cos(a) * q, hy - q + Math.sin(a) * q]); }
  return out;
}
/** Flat front face with the same strips as `plate`, for screens and pictures. `rect` = part of a canvas (pixels) of size W x H. */
function face(w: number, h: number, corner = 0.015, nx = 1, rect?: Rect, W = 1, H = 1): THREE.BufferGeometry {
  const top = halfOutline(w, h, corner, 0, 3, nx), pos: number[] = [], uv: number[] = [], idx: number[] = [], [rx, ry, rw, rh] = rect ?? [0, 0, W, H];
  for (const [x, y] of [...top, ...top.map(([x, y]) => [x, -y] as const)]) { pos.push(x, y, 0); uv.push((rx + (x / w + 0.5) * rw) / W, 1 - (ry + (0.5 - y / h) * rh) / H); }
  for (let i = 0, T = top.length; i < T - 1; i++) idx.push(i, i + 1, T + i + 1, i, T + i + 1, T + i);
  return mesh3(pos, uv, idx);
}
function mesh3(pos: number[], uv: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const sideFace = (w: number, h: number, r: Rect) => face(w, h, 0.014, 1, r, SIDE_W, SIDE_H);
const paperFace = (w: number, h: number, r: Rect, corner = 0.004) => face(w, h, corner, 1, r, 460, 256);

/** Leaf from its foot at the origin outwards along +Z: rises, then droops; a soft keel in the middle. */
function leaf(len: number, w: number, rise: number, droop: number, seg = 5): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], th = w * 0.09;
  for (let i = 0; i <= seg; i++) { const u = i / seg, b = (w / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94)), 0.8) + 0.0006, y = rise * u - droop * u * u, z = len * u; pos.push(-b, y + b * 0.35, z, 0, y + th, z, b, y + b * 0.35, z, 0, y - th, z); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + ((j + 1) % 4), c = a + 4, d = b + 4; idx.push(a, c, b, b, c, d); }
  return mesh3(pos, new Array((pos.length / 3) * 2).fill(0), idx);
}
/** Key caps as one geometry: [x, z, w, d], each cap narrows towards its top. */
function caps(list: [number, number, number, number][], h: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [x, z, w, d] of list) for (const f of [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]]) {
    const s = 0.0045, v: P3[] = [[-w / 2 + s, h, -d / 2 + s * 0.6], [-w / 2 + s, h, d / 2 - s], [w / 2 - s, h, d / 2 - s], [w / 2 - s, h, -d / 2 + s * 0.6], [-w / 2, 0, -d / 2], [-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2]], a = pos.length / 3;
    for (const i of f) pos.push(v[i]![0] + x, v[i]![1], v[i]![2] + z); idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  return mesh3(pos, new Array((pos.length / 3) * 2).fill(0), idx);
}

/* =============== things on the desk; every one stands at y = 0 of its own group =============== */
function group(parent: THREE.Object3D, at: P3, ry = 0): THREE.Group { const g = new THREE.Group(); g.position.set(...at); g.rotation.y = ry; parent.add(g); return g; }

interface MonitorOpts { w: number; h: number; /** lower edge of the picture above the table */ low: number; shell: M; dark: M; boss: M; screen: M; picture?: THREE.BufferGeometry; /** bending radius */ bend?: number; tilt?: number; /** where the cable goes, in the monitor's own space */ cable?: P3; foot?: number }
/** The picture's centre stands above the group's origin; stand and foot are behind it. */
function monitor(g: THREE.Group, o: MonitorOpts) {
  const { w, h, bend } = o, nx = bend ? 10 : 1, bent = (q: THREE.BufferGeometry, z: number) => { q.translate(0, 0, z); return bend ? bendX(q, bend) : q; };
  const y = o.low + h / 2, head = new THREE.Group(); head.position.y = y; head.rotation.x = o.tilt ?? -0.05; g.add(head);
  put(head, bent(plate(w + 0.04, h + 0.04, 0.026, 0.036, 0.012, { nx, n: 3 }), -0.02), o.shell);
  put(head, bent(plate(w + 0.024, h + 0.024, 0.014, 0.028, 0.005, { nx, n: 3, edgeSeg: 1, back: false }), -0.007), o.dark, { shadow: false });
  put(head, bent(o.picture ?? face(w, h, 0.016, nx), 0.003), o.screen, { shadow: false });
  // back: a soft hump with vent lines, a round boss and the stand's arm
  const hw = Math.min(w * 0.62, 0.5), hh = h * 0.6; put(head, bent(plate(hw, hh, 0.044, 0.07, 0.02, { nx: bend ? 6 : 1, back: false }).rotateY(Math.PI), -0.05), o.shell);
  for (const q of hh > 0.2 ? [0, 1, 2] : [0, 1]) put(head, bent(strip(hw * (0.5 - q * 0.1), 0.007, 0.006, bend ? 4 : 1), -0.0725), o.dark, { at: [0, hh / 2 - 0.034 - q * 0.017, 0], shadow: false });
  put(head, lathe([[0.053, 0], [0.05, 0.013], [0, 0.0165]], 16), o.boss, { at: [0, -0.02, -0.068], rot: [-Math.PI / 2, 0, 0] });
  const f = o.foot ?? 1; put(g, tube([[0, y - 0.022, -0.075], [0, y - 0.04, -0.112], [0, y - 0.11, -0.128], [0, 0.09, -0.12], [0, 0.01, -0.09]], 0.012, 8, 6), o.shell, { scale: [2.7, 1, 1] });
  put(g, flat(0.25 * f, 0.17 * f, 0.016, 0.08 * f, 0.007, { n: 4, back: false }), o.shell, { at: [0, 0.008, -0.075] });
  put(head, strip(0.016, 0.004, 0.003), o.boss, { at: [w / 2 - 0.035, -h / 2 - 0.0065, (bend ? bend - Math.cos((w / 2 - 0.035) / bend) * bend : 0) + 0.0005], shadow: false });
  if (o.cable) { const [cx, cy, cz] = o.cable; put(g, tube([[0.05, y - 0.06, -0.075], [0.065, y - 0.13, -0.13], [(cx + 0.06) / 2, 0.09, (cz - 0.13) / 2 - 0.02], [cx, 0.03, cz], [cx, cy, cz]], 0.0055, 9, 4), o.dark); }
}

/** Rows of keys in units; numbers are key widths. Marked keys: which get the accent colour ("row-key"). */
function keyboard(parent: THREE.Object3D, at: P3, rows: number[][], pitch: number, deep: number, base: M, cap: M, accents: [M, string[]][], movers = 3) {
  const units = rows[0]!.reduce((a, b) => a + b, 0), W = units * pitch, D = rows.length * deep, g = group(parent, at); g.rotation.x = 0.055;
  put(g, flat(W + 0.028, D + 0.026, 0.018, 0.024, 0.007, { n: 3, back: false }), base, { at: [0, 0.0135, 0] });
  const sets: [number, number, number, number][][] = [[], [], [], []], extra = accents.map(() => [] as [number, number, number, number][]), taps = ["1-3", "2-2", "0-6", "1-7", "2-6", "2-4"].slice(0, movers * 2);
  rows.forEach((r, j) => { let x = -W / 2; r.forEach((u, i) => { const k: [number, number, number, number] = [x + (u * pitch) / 2, (j + 0.5) * deep - D / 2, u * pitch - 0.0055, deep - 0.0055], id = `${j}-${i}`, a = accents.findIndex(([, l]) => l.includes(id)); x += u * pitch;
    if (a >= 0) extra[a]!.push(k); else sets[taps.includes(id) ? 1 + (taps.indexOf(id) % movers) : 0]!.push(k); }); });
  put(g, caps(sets[0]!, 0.0165), cap, { at: [0, 0.0215, 0] }); extra.forEach((l, i) => { if (l.length) put(g, caps(l, 0.0165), accents[i]![0], { at: [0, 0.0215, 0] }); });
  const mv = sets.slice(1, 1 + movers).map((l, i) => { const m = mover(g, `keys${i}`, [0, 0.0215, 0]); put(m, caps(l, 0.0165), cap, { shadow: false }); return m; });
  return (k: number, t: number) => mv.forEach((m, i) => { const burst = Math.sin(t * 0.9 + 1) > -0.72 ? 1 : 0; m.position.y = 0.0215 - 0.0075 * k * burst * Math.max(0, Math.sin(t * 12.5 + i * 2.1 + Math.sin(t * 1.7) * 2)) ** 2; });
}
const ROWS4 = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1.5, 1, 1, 1, 1, 1, 1, 1, 1.5], [1.75, 1, 1, 1, 1, 1, 1, 2.25], [1.25, 1.25, 5, 1.25, 1.25]];
const ROWS5 = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 2.25], [2.25, 1, 1, 1, 1, 1, 1, 1, 2.75], [1.25, 1.25, 1.25, 4.5, 1.25, 1.25, 1.25]];

function mouse(parent: THREE.Object3D, at: P3, ry: number, body: M, dark: M) {
  const g = group(parent, at, ry); put(g, lathe([[0.026, 0], [0.028, 0.008], [0.0245, 0.022], [0.013, 0.0315], [0, 0.0335]], 14), body, { scale: [1, 1, 1.65] });
  put(g, strip(0.007, 0.006, 0.016), dark, { at: [0, 0.0285, -0.021], rot: [-0.24, 0, 0], shadow: false });
}
function mug(parent: THREE.Object3D, at: P3, ry: number, m: M, drink: M) {
  const g = group(parent, at, ry);
  put(g, lathe([[0.032, 0], [0.039, 0.007], [0.042, 0.045], [0.0425, 0.088], [0.04, 0.092], [0.037, 0.087], [0.0365, 0.072]], 15), m);
  put(g, lathe([[0.037, 0], [0, 0.0005]], 15), drink, { at: [0, 0.0745, 0], shadow: false });
  put(g, tube([[0.038, 0.074, 0], [0.066, 0.076, 0], [0.072, 0.05, 0], [0.06, 0.024, 0], [0.037, 0.021, 0]], 0.0075, 8, 5), m);
}
function pot(g: THREE.Group, r: number, h: number, m: M, soil: M) {
  put(g, lathe([[r * 0.7, 0], [r * 0.78, 0.006], [r * 0.98, h * 0.8], [r * 1.07, h * 0.83], [r * 1.07, h], [r * 0.92, h * 0.99]], 14), m); put(g, lathe([[r * 0.92, 0], [0, 0.003]], 14), soil, { at: [0, h * 0.87, 0], shadow: false });
}
function plant(parent: THREE.Object3D, at: P3, s: number, m: M, soil: M, green: M) {
  const g = group(parent, at); g.scale.setScalar(s); pot(g, 0.055, 0.085, m, soil);
  for (let i = 0; i < 6; i++) put(g, leaf(0.13, 0.062, 0.12, 0.075, 4), green, { at: [0, 0.07, 0], rot: [0, i * 1.047 + rnd(i) * 0.3, 0], scale: 0.9 + rnd(i, 4) * 0.25 });
  for (let i = 0; i < 3; i++) put(g, leaf(0.07, 0.054, 0.17, 0.02, 3), green, { at: [0, 0.075, 0], rot: [0, i * 2.09 + 0.5, 0], scale: 0.9 + rnd(i, 6) * 0.3 });
}
function book(parent: THREE.Object3D, at: P3, ry: number, w: number, d: number, h: number, cover: M, pages: M) {
  const g = group(parent, at, ry); put(g, strip(w - 0.012, h - 0.008, d - 0.014), pages, { at: [0.002, h / 2, 0] });
  for (const y of [0.003, h - 0.003]) put(g, flat(w, d, 0.006, 0.012, 0.0025, { n: 2, edgeSeg: 1 }), cover, { at: [0, y, 0] }); put(g, plate(d - 0.01, h - 0.001, 0.009, h / 2.2, 0.004, { n: 2, edgeSeg: 1, back: false }), cover, { at: [-w / 2 + 0.0035, h / 2, 0], rot: [0, -Math.PI / 2, 0] }); return g;
}
function notebook(parent: THREE.Object3D, at: P3, ry: number, cover: M, pages: M, band: M) {
  const g = book(parent, at, ry, 0.155, 0.21, 0.022, cover, pages); put(g, strip(0.009, 0.004, 0.2125), band, { at: [0.052, 0.0232, 0], shadow: false });
  const p = group(g, [-0.012, 0.0285, 0.01], 0.45); put(p, cyl(0.0058, 0.0058, 0.12, 6), band, { rot: [Math.PI / 2, 0, 0] }); put(p, cyl(0.0056, 0.001, 0.018, 6), pages, { at: [0, 0, 0.069], rot: [-Math.PI / 2, 0, 0] });
}
/** Picture frame that leans back on its easel leg. */
function frame(parent: THREE.Object3D, at: P3, ry: number, w: number, h: number, rect: Rect, wood: M, mount: M, back: M) {
  const g = group(parent, at, ry), f = group(g, [0, 0.0025, 0]); f.rotation.x = -0.17; const q = new THREE.Group(); q.position.y = h / 2; f.add(q);
  put(q, plate(w, h, 0.02, 0.016, 0.007, { n: 3 }), wood); put(q, face(w - 0.024, h - 0.024, 0.008), mount, { at: [0, 0, 0.0128], shadow: false });
  const bw = 0.018; put(q, paperFace(w - 0.024 - bw * 2, h - 0.024 - bw * 2, rect), print(), { at: [0, 0, 0.016], shadow: false });
  put(q, strip(w - 0.03, h - 0.03, 0.005), back, { at: [0, 0, -0.0105] }); leg(g, back, [0, h * 0.62, -h * 0.62 * 0.17 - 0.014], [0, 0.004, -h * 0.55], 0.011, 0.007, 6);
}
/** Big soft headphones: ear cups hang at y = 0, band above, opening along x. */
function headphones(g: THREE.Group, shell: M, cushion: M, dark: M, r = 0.09) {
  put(g, torus(r, 0.0105, 6, 13, Math.PI), shell, { at: [0, 0.028, 0], scale: [1, 1, 1.5] }); put(g, torus(r - 0.013, 0.0085, 5, 8, Math.PI * 0.6), cushion, { at: [0, 0.029, 0], rot: [0, 0, Math.PI * 0.2], scale: [1, 1, 1.5] });
  for (const s of [-1, 1]) { const c = group(g, [s * (r - 0.004), 0, 0]); c.rotation.z = -s * Math.PI / 2 + s * 0.1;
    put(c, lathe([[0.036, -0.011], [0.041, -0.005], [0.041, 0.008], [0.033, 0.016], [0, 0.018]], 13), shell); put(c, lathe([[0.014, -0.02], [0.023, -0.031], [0.034, -0.03], [0.0385, -0.021], [0.036, -0.009]], 13), cushion); put(c, lathe([[0, 0], [0.018, 0]], 10), dark, { at: [0, -0.0225, 0], shadow: false });
    put(g, cyl(0.0065, 0.0065, 0.034, 6), dark, { at: [s * r, 0.02, 0] }); }
}

/** Rubber ring where a cable goes through the table. */
const GROMMET: [number, number][] = [[0.03, 0], [0.028, 0.006], [0, 0.007]];

/* =============== desk bodies =============== */
/** Splayed, tapered leg with a dipped foot. */
function dippedLeg(g: THREE.Group, wood: M, tip: M, from: P3, to: P3, r0: number, r1: number) {
  const u = 0.8, mid = from.map((a, i) => a + (to[i]! - a) * u) as P3, rm = r0 + (r1 - r0) * u; leg(g, wood, from, mid, r0, rm, 12); leg(g, tip, mid, to, rm + 0.0018, r1 + 0.0018, 12);
}
/** Drawer cabinet on short feet: body in the lead colour, light fronts, wooden pulls. heights: from top to bottom. */
function cabinet(g: THREE.Group, x: number, z: number, w: number, d: number, yTop: number, heights: number[], body: M, front: M, wood: M) {
  const y0 = 0.055, h = yTop - y0, c = group(g, [x, 0, z]); put(c, flat(w, d, h, 0.05, 0.016, { n: 4 }), body, { at: [0, y0 + h / 2, 0] });
  for (const a of [-1, 1]) for (const b of [-1, 1]) put(c, cyl(0.023, 0.016, 0.064, 7), wood, { at: [a * (w / 2 - 0.055), 0.032, b * (d / 2 - 0.06)] });
  const gap = 0.012, m = 0.022, free = h - m * 2 - gap * (heights.length - 1), sum = heights.reduce((a, b) => a + b, 0); let y = yTop - m;
  for (const q of heights) { const fh = (free * q) / sum; put(c, plate(w - 0.044, fh, 0.026, 0.026, 0.009, { n: 4, back: false }), front, { at: [0, y - fh / 2, d / 2 + 0.004] }); put(c, plate(0.1, 0.02, 0.022, 0.01, 0.007, { n: 3, edgeSeg: 1, back: false }), wood, { at: [0, y - Math.min(0.045, fh * 0.32), d / 2 + 0.0255] }); y -= fh + gap; }
}
/** Cable tray under the back edge, with a power strip, plugs and the lead that runs down to the floor. */
function cableTray(g: THREE.Group, x: number, z: number, w: number, y: number, under: number, dark: M, light: M, drops: number[], legTop: P3, legFoot: P3) {
  put(g, flat(w, 0.1, 0.01, 0.012, 0.004, { n: 1, edgeSeg: 1 }), dark, { at: [x, y, z] }); for (const s of [-1, 1]) put(g, plate(w, 0.038, 0.008, 0.012, 0.003, { n: 1, edgeSeg: 1 }), dark, { at: [x, y + 0.017, z + s * 0.047] });
  for (const s of [-1, 1]) put(g, strip(0.03, under - y, 0.008), dark, { at: [x + s * (w / 2 - 0.05), (under + y) / 2 + 0.002, z + 0.047 + 0.0085] });
  put(g, flat(0.26, 0.044, 0.03, 0.012, 0.006, { n: 2, edgeSeg: 1, back: false }), light, { at: [x + 0.02, y + 0.021, z - 0.008] });
  drops.forEach((q, i) => put(g, tube([[q, under + 0.01, z], [q, y + 0.075, z - 0.012], [q + (x - q) * 0.35, y + 0.05, z - 0.016], [x + 0.06 - i * 0.07, y + 0.036, z - 0.008]], 0.0058, 7, 4), dark));
  const along = (u: number): P3 => [legTop[0] + (legFoot[0] - legTop[0]) * u, legTop[1] + (legFoot[1] - legTop[1]) * u, legTop[2] + (legFoot[2] - legTop[2]) * u - 0.034 + u * 0.01], dir = Math.sign(legTop[0] - x), a = along(0.3), b = along(0.86);
  put(g, tube([[x + dir * 0.12, y + 0.022, z - 0.01], [x + dir * 0.26, y + 0.034, z - 0.02], [(x + dir * w * 0.5 + a[0]) / 2 , y - 0.012, z - 0.012], a, along(0.6), b, [b[0] - dir * 0.03, 0.012, b[2] - 0.012], [b[0] - dir * 0.13, 0.0085, b[2] - 0.014]], 0.0065, 20, 5), light);
}

/* =============== the colleagues' desks =============== */
const LOOKS: { lead: ColorName; accent: ColorName; pic: Rect }[] = [
  { lead: "sage", accent: "apricot", pic: SIDE.web }, { lead: "denim", accent: "rose", pic: SIDE.chat }, { lead: "pine", accent: "brass", pic: SIDE.term }, { lead: "sky", accent: "rose", pic: SIDE.plan },
];
/** Colleague's desk, 1.5 x 0.72. Put buildOfficeChair() at [0, 0, 0.66], turned by Math.PI (its footprint then touches the desk's, nothing overlaps). Variants 1 and 3 are mirrored (cabinet and second screen on the left). */
export function buildDesk(variant: 0 | 1 | 2 | 3 = 0, /** screens that never go dark, for desks in the background */ alwaysOn = false): Piece {
  const g = new THREE.Group(), look = LOOKS[variant]!, s = variant % 2 ? -1 : 1, T = 0.64;
  const wood = mat("oak", "satin"), lead = mat(look.lead, "satin"), light = mat("cream", "satin"), dark = mat("charcoal", "satin"), accent = mat(look.accent, "satin");
  put(g, flat(1.5, 0.72, 0.042, 0.1, 0.018, { n: 6, edgeSeg: 3, back: true }), wood, { at: [0, T - 0.021, 0] });
  // open side: two splayed legs under a cross rail; other side: the cabinet
  put(g, flat(0.08, 0.5, 0.026, 0.03, 0.01, { n: 2, edgeSeg: 1 }), wood, { at: [-s * 0.6, 0.586, 0] });
  for (const z of [-1, 1]) dippedLeg(g, wood, lead, [-s * 0.6, 0.585, z * 0.19], [-s * 0.685, 0.006, z * 0.3], 0.034, 0.019);
  cabinet(g, s * 0.52, 0.01, 0.34, 0.6, 0.592, [0.36, 0.64], lead, light, wood);
  put(g, tube([[-s * 0.6, 0.572, -0.17], [0, 0.572, -0.17], [s * 0.36, 0.572, -0.17]], 0.013, 2, 8), dark);
  cableTray(g, -s * 0.12, -0.27, 0.74, 0.512, 0.6, dark, light, [-s * 0.05, s * 0.29], [-s * 0.6, 0.585, -0.19], [-s * 0.685, 0.006, -0.3]);
  // two screens
  const main = alwaysOn ? shared(code()) : screenMat(code()), second = alwaysOn ? shared(side()) : screenMat(side());
  for (const x of [-s * 0.05, s * 0.29]) put(g, lathe(GROMMET, 14), dark, { at: [x, T - 0.002, -0.27], shadow: false });
  monitor(group(g, [-s * 0.175, T, -0.115]), { w: 0.72, h: 0.42, low: 0.14, shell: light, dark, boss: lead, screen: main, cable: [s * 0.125, 0.004, -0.155] });
  const g2 = group(g, [s * 0.455, T, -0.075], -s * 0.27); monitor(g2, { w: 0.445, h: 0.272, low: 0.16, shell: light, dark, boss: lead, screen: second, picture: sideFace(0.445, 0.272, look.pic), foot: 0.85 });
  put(g, tube([[s * 0.46, T + 0.2, -0.165], [s * 0.42, T + 0.12, -0.235], [s * 0.34, T + 0.06, -0.265], [s * 0.29, T + 0.03, -0.27], [s * 0.29, T + 0.004, -0.27]], 0.0055, 9, 4), dark);
  // tools
  const tap = keyboard(g, [-0.02, T, 0.235], ROWS4, 0.0375, 0.034, dark, light, [[accent, ["0-0", "2-7"]]], alwaysOn ? 1 : 3);
  mouse(g, [0.265, T, 0.235], -0.12, light, dark);
  let lamp: THREE.MeshStandardMaterial | null = null;
  if (variant === 0) {
    plant(g, [-0.615, T, 0.0], 0.95, accent, dark, mat("leaf", "satin")); notebook(g, [0.52, T, 0.19], -0.22, lead, light, accent); mug(g, [-0.36, T, 0.1], 2.6, lead, dark);
  } else if (variant === 1) {
    frame(g, [0.638, T, -0.005], -0.35, 0.2, 0.155, PAPER.photo, wood, light, dark); const h = group(g, [-0.5, T + 0.042, 0.2], 0.5); h.rotation.set(-Math.PI / 2, 0, 0.5); headphones(h, accent, light, dark); mug(g, [0.43, T, 0.12], 0.4, light, dark);
  } else if (variant === 2) {
    lamp = own("butter", "glow", { emissive: new THREE.Color(C.apricot) }); const l = group(g, [-0.635, T, 0.0]);
    put(l, lathe([[0, 0.001], [0.05, 0], [0.054, 0.008], [0.046, 0.02], [0.02, 0.05], [0.015, 0.09], [0.018, 0.15], [0, 0.152]], 18), accent); put(l, lathe([[0.012, 0.125], [0.088, 0.118], [0.097, 0.126], [0.094, 0.15], [0.074, 0.186], [0.042, 0.207], [0, 0.214]], 20), lamp);
    book(g, [0.52, T, 0.17], -0.15, 0.17, 0.23, 0.036, accent, light); book(g, [0.525, T + 0.0365, 0.172], 0.12, 0.15, 0.2, 0.028, lead, light); mug(g, [-0.38, T, 0.12], 2.6, light, dark);
  } else {
    cactus(g, [0.64, T, -0.13], accent, dark, mat("leafDark", "satin"), light); robot(g, [-0.36, T, 0.09], 0.35, lead, light, dark, accent); mug(g, [0.42, T, 0.14], 0.3, accent, dark);
  }
  finish(g);
  return piece(`desk-${variant}`, g, { footprint: [1.5, 0.72], height: 1.22, anchors: [anchor("work", "sit", [0, 0.4, 0.63], Math.PI, [-s * 0.62, 0.72])] }, (k, t) => {
    const e = ease(k); updateCodeScreens(t); if (!alwaysOn) { main.color.setScalar(0.58 + 0.42 * e); second.color.setScalar(0.58 + 0.42 * e); } tap(k, t); if (lamp) lamp.emissiveIntensity = 0.05 + 0.75 * e;
  });
}
function cactus(parent: THREE.Object3D, at: P3, potM: M, soil: M, green: M, flower: M) {
  const g = group(parent, at); pot(g, 0.056, 0.075, potM, soil);
  const ribbed = (r: number, h: number, seg = 20) => { const q = sph(1, seg, 7).clone(), p = q.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = r * (0.93 + 0.09 * Math.cos(a * 10) * (seg > 12 ? 1 : 0)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * h, p.getZ(i) * f); } q.computeVertexNormals(); return q; };
  put(g, ribbed(0.043, 0.075), green, { at: [0, 0.128, 0] }); put(g, ribbed(0.021, 0.031, 9), green, { at: [0.046, 0.15, 0.012], rot: [0, 0, -0.5] });
  for (let i = 0; i < 5; i++) put(g, sph(0.012, 5, 4), flower, { at: [Math.cos(i * 1.257) * 0.012, 0.206, Math.sin(i * 1.257) * 0.012], scale: [1, 0.7, 1], shadow: false }); put(g, sph(0.007, 5, 4), potM, { at: [0, 0.213, 0], shadow: false });
}
/** Desk toy: a small round-cornered robot. */
function robot(parent: THREE.Object3D, at: P3, ry: number, body: M, light: M, dark: M, accent: M) {
  const g = group(parent, at, ry);
  for (const s of [-1, 1]) { put(g, flat(0.03, 0.044, 0.018, 0.012, 0.006, { n: 2, edgeSeg: 1, back: false }), dark, { at: [s * 0.02, 0.009, 0.004] }); put(g, tube([[s * 0.034, 0.066, 0], [s * 0.052, 0.054, 0.004], [s * 0.052, 0.036, 0.012]], 0.0075, 4, 5), light); }
  put(g, plate(0.068, 0.056, 0.046, 0.018, 0.012, { n: 3, edgeSeg: 1 }), body, { at: [0, 0.046, 0] }); put(g, plate(0.092, 0.066, 0.062, 0.024, 0.016, { n: 3 }), light, { at: [0, 0.109, 0] }); put(g, plate(0.068, 0.04, 0.008, 0.014, 0.003, { n: 3, edgeSeg: 1, back: false }), dark, { at: [0, 0.109, 0.031] });
  for (const s of [-1, 1]) put(g, cyl(0.007, 0.007, 0.003, 10), accent, { at: [s * 0.016, 0.111, 0.0365], rot: [Math.PI / 2, 0, 0], shadow: false }); put(g, cyl(0.0035, 0.0035, 0.026, 6), dark, { at: [0, 0.152, 0] }); put(g, sph(0.0095, 8, 6), accent, { at: [0, 0.168, 0] }); put(g, cyl(0.009, 0.009, 0.003, 10), accent, { at: [0, 0.05, 0.024], rot: [Math.PI / 2, 0, 0], shadow: false });
}

/* =============== 小團's own desk =============== */
const scoopAt = (x: number) => { const u = Math.min(1, Math.abs(x) / 0.62); return 0.05 * (1 - u * u * (3 - 2 * u)); };
/** Table top whose front edge curves in where the person sits. */
function scooped(w: number, d: number, h: number, corner: number, edge: number): THREE.BufferGeometry {
  const q = flat(w, d, h, corner, edge, { n: 6, nx: 16, edgeSeg: 3 }), p = q.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 0) p.setZ(i, z - scoopAt(p.getX(i))); }
  q.computeVertexNormals(); return q;
}
/** Rubber duck, front +Z. */
function duck(g: THREE.Object3D, yellow: M, beak: M, eye: M, shine: M) {
  const shaped = (w: number, h: number, f: (x: number, y: number, z: number) => P3) => { const q = sph(1, w, h).clone(), p = q.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); q.computeVertexNormals(); return q; };
  // body: full chest, flat belly, tail turned up
  put(g, shaped(15, 9, (x, y, z) => { const tail = Math.max(0, -z - 0.25) / 0.75; return [x * 0.052 * (1 - tail * 0.6), Math.max(y, -0.7) * 0.043 + tail * tail * 0.045, z * 0.066 - tail * 0.006]; }), yellow, { at: [0, 0.0302, 0] });
  put(g, sph(0.0385, 15, 9), yellow, { at: [0, 0.093, 0.02], scale: [1, 0.96, 0.98] });
  put(g, shaped(5, 4, (x, y, z) => [x * 0.006, y * 0.012 + 0.006, z * 0.008 - Math.max(0, y) * 0.006]), yellow, { at: [0, 0.129, 0.018], shadow: false });
  for (const s of [-1, 1]) {
    put(g, shaped(8, 6, (x, y, z) => [x * 0.011, y * 0.021 * (1 - Math.max(0, -z) * 0.45) + Math.max(0, -z) ** 2 * 0.018, z * 0.034]), yellow, { at: [s * 0.0475, 0.037, -0.008], rot: [0, -s * 0.18, s * 0.1] });
    put(g, sph(0.0068, 7, 5), eye, { at: [s * 0.018, 0.1, 0.0515], scale: [1, 1.25, 0.7], shadow: false }); put(g, sph(0.0024, 4, 3), shine, { at: [s * 0.018 + 0.002, 0.1035, 0.0558], shadow: false });
  }
  put(g, shaped(10, 6, (x, y, z) => [x * 0.0185, y * 0.006 + Math.max(0, z) ** 2 * 0.004, z * 0.02]), beak, { at: [0, 0.088, 0.057] }); put(g, sph(1, 8, 4), beak, { at: [0, 0.0815, 0.055], scale: [0.0135, 0.0045, 0.014], rot: [0.15, 0, 0], shadow: false });
}
/** 小團's workstation, 1.9 x 0.8. Put buildOfficeChair() at [0, 0, 0.7], turned by Math.PI. */
export function buildTuanDesk(): Piece {
  const g = new THREE.Group(), T = 0.64;
  const wood = mat("oak", "satin"), lead = mat("pine", "satin"), light = mat("cream", "satin"), dark = mat("charcoal", "satin"), yellow = mat("brass", "satin"), warm = mat("apricot", "satin"), rose = mat("rose", "satin");
  put(g, scooped(1.9, 0.8, 0.046, 0.13, 0.019), wood, { at: [0, T - 0.023, 0] });
  put(g, flat(0.09, 0.56, 0.026, 0.03, 0.01, { n: 2, edgeSeg: 1 }), wood, { at: [-0.77, 0.582, 0] });
  for (const z of [-1, 1]) dippedLeg(g, wood, lead, [-0.77, 0.58, z * 0.21], [-0.87, 0.007, z * 0.34], 0.037, 0.021);
  cabinet(g, 0.69, 0.0, 0.38, 0.66, 0.588, [0.26, 0.26, 0.48], lead, light, wood);
  put(g, tube([[-0.77, 0.568, -0.19], [0, 0.568, -0.19], [0.51, 0.568, -0.19]], 0.014, 2, 8), dark);
  cableTray(g, -0.12, -0.31, 0.9, 0.508, 0.596, dark, light, [0.2, -0.42], [-0.77, 0.58, -0.21], [-0.87, 0.007, -0.34]);
  // screens: a wide curved one and an upright one, both with code
  const main = screenMat(code()), tall = screenMat(side()), nx = 10;
  for (const x of [0.2, -0.42]) put(g, lathe(GROMMET, 14), dark, { at: [x, T - 0.002, -0.33], shadow: false });
  const mg = group(g, [0, T, -0.185]); monitor(mg, { w: 0.92, h: 0.44, low: 0.13, shell: light, dark, boss: lead, screen: main, picture: face(0.92, 0.44, 0.018, nx, [0, 0, 1, 0.82]), bend: 1.35, cable: [0.2, 0.004, -0.145], foot: 1.15 });
  const tg = group(g, [-0.705, T, -0.1], 0.4); monitor(tg, { w: 0.32, h: 0.56, low: 0.1, shell: light, dark, boss: lead, screen: tall, picture: sideFace(0.32, 0.56, SIDE.tall), foot: 0.95 });
  put(g, tube([[-0.72, T + 0.3, -0.2], [-0.66, T + 0.17, -0.285], [-0.52, T + 0.07, -0.33], [-0.42, T + 0.03, -0.33], [-0.42, T + 0.004, -0.33]], 0.0055, 11, 4), dark);
  // two sticky notes on the right rim
  const pm = print(); for (const [x, y, r, rot] of [[0.462, 0.475, PAPER.note1, 0.06], [0.468, 0.385, PAPER.note2, -0.09]] as const) put(mg, paperFace(0.08, 0.08, r, 0.003), pm, { at: [x, y, 1.35 - Math.cos(x / 1.35) * 1.35 - (y - 0.35) * 0.05 + 0.011], rot: [-0.1, -x / 1.35, rot], shadow: false });
  // desk mat with keyboard and mouse
  put(g, flat(0.84, 0.29, 0.006, 0.035, 0.0025, { n: 4, edgeSeg: 1, back: false }), mat("sage", "fabric"), { at: [0.05, T + 0.003, 0.165] });
  const tap = keyboard(g, [-0.05, T + 0.006, 0.205], ROWS5, 0.0345, 0.032, dark, light, [[warm, ["0-0", "2-9"]], [yellow, ["3-0", "4-3"]], [rose, ["0-11", "4-6"]]]);
  mouse(g, [0.31, T + 0.006, 0.21], -0.12, light, dark); mug(mover(g, "mug", [0.53, T, 0.31]), [0, 0, 0], 0.35, rose, dark);
  // the coffee somebody brings; it stands here only after that
  const gift = mover(g, "gift", [0.42, T, 0.24]); gift.visible = false; mug(gift, [0, 0, 0], 0.2, light, dark);
  // headphones on an oak stand
  const hs = group(g, [-0.74, T, 0.2], 0.35); put(hs, lathe([[0, 0.001], [0.056, 0], [0.06, 0.006], [0.056, 0.016], [0, 0.017]], 16), wood); put(hs, cyl(0.0095, 0.012, 0.19, 10), wood, { at: [0, 0.108, 0] }); put(hs, plate(0.075, 0.03, 0.036, 0.014, 0.008, { n: 3, edgeSeg: 1 }), wood, { at: [0, 0.203, 0] });
  headphones(group(hs, [0, 0.125, 0]), warm, light, dark, 0.094);
  // the duck listens
  const dk = mover(g, "duck", [-0.44, T, 0.1]); dk.rotation.y = 0.55; dk.scale.setScalar(1.15); duck(dk, yellow, warm, dark, light);
  frame(g, [0.635, T, -0.13], -0.22, 0.175, 0.205, PAPER.cat, wood, light, dark);
  plant(g, [0.86, T, 0.06], 0.95, light, dark, mat("leaf", "satin"));
  // jointed lamp: foot, two arms, a head that bows when it is switched on
  const glow = own("butter", "glow", { emissive: new THREE.Color(C.apricot) }), lp = group(g, [0.82, T, -0.27]);
  put(lp, lathe([[0, 0.001], [0.07, 0], [0.075, 0.007], [0.07, 0.018], [0.02, 0.026], [0.014, 0.045]], 18), lead);
  const el: P3 = [0.05, 0.33, -0.03], hd: P3 = [-0.17, 0.56, 0.09]; leg(lp, wood, [0, 0.045, 0], el, 0.0105, 0.0105, 7); leg(lp, wood, el, hd, 0.0105, 0.0105, 7);
  for (const [q, r] of [[[0, 0.05, 0], 0.019], [el, 0.02]] as [P3, number][]) put(lp, sph(r, 9, 6), lead, { at: q });
  const head = mover(lp, "lamp-head", hd); put(head, sph(0.019, 9, 6), lead); put(head, lathe([[0.036, -0.032], [0.031, -0.004], [0.02, 0.01], [0, 0.013]], 16), lead);
  put(head, lathe([[0.034, -0.03], [0.05, -0.05], [0.078, -0.09], [0.088, -0.118], [0.0845, -0.12], [0.074, -0.092], [0.045, -0.052]], 20), glow); put(head, sph(0.026, 9, 5), glow, { at: [0, -0.066, 0], shadow: false });
  // pool of lamp light on the table
  const pool = sheet(g, 0.62, 0.5, 128, (c, W, H) => { c.clearRect(0, 0, W, H); const q = c.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, H / 2); q.addColorStop(0, "rgba(255,214,150,0.55)"); q.addColorStop(0.55, "rgba(255,206,140,0.22)"); q.addColorStop(1, "rgba(255,200,130,0)"); c.save(); c.translate(W / 2, 0); c.scale(W / H, 1); c.translate(-W / 2, 0); c.fillStyle = q; c.fillRect(0, 0, W, H); c.restore(); }, true, [0.6, T + 0.0085, 0.02], [-Math.PI / 2, 0, 0]);
  const pm2 = pool.mesh.material as THREE.MeshBasicMaterial; pm2.transparent = true; pm2.depthWrite = false; pm2.opacity = 0;
  finish(g);
  return piece("tuan-desk", g, { label: "小團工位", footprint: [1.9, 0.8], height: 1.32, anchors: [anchor("work", "sit", [0, 0.4, 0.67], Math.PI, [-0.64, 0.76])] }, (k, t) => {
    const e = ease(k), over = e + Math.sin(Math.PI * Math.min(1, k)) * 0.22; updateCodeScreens(t); main.color.setScalar(0.58 + 0.42 * e); tall.color.setScalar(0.58 + 0.42 * e); tap(k, t);
    glow.emissiveIntensity = 0.04 + 0.8 * e; pm2.opacity = e; head.rotation.set(-0.12 - 0.16 * over, 0, -0.75 + 0.42 * over);
    // now and then the duck tilts its head: "go on"
    const u = (t % 5.5) / 1.4, nod = u < 1 ? Math.sin(u * Math.PI) ** 2 : 0; dk.rotation.z = 0.16 * nod * k; dk.position.y = T + 0.006 * nod * k;
  });
}
