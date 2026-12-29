/* 《紙船夜航》: the little film shown on the park's screen. Original, drawn with canvas 2D only, no images.
   Loop of 54 s: harbour at dusk > open sea under the moon > the whale > lanterns > sunrise at the island, 完.
   makeFilm(w, h).draw(t) paints the frame for second t; everything is laid out on a 640 x 360 sheet and scaled. */
type Ctx = CanvasRenderingContext2D;
const W = 640, H = 360, TAU = Math.PI * 2;
const FONT = `"Songti TC","Noto Serif TC","Noto Serif CJK TC","Source Han Serif TC","PMingLiU",serif`;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** fixed pseudo random number 0..1 for index i */
const rnd = (i: number, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7 + 7.3) * 43758.5453; return x - Math.floor(x); };

function vgrad(c: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [k, col] of stops) g.addColorStop(k, col);
  return g;
}
/** round soft light, `rgb` as "255,220,160" */
function glow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`); g.addColorStop(0.7, `rgba(${rgb},${a * 0.12})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
function pill(c: Ctx, x: number, y: number, w: number, h: number) {
  const r = Math.min(h, w) / 2;
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); c.lineTo(x + r, y + h); c.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); c.closePath();
}
function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
/** flat-bottomed cloud made of a few arcs */
function cloud(c: Ctx, x: number, y: number, s: number, col: string) {
  c.fillStyle = col; c.beginPath();
  c.moveTo(x - 62 * s, y); c.bezierCurveTo(x - 74 * s, y - 14 * s, x - 48 * s, y - 22 * s, x - 38 * s, y - 15 * s);
  c.bezierCurveTo(x - 32 * s, y - 36 * s, x - 2 * s, y - 38 * s, x + 6 * s, y - 20 * s);
  c.bezierCurveTo(x + 18 * s, y - 31 * s, x + 40 * s, y - 25 * s, x + 40 * s, y - 11 * s);
  c.bezierCurveTo(x + 56 * s, y - 16 * s, x + 74 * s, y - 8 * s, x + 66 * s, y); c.closePath(); c.fill();
}
function stars(c: Ctx, t: number, n: number, maxY: number, a: number) {
  for (let i = 0; i < n; i++) {
    const x = rnd(i) * W, y = Math.pow(rnd(i, 1), 1.3) * maxY, tw = 0.6 + 0.4 * Math.sin(t * (0.7 + rnd(i, 2)) + i * 2.1), r = 0.6 + rnd(i, 3) * 1.1;
    c.fillStyle = `rgba(255,246,222,${a * tw * (0.4 + 0.6 * rnd(i, 4))})`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    if (i % 17 === 0) { c.beginPath(); c.moveTo(x, y - 5); c.quadraticCurveTo(x, y, x + 5, y); c.quadraticCurveTo(x, y, x, y + 5); c.quadraticCurveTo(x, y, x - 5, y); c.quadraticCurveTo(x, y, x, y - 5); c.fill(); }
  }
}
/** height of one wave line */
const waveY = (x: number, y: number, amp: number, len: number, ph: number) => y + Math.sin(x / len + ph) * amp + Math.sin(x / (len * 0.47) - ph * 0.7) * amp * 0.32;
function wave(c: Ctx, y: number, amp: number, len: number, ph: number, fill: string | CanvasGradient, crest?: string) {
  c.beginPath(); c.moveTo(-4, H + 4);
  for (let x = -4; x <= W + 4; x += 8) c.lineTo(x, waveY(x, y, amp, len, ph));
  c.lineTo(W + 4, H + 4); c.closePath(); c.fillStyle = fill; c.fill();
  if (crest) { c.beginPath(); for (let x = -4; x <= W + 4; x += 8) { const yy = waveY(x, y, amp, len, ph) + 1; if (x < 0) c.moveTo(x, yy); else c.lineTo(x, yy); } c.strokeStyle = crest; c.lineWidth = 1.6; c.stroke(); }
}
/** short rounded strokes of light on the water below a light at x, from y0 down to y1 */
function glitter(c: Ctx, t: number, x: number, y0: number, y1: number, w0: number, w1: number, rgb: string, a: number, n = 16) {
  c.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, y = mix(y0, y1, Math.pow(k, 1.25)), w = mix(w0, w1, k) * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.9 + i * 1.9))), dx = Math.sin(t * 0.6 + i * 2.4) * w1 * 0.16;
    c.strokeStyle = `rgba(${rgb},${a * (1 - k * 0.55)})`; c.lineWidth = mix(1.4, 4.2, k);
    c.beginPath(); c.moveTo(x + dx - w / 2, y); c.lineTo(x + dx + w / 2, y); c.stroke();
  }
}

