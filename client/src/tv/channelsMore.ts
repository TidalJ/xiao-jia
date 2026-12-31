import { circle, grad, rr, txt, type Ctx } from "./helpers";

/* ---------------- 9 · 體育台 ---------------- */

export function drawSports(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  // crowd
  ctx.fillStyle = "#2e3a5c";
  ctx.fillRect(0, 0, w, h * 0.16);
  for (let i = 0; i < 90; i++) {
    const x = ((i * 37) % 100) / 100 * w;
    const y = h * 0.03 + ((i * 23) % 10) / 100 * h + Math.abs(Math.sin(tt * 3 + i)) * 2 * u;
    circle(ctx, x, y, 2.6 * u, ["#e58aa5", "#f5d67b", "#8fb2cc", "#f2c9a4"][i % 4]!);
  }
  // pitch stripes
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? "#4a8a4f" : "#549a59";
    ctx.fillRect((i * w) / 8, h * 0.16, w / 8, h * 0.84);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.16);
  ctx.lineTo(w / 2, h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.58, h * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(-2, h * 0.36, w * 0.13, h * 0.44);
  ctx.strokeRect(w * 0.87, h * 0.36, w * 0.13 + 2, h * 0.44);
  // ball on a looping run
  const prog = (tt * 0.11) % 1;
  const bx = w * (0.1 + 0.8 * (prog < 0.5 ? prog * 2 : 2 - prog * 2));
  const by = h * 0.58 + Math.sin(tt * 1.9) * h * 0.2 - Math.abs(Math.sin(tt * 6)) * 6 * u;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(bx, by + 13 * u, 11 * u, 3.5 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, bx, by, 11 * u, "#ffffff");
  ctx.fillStyle = "#2e2a3d";
  for (let i = 0; i < 5; i++) {
    const a = tt * 4 + (i * Math.PI * 2) / 5;
    circle(ctx, bx + Math.cos(a) * 6 * u, by + Math.sin(a) * 6 * u, 2.8 * u, "#2e2a3d");
  }
  // score bug
  ctx.fillStyle = "rgba(20,22,32,0.82)";
  rr(ctx, w * 0.735, h * 0.2, 128 * u, 24 * u, 7 * u);
  ctx.fill();
  txt(ctx, "主隊 2 : 1 客隊", w * 0.735 + 11 * u, h * 0.2 + 17 * u, 14 * u, "#ffffff", 800);
}

/* ---------------- 10 · 紀錄片 ---------------- */

export function drawDeepSea(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#2a6f97"], [1, "#0d2f47"]]);
  // light rays
  ctx.fillStyle = "rgba(190,230,250,0.13)";
  for (let i = 0; i < 4; i++) {
    const x = w * (0.14 + i * 0.24) + Math.sin(tt * 0.5 + i) * 8 * u;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 26 * u, 0);
    ctx.lineTo(x + 62 * u, h);
    ctx.lineTo(x + 6 * u, h);
    ctx.closePath();
    ctx.fill();
  }
  // fish, both directions
  const fish = (x: number, y: number, s: number, dir: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, 17 * u * s, 7.5 * u * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - dir * 15 * u * s, y);
    ctx.lineTo(x - dir * 26 * u * s, y - 8 * u * s);
    ctx.lineTo(x - dir * 26 * u * s, y + 8 * u * s);
    ctx.closePath();
    ctx.fill();
    circle(ctx, x + dir * 10 * u * s, y - 1.5 * u * s, 1.8 * u * s, "#0d2f47");
  };
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? -1 : 1;
    const speed = 16 + (i % 3) * 7;
    const span = w + 90 * u;
    const raw = (tt * speed * u + i * span * 0.31) % span;
    const x = dir > 0 ? raw - 45 * u : w + 45 * u - raw;
    const y = h * (0.24 + i * 0.11) + Math.sin(tt * 1.6 + i * 2) * 5 * u;
    fish(x, y, 0.75 + (i % 3) * 0.3, dir, ["#f2c14e", "#e58aa5", "#8fd0e8"][i % 3]!);
  }
  // bubbles
  ctx.strokeStyle = "rgba(220,245,255,0.75)";
  ctx.lineWidth = 1.4 * u;
  for (let i = 0; i < 16; i++) {
    const x = ((i * 59) % 100) / 100 * w + Math.sin(tt * 2 + i) * 3 * u;
    const y = h - (((i * 41) % 100) / 100 * h + tt * (16 + (i % 4) * 6) * u) % h;
    ctx.beginPath();
    ctx.arc(x, y, (2 + (i % 3)) * u, 0, Math.PI * 2);
    ctx.stroke();
  }
  // seaweed + sand
  ctx.fillStyle = "#d9c08a";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 1.04, w * 0.62, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3f8a5f";
  ctx.lineWidth = 4.5 * u;
  ctx.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const x = w * (0.06 + i * 0.15);
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.quadraticCurveTo(x + Math.sin(tt * 1.3 + i) * 9 * u, h * 0.88, x + Math.sin(tt * 1.3 + i + 1) * 13 * u, h * 0.78);
    ctx.stroke();
  }
}

