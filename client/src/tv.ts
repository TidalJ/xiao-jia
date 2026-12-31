/* ------------------------------------------------------------------ */
/* The living-room TV: eighteen channels, each with its own little    */
/* animated picture and a mood the watchers react with. 酷播 is        */
/* channel 1, then the drama genres, then the rest; the three films    */
/* that used to be the whole TV are 電影台 / 旅遊台 / 生活台.         */
/* Drawn on canvas, so the same picture shows on the 3D TV screen     */
/* and in the remote-control panel.                                   */
/* ------------------------------------------------------------------ */


import {
  FONT, TV_CHANNELS, TV_LINES, circle, grad, heartShape, playTriangle, rr, txt,
  type Ctx, type TvChannel, type TvMood,
} from "./tv/helpers";
import { drawBeach, drawCartoon, drawForestTea, drawMusic, drawNews, drawStarCabin, drawVariety } from "./tv/channelsBasic";
import { drawDeepSea, drawFood, drawModern, drawSports, drawWeather } from "./tv/channelsMore";
import { TV_EPISODE_SECONDS, tvEpisode, type TvEpisode } from "./tv/episodes";

export { TV_CHANNELS, TV_EPISODE_SECONDS, TV_LINES, tvEpisode, type TvChannel, type TvEpisode, type TvMood };

/* ---------------- 1 · 酷播 ---------------- */