/** The hero: a folded paper boat with a small lantern and a round white bird. Origin at the waterline, looks to the right. */
function boat(c: Ctx, x: number, y: number, s: number, rot: number, t: number, o: { dim?: number; lamp?: number } = {}) {
  const dim = o.dim ?? 0, lamp = o.lamp ?? 1;
  const shade = (a: [number, number, number]) => `rgb(${a.map((v, i) => Math.round(mix(v, [46, 58, 104][i]!, dim))).join(",")})`;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.lineJoin = "round"; c.lineCap = "round";
  const poly = (pts: number[], col: string) => { c.beginPath(); c.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!); c.closePath(); c.fillStyle = c.strokeStyle = col; c.lineWidth = 1.6; c.fill(); c.stroke(); };
  const paper = shade([255, 247, 230]), fold = shade([233, 212, 194]), deep = shade([203, 172, 168]);
  poly([-37, -13, 0, -6, 37, -13, 24, 2, -24, 2], deep);                   // inside
  poly([-16, -7, 1, -40, 1, -4], paper); poly([1, -40, 19, -7, 1, -4], fold); // the peak
  // bird
  const hop = Math.sin(t * 2.1) * 0.6;
  c.fillStyle = shade([255, 253, 246]); c.beginPath(); c.ellipse(24.5, -15 + hop, 6.6, 6, -0.1, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(19, -15 + hop); c.quadraticCurveTo(12, -18 + hop, 13, -13 + hop); c.quadraticCurveTo(16, -11 + hop, 21, -11 + hop); c.fill();
  c.fillStyle = shade([237, 163, 108]); c.beginPath(); c.moveTo(30.4, -16.6 + hop); c.lineTo(34.6, -15 + hop); c.lineTo(30.2, -13.6 + hop); c.closePath(); c.fill();
  c.fillStyle = shade([234, 182, 180]); c.beginPath(); c.arc(26, -13.2 + hop, 1.5, 0, TAU); c.fill();
  c.fillStyle = "#2e2c44"; c.beginPath(); c.arc(27.6, -16.6 + hop, 1.05, 0, TAU); c.fill();
  // hull, two folds
  poly([-39, -15, -3, -5, -3, 13, -23, 13], paper); poly([39, -15, -3, -5, -3, 13, 23, 13], fold);
  c.strokeStyle = shade([210, 127, 134]); c.lineWidth = 2; c.beginPath(); c.moveTo(-31.5, -5.5); c.lineTo(-3, 2.4); c.lineTo(31.5, -5.5); c.stroke();
  // lantern on a bent stick
  c.strokeStyle = shade([138, 90, 60]); c.lineWidth = 1.7; c.beginPath(); c.moveTo(-25, -7); c.quadraticCurveTo(-27, -36, -36, -37); c.stroke();
  const sw = Math.sin(t * 1.7) * 0.12; c.translate(-36, -37); c.rotate(sw - rot * 0.7);
  c.lineWidth = 0.8; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 4); c.stroke();
  if (lamp) { c.globalCompositeOperation = "lighter"; glow(c, 0, 9, 46, "255,196,110", 0.5 * lamp); c.globalCompositeOperation = "source-over"; }
  c.fillStyle = "#ffd98f"; c.beginPath(); c.ellipse(0, 9.5, 5, 5.8, 0, 0, TAU); c.fill();
  c.fillStyle = "#fff4d2"; c.beginPath(); c.ellipse(0, 10, 2.4, 3.4, 0, 0, TAU); c.fill();
  c.fillStyle = shade([200, 105, 74]); pill(c, -3, 3, 6, 2); c.fill(); pill(c, -3, 14, 6, 2); c.fill();
  c.restore();
}