/* ---------------- 11 · 美食台 ---------------- */

export function drawFood(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#fdeed3"], [1, "#f7dcb4"]]);
  // hanging lamps
  for (const lx of [0.22, 0.5, 0.78]) {
    ctx.strokeStyle = "#b98d5a";
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(w * lx, 0);
    ctx.lineTo(w * lx, h * 0.13);
    ctx.stroke();
    ctx.fillStyle = "#e07a3f";
    ctx.beginPath();
    ctx.moveTo(w * lx - 17 * u, h * 0.2);
    ctx.lineTo(w * lx + 17 * u, h * 0.2);
    ctx.lineTo(w * lx + 8 * u, h * 0.12);
    ctx.lineTo(w * lx - 8 * u, h * 0.12);
    ctx.closePath();
    ctx.fill();
    circle(ctx, w * lx, h * 0.215, 4.5 * u, "#ffd97b");
  }
  // counter
  ctx.fillStyle = "#c98a5a";
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
  ctx.fillStyle = "#b3794a";
  ctx.fillRect(0, h * 0.8, w, 5 * u);
  // pot with a rattling lid
  const px = w * 0.5, py = h * 0.8;
  const rattle = Math.abs(Math.sin(tt * 7)) * 2.2 * u;
  ctx.fillStyle = "#8a4f30";
  rr(ctx, px - 52 * u, py - 44 * u, 104 * u, 44 * u, 9 * u);
  ctx.fill();
  ctx.fillStyle = "#a8643c";
  rr(ctx, px - 52 * u, py - 44 * u, 104 * u, 11 * u, 5 * u);
  ctx.fill();
  ctx.fillStyle = "#6e3f24";
  ctx.beginPath();
  ctx.ellipse(px, py - 46 * u - rattle, 46 * u, 11 * u, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  circle(ctx, px, py - 58 * u - rattle, 5.5 * u, "#433b31");
  // steam
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3.5 * u;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const sx = px + (i - 1) * 26 * u;
    ctx.beginPath();
    for (let s = 0; s <= 10; s++) {
      const y = py - 62 * u - s * 4.6 * u;
      const x = sx + Math.sin(tt * 2.4 + i * 2 + s * 0.55) * 5 * u;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // ingredient bowls
  const bowls: [number, string][] = [[0.16, "#cf4b35"], [0.84, "#6fa45c"]];
  for (const [bx, color] of bowls) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(w * bx, h * 0.8, 30 * u, 9 * u, 0, 0, Math.PI);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      circle(ctx, w * bx + (i - 2) * 10 * u, h * 0.775 - (i % 2) * 4 * u, 6 * u, color);
    }
  }
  txt(ctx, "廚房小教室", w * 0.5 - 46 * u, h * 0.94, 17 * u, "#ffffff", 800);
}

/* ---------------- 12 · 天氣台 ---------------- */

export function drawWeather(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#7ec3e8"], [1, "#d8f0fb"]]);
  // sun with slow rays
  const sx = w * 0.2, sy = h * 0.3;
  ctx.strokeStyle = "rgba(247,183,51,0.75)";
  ctx.lineWidth = 4 * u;
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + tt * 0.15;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * h * 0.13, sy + Math.sin(a) * h * 0.13);
    ctx.lineTo(sx + Math.cos(a) * h * 0.175, sy + Math.sin(a) * h * 0.175);
    ctx.stroke();
  }
  circle(ctx, sx, sy, h * 0.105, "#f7b733");
  // drifting rain cloud
  const cx = w * 0.72 + Math.sin(tt * 0.4) * 10 * u;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.3, 44 * u, 17 * u, 0, 0, Math.PI * 2);
  ctx.ellipse(cx - 26 * u, h * 0.34, 28 * u, 13 * u, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 27 * u, h * 0.34, 30 * u, 14 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5b9bc4";
  ctx.lineWidth = 2.6 * u;
  for (let i = 0; i < 7; i++) {
    const rx = cx - 36 * u + i * 12 * u;
    const ry = h * 0.42 + ((tt * 46 * u + i * 13 * u) % (h * 0.16));
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 3 * u, ry + 9 * u);
    ctx.stroke();
  }
  txt(ctx, "24°", w * 0.13, h * 0.72, 44 * u, "#274b73", 800);
  txt(ctx, "阿德萊德 · 晴時多雲", w * 0.13, h * 0.83, 14.5 * u, "#3d5a7a", 700);
  // the week ahead
  const days: [string, number][] = [["一", 24], ["二", 26], ["三", 22], ["四", 25], ["五", 27]];
  days.forEach(([d, temp], i) => {
    const x = w * 0.52 + i * w * 0.095;
    const bh = (temp - 16) * 2.4 * u;
    ctx.fillStyle = i === 0 ? "#f97316" : "rgba(91,155,196,0.55)";
    rr(ctx, x, h * 0.86 - bh, w * 0.055, bh, 4 * u);
    ctx.fill();
    txt(ctx, `${temp}°`, x - 1 * u, h * 0.86 - bh - 5 * u, 11.5 * u, "#274b73", 800);
    txt(ctx, d, x + 4 * u, h * 0.95, 12.5 * u, "#3d5a7a", 700);
  });
}


