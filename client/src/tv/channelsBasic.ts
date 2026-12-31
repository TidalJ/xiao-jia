import { FONT, circle, grad, rr, txt, type Ctx } from "./helpers";

/* ---------------- 2-4 · the original three films ---------------- */

export function drawStarCabin(ctx: Ctx, w: number, h: number, tt: number) {
  grad(ctx, w, h, [[0, "#1d2a4a"], [1, "#4a5a8a"]]);
  for (let i = 0; i < 60; i++) {
    const x = ((i * 53) % w + tt * (4 + (i % 5))) % w;
    const y = (i * 37) % (h * 0.7);
    ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(tt * 3 + i)})`;
    ctx.fillRect(x, y, 2, 2);
  }
  circle(ctx, w * 0.78, h * 0.28, h * 0.11, "#f5d67b");
  ctx.fillStyle = "#2e3a5c";
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w * 0.3, h * 0.55);
  ctx.lineTo(w * 0.55, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#b98d5a";
  ctx.fillRect(w * 0.42, h * 0.72, w * 0.16, h * 0.2);
  ctx.fillStyle = "#ffd97b";
  ctx.fillRect(w * 0.47, h * 0.78, w * 0.06, h * 0.08);
}

export function drawBeach(ctx: Ctx, w: number, h: number, tt: number) {
  grad(ctx, w, h, [[0, "#aee3f5"], [0.55, "#eaf9ff"], [0.56, "#3fa7c9"], [1, "#2a7fa8"]]);
  circle(ctx, w * 0.2, h * 0.22, h * 0.12, "#f7b733");
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 3;
  for (let r = 0; r < 4; r++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = h * (0.62 + r * 0.1) + Math.sin(x / 28 + tt * 2.4 + r) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const bx = ((tt * 26) % (w + 80)) - 40;
  ctx.fillStyle = "#c96f35";
  ctx.beginPath();
  ctx.moveTo(bx, h * 0.6);
  ctx.lineTo(bx + 44, h * 0.6);
  ctx.lineTo(bx + 34, h * 0.68);
  ctx.lineTo(bx + 10, h * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(bx + 22, h * 0.6);
  ctx.lineTo(bx + 22, h * 0.42);
  ctx.lineTo(bx + 40, h * 0.6);
  ctx.closePath();
  ctx.fill();
}

export function drawForestTea(ctx: Ctx, w: number, h: number, tt: number) {
  grad(ctx, w, h, [[0, "#dff2d8"], [1, "#93ad8a"]]);
  for (let i = 0; i < 7; i++) {
    const x = (i / 6) * w + Math.sin(tt * 0.8 + i) * 4;
    ctx.fillStyle = "#5a4632";
    ctx.fillRect(x - 4, h * 0.55, 8, h * 0.45);
    circle(ctx, x, h * 0.42, h * 0.2, i % 2 ? "#4a7d4f" : "#5c9463");
  }
  ctx.fillStyle = "#fff8ec";
  ctx.fillRect(w * 0.38, h * 0.78, w * 0.24, h * 0.05);
  ctx.fillStyle = "#e58aa5";
  ctx.beginPath();
  ctx.arc(w * 0.46, h * 0.74, h * 0.045, 0, Math.PI * 2);
  ctx.arc(w * 0.55, h * 0.74, h * 0.045, 0, Math.PI * 2);
  ctx.fill();
}

/* ---------------- 5 · 新聞台 ---------------- */

export function drawNews(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#274b73"], [1, "#16283f"]]);
  // backdrop screen with a skyline
  ctx.fillStyle = "#8fb8dd";
  rr(ctx, w * 0.16, h * 0.1, w * 0.68, h * 0.52, 8 * u);
  ctx.fill();
  ctx.save();
  rr(ctx, w * 0.16, h * 0.1, w * 0.68, h * 0.52, 8 * u);
  ctx.clip();
  circle(ctx, w * 0.72, h * 0.24, h * 0.07, "#f7d774");
  ctx.fillStyle = "#3d5a7a";
  for (let i = 0; i < 9; i++) {
    const bw = w * 0.07, bh = h * (0.16 + ((i * 29) % 20) / 100);
    ctx.fillRect(w * 0.18 + i * w * 0.075, h * 0.62 - bh, bw, bh);
  }
  ctx.fillStyle = "rgba(255,240,180,0.9)";
  for (let i = 0; i < 40; i++) {
    if (Math.sin(tt * 1.5 + i * 2.7) > -0.2) {
      ctx.fillRect(w * 0.19 + ((i * 47) % 62) / 100 * w, h * 0.34 + ((i * 31) % 24) / 100 * h, 3 * u, 4 * u);
    }
  }
  ctx.restore();
  // anchors behind the desk
  for (const [cx, hair, suit] of [[0.42, "#4a3220", "#2e3a5c"], [0.58, "#7a4a2b", "#8a3b4f"]] as const) {
    const bob = Math.sin(tt * 1.6 + cx * 10) * 1.5 * u;
    circle(ctx, w * cx, h * 0.66 + bob, h * 0.085, "#f2c9a4");
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(w * cx, h * 0.645 + bob, h * 0.088, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.moveTo(w * cx - w * 0.055, h * 0.86);
    ctx.quadraticCurveTo(w * cx, h * 0.7 + bob, w * cx + w * 0.055, h * 0.86);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#d9e4ee";
  ctx.beginPath();
  ctx.moveTo(w * 0.24, h * 0.86);
  ctx.lineTo(w * 0.76, h * 0.86);
  ctx.lineTo(w * 0.7, h * 0.74);
  ctx.lineTo(w * 0.3, h * 0.74);
  ctx.closePath();
  ctx.fill();
  // LIVE pill
  if (Math.sin(tt * 3) > -0.6) {
    ctx.fillStyle = "#c94f4f";
    rr(ctx, w * 0.885, h * 0.07, 52 * u, 20 * u, 6 * u);
    ctx.fill();
    txt(ctx, "LIVE", w * 0.885 + 9 * u, h * 0.07 + 15 * u, 13 * u, "#ffffff", 800);
  }
  // scrolling ticker
  ctx.fillStyle = "#b23a3a";
  ctx.fillRect(0, h * 0.88, w, h * 0.12);
  const line = "阿德萊德今日晴朗 · 海邊風大，記得帶外套 · 週末市集照常開放 · libie 在家睡午覺 · ";
  ctx.font = `700 ${15 * u}px ${FONT}`;
  const lw = ctx.measureText(line).width;
  const off = (tt * 55 * u) % lw;
  ctx.fillStyle = "#ffffff";
  for (let x = -off; x < w; x += lw) ctx.fillText(line, x, h * 0.88 + 16.5 * u);
}

/* ---------------- 6 · 綜藝台 ---------------- */

export function drawVariety(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#3b2a63"], [1, "#241a42"]]);
  // sweeping spotlights
  for (let i = 0; i < 3; i++) {
    const sx = w * (0.25 + i * 0.25);
    const tx = sx + Math.sin(tt * 0.9 + i * 2.1) * w * 0.16;
    const g = ctx.createLinearGradient(sx, 0, tx, h);
    g.addColorStop(0, "rgba(255,240,180,0.5)");
    g.addColorStop(1, "rgba(255,240,180,0.02)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx - 6 * u, 0);
    ctx.lineTo(sx + 6 * u, 0);
    ctx.lineTo(tx + w * 0.09, h * 0.92);
    ctx.lineTo(tx - w * 0.09, h * 0.92);
    ctx.closePath();
    ctx.fill();
  }
  // stage floor
  ctx.fillStyle = "#5b4390";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.94, w * 0.42, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // curtains
  for (const side of [0, 1]) {
    ctx.fillStyle = "#a83a52";
    ctx.beginPath();
    const x0 = side ? w : 0, dir = side ? -1 : 1;
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + dir * w * 0.13, 0);
    ctx.quadraticCurveTo(x0 + dir * w * 0.05, h * 0.5, x0 + dir * w * 0.1, h);
    ctx.lineTo(x0, h);
    ctx.closePath();
    ctx.fill();
  }
  // star + mic stand centre stage
  const sy = h * 0.42 + Math.sin(tt * 2.2) * 4 * u;
  ctx.fillStyle = "#f5d67b";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + Math.sin(tt * 1.4) * 0.12;
    const r = (i % 2 ? 13 : 30) * u;
    const x = w / 2 + Math.cos(a) * r, y = sy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#d9d3e8";
  ctx.lineWidth = 3 * u;
  ctx.beginPath();
  ctx.moveTo(w / 2 + 34 * u, h * 0.55);
  ctx.lineTo(w / 2 + 34 * u, h * 0.9);
  ctx.stroke();
  circle(ctx, w / 2 + 34 * u, h * 0.52, 8 * u, "#2e2a3d");
  // confetti
  const colors = ["#e58aa5", "#f5d67b", "#8fb2cc", "#a8c3a0", "#fb923c"];
  for (let i = 0; i < 36; i++) {
    const x = ((i * 83) % 100) / 100 * w + Math.sin(tt * 2 + i) * 6 * u;
    const y = (((i * 47) % 100) / 100 * h + tt * (14 + (i % 4) * 5) * u) % h;
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tt * 2 + i);
    ctx.fillRect(-3 * u, -2 * u, 6 * u, 4 * u);
    ctx.restore();
  }
  txt(ctx, "週末大笑場", w / 2 - 52 * u, h * 0.86, 19 * u, "#ffffff", 800);
}

/* ---------------- 7 · 動畫台 ---------------- */

export function drawCartoon(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#bfe6f7"], [0.62, "#eaf9ff"], [0.63, "#a8d89a"], [1, "#7cb56e"]]);
  circle(ctx, w * 0.86, h * 0.18, h * 0.09, "#f7b733");
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  for (let i = 0; i < 3; i++) {
    const cx = (((i * 0.37 + tt * 0.014) % 1.15) - 0.07) * w;
    const cy = h * (0.14 + i * 0.1);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 30 * u, 11 * u, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 18 * u, cy + 3 * u, 20 * u, 9 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // flowers
  for (let i = 0; i < 14; i++) {
    const x = ((i * 71) % 100) / 100 * w;
    const y = h * (0.78 + ((i * 29) % 18) / 100);
    circle(ctx, x, y, 3.5 * u, ["#e58aa5", "#f5d67b", "#ffffff"][i % 3]!);
  }
  // libie bouncing along
  const bounce = Math.abs(Math.sin(tt * 3.2));
  const cx = w * 0.5 + Math.sin(tt * 0.55) * w * 0.2;
  const cy = h * 0.78 - bounce * h * 0.13;
  ctx.fillStyle = "rgba(60,90,50,0.25)";
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.845, (30 - bounce * 9) * u, 6 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  // tail
  ctx.strokeStyle = "#e8b26a";
  ctx.lineWidth = 7 * u;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 26 * u, cy + 8 * u);
  ctx.quadraticCurveTo(cx - 46 * u, cy - 6 * u + Math.sin(tt * 5) * 5 * u, cx - 42 * u, cy - 26 * u);
  ctx.stroke();
  // body + head (golden shaded longhair)
  ctx.fillStyle = "#f0c184";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8 * u, 30 * u, 21 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#e8b26a";
    ctx.beginPath();
    ctx.moveTo(cx + 16 * u + s * 15 * u, cy - 24 * u);
    ctx.lineTo(cx + 16 * u + s * 19 * u, cy - 42 * u);
    ctx.lineTo(cx + 16 * u + s * 4 * u, cy - 33 * u);
    ctx.closePath();
    ctx.fill();
  }
  circle(ctx, cx + 16 * u, cy - 14 * u, 21 * u, "#f6d3a0");
  circle(ctx, cx + 9 * u, cy - 16 * u, 2.6 * u, "#433b31");
  circle(ctx, cx + 23 * u, cy - 16 * u, 2.6 * u, "#433b31");
  circle(ctx, cx + 16 * u, cy - 9 * u, 2.4 * u, "#e58aa5");
  ctx.strokeStyle = "#433b31";
  ctx.lineWidth = 1.6 * u;
  ctx.beginPath();
  ctx.arc(cx + 16 * u, cy - 8 * u, 5 * u, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // butterfly libie is chasing
  const bx = cx + 52 * u + Math.sin(tt * 2.6) * 14 * u;
  const by = cy - 44 * u + Math.cos(tt * 3.4) * 10 * u;
  const flap = Math.abs(Math.sin(tt * 14)) * 0.7 + 0.3;
  ctx.fillStyle = "#e58aa5";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(bx + s * 7 * u * flap, by, 8 * u * flap, 5.5 * u, s * -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  circle(ctx, bx, by, 2.4 * u, "#433b31");
}

/* ---------------- 8 · 音樂台 ---------------- */

export function drawMusic(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#241d3d"], [1, "#171226"]]);
  // marquee bulbs
  for (let i = 0; i < 16; i++) {
    const on = Math.sin(tt * 4 + i * 1.7) > 0;
    circle(ctx, w * (0.04 + i * 0.061), h * 0.07, 3.2 * u, on ? "#f5d67b" : "rgba(245,214,123,0.25)");
  }
  // spinning vinyl
  const vx = w * 0.3, vy = h * 0.52, vr = h * 0.3;
  circle(ctx, vx, vy, vr, "#141118");
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.4 * u;
  for (const r of [0.82, 0.66, 0.5]) {
    ctx.beginPath();
    ctx.arc(vx, vy, vr * r, 0, Math.PI * 2);
    ctx.stroke();
  }
  circle(ctx, vx, vy, vr * 0.34, "#e58aa5");
  circle(ctx, vx, vy, 3.5 * u, "#fff8ec");
  const a = tt * 1.8;
  circle(ctx, vx + Math.cos(a) * vr * 0.72, vy + Math.sin(a) * vr * 0.72, 4 * u, "rgba(255,255,255,0.75)");
  // equalizer
  const bars = 11;
  for (let i = 0; i < bars; i++) {
    const bh = h * (0.14 + 0.3 * Math.abs(Math.sin(tt * 2.6 + i * 0.9)));
    const x = w * 0.56 + i * w * 0.036;
    ctx.fillStyle = ["#8a6fc9", "#e58aa5", "#f5d67b", "#8fb2cc"][i % 4]!;
    rr(ctx, x, h * 0.84 - bh, w * 0.024, bh, 3 * u);
    ctx.fill();
  }
  // floating notes
  ctx.fillStyle = "rgba(255,248,236,0.9)";
  for (let i = 0; i < 5; i++) {
    const x = w * (0.58 + i * 0.085) + Math.sin(tt * 1.7 + i * 2) * 5 * u;
    const y = h * 0.42 - ((tt * 12 * u + i * 26 * u) % (h * 0.3));
    txt(ctx, i % 2 ? "♫" : "♪", x, y, 20 * u, "rgba(255,248,236,0.9)", 700);
  }
  txt(ctx, "晚安音樂會", w * 0.56, h * 0.94, 16 * u, "#ffffff", 800);
}