/* ---------- 1. harbour at dusk, title ---------- */
function house(c: Ctx, x: number, y: number, w: number, h: number, wall: string, roof: string, win: number[], t: number, seed: number) {
  c.fillStyle = wall; rrect(c, x, y - h, w, h + 6, 2); c.fill();
  c.fillStyle = "rgba(60,40,92,0.20)"; c.fillRect(x, y - h, w * 0.3, h);
  c.fillStyle = roof; c.beginPath(); c.moveTo(x - 4, y - h + 1); c.quadraticCurveTo(x + w * 0.32, y - h - w * 0.2, x + w / 2, y - h - w * 0.6); c.quadraticCurveTo(x + w * 0.68, y - h - w * 0.2, x + w + 4, y - h + 1); c.closePath(); c.fill();
  win.forEach((b, i) => { const wx = x + w * (i % 2 ? 0.62 : 0.18), wy = y - h + 9 + Math.floor(i / 2) * 17; if (b) { const f = 0.88 + 0.12 * Math.sin(t * 1.3 + seed + i); glow(c, wx + 4, wy + 5, 15, "255,206,128", 0.35 * f); c.fillStyle = "#ffe0a0"; } else c.fillStyle = "rgba(70,56,104,0.55)"; rrect(c, wx, wy, 8, 10, 2); c.fill(); });
}
function harbour(c: Ctx, u: number, t: number) {
  c.fillStyle = vgrad(c, 0, 236, [[0, "#3a3b70"], [0.34, "#77588f"], [0.62, "#cf7f93"], [0.84, "#f4b090"], [1, "#fcdca6"]]); c.fillRect(0, 0, W, 240);
  stars(c, t, 40, 90, 0.7);
  const sy = 214 + u * 1.3; glow(c, 436, sy, 170, "255,222,160", 0.75); c.fillStyle = "#fff0c4"; c.beginPath(); c.arc(436, sy, 35, 0, TAU); c.fill();
  cloud(c, 545 - u * 3, 122, 0.95, "rgba(246,178,160,0.75)"); cloud(c, 300 - u * 2, 92, 0.62, "rgba(222,142,158,0.55)"); cloud(c, 92 - u * 1.4, 64, 0.8, "rgba(150,104,154,0.6)"); cloud(c, 640 - u * 2, 72, 0.5, "rgba(190,120,154,0.5)");
  // far coast, two layers
  c.fillStyle = "#b57397"; c.beginPath(); c.moveTo(180, 240); c.bezierCurveTo(260, 236, 300, 200, 372, 204); c.bezierCurveTo(430, 208, 470, 232, 520, 236); c.lineTo(660, 240); c.closePath(); c.fill();
  c.fillStyle = "#8d6496"; c.beginPath(); c.moveTo(470, 240); c.bezierCurveTo(520, 238, 548, 196, 600, 192); c.bezierCurveTo(630, 190, 640, 194, 650, 192); c.lineTo(650, 240); c.closePath(); c.fill();
  // lighthouse with a turning beam
  c.fillStyle = "#f7dcc4"; c.beginPath(); c.moveTo(589, 194); c.lineTo(592, 146); c.lineTo(604, 146); c.lineTo(607, 194); c.closePath(); c.fill();
  c.fillStyle = "#c9707c"; c.beginPath(); c.moveTo(590, 180); c.lineTo(591, 165); c.lineTo(605, 165); c.lineTo(606, 180); c.closePath(); c.fill(); rrect(c, 588.5, 143, 19, 4, 1.5); c.fill(); c.beginPath(); c.moveTo(591, 134); c.quadraticCurveTo(598, 122, 605, 134); c.closePath(); c.fill();
  c.fillStyle = "#fff1c2"; c.fillRect(593, 134, 10, 9);
  const beam = Math.sin(t * 0.7), bl = 190 * beam, ba = 0.34 * Math.abs(beam); const bg = c.createLinearGradient(598, 0, 598 + bl, 0); bg.addColorStop(0, `rgba(255,240,190,${ba})`); bg.addColorStop(1, "rgba(255,240,190,0)"); c.fillStyle = bg; c.beginPath(); c.moveTo(598, 136); c.lineTo(598 + bl, 112); c.lineTo(598 + bl, 150); c.lineTo(598, 141); c.closePath(); c.fill();
  glow(c, 598, 138, 24, "255,236,180", 0.7);
  // sea
  c.fillStyle = vgrad(c, 234, H, [[0, "#f3b795"], [0.18, "#d48c98"], [0.5, "#8c6699"], [1, "#443f76"]]); c.fillRect(0, 234, W, 130);
  glitter(c, t, 436, 239, 330, 74, 130, "255,232,180", 0.8, 14);
  // town on the quay
  house(c, -8, 246, 48, 82, "#8a5d8a", "#5b4377", [1, 0, 1, 1], t, 1); house(c, 96, 246, 46, 74, "#c98592", "#8a4f70", [1, 1, 0, 1], t, 4); house(c, 40, 246, 54, 56, "#e7b093", "#a85f6f", [1, 1], t, 2); house(c, 146, 246, 40, 48, "#a9749a", "#6d4c80", [0, 1], t, 7);
  c.fillStyle = "#5c4a78"; rrect(c, -10, 240, 212, 24, 5); c.fill(); c.fillStyle = "#7f6090"; rrect(c, -10, 239, 214, 6, 3); c.fill();
  c.strokeStyle = "rgba(255,214,150,0.35)"; c.lineWidth = 2; c.lineCap = "round"; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(18 + i * 30 + Math.sin(t + i) * 3, 274 + (i % 3) * 6); c.lineTo(32 + i * 30 + Math.sin(t + i) * 3, 274 + (i % 3) * 6); c.stroke(); }
  // the boat sets off
  const bx = mix(214, 402, ease(0.5, 11, u)), by = 288 + Math.sin(t * 1.2) * 2.2;
  c.strokeStyle = "rgba(255,226,190,0.55)"; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(bx - 56 - i * 26, 296 + i * 5); c.lineTo(bx - 30 - i * 15, 296 + i * 5); c.stroke(); }
  c.fillStyle = "rgba(58,44,92,0.35)"; c.beginPath(); c.ellipse(bx, by + 17, 48, 6, 0, 0, TAU); c.fill();
  boat(c, bx, by, 1.35, Math.sin(t * 1.2 + 0.8) * 0.045, t, { lamp: 0.8 });
  wave(c, 326, 4, 52, -t * 0.8, vgrad(c, 320, H, [[0, "#5d4d86"], [1, "#373466"]]), "rgba(240,190,180,0.35)");
  // jetty posts in front
  c.fillStyle = "#322d58"; for (const [x, h] of [[34, 76], [84, 62], [128, 70]] as const) { rrect(c, x, H - h, 15, h + 10, 5); c.fill(); } c.fillStyle = "#4c4277"; for (const [x, h] of [[34, 76], [84, 62], [128, 70]] as const) { c.beginPath(); c.ellipse(x + 7.5, H - h + 3, 7.5, 3.4, 0, 0, TAU); c.fill(); }
  c.strokeStyle = "#7a5f86"; c.lineWidth = 3; c.beginPath(); c.moveTo(48, 302); c.quadraticCurveTo(68, 330, 86, 312); c.moveTo(98, 312); c.quadraticCurveTo(114, 336, 130, 304); c.stroke();
  // title
  const ta = ease(1.4, 3.2, u) * (1 - ease(7.2, 8.8, u));
  if (ta > 0) { c.save(); c.globalAlpha = ta; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff3da"; c.shadowColor = "rgba(52,36,88,0.55)"; c.shadowBlur = 12;
    c.font = `600 50px ${FONT}`; "紙船夜航".split("").forEach((ch, i) => c.fillText(ch, 311 + (i - 1.5) * (62 + (1 - ease(1.4, 4, u)) * 8), 88)); c.shadowBlur = 0; c.strokeStyle = "#ffd9a0"; c.lineWidth = 1.6;
    const l = 64 * ease(2, 4.4, u); c.beginPath(); c.moveTo(311 - 12 - l, 128); c.lineTo(311 - 12, 128); c.moveTo(311 + 12, 128); c.lineTo(311 + 12 + l, 128); c.stroke(); c.fillStyle = "#ffd9a0"; c.beginPath(); c.moveTo(311, 122.5); c.lineTo(316.5, 128); c.lineTo(311, 133.5); c.lineTo(305.5, 128); c.closePath(); c.fill(); c.restore(); }
}