export function drawModern(ctx: Ctx, w: number, h: number, tt: number) {
  const u = h / 182;
  grad(ctx, w, h, [[0, "#1f2c47"], [0.75, "#3d5578"], [1, "#5d7d9e"]]);
  // skyline
  const towers: [number, number, number][] = [
    [0.02, 0.34, 0.1], [0.13, 0.52, 0.09], [0.23, 0.4, 0.11], [0.35, 0.62, 0.1],
    [0.46, 0.46, 0.09], [0.56, 0.58, 0.11], [0.68, 0.38, 0.09], [0.78, 0.55, 0.1], [0.89, 0.44, 0.1],
  ];
  towers.forEach(([tx, th, tw], bi) => {
    ctx.fillStyle = bi % 2 ? "#2a3a56" : "#24334d";
    ctx.fillRect(w * tx, h * (0.86 - th), w * tw, h * th);
    for (let r = 0; r < 7; r++) {
      for (let cix = 0; cix < 3; cix++) {
        const lit = Math.sin(bi * 7.3 + r * 2.9 + cix * 5.1 + Math.floor(tt * 0.4)) > -0.25;
        ctx.fillStyle = lit ? "rgba(255,217,123,0.92)" : "rgba(160,190,220,0.28)";
        ctx.fillRect(w * tx + (cix + 0.6) * w * tw * 0.28, h * (0.86 - th) + (r + 0.7) * h * th * 0.125, w * tw * 0.16, h * 0.026);
      }
    }
  });
  // neon sign
  const glow = 0.72 + 0.28 * Math.sin(tt * 5);
  ctx.fillStyle = `rgba(229,107,140,${glow})`;
  rr(ctx, w * 0.575, h * 0.34, 52 * u, 21 * u, 5 * u);
  ctx.fill();
  txt(ctx, "心跳", w * 0.575 + 9 * u, h * 0.34 + 15.5 * u, 14 * u, "#ffffff", 800);
  // street with passing car lights
  ctx.fillStyle = "#1b2638";
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2.4 * u;
  ctx.setLineDash([16 * u, 13 * u]);
  ctx.lineDashOffset = -tt * 90 * u;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.93);
  ctx.lineTo(w, h * 0.93);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 3; i++) {
    const dir = i % 2 ? -1 : 1;
    const span = w + 90 * u;
    const raw = (tt * (95 + i * 35) * u + i * span * 0.37) % span;
    const cx = dir > 0 ? raw - 45 * u : w + 45 * u - raw;
    const cy = h * (i % 2 ? 0.965 : 0.9);
    ctx.fillStyle = ["#e58aa5", "#8fb2cc", "#f5d67b"][i]!;
    rr(ctx, cx - 21 * u, cy - 8 * u, 42 * u, 11 * u, 5 * u);
    ctx.fill();
    rr(ctx, cx - 12 * u, cy - 15 * u, 24 * u, 9 * u, 4 * u);
    ctx.fill();
    circle(ctx, cx + dir * 22 * u, cy - 3 * u, 3.4 * u, "#fff3d6");
    circle(ctx, cx - 13 * u, cy + 3.5 * u, 4.4 * u, "#141c2a");
    circle(ctx, cx + 13 * u, cy + 3.5 * u, 4.4 * u, "#141c2a");
  }
  // an elevated train glides across the skyline
  const elX = ((tt * 0.055) % 1.45 - 0.22) * w;
  ctx.fillStyle = "rgba(20,28,42,0.9)";
  ctx.fillRect(0, h * 0.3, w, 3.5 * u);
  ctx.fillStyle = "#dfe9f2";
  rr(ctx, elX, h * 0.235, w * 0.3, h * 0.062, 6 * u);
  ctx.fill();
  ctx.fillStyle = "#3f7f9e";
  ctx.fillRect(elX, h * 0.272, w * 0.3, h * 0.014);
  ctx.fillStyle = "#ffd97b";
  for (let i = 0; i < 5; i++) ctx.fillRect(elX + w * (0.025 + i * 0.058), h * 0.245, w * 0.04, h * 0.02);
  // traffic light at the corner
  ctx.fillStyle = "#141c2a";
  rr(ctx, w * 0.93, h * 0.62, 15 * u, 42 * u, 4 * u);
  ctx.fill();
  const phase = Math.floor(tt * 0.45) % 3;
  ["#e56b6b", "#f5d67b", "#7dd87d"].forEach((c, i) => {
    circle(ctx, w * 0.93 + 7.5 * u, h * 0.62 + (8 + i * 13) * u, 4.4 * u, i === phase ? c : "rgba(255,255,255,0.14)");
  });
  txt(ctx, "城市心跳", w * 0.06, h * 0.14, 16 * u, "#ffffff", 800);
}