function drawKubo(ctx: Ctx, w: number, h: number, tt: number) {
  grad(ctx, w, h, [[0, "#191c28"], [1, "#232838"]]);
  const u = h / 182;
  // header: logo + 熱播 pill
  ctx.fillStyle = "#f97316";
  rr(ctx, w * 0.045, h * 0.06, 26 * u, 26 * u, 7 * u);
  ctx.fill();
  playTriangle(ctx, w * 0.045 + 13.5 * u, h * 0.06 + 13 * u, 11 * u, "#ffffff");
  txt(ctx, "酷播", w * 0.045 + 33 * u, h * 0.06 + 20 * u, 21 * u, "#ffffff", 800);
  ctx.fillStyle = "rgba(249,115,22,0.18)";
  rr(ctx, w * 0.045 + 82 * u, h * 0.06 + 3 * u, 44 * u, 20 * u, 10 * u);
  ctx.fill();
  txt(ctx, "熱播", w * 0.045 + 92 * u, h * 0.06 + 18 * u, 13 * u, "#fb923c", 800);
  txt(ctx, "電影 · 劇集 · 動畫", w * 0.62, h * 0.06 + 18 * u, 12.5 * u, "rgba(255,255,255,0.55)", 600);

  // featured poster
  const fx = w * 0.045, fy = h * 0.26, fw = w * 0.52, fh = h * 0.56;
  const fg = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
  fg.addColorStop(0, "#7c5cbf");
  fg.addColorStop(1, "#e58aa5");
  ctx.fillStyle = fg;
  rr(ctx, fx, fy, fw, fh, 10 * u);
  ctx.fill();
  ctx.save();
  rr(ctx, fx, fy, fw, fh, 10 * u);
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    const x = fx + ((i * 61) % 100) / 100 * fw;
    const y = fy + ((i * 37) % 60) / 100 * fh;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.4 * Math.abs(Math.sin(tt * 2 + i))})`;
    ctx.fillRect(x, y, 2 * u, 2 * u);
  }
  circle(ctx, fx + fw * 0.8, fy + fh * 0.3, fh * 0.16, "#f5d67b");
  ctx.fillStyle = "rgba(43,36,84,0.85)";
  ctx.beginPath();
  ctx.moveTo(fx, fy + fh);
  ctx.lineTo(fx + fw * 0.35, fy + fh * 0.55);
  ctx.lineTo(fx + fw * 0.62, fy + fh);
  ctx.lineTo(fx + fw * 0.82, fy + fh * 0.68);
  ctx.lineTo(fx + fw, fy + fh);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd97b";
  ctx.fillRect(fx + fw * 0.44, fy + fh * 0.78, fw * 0.07, fh * 0.1);
  ctx.restore();
  // pulsing play button
  const px = fx + fw / 2, py = fy + fh / 2;
  ctx.strokeStyle = `rgba(255,255,255,${0.5 - 0.3 * ((tt * 0.8) % 1)})`;
  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  ctx.arc(px, py, (17 + 9 * ((tt * 0.8) % 1)) * u, 0, Math.PI * 2);
  ctx.stroke();
  circle(ctx, px, py, 16 * u, "rgba(20,22,32,0.72)");
  playTriangle(ctx, px + 1.5 * u, py, 13 * u, "#ffffff");
  txt(ctx, "我們的小家", fx + 10 * u, fy + fh - 10 * u, 15 * u, "#ffffff", 800);
  ctx.fillStyle = "rgba(20,22,32,0.65)";
  rr(ctx, fx + fw - 58 * u, fy + 8 * u, 50 * u, 19 * u, 6 * u);
  ctx.fill();
  txt(ctx, "更新至12集", fx + fw - 53 * u, fy + 21.5 * u, 10.5 * u, "#ffffff", 700);
  txt(ctx, "★★★★★ 9.6", fx + 10 * u, fy + 20 * u, 12 * u, "#ffd97b", 800);

  // episode list on the right; the playing row cycles
  const rows: [string, string, string][] = [
    ["#3fa7c9", "海邊假期", "第 3 集"],
    ["#5c9463", "森林茶會", "第 5 集"],
    ["#e8a93d", "libie 的冒險", "第 12 集"],
    ["#c94f4f", "週末大笑場", "最新一期"],
  ];
  const playing = Math.floor(tt / 2.4) % rows.length;
  rows.forEach(([color, title, ep], i) => {
    const x = w * 0.6, y = h * 0.26 + i * h * 0.145, rw = w * 0.355, rh = h * 0.125;
    ctx.fillStyle = i === playing ? "rgba(249,115,22,0.16)" : "rgba(255,255,255,0.06)";
    rr(ctx, x, y, rw, rh, 7 * u);
    ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, x + 5 * u, y + 4 * u, rh * 1.25, rh - 8 * u, 5 * u);
    ctx.fill();
    if (i === playing) playTriangle(ctx, x + 5 * u + rh * 0.625, y + rh / 2, 9 * u, "#ffffff");
    txt(ctx, title, x + rh * 1.25 + 12 * u, y + rh * 0.46, 13 * u, "#ffffff", 700);
    txt(ctx, ep, x + rh * 1.25 + 12 * u, y + rh * 0.82, 11 * u, "rgba(255,255,255,0.55)", 600);
  });

  // progress bar
  const by = h * 0.905;
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  rr(ctx, w * 0.045, by, w * 0.91, 5 * u, 2.5 * u);
  ctx.fill();
  const prog = 0.12 + 0.8 * ((tt * 0.02) % 1);
  ctx.fillStyle = "#f97316";
  rr(ctx, w * 0.045, by, w * 0.91 * prog, 5 * u, 2.5 * u);
  ctx.fill();
  circle(ctx, w * 0.045 + w * 0.91 * prog, by + 2.5 * u, 5 * u, "#ffffff");
}


function drawHorror(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#14121f"], [1, "#262038"]]);
  circle(ctx, w * 0.82, h * 0.2, h * 0.1, "#e8e4d2");
  circle(ctx, w * 0.775, h * 0.175, h * 0.085, "#1b1830");
  // bats
  ctx.strokeStyle = "#0d0b16";
  ctx.lineWidth = 2.4 * u;
  for (let i = 0; i < 4; i++) {
    const bx = ((i * 0.27 + tt * 0.03) % 1.1) * w;
    const by = h * (0.14 + i * 0.06) + Math.sin(tt * 3 + i * 2) * 4 * u;
    const flap = Math.abs(Math.sin(tt * 9 + i * 1.7)) * 6 * u;
    ctx.beginPath();
    ctx.moveTo(bx - 11 * u, by - flap);
    ctx.quadraticCurveTo(bx - 4 * u, by + 3 * u, bx, by);
    ctx.quadraticCurveTo(bx + 4 * u, by + 3 * u, bx + 11 * u, by - flap);
    ctx.stroke();
  }
  // haunted house on the hill
  ctx.fillStyle = "#1d1a2c";
  ctx.beginPath();
  ctx.ellipse(w * 0.42, h * 1.06, w * 0.55, h * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  const hx = w * 0.3, hy = h * 0.42, hw = w * 0.26, hh = h * 0.42;
  ctx.fillStyle = "#2e2942";
  ctx.fillRect(hx, hy, hw, hh);
  ctx.fillRect(hx + hw * 0.68, hy - h * 0.14, hw * 0.3, hh + h * 0.14);
  ctx.fillStyle = "#17142a";
  ctx.beginPath();
  ctx.moveTo(hx - hw * 0.08, hy);
  ctx.lineTo(hx + hw * 0.5, hy - h * 0.2);
  ctx.lineTo(hx + hw * 1.08, hy);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx + hw * 0.62, hy - h * 0.14);
  ctx.lineTo(hx + hw * 0.83, hy - h * 0.3);
  ctx.lineTo(hx + hw * 1.04, hy - h * 0.14);
  ctx.closePath();
  ctx.fill();
  // one window flickers; a pale face sometimes looks out
  const flicker = Math.sin(tt * 23) > 0.55 || Math.sin(tt * 3.7) > 0.86;
  ctx.fillStyle = flicker ? "#f5d67b" : "#4a4266";
  ctx.fillRect(hx + hw * 0.16, hy + hh * 0.2, hw * 0.2, hh * 0.26);
  ctx.fillRect(hx + hw * 0.76, hy - h * 0.05, hw * 0.15, hh * 0.2);
  if (Math.sin(tt * 0.9) > 0.35) {
    circle(ctx, hx + hw * 0.26, hy + hh * 0.31, hw * 0.07, "rgba(240,238,230,0.92)");
    circle(ctx, hx + hw * 0.235, hy + hh * 0.3, 1.8 * u, "#17142a");
    circle(ctx, hx + hw * 0.285, hy + hh * 0.3, 1.8 * u, "#17142a");
  }
  ctx.fillStyle = "#17142a";
  ctx.fillRect(hx + hw * 0.44, hy + hh * 0.52, hw * 0.18, hh * 0.48);
  // bare tree
  ctx.strokeStyle = "#100e1c";
  ctx.lineWidth = 5 * u;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(w * 0.78, h * 0.9);
  ctx.quadraticCurveTo(w * 0.76, h * 0.62, w * 0.8, h * 0.42);
  ctx.stroke();
  ctx.lineWidth = 3 * u;
  for (const [dx, dy] of [[-0.09, -0.16], [0.08, -0.2], [-0.05, -0.26]] as const) {
    ctx.beginPath();
    ctx.moveTo(w * 0.8, h * 0.44);
    ctx.quadraticCurveTo(w * (0.8 + dx * 0.5), h * (0.44 + dy * 0.6), w * (0.8 + dx), h * (0.44 + dy));
    ctx.stroke();
  }
  // drifting fog
  ctx.fillStyle = "rgba(200,205,225,0.16)";
  for (let i = 0; i < 3; i++) {
    const fx = (((i * 0.4 + tt * 0.016) % 1.3) - 0.15) * w;
    ctx.beginPath();
    ctx.ellipse(fx, h * (0.82 + i * 0.07), w * 0.24, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // lightning: the whole sky flashes and the house goes black
  if (Math.sin(tt * 0.7) > 0.965 || Math.sin(tt * 2.9 + 1.3) > 0.985) {
    ctx.fillStyle = "rgba(220,228,255,0.35)";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,240,0.95)";
    ctx.lineWidth = 2.6 * u;
    ctx.beginPath();
    ctx.moveTo(w * 0.62, 0);
    ctx.lineTo(w * 0.58, h * 0.16);
    ctx.lineTo(w * 0.63, h * 0.17);
    ctx.lineTo(w * 0.57, h * 0.34);
    ctx.stroke();
  }
  // crooked fence and gravestones in front
  ctx.fillStyle = "#141126";
  for (let i = 0; i < 9; i++) {
    const fx = w * (0.04 + i * 0.055);
    ctx.save();
    ctx.translate(fx, h * 0.97);
    ctx.rotate(Math.sin(i * 2.7) * 0.09);
    ctx.fillRect(-2.4 * u, -26 * u, 4.8 * u, 26 * u);
    ctx.beginPath();
    ctx.moveTo(-2.4 * u, -26 * u);
    ctx.lineTo(0, -31 * u);
    ctx.lineTo(2.4 * u, -26 * u);
    ctx.fill();
    ctx.restore();
  }
  for (const [gx, gs] of [[0.66, 1], [0.74, 0.75], [0.9, 0.9]] as const) {
    ctx.fillStyle = "#3d3854";
    ctx.beginPath();
    ctx.arc(w * gx, h * 0.93, 11 * u * gs, Math.PI, 0);
    ctx.lineTo(w * gx + 11 * u * gs, h * 0.99);
    ctx.lineTo(w * gx - 11 * u * gs, h * 0.99);
    ctx.closePath();
    ctx.fill();
  }
  txt(ctx, "午夜小屋", w * 0.06, h * 0.92, 17 * u, "rgba(232,228,210,0.9)", 800);
}

function drawTragic(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#5d6d85"], [0.7, "#8b9bb2"], [1, "#6d7d94"]]);
  // station clock
  circle(ctx, w * 0.5, h * 0.24, h * 0.13, "#eef1f4");
  ctx.strokeStyle = "#3d4a5e";
  ctx.lineWidth = 3 * u;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.24, h * 0.13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.24);
  ctx.lineTo(w * 0.5 + Math.cos(-tt * 0.5) * h * 0.07, h * 0.24 + Math.sin(-tt * 0.5) * h * 0.07);
  ctx.moveTo(w * 0.5, h * 0.24);
  ctx.lineTo(w * 0.5, h * 0.24 - h * 0.1);
  ctx.stroke();
  // a train pulls away behind them, windows lit
  const trainX = w * 1.15 - ((tt * 0.045) % 1.5) * w;
  ctx.fillStyle = "#54657c";
  rr(ctx, trainX, h * 0.52, w * 0.62, h * 0.24, 8 * u);
  ctx.fill();
  ctx.fillStyle = "#ffd97b";
  for (let i = 0; i < 6; i++) ctx.fillRect(trainX + w * (0.04 + i * 0.1), h * 0.58, w * 0.065, h * 0.1);
  ctx.fillStyle = "#39465c";
  ctx.fillRect(trainX, h * 0.72, w * 0.62, h * 0.04);
  // platform
  ctx.fillStyle = "#4c5a6e";
  ctx.fillRect(0, h * 0.82, w, h * 0.18);
  ctx.fillStyle = "#f5d67b";
  ctx.fillRect(0, h * 0.82, w, 3 * u);
  // two figures under separate umbrellas, turned away from each other
  const figure = (cx: number, color: string, sway: number) => {
    const bob = Math.sin(tt * 1.4 + sway) * 1.6 * u;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.62 + bob, 17 * u, 26 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    circle(ctx, cx, h * 0.46 + bob, 11.5 * u, "#f2c9a4");
    ctx.fillStyle = "#3a3f4a";
    ctx.beginPath();
    ctx.arc(cx, h * 0.45 + bob, 12 * u, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillStyle = "#39465c";
    ctx.beginPath();
    ctx.moveTo(cx - 34 * u, h * 0.4 + bob);
    ctx.quadraticCurveTo(cx, h * 0.26 + bob, cx + 34 * u, h * 0.4 + bob);
    ctx.quadraticCurveTo(cx + 17 * u, h * 0.36 + bob, cx, h * 0.4 + bob);
    ctx.quadraticCurveTo(cx - 17 * u, h * 0.36 + bob, cx - 34 * u, h * 0.4 + bob);
    ctx.fill();
    ctx.strokeStyle = "#2c3646";
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.moveTo(cx + 6 * u, h * 0.38 + bob);
    ctx.lineTo(cx + 6 * u, h * 0.56 + bob);
    ctx.stroke();
  };
  figure(w * 0.3, "#7a5a68", 0);
  figure(w * 0.7, "#46586e", 2.4);
  // rain
  ctx.strokeStyle = "rgba(220,235,250,0.55)";
  ctx.lineWidth = 1.6 * u;
  for (let i = 0; i < 46; i++) {
    const rx = ((i * 67) % 100) / 100 * w;
    const ry = (((i * 41) % 100) / 100 * h + tt * 150 * u) % h;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 3 * u, ry + 11 * u);
    ctx.stroke();
  }
  // puddle ripples
  ctx.strokeStyle = "rgba(220,235,250,0.5)";
  for (let i = 0; i < 5; i++) {
    const px = w * (0.14 + i * 0.19);
    const pr = ((tt * 0.7 + i * 0.23) % 1) * 16 * u;
    ctx.beginPath();
    ctx.ellipse(px, h * 0.9, pr, pr * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  txt(ctx, "錯過的約定", w * 0.06, h * 0.94, 16 * u, "rgba(255,255,255,0.92)", 800);
}

function drawRomance(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#f9c8d8"], [0.55, "#fde3ec"], [1, "#f6b8cd"]]);
  circle(ctx, w * 0.5, h * 0.52, h * 0.17, "#fff3d6");
  // ferris wheel turning slowly behind the blossom
  const fw2 = { x: w * 0.85, y: h * 0.34, r: h * 0.26 };
  ctx.strokeStyle = "rgba(168,106,126,0.75)";
  ctx.lineWidth = 2.6 * u;
  ctx.beginPath();
  ctx.arc(fw2.x, fw2.y, fw2.r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = tt * 0.12 + (i * Math.PI) / 4;
    const gx = fw2.x + Math.cos(a) * fw2.r, gy = fw2.y + Math.sin(a) * fw2.r;
    ctx.beginPath();
    ctx.moveTo(fw2.x, fw2.y);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    circle(ctx, gx, gy + 5 * u, 5.5 * u, i % 2 ? "#e58aa5" : "#fff3d6");
  }
  ctx.beginPath();
  ctx.moveTo(fw2.x, fw2.y);
  ctx.lineTo(fw2.x - fw2.r * 0.55, h * 0.86);
  ctx.moveTo(fw2.x, fw2.y);
  ctx.lineTo(fw2.x + fw2.r * 0.55, h * 0.86);
  ctx.stroke();
  // string lights overhead
  ctx.strokeStyle = "rgba(138,90,110,0.6)";
  ctx.lineWidth = 1.6 * u;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.08);
  ctx.quadraticCurveTo(w * 0.5, h * 0.24, w, h * 0.06);
  ctx.stroke();
  for (let i = 0; i < 13; i++) {
    const q = i / 12;
    const lx = q * w, ly = h * (0.08 + 0.13 * Math.sin(Math.PI * q)) + 5 * u;
    circle(ctx, lx, ly, 3.4 * u, Math.sin(tt * 3 + i * 1.9) > -0.4 ? "#ffd97b" : "rgba(255,217,123,0.35)");
  }
  // bench with two silhouettes leaning together
  ctx.fillStyle = "#a86a7e";
  ctx.fillRect(w * 0.3, h * 0.74, w * 0.4, 6 * u);
  ctx.fillRect(w * 0.32, h * 0.74, 6 * u, h * 0.14);
  ctx.fillRect(w * 0.66, h * 0.74, 6 * u, h * 0.14);
  const lean = Math.sin(tt * 0.9) * 2 * u;
  for (const [cx, hair] of [[0.455, "#4a3220"], [0.545, "#7a4a2b"]] as const) {
    const dir = cx < 0.5 ? 1 : -1;
    ctx.fillStyle = "#8a5a6e";
    ctx.beginPath();
    ctx.ellipse(w * cx + dir * lean, h * 0.66, 16 * u, 22 * u, dir * 0.12, 0, Math.PI * 2);
    ctx.fill();
    circle(ctx, w * cx + dir * (7 * u + lean), h * 0.5, 12.5 * u, "#f2c9a4");
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(w * cx + dir * (7 * u + lean), h * 0.485, 13 * u, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
  }
  heartShape(ctx, w * 0.5, h * 0.34 + Math.sin(tt * 2.2) * 3 * u, 13 * u * (1 + 0.1 * Math.sin(tt * 4.4)), "#e56b8c");
  // floating hearts
  for (let i = 0; i < 9; i++) {
    const hx = ((i * 37) % 100) / 100 * w + Math.sin(tt * 1.6 + i * 2) * 6 * u;
    const hy = h - (((i * 29) % 100) / 100 * h + tt * 17 * u) % (h * 0.95);
    heartShape(ctx, hx, hy, (5 + (i % 3) * 2.4) * u, i % 2 ? "rgba(229,107,140,0.75)" : "rgba(255,255,255,0.85)");
  }
  // blossom ground
  ctx.fillStyle = "#e58aa5";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 1.05, w * 0.6, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  txt(ctx, "心動信號", w * 0.06, h * 0.94, 16 * u, "#ffffff", 800);
}

function drawIdol(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#3a1f4d"], [1, "#1f1230"]]);
  // light beams
  for (let i = 0; i < 4; i++) {
    const sx = w * (0.14 + i * 0.24);
    const tx = w * 0.5 + Math.sin(tt * 1.7 + i * 1.6) * w * 0.3;
    const g = ctx.createLinearGradient(sx, 0, tx, h);
    g.addColorStop(0, ["rgba(229,138,165,0.55)", "rgba(143,178,204,0.55)", "rgba(245,214,123,0.5)", "rgba(168,195,160,0.5)"][i]!);
    g.addColorStop(1, "rgba(255,255,255,0.02)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx - 5 * u, 0);
    ctx.lineTo(sx + 5 * u, 0);
    ctx.lineTo(tx + w * 0.07, h * 0.88);
    ctx.lineTo(tx - w * 0.07, h * 0.88);
    ctx.closePath();
    ctx.fill();
  }
  // LED wall of pulsing hearts behind the stage
  for (let r = 0; r < 3; r++) {
    for (let cix = 0; cix < 7; cix++) {
      const pulse = 0.35 + 0.4 * Math.abs(Math.sin(tt * 2.4 + r * 1.3 + cix * 0.8));
      heartShape(ctx, w * (0.12 + cix * 0.127), h * (0.16 + r * 0.17), 8.5 * u,
        `rgba(229,107,140,${pulse.toFixed(2)})`);
    }
  }
  // backup dancers either side
  for (const side of [-1, 1]) {
    const dx = w * 0.5 + side * w * 0.24;
    const db = Math.abs(Math.sin(tt * 4.4 + side)) * 4 * u;
    ctx.fillStyle = "rgba(246,211,224,0.85)";
    ctx.beginPath();
    ctx.moveTo(dx - 14 * u, h * 0.78 - db);
    ctx.quadraticCurveTo(dx, h * 0.5 - db, dx + 14 * u, h * 0.78 - db);
    ctx.closePath();
    ctx.fill();
    circle(ctx, dx, h * 0.47 - db, 10 * u, "#f2c9a4");
    ctx.strokeStyle = "#f2c9a4";
    ctx.lineWidth = 5 * u;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(dx + side * 8 * u, h * 0.56 - db);
    ctx.lineTo(dx + side * 24 * u, h * 0.42 - db + Math.sin(tt * 4.4) * 3 * u);
    ctx.stroke();
  }
  // confetti over the crowd
  const confetti = ["#e58aa5", "#f5d67b", "#8fb2cc", "#a8c3a0"];
  for (let i = 0; i < 26; i++) {
    const cx2 = ((i * 71) % 100) / 100 * w + Math.sin(tt * 2.2 + i) * 5 * u;
    const cy2 = (((i * 43) % 100) / 100 * h + tt * 26 * u) % h;
    ctx.fillStyle = confetti[i % 4]!;
    ctx.save();
    ctx.translate(cx2, cy2);
    ctx.rotate(tt * 3 + i);
    ctx.fillRect(-3 * u, -1.8 * u, 6 * u, 3.6 * u);
    ctx.restore();
  }
  // singer centre stage, bouncing to the beat
  const bounce = Math.abs(Math.sin(tt * 4.4)) * 5 * u;
  const cx = w * 0.5, cy = h * 0.58 - bounce;
  ctx.fillStyle = "#f6d3e0";
  ctx.beginPath();
  ctx.moveTo(cx - 20 * u, cy + 34 * u);
  ctx.quadraticCurveTo(cx, cy - 16 * u, cx + 20 * u, cy + 34 * u);
  ctx.closePath();
  ctx.fill();
  circle(ctx, cx, cy - 26 * u, 13.5 * u, "#f2c9a4");
  ctx.fillStyle = "#5a3a2b";
  ctx.beginPath();
  ctx.arc(cx, cy - 29 * u, 14.5 * u, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();
  ctx.fillRect(cx - 15 * u, cy - 30 * u, 6 * u, 26 * u);
  ctx.fillRect(cx + 9 * u, cy - 30 * u, 6 * u, 26 * u);
  // arm up with the mic
  ctx.strokeStyle = "#f2c9a4";
  ctx.lineWidth = 6 * u;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx + 12 * u, cy - 8 * u);
  ctx.lineTo(cx + 30 * u, cy - 34 * u + Math.sin(tt * 4.4) * 3 * u);
  ctx.stroke();
  circle(ctx, cx + 32 * u, cy - 38 * u + Math.sin(tt * 4.4) * 3 * u, 6 * u, "#2e2a3d");
  ctx.beginPath();
  ctx.moveTo(cx - 12 * u, cy - 8 * u);
  ctx.lineTo(cx - 28 * u, cy + 6 * u + Math.cos(tt * 4.4) * 4 * u);
  ctx.stroke();
  // stage floor + sparkles
  ctx.fillStyle = "#54356e";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.92, w * 0.44, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 14; i++) {
    const sx = ((i * 53) % 100) / 100 * w;
    const sy = ((i * 31) % 60) / 100 * h + Math.sin(tt * 3 + i) * 3 * u;
    const s = (2.5 + 2 * Math.abs(Math.sin(tt * 2.6 + i * 1.9))) * u;
    ctx.fillStyle = "rgba(255,240,190,0.9)";
    ctx.beginPath();
    ctx.moveTo(sx, sy - s * 1.8);
    ctx.lineTo(sx + s * 0.5, sy - s * 0.5);
    ctx.lineTo(sx + s * 1.8, sy);
    ctx.lineTo(sx + s * 0.5, sy + s * 0.5);
    ctx.lineTo(sx, sy + s * 1.8);
    ctx.lineTo(sx - s * 0.5, sy + s * 0.5);
    ctx.lineTo(sx - s * 1.8, sy);
    ctx.lineTo(sx - s * 0.5, sy - s * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  // fans' light sticks along the bottom
  for (let i = 0; i < 12; i++) {
    const fx = w * (0.05 + i * 0.082);
    const sway = Math.sin(tt * 4.4 + i * 0.7) * 7 * u;
    ctx.strokeStyle = ["#e58aa5", "#8fb2cc", "#f5d67b"][i % 3]!;
    ctx.lineWidth = 3.4 * u;
    ctx.beginPath();
    ctx.moveTo(fx, h);
    ctx.lineTo(fx + sway, h * 0.88);
    ctx.stroke();
    circle(ctx, fx + sway, h * 0.865, 4.2 * u, ["#e58aa5", "#8fb2cc", "#f5d67b"][i % 3]!);
  }
  txt(ctx, "閃亮舞台", w * 0.06, h * 0.14, 16 * u, "#ffffff", 800);
}

function drawPeriod(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#2c3a5c"], [0.6, "#5d6d94"], [1, "#8b7d94"]]);
  circle(ctx, w * 0.76, h * 0.24, h * 0.14, "#f7ead0");
  // far mountains
  ctx.fillStyle = "#46536e";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.lineTo(w * 0.2, h * 0.44);
  ctx.lineTo(w * 0.38, h * 0.66);
  ctx.lineTo(w * 0.58, h * 0.4);
  ctx.lineTo(w * 0.78, h * 0.64);
  ctx.lineTo(w, h * 0.48);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  // palace roofs
  const roof = (cx: number, cy: number, rw: number) => {
    ctx.fillStyle = "#33304a";
    ctx.beginPath();
    ctx.moveTo(cx - rw, cy);
    ctx.quadraticCurveTo(cx - rw * 0.4, cy - rw * 0.34, cx, cy - rw * 0.4);
    ctx.quadraticCurveTo(cx + rw * 0.4, cy - rw * 0.34, cx + rw, cy);
    ctx.quadraticCurveTo(cx + rw * 0.55, cy + rw * 0.1, cx, cy + rw * 0.06);
    ctx.quadraticCurveTo(cx - rw * 0.55, cy + rw * 0.1, cx - rw, cy);
    ctx.fill();
  };
  ctx.fillStyle = "#6e4a3f";
  ctx.fillRect(w * 0.3, h * 0.66, w * 0.4, h * 0.3);
  ctx.fillStyle = "#8a5a48";
  ctx.fillRect(w * 0.38, h * 0.52, w * 0.24, h * 0.16);
  roof(w * 0.5, h * 0.52, w * 0.19);
  roof(w * 0.5, h * 0.68, w * 0.27);
  // lit windows
  ctx.fillStyle = "#ffd97b";
  for (let i = 0; i < 6; i++) {
    if (Math.sin(tt * 1.3 + i * 2.4) > -0.75) {
      ctx.fillRect(w * (0.35 + (i % 3) * 0.13), h * (0.74 + Math.floor(i / 3) * 0.11), w * 0.045, h * 0.07);
    }
  }
  // swaying lanterns
  for (const lx of [0.14, 0.86]) {
    const sway = Math.sin(tt * 1.5 + lx * 9) * 5 * u;
    ctx.strokeStyle = "#2c2c3d";
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(w * lx, 0);
    ctx.lineTo(w * lx + sway, h * 0.2);
    ctx.stroke();
    ctx.fillStyle = "#d95f4b";
    ctx.beginPath();
    ctx.ellipse(w * lx + sway, h * 0.27, 15 * u, 12.5 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f5d67b";
    ctx.fillRect(w * lx + sway - 6 * u, h * 0.27 - 14.5 * u, 12 * u, 4 * u);
    ctx.fillRect(w * lx + sway - 6 * u, h * 0.27 + 11 * u, 12 * u, 4 * u);
    txt(ctx, "福", w * lx + sway - 7.5 * u, h * 0.27 + 5.5 * u, 14 * u, "#ffe9b8", 800);
  }
  // drifting petals
  ctx.fillStyle = "rgba(249,200,216,0.85)";
  for (let i = 0; i < 12; i++) {
    const px = (((i * 43) % 100) / 100 * w + tt * 12 * u) % w;
    const py = ((i * 37) % 100) / 100 * h + Math.sin(tt * 2 + i * 1.8) * 6 * u;
    ctx.beginPath();
    ctx.ellipse(px, py, 4.5 * u, 2.6 * u, tt + i, 0, Math.PI * 2);
    ctx.fill();
  }
  // the river in front of the palace, a lantern boat drifting by
  ctx.fillStyle = "rgba(38,52,84,0.85)";
  ctx.fillRect(0, h * 0.93, w, h * 0.07);
  ctx.strokeStyle = "rgba(247,234,208,0.4)";
  ctx.lineWidth = 1.6 * u;
  for (let i = 0; i < 5; i++) {
    const rx = ((i * 0.23 + tt * 0.012) % 1.1) * w;
    ctx.beginPath();
    ctx.moveTo(rx, h * (0.95 + (i % 2) * 0.025));
    ctx.lineTo(rx + 26 * u, h * (0.95 + (i % 2) * 0.025));
    ctx.stroke();
  }
  const boatX = ((tt * 0.02) % 1.25 - 0.12) * w;
  ctx.fillStyle = "#2c2c3d";
  ctx.beginPath();
  ctx.moveTo(boatX - 30 * u, h * 0.945);
  ctx.lineTo(boatX + 30 * u, h * 0.945);
  ctx.lineTo(boatX + 20 * u, h * 0.975);
  ctx.lineTo(boatX - 20 * u, h * 0.975);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(boatX - 11 * u, h * 0.905, 22 * u, h * 0.04);
  circle(ctx, boatX + 20 * u, h * 0.915 + Math.sin(tt * 2.4) * 1.5 * u, 4.6 * u, "#ffd97b");
  txt(ctx, "長安月", w * 0.06, h * 0.94, 17 * u, "#f7ead0", 800);
}


/* ---------------- the screen ---------------- */

const SCENES = [
  drawKubo, drawHorror, drawTragic, drawRomance, drawIdol, drawPeriod, drawModern,
  drawStarCabin, drawBeach, drawForestTea, drawNews, drawVariety,
  drawCartoon, drawMusic, drawSports, drawDeepSea, drawFood, drawWeather,
];



/* ---------------- the actors on screen ----------------
   Two performers in front of each channel's scenery: shaded faces with
   brows, blinking eyes, blush and tears, mouths that move with the
   dialogue, arms that gesture, hug and cover eyes, bodies that walk,
   turn, tremble and laugh. Lighting follows the mood of the channel. */

function drawTvActor(
  ctx: Ctx, x: number, ground: number, s: number, tt: number,
  opts: {
    mood: TvMood; skin: string; hair: string; clothes: string; skirt?: boolean;
    talking: boolean; flip: boolean; walk: number; phase: number;
  },
) {
  const { mood, talking, flip } = opts;
  const dir = flip ? -1 : 1;
  const tremble = mood === "scared" ? Math.sin(tt * 26 + opts.phase) * 1.6 * s : 0;
  const laughBounce = mood === "laugh" ? Math.abs(Math.sin(tt * 6.4 + opts.phase)) * 5 * s : 0;
  const sway = mood === "love" || mood === "star" ? Math.sin(tt * 1.8 + opts.phase) * 3 * s : Math.sin(tt * 1.4 + opts.phase) * 1.2 * s;
  const bob = Math.sin(tt * 2.2 + opts.phase) * 1.4 * s - laughBounce;
  const cx = x + tremble + sway;
  const hipY = ground - 52 * s + bob;
  const shoulderY = hipY - 34 * s;
  const headR = 17 * s;
  const headX = cx + dir * (mood === "love" || mood === "star" ? 4 * s : 0);
  const headY = shoulderY - headR - 4 * s + (mood === "cry" || mood === "moved" ? 3 * s : 0);

  // shadow + rim light pool
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(cx, ground + 3 * s, 26 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();

  // legs: walking swing or standing
  const step = Math.sin(tt * 7 + opts.phase) * opts.walk;
  ctx.strokeStyle = "#3d3a4a"; ctx.lineCap = "round"; ctx.lineWidth = 8 * s;
  for (const side of [-1, 1] as const) {
    const swing = side * step * 13 * s;
    ctx.beginPath();
    ctx.moveTo(cx + side * 7 * s, hipY);
    ctx.lineTo(cx + side * 8 * s + swing, ground - 16 * s);
    ctx.lineTo(cx + side * 9 * s + swing * 1.5, ground);
    ctx.stroke();
    ctx.fillStyle = "#2c2c34";
    ctx.beginPath(); ctx.ellipse(cx + side * 9 * s + swing * 1.5 + dir * 3 * s, ground, 7 * s, 3.4 * s, 0, 0, Math.PI * 2); ctx.fill();
  }

  // torso with soft shading
  const torso = ctx.createLinearGradient(cx - 20 * s, shoulderY, cx + 20 * s, hipY);
  torso.addColorStop(0, opts.clothes); torso.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = torso;
  ctx.beginPath();
  if (opts.skirt) {
    ctx.moveTo(cx - 13 * s, shoulderY); ctx.lineTo(cx + 13 * s, shoulderY);
    ctx.lineTo(cx + 24 * s, hipY + 8 * s); ctx.lineTo(cx - 24 * s, hipY + 8 * s);
  } else {
    ctx.moveTo(cx - 15 * s, shoulderY); ctx.lineTo(cx + 15 * s, shoulderY);
    ctx.lineTo(cx + 13 * s, hipY + 4 * s); ctx.lineTo(cx - 13 * s, hipY + 4 * s);
  }
  ctx.closePath(); ctx.fill();
  // rim light on the lit side
  ctx.strokeStyle = "rgba(255,240,210,0.55)"; ctx.lineWidth = 2.2 * s;
  ctx.beginPath(); ctx.moveTo(cx - dir * 14 * s, shoulderY + 3 * s); ctx.lineTo(cx - dir * 12 * s, hipY); ctx.stroke();

  // arms: gestures by mood — hug, cover eyes, hold hands, wave, slap thigh
  const arm = (side: number, hx: number, hy: number) => {
    ctx.strokeStyle = opts.clothes; ctx.lineWidth = 8.5 * s;
    ctx.beginPath(); ctx.moveTo(cx + side * 13 * s, shoulderY + 5 * s);
    ctx.quadraticCurveTo(cx + side * 22 * s, (shoulderY + hy) / 2, hx, hy); ctx.stroke();
    circle(ctx, hx, hy, 5 * s, opts.skin);
  };
  const wave = Math.sin(tt * 5.2 + opts.phase) * 6 * s;
  if (mood === "scared") {
    // hands up covering the eyes, peeking between fingers
    arm(-1, headX - 8 * s, headY + 1 * s); arm(1, headX + 8 * s, headY + 1 * s);
  } else if (mood === "love" || mood === "star") {
    arm(dir, cx + dir * 34 * s, hipY - 8 * s); // reaching to hold hands
    arm(-dir, cx - dir * 18 * s, shoulderY - 16 * s + wave * 0.4);
  } else if (mood === "laugh") {
    arm(-1, cx - 16 * s, hipY + 2 * s + Math.abs(Math.sin(tt * 6.4 + opts.phase)) * 7 * s); // slap thigh
    arm(1, cx + 4 * s, hipY - 12 * s); // hold belly
  } else if (mood === "cry" || mood === "moved") {
    arm(-1, headX - 6 * s, headY + 12 * s); // wipe tears
    arm(1, cx + 18 * s, hipY - 4 * s);
  } else if (mood === "excited") {
    arm(-1, cx - 24 * s, shoulderY - 26 * s + wave); arm(1, cx + 24 * s, shoulderY - 26 * s - wave);
  } else {
    arm(-1, cx - 20 * s, hipY - 6 * s + wave * 0.5);
    arm(1, cx + 20 * s, hipY - 14 * s - wave * 0.5);
  }

  // head: shaded skin, hair, face
  const skinGrad = ctx.createRadialGradient(headX - 6 * s, headY - 7 * s, 3 * s, headX, headY, headR * 1.25);
  skinGrad.addColorStop(0, "#ffe3c2"); skinGrad.addColorStop(0.55, opts.skin); skinGrad.addColorStop(1, "rgba(160,100,70,0.55)");
  ctx.fillStyle = skinGrad;
  ctx.beginPath(); ctx.ellipse(headX, headY, headR * 0.92, headR, 0, 0, Math.PI * 2); ctx.fill();
  // ears + nose shading
  circle(ctx, headX - headR * 0.92, headY + 2 * s, 4 * s, opts.skin);
  circle(ctx, headX + headR * 0.92, headY + 2 * s, 4 * s, opts.skin);
  ctx.fillStyle = opts.hair;
  ctx.beginPath();
  ctx.ellipse(headX, headY - headR * 0.52, headR * 0.98, headR * 0.62, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (opts.skirt) { // long hair down the sides
    ctx.fillRect(headX - headR - 2 * s, headY - headR * 0.5, 7 * s, headR * 1.7);
    ctx.fillRect(headX + headR - 5 * s, headY - headR * 0.5, 7 * s, headR * 1.7);
  }
  const blink = Math.sin(tt * 0.9 + opts.phase * 2.7) > 0.985 ? 0.12 : 1;
  const eyeY = headY - 1 * s;
  for (const side of [-1, 1] as const) {
    const ex = headX + side * 6.5 * s + dir * 1.5 * s;
    if (mood === "laugh" || mood === "love" || mood === "star") {
      // bent happy eyes
      ctx.strokeStyle = "#33241a"; ctx.lineWidth = 2.4 * s;
      ctx.beginPath(); ctx.arc(ex, eyeY + 2 * s, 3.6 * s, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    } else {
      const open = (mood === "scared" ? 1.25 : mood === "cry" ? 0.55 : 1) * blink;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 3.4 * s, 4.2 * s * open, 0, 0, Math.PI * 2); ctx.fill();
      circle(ctx, ex + dir * 1.2 * s, eyeY, 1.9 * s * open, "#33241a");
      circle(ctx, ex + dir * 1.2 * s + 0.7 * s, eyeY - 0.8 * s, 0.7 * s, "#ffffff");
    }
    // brows carry the feeling
    ctx.strokeStyle = opts.hair; ctx.lineWidth = 2.2 * s;
    const browLift = mood === "scared" || mood === "cry" || mood === "moved" ? -3.4 * s : mood === "focus" ? 1.6 * s : -1.4 * s;
    const browTilt = (mood === "cry" || mood === "moved" || mood === "scared" ? -side : side) * 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(ex - 4 * s, eyeY - 6 * s + browLift + browTilt);
    ctx.lineTo(ex + 4 * s, eyeY - 6 * s + browLift - browTilt);
    ctx.stroke();
  }
  // blush, tears, sweat
  ctx.fillStyle = mood === "love" || mood === "star" ? "rgba(240,120,150,0.55)" : "rgba(240,150,130,0.3)";
  ctx.beginPath(); ctx.ellipse(headX - 10 * s, headY + 6 * s, 4.6 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(headX + 10 * s, headY + 6 * s, 4.6 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (mood === "cry" || mood === "moved") {
    ctx.fillStyle = "rgba(140,200,245,0.9)";
    for (const side of [-1, 1] as const) {
      const fall = ((tt * 0.9 + opts.phase + (side > 0 ? 0.5 : 0)) % 1) * 16 * s;
      ctx.beginPath(); ctx.ellipse(headX + side * 6.5 * s, eyeY + 5 * s + fall, 2 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (mood === "scared") {
    ctx.fillStyle = "rgba(170,220,250,0.95)";
    const drop = ((tt * 1.4 + opts.phase) % 1) * 12 * s;
    ctx.beginPath(); ctx.ellipse(headX + headR * 0.85, headY - 8 * s + drop, 2.2 * s, 3.6 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  // nose + mouth: talking mouth opens and closes with the line
  ctx.strokeStyle = "rgba(170,110,80,0.8)"; ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.moveTo(headX + dir * 1.5 * s, headY + 3 * s); ctx.lineTo(headX + dir * 0.5 * s, headY + 6 * s); ctx.stroke();
  const mouthY = headY + 10.5 * s;
  const talkOpen = talking ? (0.35 + 0.65 * Math.abs(Math.sin(tt * 9 + opts.phase))) : 0;
  if (mood === "laugh") {
    ctx.fillStyle = "#7a2e2e";
    ctx.beginPath(); ctx.ellipse(headX, mouthY + 2 * s, 7 * s, (4.5 + 2.5 * Math.abs(Math.sin(tt * 6.4 + opts.phase))) * s, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(headX - 6 * s, mouthY, 12 * s, 2.6 * s);
  } else if (mood === "scared") {
    ctx.fillStyle = "#6e2a2a";
    ctx.beginPath(); ctx.ellipse(headX, mouthY + 2 * s, 4.4 * s, 5.6 * s, 0, 0, Math.PI * 2); ctx.fill();
  } else if (mood === "cry" || mood === "moved") {
    ctx.strokeStyle = "#8a4a3a"; ctx.lineWidth = 2.4 * s;
    ctx.beginPath(); ctx.arc(headX, mouthY + 6 * s, 5.5 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    if (talkOpen > 0) { ctx.fillStyle = "#7a3a34"; ctx.beginPath(); ctx.ellipse(headX, mouthY + 3 * s, 3.4 * s, 3 * s * talkOpen, 0, 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.strokeStyle = "#9a4a3c"; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.arc(headX, mouthY - 2 * s, 6 * s, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    if (talkOpen > 0) { ctx.fillStyle = "#8a3a34"; ctx.beginPath(); ctx.ellipse(headX, mouthY + 2.4 * s, 3.6 * s, 3.4 * s * talkOpen, 0, 0, Math.PI * 2); ctx.fill(); }
  }
}

const TV_ACTOR_LOOKS: readonly [{ clothes: string; hair: string }, { clothes: string; hair: string }][] = [
  [{ clothes: "#e07a3f", hair: "#3a2a1c" }, { clothes: "#c95f9e", hair: "#5a3a22" }],
  [{ clothes: "#4a4458", hair: "#1c1a26" }, { clothes: "#7a6a8a", hair: "#2c2438" }],
  [{ clothes: "#46586e", hair: "#2c3646" }, { clothes: "#7a5a68", hair: "#4a3220" }],
  [{ clothes: "#5b7fa6", hair: "#33241a" }, { clothes: "#e58aa5", hair: "#6e3a22" }],
  [{ clothes: "#8a4fc9", hair: "#241432" }, { clothes: "#e56b8c", hair: "#7a4a2b" }],
  [{ clothes: "#8a3b2e", hair: "#1f160f" }, { clothes: "#c9859b", hair: "#2c1c12" }],
  [{ clothes: "#3f7f9e", hair: "#2c2c34" }, { clothes: "#e0a458", hair: "#5a3a22" }],
  [{ clothes: "#5b7fa6", hair: "#4a4a52" }, { clothes: "#8fb2cc", hair: "#3a2a1c" }],
  [{ clothes: "#3fa7c9", hair: "#2c3646" }, { clothes: "#f2c14e", hair: "#6e3a22" }],
  [{ clothes: "#5c9463", hair: "#3a2a1c" }, { clothes: "#a8c3a0", hair: "#4a3220" }],
  [{ clothes: "#274b73", hair: "#1c1c22" }, { clothes: "#c94f4f", hair: "#33241a" }],
  [{ clothes: "#e58aa5", hair: "#3a2a1c" }, { clothes: "#f5d67b", hair: "#5a3a22" }],
  [{ clothes: "#e8a93d", hair: "#3a2a1c" }, { clothes: "#7dd87d", hair: "#6e3a22" }],
  [{ clothes: "#3a2a4d", hair: "#1c1426" }, { clothes: "#8a6fc9", hair: "#4a2c3a" }],
  [{ clothes: "#c94f4f", hair: "#1c1c22" }, { clothes: "#4a7d4f", hair: "#33241a" }],
  [{ clothes: "#2a6f97", hair: "#24303a" }, { clothes: "#3fa7c9", hair: "#3a2a1c" }],
  [{ clothes: "#fff8ec", hair: "#3a2a1c" }, { clothes: "#e07a3f", hair: "#5a3a22" }],
  [{ clothes: "#6fb3d9", hair: "#2c3646" }, { clothes: "#f7d774", hair: "#6e3a22" }],
];

/** The two performers, walking in, turning to each other and acting the scene. */
function drawTvActors(ctx: Ctx, w: number, h: number, tt: number, channel: number) {
  if (channel === 0) return; // 酷播 is the app home screen, no stage
  const mood = TV_CHANNELS[channel]?.mood ?? "smile";
  const looks = TV_ACTOR_LOOKS[channel] ?? TV_ACTOR_LOOKS[0]!;
  const u = h / 182;
  const ground = h * 0.9;
  // stage light that follows the mood
  const lightColor = mood === "scared" ? "rgba(120,130,200,0.20)" : mood === "love" || mood === "star" ? "rgba(255,180,200,0.22)" : "rgba(255,240,200,0.18)";
  const pool = ctx.createRadialGradient(w / 2, h * 0.62, 10 * u, w / 2, h * 0.62, w * 0.42);
  pool.addColorStop(0, lightColor); pool.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = pool; ctx.fillRect(0, 0, w, h);
  // they walk towards each other, meet, turn and talk, in a slow loop
  const cycle = (tt % 16) / 16;
  const meet = Math.min(1, cycle / 0.22);
  const apart = cycle > 0.86 ? (cycle - 0.86) / 0.14 : 0;
  const closeness = meet * (1 - apart);
  const gap = (0.34 - 0.17 * closeness) * w;
  const walking = closeness < 0.98 ? 1 : 0;
  const lineIndex = Math.floor(tt / 3.6);
  const talkingA = lineIndex % 2 === 0;
  drawTvActor(ctx, w / 2 - gap / 2, ground, u * 0.76, tt, {
    mood, skin: "#f2c9a4", hair: looks[0].hair, clothes: looks[0].clothes,
    talking: talkingA, flip: false, walk: walking, phase: 0,
  });
  drawTvActor(ctx, w / 2 + gap / 2, ground, u * 0.73, tt, {
    mood, skin: "#f7d3ae", hair: looks[1].hair, clothes: looks[1].clothes, skirt: true,
    talking: !talkingA, flip: true, walk: walking, phase: 2.1,
  });
  if (mood === "love" || mood === "star") {
    heartShape(ctx, w / 2, h * 0.42 + Math.sin(tt * 2.4) * 4 * u, 11 * u * (1 + 0.12 * Math.sin(tt * 4.8)), "#e56b8c");
  }
}

/** Draws one channel. `channel` is an index into TV_CHANNELS; out-of-range wraps to 酷播. */
export function drawTvScreen(
  ctx: CanvasRenderingContext2D, w: number, h: number, t: number, channel: number, playing: boolean,
) {
  const tt = playing ? t : 0;
  const i = channel >= 0 && channel < SCENES.length ? channel : 0;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  SCENES[i]!(ctx, w, h, tt);
  drawTvActors(ctx, w, h, tt, i);
  const u = h / 182;
  // a soft vignette, so the picture feels like a screen and not a poster
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.62);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.2)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  // dramas and films get letterbox bars
  const cinema = i >= 1 && i <= 7;
  if (cinema) {
    ctx.fillStyle = "#0d0d12";
    ctx.fillRect(0, 0, w, h * 0.045);
    ctx.fillRect(0, h * 0.955, w, h * 0.045);
  }
  // subtitles, a new line every few seconds (the news has its ticker instead)
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date());
  const lines = i === 10 ? [] : tvEpisode(i, todayKey).lines; // news keeps its ticker
  if (lines && lines.length) {
    const lineAt = Math.floor(tt / 3.6);
    const cast = ["男主", "女主", "男二", "女二"] as const;
    const line = `${cast[lineAt % cast.length]}：${lines[lineAt % lines.length]!}`;
    ctx.font = `700 ${13.5 * u}px ${FONT}`;
    const tw = ctx.measureText(line).width;
    const sy = cinema ? h * 0.955 - 26 * u : i === 0 ? h * 0.845 : h - 27 * u;
    ctx.fillStyle = "rgba(10,10,16,0.58)";
    rr(ctx, w / 2 - tw / 2 - 10 * u, sy, tw + 20 * u, 21 * u, 6 * u);
    ctx.fill();
    txt(ctx, line, w / 2 - tw / 2, sy + 15 * u, 13.5 * u, "#ffffff", 700);
  }
  // channel bug, top-left (酷播 already carries its own logo)
  if (i !== 0) {
    const label = `${TV_CHANNELS[i]!.name} · ${TV_CHANNELS[i]!.show}`;
    ctx.font = `800 ${13 * u}px ${FONT}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(20,22,32,0.55)";
    rr(ctx, 10 * u, 9 * u, tw + 34 * u, 22 * u, 11 * u);
    ctx.fill();
    circle(ctx, 21 * u, 20 * u, 4.5 * u, TV_CHANNELS[i]!.color);
    txt(ctx, label, 30 * u, 24.5 * u, 13 * u, "#ffffff", 800);
  }
  if (!playing) {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, w, h);
    playTriangle(ctx, w / 2, h / 2, h * 0.22, "#ffffff");
  }
}