/* ---------- 2. open sea under the moon ---------- */
function openSea(c: Ctx, u: number, t: number) {
  c.fillStyle = vgrad(c, 0, 250, [[0, "#141b44"], [0.45, "#27356f"], [0.8, "#4d5b98"], [1, "#8488b8"]]); c.fillRect(0, 0, W, 252);
  stars(c, t, 110, 200, 1);
  const mx = 452 - u * 2.4, my = 104; glow(c, mx, my, 190, "214,222,255", 0.55); c.fillStyle = "#fff6dc"; c.beginPath(); c.arc(mx, my, 54, 0, TAU); c.fill();
  c.save(); c.beginPath(); c.arc(mx, my, 54, 0, TAU); c.clip(); c.fillStyle = "rgba(226,196,170,0.24)"; for (const [x, y, r] of [[-20, -14, 13], [16, 14, 17], [22, -24, 7], [-26, 22, 8], [-2, 38, 6]] as const) { c.beginPath(); c.arc(mx + x, my + y, r, 0, TAU); c.fill(); } const mg = c.createRadialGradient(mx - 16, my - 18, 20, mx, my, 58); mg.addColorStop(0, "rgba(255,255,240,0.5)"); mg.addColorStop(1, "rgba(190,160,180,0.28)"); c.fillStyle = mg; c.fillRect(mx - 60, my - 60, 120, 120); c.restore();
  cloud(c, 560 - u * 6, 150, 1.1, "rgba(150,156,206,0.55)"); cloud(c, 190 - u * 4, 118, 0.9, "rgba(94,106,166,0.6)"); cloud(c, 356 - u * 7, 172, 0.7, "rgba(174,176,216,0.5)"); cloud(c, 40 - u * 5, 186, 0.8, "rgba(124,132,186,0.5)");
  // a shooting star
  const sk = (u - 4) / 1.1; if (sk > 0 && sk < 1) { const x = mix(120, 300, sk), y = mix(34, 92, sk); const g = c.createLinearGradient(x - 70, y - 22, x, y); g.addColorStop(0, "rgba(255,250,220,0)"); g.addColorStop(1, `rgba(255,250,220,${Math.sin(sk * Math.PI)})`); c.strokeStyle = g; c.lineWidth = 2.2; c.lineCap = "round"; c.beginPath(); c.moveTo(x - 70, y - 22); c.lineTo(x, y); c.stroke(); }
  c.fillStyle = vgrad(c, 244, H, [[0, "#7a82b6"], [0.2, "#48589a"], [1, "#1a2458"]]); c.fillRect(0, 246, W, 120);
  glitter(c, t, mx, 251, 330, 60, 150, "255,246,214", 0.75, 15);
  wave(c, 266, 3.4, 40, -t * 0.55, "rgba(66,82,146,0.72)", "rgba(196,206,244,0.4)");
  wave(c, 282, 6, 62, -t * 0.7 + 2, vgrad(c, 276, 340, [[0, "#4c60a6"], [1, "#2b3a7c"]]), "rgba(206,216,250,0.5)");
  glitter(c, t, mx, 268, 318, 70, 130, "255,246,214", 0.62, 9);
  const ph = -t * 0.85 + 4, bx = mix(196, 300, ease(0, 11, u)), by = waveY(bx, 300, 9, 84, ph), sl = (waveY(bx + 14, 300, 9, 84, ph) - waveY(bx - 14, 300, 9, 84, ph)) / 28;
  boat(c, bx, by - 6, 1.75, sl * 0.9, t);
  c.globalCompositeOperation = "lighter"; glow(c, bx - 50, by + 14, 70, "255,186,100", 0.28); c.globalCompositeOperation = "source-over";
  wave(c, 306, 9, 84, ph, vgrad(c, 296, H, [[0, "#3a4f98"], [1, "#1e2a66"]]), "rgba(214,224,255,0.6)");
  wave(c, 334, 11, 118, -t * 1.05 + 1, vgrad(c, 322, H, [[0, "#26377c"], [1, "#131b48"]]), "rgba(170,186,236,0.4)");
}

/* ---------- 3. the whale ---------- */
function whale(c: Ctx, x: number, y: number, s: number, rot: number, t: number, calf = false) {
  const k = Math.sin(t * 1.15), tail = k * 15;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  const top = calf ? "#86a4cc" : "#5b7cb0", low = calf ? "#5b79ab" : "#304c86";
  // tail stem and flukes
  const body = new Path2D(); body.moveTo(150, 2); body.bezierCurveTo(152, -44, 86, -66, 14, -60); body.bezierCurveTo(-58, -54, -104, -22, -150, -12 + tail * 0.6); body.bezierCurveTo(-160, -10 + tail, -160, 6 + tail, -148, 8 + tail * 0.7); body.bezierCurveTo(-100, 14, -70, 50, 20, 54); body.bezierCurveTo(96, 56, 148, 42, 150, 2);
  c.fillStyle = low; c.beginPath(); const fy = tail * 1.05; c.moveTo(-142, -2 + tail * 0.7); c.bezierCurveTo(-168, -10 + fy, -186, -42 + fy, -206, -44 + fy); c.bezierCurveTo(-204, -22 + fy, -196, -8 + fy, -182, 0 + fy); c.bezierCurveTo(-196, 8 + fy, -206, 20 + fy, -204, 38 + fy); c.bezierCurveTo(-182, 36 + fy, -164, 14 + fy, -142, 6 + tail * 0.7); c.closePath(); c.fill();
  c.fillStyle = (() => { const g = c.createLinearGradient(0, -64, 0, 58); g.addColorStop(0, top); g.addColorStop(0.62, low); g.addColorStop(1, low); return g; })(); c.fill(body);
  c.save(); c.clip(body);
  c.fillStyle = "#dfe6ee"; c.beginPath(); c.moveTo(156, 14); c.bezierCurveTo(100, 22, 40, 14, -30, 30); c.bezierCurveTo(-60, 38, -90, 30, -112, 18); c.lineTo(-60, 80); c.lineTo(160, 80); c.closePath(); c.fill();
  c.fillStyle = "rgba(48,70,124,0.20)"; c.fillRect(-160, 38, 330, 40);
  c.strokeStyle = "rgba(92,116,166,0.55)"; c.lineWidth = 2; c.lineCap = "round"; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(142 - i * 5, 22 + i * 6); c.quadraticCurveTo(70, 27 + i * 6.4, 14 - i * 6, 26 + i * 5.6); c.stroke(); }
  c.fillStyle = "rgba(214,230,250,0.28)"; c.beginPath(); c.ellipse(46, -56, 86, 13, 0.02, 0, TAU); c.fill();
  c.fillStyle = "rgba(226,236,250,0.5)"; for (const [a, b, r] of [[-10, -30, 3], [2, -38, 2], [-22, -36, 2.2], [-40, -26, 2.6], [20, -32, 1.8]] as const) { c.beginPath(); c.arc(a, b, r, 0, TAU); c.fill(); }
  c.restore();
  // flipper
  c.save(); c.translate(42, 26); c.rotate(0.45 + Math.sin(t * 1.15 + 1) * 0.22); c.fillStyle = calf ? "#4e6b9e" : "#263f76"; c.beginPath(); c.moveTo(-12, -6); c.bezierCurveTo(-22, 22, -44, 46, -66, 54); c.bezierCurveTo(-44, 62, 4, 40, 16, 2); c.closePath(); c.fill(); c.restore();
  // face: closed, content eye and a cheek
  c.strokeStyle = "#1c2a55"; c.lineWidth = calf ? 4.5 : 3; c.lineCap = "round"; const bl = Math.sin(t * 0.6) > -0.5;
  if (bl) { c.fillStyle = "#1c2a55"; c.beginPath(); c.arc(104, 0, calf ? 7 : 5, 0, TAU); c.fill(); c.fillStyle = "#ffffff"; c.beginPath(); c.arc(106, -2, calf ? 2.4 : 1.7, 0, TAU); c.fill(); } else { c.beginPath(); c.arc(104, -2, 6, 0.3, Math.PI - 0.3); c.stroke(); }
  c.fillStyle = "rgba(240,170,178,0.6)"; c.beginPath(); c.ellipse(96, 13, 9, 5, 0, 0, TAU); c.fill();
  c.restore();
}
function whaleScene(c: Ctx, u: number, t: number) {
  // strip of night above the water
  c.fillStyle = vgrad(c, 0, 92, [[0, "#1b2454"], [1, "#6d78b2"]]); c.fillRect(0, 0, W, 100); stars(c, t, 40, 60, 0.9);
  glow(c, 486, 26, 120, "226,230,255", 0.6); c.fillStyle = "#fff6dc"; c.beginPath(); c.arc(486, 26, 21, 0, TAU); c.fill();
  const bx = mix(286, 344, ease(0, 11, u)), wy = (x: number) => waveY(x, 88, 3.6, 58, -t * 0.6);
  boat(c, bx, wy(bx) - 6, 1.08, Math.sin(t * 1.1) * 0.05, t);
  // under water
  c.beginPath(); c.moveTo(-4, H + 4); for (let x = -4; x <= W + 4; x += 8) c.lineTo(x, wy(x)); c.lineTo(W + 4, H + 4); c.closePath(); c.save(); c.clip();
  c.fillStyle = vgrad(c, 84, H, [[0, "#6fb4c4"], [0.16, "#4a93b4"], [0.5, "#2f689a"], [1, "#1d3a74"]]); c.fillRect(0, 80, W, 284);
  c.globalCompositeOperation = "lighter"; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { // each shaft is four nested shapes, so its edges are soft
    const x = 350 + i * 62 + Math.sin(t * 0.35 + i) * 16, a = 0.036 + 0.014 * Math.sin(t * 0.5 + i * 1.7), g = c.createLinearGradient(0, 86, 0, 330), q = 1 - j * 0.24;
    g.addColorStop(0, `rgba(196,240,232,${a * 1.8})`); g.addColorStop(1, "rgba(196,240,232,0)"); c.fillStyle = g; const m = x + 14, n = x - 96 - i * 6;
    c.beginPath(); c.moveTo(m - 20 * q, 80); c.lineTo(m + 20 * q, 80); c.lineTo(n + 48 * q, 340); c.lineTo(n - 48 * q, 340); c.closePath(); c.fill(); } c.globalCompositeOperation = "source-over";
  c.fillStyle = "#2b5b90"; c.beginPath(); c.moveTo(-10, H); c.bezierCurveTo(60, 286, 130, 300, 210, 322); c.bezierCurveTo(320, 350, 400, 300, 500, 306); c.bezierCurveTo(580, 310, 620, 296, 660, 290); c.lineTo(660, H + 4); c.lineTo(-10, H + 4); c.closePath(); c.fill();
  // fish in the distance
  for (let i = 0; i < 9; i++) { const fx = ((rnd(i, 5) * 760 + t * (12 + rnd(i, 6) * 7)) % 760) - 60, fy = 150 + rnd(i, 7) * 90 + Math.sin(t + i) * 3; c.fillStyle = "rgba(168,214,222,0.55)"; c.beginPath(); c.ellipse(fx, fy, 6, 2.8, 0, 0, TAU); c.moveTo(fx - 5, fy); c.lineTo(fx - 10, fy - 3); c.lineTo(fx - 10, fy + 3); c.closePath(); c.fill(); }
  const k = ease(0, 11, u); whale(c, mix(196, 352, k), mix(272, 214, k) + Math.sin(t * 0.8) * 5, 0.98, mix(-0.17, -0.03, k), t);
  whale(c, mix(56, 176, k), mix(236, 160, k) + Math.sin(t * 0.8 + 1.4) * 5, 0.27, mix(-0.24, -0.1, k), t * 1.5 + 1, true);
  for (let i = 0; i < 18; i++) { const life = (t * (0.10 + rnd(i, 8) * 0.07) + rnd(i, 9)) % 1, x = 120 + rnd(i, 10) * 440 + Math.sin(t * 1.4 + i) * 6, y = mix(340, 104, life), r = 1.4 + rnd(i, 11) * 3; c.strokeStyle = `rgba(226,246,248,${0.6 * Math.sin(life * Math.PI)})`; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  // sea grass in front
  c.lineCap = "round"; for (let i = 0; i < 15; i++) { const left = i < 9, x = left ? 8 + i * 13 : 536 + (i - 9) * 19, h = 40 + rnd(i, 12) * 62, sw = Math.sin(t * 0.8 + i * 0.7) * 11; c.strokeStyle = i % 3 ? "#173060" : "#214a7a"; c.lineWidth = 6 + rnd(i, 13) * 3.4; c.beginPath(); c.moveTo(x, H + 6); c.bezierCurveTo(x - 6, H - h * 0.4, x + sw * 0.4 + 6, H - h * 0.7, x + sw, H - h); c.stroke(); }
  c.restore();
  c.beginPath(); for (let x = -4; x <= W + 4; x += 8) { if (x < 0) c.moveTo(x, wy(x)); else c.lineTo(x, wy(x)); } c.strokeStyle = "rgba(230,248,248,0.75)"; c.lineWidth = 2; c.stroke();
}

/* ---------- 4. lanterns ---------- */
function lantern(c: Ctx, x: number, y: number, s: number, a: number, sway: number) {
  c.globalCompositeOperation = "lighter"; glow(c, x, y, 40 * s, "255,168,86", 0.42 * a); c.globalCompositeOperation = "source-over";
  c.save(); c.translate(x, y); c.rotate(sway); c.scale(s, s); c.globalAlpha *= a;
  const g = c.createLinearGradient(0, -13, 0, 12); g.addColorStop(0, "#e88a5c"); g.addColorStop(0.55, "#ffc27a"); g.addColorStop(1, "#fff0c0"); c.fillStyle = g;
  c.beginPath(); c.moveTo(-6.5, 11); c.bezierCurveTo(-12, 0, -11, -13, 0, -13); c.bezierCurveTo(11, -13, 12, 0, 6.5, 11); c.closePath(); c.fill();
  c.strokeStyle = "rgba(190,90,64,0.35)"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-2.4, 11); c.bezierCurveTo(-4.6, 0, -4, -10, 0, -13); c.moveTo(2.4, 11); c.bezierCurveTo(4.6, 0, 4, -10, 0, -13); c.stroke();
  c.fillStyle = "#b4593f"; pill(c, -7, 10, 14, 2.6); c.fill(); c.restore();
}
function lanterns(c: Ctx, u: number, t: number) {
  c.fillStyle = vgrad(c, 0, 248, [[0, "#1d1a46"], [0.45, "#3b2f6b"], [0.8, "#7a4f86"], [1, "#b8758e"]]); c.fillRect(0, 0, W, 250); stars(c, t, 90, 190, 0.8);
  c.fillStyle = "#5c4480"; c.beginPath(); c.moveTo(-5, 250); c.bezierCurveTo(60, 226, 96, 176, 160, 190); c.bezierCurveTo(200, 198, 226, 240, 330, 250); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(326, 250); c.bezierCurveTo(424, 240, 452, 186, 520, 176); c.bezierCurveTo(586, 168, 610, 206, 650, 214); c.lineTo(650, 250); c.closePath(); c.fill();
  c.fillStyle = "#453670"; c.beginPath(); c.moveTo(-5, 250); c.bezierCurveTo(30, 214, 90, 218, 140, 240); c.lineTo(180, 250); c.closePath(); c.fill(); c.beginPath(); c.moveTo(480, 250); c.bezierCurveTo(540, 222, 600, 216, 650, 232); c.lineTo(650, 250); c.closePath(); c.fill();
  for (let i = 0; i < 16; i++) { const l = i < 8, x = l ? 6 + i * 17 + rnd(i, 1) * 8 : 512 + (i - 8) * 16 + rnd(i, 1) * 8, y = 244 - rnd(i, 2) * 12; glow(c, x, y, 7, "255,200,120", 0.7); c.fillStyle = "#ffdf9c"; c.fillRect(x - 1.2, y - 1.4, 2.4, 2.8); }
  c.fillStyle = vgrad(c, 248, H, [[0, "#a86a8c"], [0.16, "#6b4a84"], [1, "#221d4e"]]); c.fillRect(0, 248, W, 114);
  const L = Array.from({ length: 30 }, (_, i) => { const d = rnd(i, 20), s = mix(0.34, 1.35, d * d), sp = mix(5, 12, d), x = 30 + ((i * 0.618) % 1) * 580 + Math.sin(t * 0.35 + i * 1.3) * 10 * s, y = 236 + (1 - d) * 4 - Math.max(0, (u + 9 - rnd(i, 21) * 14)) * sp * 1.6; return { s, x, y, a: ease(246, 222, y) * ease(-40, 10, y), i }; }).sort((a, b) => a.s - b.s);
  // their light on the water
  c.lineCap = "round"; for (const l of L) if (l.a > 0) { const k = clamp((246 - l.y) / 260), ry = mix(256, 336, k * 0.9 + l.s * 0.06); for (let j = 0; j < 3; j++) { c.strokeStyle = `rgba(255,190,112,${0.36 * l.a * (1 - j * 0.28)})`; c.lineWidth = 2 + l.s * 1.6; const w = (6 + l.s * 9) * (1 - j * 0.22) * (0.8 + 0.2 * Math.sin(t * 2 + l.i + j)); c.beginPath(); c.moveTo(l.x - w + Math.sin(t * 1.3 + j + l.i) * 3, ry + j * 6); c.lineTo(l.x + w + Math.sin(t * 1.3 + j + l.i) * 3, ry + j * 6); c.stroke(); } }
  for (const l of L) if (l.s < 0.9 && l.a > 0) lantern(c, l.x, l.y, l.s, l.a, Math.sin(t * 0.8 + l.i) * 0.08);
  const by = 298 + Math.sin(t * 1.0) * 2; glow(c, 306, by + 12, 130, "255,176,110", 0.30);
  c.fillStyle = "rgba(34,26,72,0.45)"; c.beginPath(); c.ellipse(320, by + 21, 62, 7, 0, 0, TAU); c.fill();
  boat(c, 320, by, 1.7, Math.sin(t * 1.0 + 0.7) * 0.035, t);
  for (const l of L) if (l.s >= 0.9 && l.a > 0) lantern(c, l.x, l.y, l.s, l.a, Math.sin(t * 0.8 + l.i) * 0.08);
  wave(c, 338, 3.4, 70, -t * 0.5, "rgba(38,30,84,0.85)", "rgba(255,196,150,0.35)");
}

/* ---------- 5. sunrise, home ---------- */
function gull(c: Ctx, x: number, y: number, s: number, t: number) { const f = Math.sin(t * 4) * 4; c.strokeStyle = "#7c5a78"; c.lineWidth = 2; c.lineCap = "round"; c.beginPath(); c.moveTo(x - 11 * s, y - f * s); c.quadraticCurveTo(x - 4 * s, y - 5 * s, x, y); c.quadraticCurveTo(x + 4 * s, y - 5 * s, x + 11 * s, y - f * s); c.stroke(); }
function homeScene(c: Ctx, u: number, t: number) {
  c.fillStyle = vgrad(c, 0, 250, [[0, "#8fb6cf"], [0.36, "#d5c9cd"], [0.62, "#f8cdb0"], [0.86, "#fde0a8"], [1, "#fff0c8"]]); c.fillRect(0, 0, W, 252);
  const sy = mix(236, 150, ease(0, 9, u)); c.save(); c.translate(424, sy); c.fillStyle = "rgba(255,246,214,0.17)"; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + t * 0.03; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.09) * 760, Math.sin(a - 0.09) * 760); c.lineTo(Math.cos(a + 0.09) * 760, Math.sin(a + 0.09) * 760); c.closePath(); c.fill(); } c.restore();
  glow(c, 424, sy, 210, "255,244,200", 0.95); c.fillStyle = "#fffbe6"; c.beginPath(); c.arc(424, sy, 44, 0, TAU); c.fill();
  cloud(c, 130 + u * 2, 92, 1.1, "rgba(255,250,240,0.85)"); cloud(c, 268 + u * 3, 150, 0.7, "rgba(255,244,230,0.75)"); cloud(c, 590 + u * 1.6, 70, 0.85, "rgba(255,248,238,0.8)");
  c.fillStyle = "#dba9a0"; c.beginPath(); c.moveTo(-5, 250); c.bezierCurveTo(60, 222, 120, 232, 210, 250); c.closePath(); c.fill();
  c.fillStyle = vgrad(c, 246, H, [[0, "#fbe0b0"], [0.22, "#b9cfc6"], [0.6, "#74aebd"], [1, "#4a86a4"]]); c.fillRect(0, 248, W, 114);
  glitter(c, t, 360, 254, 336, 56, 170, "255,252,230", 0.9, 15);
  // island
  c.fillStyle = "rgba(70,120,140,0.35)"; c.beginPath(); c.ellipse(478, 286, 172, 13, 0, 0, TAU); c.fill();
  c.fillStyle = "#f3dcae"; c.beginPath(); c.moveTo(312, 284); c.bezierCurveTo(344, 264, 400, 262, 478, 262); c.bezierCurveTo(570, 262, 630, 268, 650, 280); c.lineTo(650, 288); c.bezierCurveTo(560, 296, 380, 296, 312, 284); c.closePath(); c.fill();
  c.fillStyle = vgrad(c, 180, 276, [[0, "#a9c48a"], [1, "#7ba57c"]]); c.beginPath(); c.moveTo(352, 274); c.bezierCurveTo(392, 252, 414, 208, 478, 200); c.bezierCurveTo(552, 192, 588, 236, 650, 250); c.lineTo(650, 276); c.bezierCurveTo(560, 282, 420, 282, 352, 274); c.closePath(); c.fill();
  c.fillStyle = "#8db486"; c.beginPath(); c.moveTo(500, 276); c.bezierCurveTo(540, 244, 590, 236, 650, 244); c.lineTo(650, 278); c.closePath(); c.fill();
  // path from the jetty to the door
  c.strokeStyle = "#f3dcae"; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(392, 274); c.bezierCurveTo(430, 262, 440, 242, 474, 228); c.stroke();
  // round trees
  for (const [x, y, r, a, b] of [[548, 212, 30, "#6b9a72", "#8ab783"], [590, 232, 22, "#5f8f70", "#7cab7c"], [424, 226, 17, "#6b9a72", "#93bd88"]] as const) { c.strokeStyle = "#8a5f4c"; c.lineWidth = r * 0.22; c.beginPath(); c.moveTo(x, y + r * 1.25); c.lineTo(x, y); c.stroke(); c.fillStyle = a; c.beginPath(); c.arc(x, y - r * 0.4, r, 0, TAU); c.fill(); c.fillStyle = b; c.beginPath(); c.ellipse(x - r * 0.24, y - r * 0.66, r * 0.66, r * 0.58, -0.4, 0, TAU); c.fill(); }
  // the little house
  c.fillStyle = "#fff4e2"; rrect(c, 458, 196, 52, 36, 3); c.fill(); c.fillStyle = "rgba(200,140,130,0.25)"; c.fillRect(492, 198, 18, 34);
  c.fillStyle = "#b5605f"; rrect(c, 494, 164, 8, 18, 2); c.fill(); c.fillStyle = "#d2797a"; c.beginPath(); c.moveTo(450, 200); c.quadraticCurveTo(468, 184, 484, 166); c.quadraticCurveTo(500, 184, 518, 200); c.closePath(); c.fill();
  c.fillStyle = "#9c6a54"; rrect(c, 466, 210, 12, 22, 5); c.fill(); glow(c, 494, 214, 16, "255,214,130", 0.6); c.fillStyle = "#ffdf96"; rrect(c, 488, 208, 12, 12, 3); c.fill(); c.strokeStyle = "#fff4e2"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(494, 208); c.lineTo(494, 220); c.moveTo(488, 214); c.lineTo(500, 214); c.stroke();
  for (let i = 0; i < 4; i++) { const l = (t * 0.16 + i / 4) % 1; c.fillStyle = `rgba(255,252,244,${0.7 * Math.sin(l * Math.PI)})`; c.beginPath(); c.arc(498 + Math.sin(l * 4 + i) * 6 + l * 12, 160 - l * 42, 4 + l * 7, 0, TAU); c.fill(); }
  // jetty
  c.fillStyle = "#8a5f4c"; for (const x of [320, 346, 372]) { rrect(c, x, 270, 5, 22, 2); c.fill(); } c.fillStyle = "#b98a63"; rrect(c, 312, 268, 90, 6, 3); c.fill();
  gull(c, 210 + u * 5, 118, 1, t); gull(c, 248 + u * 5, 100, 0.75, t + 0.6); gull(c, 566 - u * 3, 118, 0.7, t + 1.1);
  const k = ease(0, 7.5, u), bx = mix(60, 236, k), by = 298 + Math.sin(t * 1.1) * 1.8;
  c.strokeStyle = "rgba(255,255,246,0.7)"; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.globalAlpha = (1 - k * 0.8); c.beginPath(); c.moveTo(bx - 82 - i * 24, 308 + i * 5); c.lineTo(bx - 46 - i * 14, 308 + i * 5); c.stroke(); } c.globalAlpha = 1;
  c.fillStyle = "rgba(50,100,124,0.35)"; c.beginPath(); c.ellipse(bx, by + 20, 60, 7, 0, 0, TAU); c.fill();
  boat(c, bx, by, 1.6, Math.sin(t * 1.1 + 0.7) * 0.03, t, { lamp: 0.35 });
  wave(c, 336, 3.6, 66, -t * 0.55, "rgba(66,126,152,0.9)", "rgba(255,255,240,0.55)");
  const e = ease(7.6, 9.2, u); if (e > 0) { c.save(); c.globalAlpha = e; c.translate(170, 142); c.scale(mix(0.9, 1, e), mix(0.9, 1, e)); c.fillStyle = "#c86a5e"; rrect(c, -39, -39, 78, 78, 17); c.fill(); c.strokeStyle = "rgba(255,244,226,0.8)"; c.lineWidth = 2; rrect(c, -32.5, -32.5, 65, 65, 12); c.stroke(); c.fillStyle = "#fff6e6"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 46px ${FONT}`; c.fillText("完", 0, 2); c.restore(); }
}

const SCENES: { len: number; draw: (c: Ctx, u: number, t: number) => void }[] = [
  { len: 11, draw: harbour }, { len: 10.5, draw: openSea }, { len: 11, draw: whaleScene }, { len: 10.5, draw: lanterns }, { len: 12, draw: homeScene },
];
/** seconds two scenes overlap */
const FADE = 1.4;

export interface Film { canvas: HTMLCanvasElement; draw(t: number): void; length: number }
export function makeFilm(w = 640, h = 360): Film {
  const length = SCENES.reduce((a, s) => a + s.len, 0);
  if (typeof document === "undefined") return { canvas: { width: w, height: h } as HTMLCanvasElement, draw: () => undefined, length };
  const make = () => { const q = document.createElement("canvas"); q.width = w; q.height = h; return q; };
  const canvas = make(), side = make(), c = canvas.getContext("2d"), c2 = side.getContext("2d");
  const paint = (q: Ctx, i: number, u: number, t: number) => { q.setTransform(w / W, 0, 0, h / H, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = "source-over"; SCENES[i]!.draw(q, u, t); };
  return {
    canvas, length,
    draw(time) {
      if (!c || !c2) return;
      let u = ((time % length) + length) % length, i = 0; const t = u;
      while (u >= SCENES[i]!.len) { u -= SCENES[i]!.len; i++; }
      paint(c, i, u, t);
      const n = (i + 1) % SCENES.length, left = SCENES[i]!.len - u;
      if (left < FADE) { const k = ease(FADE, 0, left); // the next scene fades in over the end of this one, from its own second 0
        if (n === 0) { c.fillStyle = `rgba(30,26,58,${k})`; c.fillRect(0, 0, W, H); }
        else { paint(c2, n, 0, t); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = k; c.drawImage(side, 0, 0); c.globalAlpha = 1; } }
      if (i === 0 && u < 1.6) { c.setTransform(w / W, 0, 0, h / H, 0, 0); c.fillStyle = `rgba(30,26,58,${1 - ease(0, 1.6, u)})`; c.fillRect(0, 0, W, H); }
      // soft edge, like a real projection
      c.setTransform(w / W, 0, 0, h / H, 0, 0); const v = c.createRadialGradient(W / 2, H / 2, H * 0.62, W / 2, H / 2, W * 0.62); v.addColorStop(0, "rgba(26,18,48,0)"); v.addColorStop(1, "rgba(26,18,48,0.30)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
    },
  };
}
