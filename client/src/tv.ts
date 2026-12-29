/* ------------------------------------------------------------------ */
/* The living-room TV: eighteen channels, each with its own little    */
/* animated picture and a mood the watchers react with. 酷播 is        */
/* channel 1, then the drama genres, then the rest; the three films    */
/* that used to be the whole TV are 電影台 / 旅遊台 / 生活台.         */
/* Drawn on canvas, so the same picture shows on the 3D TV screen     */
/* and in the remote-control panel.                                   */
/* ------------------------------------------------------------------ */

/** How watching this channel feels; the two on the sofa react with it. */
export type TvMood = "laugh" | "cry" | "scared" | "love" | "star" | "moved" | "excited" | "smile" | "calm" | "focus";

export interface TvChannel {
  /** Channel name, e.g. 酷播. */
  name: string;
  /** What is on right now. */
  show: string;
  /** Colour of the dot beside the channel in the panel. */
  color: string;
  mood: TvMood;
}

export const TV_CHANNELS: readonly TvChannel[] = [
  { name: "酷播", show: "熱播劇場", color: "#f97316", mood: "smile" },
  { name: "恐怖劇", show: "午夜小屋", color: "#4a4458", mood: "scared" },
  { name: "虐心劇", show: "錯過的約定", color: "#7a8ba8", mood: "cry" },
  { name: "言情劇", show: "心動信號", color: "#e58aa5", mood: "love" },
  { name: "偶像劇", show: "閃亮舞台", color: "#c95f9e", mood: "star" },
  { name: "古代劇", show: "長安月", color: "#b3543f", mood: "moved" },
  { name: "現代劇", show: "城市心跳", color: "#3f7f9e", mood: "smile" },
  { name: "電影台", show: "星空小屋", color: "#5b7fa6", mood: "calm" },
  { name: "旅遊台", show: "海邊假期", color: "#3fa7c9", mood: "smile" },
  { name: "生活台", show: "森林茶會", color: "#5c9463", mood: "calm" },
  { name: "新聞台", show: "阿德萊德晚間新聞", color: "#c94f4f", mood: "focus" },
  { name: "綜藝台", show: "週末大笑場", color: "#e58aa5", mood: "laugh" },
  { name: "動畫台", show: "libie 的冒險", color: "#e8a93d", mood: "laugh" },
  { name: "音樂台", show: "晚安音樂會", color: "#8a6fc9", mood: "calm" },
  { name: "體育台", show: "足球之夜", color: "#4a7d4f", mood: "excited" },
  { name: "紀錄片", show: "深海世界", color: "#2a6f97", mood: "calm" },
  { name: "美食台", show: "廚房小教室", color: "#e07a3f", mood: "smile" },
  { name: "天氣台", show: "明日天氣", color: "#6fb3d9", mood: "calm" },
];

const FONT = "'PingFang TC','PingFang SC','Noto Sans TC','Microsoft JhengHei',sans-serif";

type Ctx = CanvasRenderingContext2D;

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function circle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function txt(ctx: Ctx, s: string, x: number, y: number, px: number, color: string, weight = 700) {
  ctx.font = `${weight} ${px}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function grad(ctx: Ctx, w: number, h: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [at, c] of stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
function playTriangle(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.35, y - s * 0.55);
  ctx.lineTo(x - s * 0.35, y + s * 0.55);
  ctx.lineTo(x + s * 0.65, y);
  ctx.closePath();
  ctx.fill();
}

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

/* ---------------- 2-4 · the original three films ---------------- */

function drawStarCabin(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawBeach(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawForestTea(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawNews(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawVariety(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawCartoon(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawMusic(ctx: Ctx, w: number, h: number, tt: number) {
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

/* ---------------- 9 · 體育台 ---------------- */

function drawSports(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawDeepSea(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawFood(ctx: Ctx, w: number, h: number, tt: number) {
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

function drawWeather(ctx: Ctx, w: number, h: number, tt: number) {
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

/* ---------------- 2-7 · drama genres ---------------- */

function heartShape(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.15, y + s * 0.1, x - s * 0.72, y - s * 0.85, x, y - s * 0.28);
  ctx.bezierCurveTo(x + s * 0.72, y - s * 0.85, x + s * 1.15, y + s * 0.1, x, y + s * 0.85);
  ctx.fill();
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

function drawModern(ctx: Ctx, w: number, h: number, tt: number) {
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

/* ---------------- the screen ---------------- */

const SCENES = [
  drawKubo, drawHorror, drawTragic, drawRomance, drawIdol, drawPeriod, drawModern,
  drawStarCabin, drawBeach, drawForestTea, drawNews, drawVariety,
  drawCartoon, drawMusic, drawSports, drawDeepSea, drawFood, drawWeather,
];


/** Dialogue lines per channel, in TV_CHANNELS order: subtitles on screen
    and the spoken dialogue the TV audio reads aloud, in turn. */
export const TV_LINES: readonly (readonly string[])[] = [
  ["小團：今晚就看這部！", "小鼠：libie 也一起看"],
  ["（風聲）……誰在那裡？", "小鼠：我不敢看了……", "（門，慢慢打開了）"],
  ["如果那天我早到五分鐘……", "這班車，是最後一班了。", "你要幸福啊。"],
  ["我的心跳，你聽見了嗎？", "這一次，我不會放手。"],
  ["一起喊出我的名字！", "安可！安可！"],
  ["長安月下，故人歸。", "這江山，我陪你看。"],
  ["城市再大，也想回家。", "下班了，去吃火鍋吧！"],
  ["星空下，燈還亮著。", "小屋裡有人等你。"],
  ["海風把煩惱都吹走了。", "下一個假期，還來這裡。"],
  ["茶好了，慢慢喝。", "森林裡的時間走得慢。"],
  ["歡迎收看阿德萊德晚間新聞。", "今天天氣晴朗，適合出門散步。", "小家附近新開了一家麵包店。"],
  ["哈哈哈哈哈！", "這個也太好笑了！"],
  ["libie，沖呀！", "喵～抓到蝴蝶了！"],
  ["晚安，好夢。", "這首歌，送給你。"],
  ["射門——進了！", "全場歡呼！"],
  ["深海裡，藏著另一個世界。", "牠們在黑暗中發光。"],
  ["鍋蓋一掀，香氣四溢。", "今天也要好好吃飯。"],
  ["明天晴，記得防曬。", "海邊風大，帶件外套。"],
];


/* ---------------- daily episodes: one new episode per channel per day ---------------- */

export const TV_EPISODE_SECONDS = 30 * 60;

export interface TvEpisode {
  episode: number;
  dateKey: string;
  dateLabel: string;
  title: string;
  synopsis: string;
  /** Six five-minute acts, in order. */
  segments: readonly string[];
  lines: readonly string[];
}

/** Story arcs per channel: hero, and the beats the plot walks through in
    order, one beat further every day, so yesterday's ending is today's start. */
const TV_ARCS: readonly { hero: string; beats: readonly string[] }[] = [
  { hero: "小團與小鼠", beats: ["搬進新家的第一晚", "一起佈置客廳", "libie 藏起了遙控器", "陽台小花園開花了", "鄰居來串門", "週末大掃除"] },
  { hero: "阿哲與小雯", beats: ["雨夜住進午夜小屋", "樓上傳來腳步聲", "舊照片裡多了一個人", "地下室的門自己開了", "停電的那一夜", "天亮前離開小屋"] },
  { hero: "子航與念念", beats: ["車站錯過最後一班車", "一封沒寄出的信", "雨傘下重逢", "她要去很遠的城市", "站台上的告別", "多年後同一班車"] },
  { hero: "顧言與蘇糖", beats: ["心動信號第一次響起", "咖啡店的偶遇", "他記得她所有喜好", "誤會讓兩人冷戰", "雨中追回她", "摩天輪下的告白"] },
  { hero: "星野與粉絲小葵", beats: ["選秀舞台初登場", "練舞練到深夜", "第一首歌走紅", "演唱會前嗓子啞了", "安可舞台全場合唱", "拿下年度新人獎"] },
  { hero: "沈將軍與長安公主", beats: ["長安月下初相遇", "邊關告急出征", "家書抵萬金", "凱旋歸來", "宮宴上的試探", "陪她看遍江山"] },
  { hero: "阿凱與小米", beats: ["加班到深夜的地鐵", "新鄰居搬來隔壁", "一起搶火鍋訂位", "項目上線前夜", "週末去看海", "城市裡的小家"] },
  { hero: "守燈人老陳", beats: ["星空小屋亮起燈", "迷路的旅人敲門", "一封舊信的故事", "暴風雨夜守燈", "旅人回來道謝", "小屋的燈一直亮著"] },
  { hero: "阿海與小雯", beats: ["海邊假期的第一天", "學衝浪摔了十次", "椰子攤的新朋友", "日落時分的約定", "海島夜市", "捨不得離開的清晨"] },
  { hero: "茶師傅與阿青", beats: ["森林茶會開席", "新茶上市", "雨天留客喝茶", "老茶樹的故事", "茶會來了遠客", "慢慢喝，慢慢過"] },
  { hero: "主播小安", beats: ["晚間新聞開播", "社區新麵包店開張", "週末市集人氣旺", "海邊日落直播", "鄰里互助暖心事", "明日天氣與提醒"] },
  { hero: "大笑場全員", beats: ["週末大笑場開場", "默契大考驗", "你畫我猜笑翻", "即興小劇場", "觀眾點題挑戰", "壓軸全員大笑"] },
  { hero: "libie", beats: ["libie 的冒險開始", "追蝴蝶追到花園", "貓隧道大探險", "幫鄰居找鑰匙", "雨天窗邊看鳥", "回家趴在沙發上"] },
  { hero: "鋼琴家晚晴", beats: ["晚安音樂會開場", "一首老歌的故事", "雨夜即興演奏", "小提琴加入合奏", "觀眾點歌時間", "安可曲送給你"] },
  { hero: "隊長阿峰", beats: ["足球之夜開球", "落後一球的下半場", "門將的神撲救", "絕平進球", "加時賽拼到最後", "全場歡呼慶祝"] },
  { hero: "深海探險隊", beats: ["潛入深海世界", "會發光的魚群", "海底火山口", "巨型章魚現身", "珊瑚森林", "帶著影像浮出水面"] },
  { hero: "廚房小教室", beats: ["今天做番茄炒蛋", "火鍋湯底秘訣", "手作麵包出爐", "夏日涼麵", "給 libie 的貓飯", "一桌家常菜"] },
  { hero: "天氣主播小晴", beats: ["明日天氣預報", "海邊風大提醒", "週末適合野餐", "雨帶慢慢靠近", "晴空萬里的一天", "出門記得防曬"] },
];

const EPISODE_EPOCH = Date.UTC(2026, 11, 1); // 2026-12-01, episode 1 season start

/** Today's episode for a channel. `dateKey` is Adelaide YYYY-MM-DD. */
/** Each channel's own script voice: its scenes, its opening lines and its
    dialogue. {hero} and {beat} are filled in per episode, and the picks
    rotate with the episode number, so no two channels — and no two
    episodes of one channel — open the same way. */
interface TvScript {
  scenes: readonly string[];
  openers: readonly string[];
  lines: readonly string[];
  closers: readonly string[];
}

const TV_SCRIPTS: readonly TvScript[] = [
  { // 酷播 · 熱播劇場
    scenes: ["新家客廳", "陽台小花園", "廚房中島邊", "樓下便利店", "社區小公園", "玄關鞋櫃前"],
    openers: [
      "（{scene}）{hero}抱著紙箱進門：這一集從「{beat}」開始，先把日子過熱鬧！",
      "門鈴響了，{scene}一下子熱鬧起來——「{beat}」，好戲開場。",
      "{hero}在{scene}對看一眼，忍不住笑出來：說好了，「{beat}」誰也不許偷懶。",
      "鏡頭掃過{scene}，旁白響起：今晚的故事，叫做「{beat}」。",
    ],
    lines: [
      "這箱子放哪？先說好，不許堆在沙發上。",
      "放我這邊，我力氣大，你去扶著門。",
      "你看，陽台的花開了，搬家那天種的。",
      "真的開了！今晚加菜，慶祝一下。",
      "遙控器又不見了，是不是 libie 藏的？",
      "噓，牠睡著了，我們小聲點找。",
      "鄰居送了手工餅乾，說歡迎我們搬來。",
      "那我們回送一盆小植物，禮尚往來。",
      "「{beat}」這件事，急不得，慢慢來就好。",
      "有你在，亂糟糟的日子也變得好玩。",
    ],
    closers: ["燈關了，{scene}安靜下來，明天繼續過日子。", "這一集先到這裡，{hero}的故事明天見。"],
  },
  { // 恐怖劇 · 午夜小屋
    scenes: ["雨夜的小屋門廊", "沒有燈的樓梯口", "地下室鐵門前", "結霧的窗邊", "停電的客廳", "長滿青苔的後院"],
    openers: [
      "（午夜十二點，{scene}）鐘聲敲完最後一下，{hero}屏住了呼吸——「{beat}」。",
      "雨打在屋頂上，{scene}傳來不該有的聲音。這一集，是「{beat}」。",
      "手電筒的光抖了一下。{hero}站在{scene}，誰也不敢先開口。",
      "（遠處雷聲）門自己開了一條縫，「{beat}」就從這裡開始。",
    ],
    lines: [
      "你聽見了嗎？樓上……有人在走。",
      "別說話，先把門鎖好，快。",
      "這張舊照片，昨天還不是這樣的。",
      "多了一個人，就站在我們身後的位置。",
      "手機沒訊號，車也發不動了。",
      "天亮之前，我們誰都不要落單。",
      "「{beat}」……原來傳說是真的。",
      "如果我數到三還沒回來，你就跑。",
      "我不跑，要走一起走。",
      "噓——它停下來了，它在聽我們說話。",
    ],
    closers: ["天快亮了，{scene}的霧慢慢散開，可門後還有聲音……", "這一集結束在{scene}，下一集，誰也別回頭。"],
  },
  { // 虐心劇 · 錯過的約定
    scenes: ["末班車的站台", "下雨的公車站", "舊信箱旁", "醫院走廊", "分別的十字路口", "多年後的同一班車"],
    openers: [
      "（{scene}，雨還沒停）{hero}握著那封沒寄出的信，這一集是「{beat}」。",
      "列車進站的聲音蓋過了告別，{scene}只剩下沒說出口的話。",
      "如果那天早到五分鐘……{hero}站在{scene}，又想起了「{beat}」。",
      "傘下兩個人，誰也沒先說話。故事從{scene}重新開始。",
    ],
    lines: [
      "這班車，是最後一班了。",
      "我知道，所以我跑來了，還是遲了。",
      "那封信，我寫了三年，不敢寄。",
      "為什麼不敢？我一直在等。",
      "你要去很遠的城市，我不能攔你。",
      "你攔一次，我就不走了。",
      "「{beat}」這一天，我記了一輩子。",
      "你要幸福啊，哪怕不是和我。",
      "別說這種話，我聽了心裡難受。",
      "多年後同一班車，我們還會再見嗎？",
    ],
    closers: ["車開走了，{scene}只剩下雨聲和一個背影。", "這一集的眼淚先擦乾，明天，命運再給一次機會。"],
  },
  { // 言情劇 · 心動信號
    scenes: ["街角咖啡店", "下雨的書店門口", "摩天輪下", "公司電梯裡", "夜市燈火中", "海邊步道"],
    openers: [
      "（{scene}）心動信號第一次響起，{hero}同時抬起頭——「{beat}」。",
      "咖啡香裡，{scene}的燈光剛剛好，這一集從心跳加速開始。",
      "她推開{scene}的門，他正好回頭。「{beat}」，就這樣撞進了心裡。",
      "（音樂響起）{hero}在{scene}相遇，誰的心跳先亂了拍？",
    ],
    lines: [
      "我的心跳，你聽見了嗎？",
      "聽見了，跟我的一樣快。",
      "你怎麼記得我不吃香菜？",
      "你的事，我都記得。",
      "剛才那是誤會，你聽我解釋。",
      "好，我聽，但你要牽著我的手說。",
      "「{beat}」，原來幸福是這個樣子。",
      "這一次，我不會放手。",
      "那說好了，以後吵架也不許冷戰。",
      "拉勾，誰反悔誰請吃火鍋。",
    ],
    closers: ["{scene}的燈一盞盞亮起，{hero}牽著手走進夜色。", "心動信號還在響，明天這一集，甜度加倍。"],
  },
  { // 偶像劇 · 閃亮舞台
    scenes: ["選秀舞台中央", "深夜的練舞室", "演唱會後台", "錄音棚裡", "粉絲見面會", "頒獎典禮紅毯"],
    openers: [
      "（{scene}，燈光全開）主持人喊出名字，{hero}深吸一口氣——「{beat}」！",
      "倒數三、二、一！{scene}的音樂炸開，這一集拚的是夢想。",
      "台下舉滿了燈牌，{hero}站在{scene}，眼眶先紅了。",
      "（掌聲雷動）「{beat}」這一夜，誰也不許掉鏈子。",
    ],
    lines: [
      "一起喊出我的名字！",
      "安可！安可！我們還要聽！",
      "練舞練到深夜，腳都磨破了。",
      "值得，舞台不會辜負努力的人。",
      "嗓子啞了，今晚還能唱嗎？",
      "有你們合唱，我什麼都不怕。",
      "「{beat}」，是我們一起走到的。",
      "新歌上線第一天，就衝上排行榜了！",
      "謝謝你們，把我送到這裡。",
      "下一首歌，送給一直陪著我的人。",
    ],
    closers: ["{scene}的燈光慢慢暗下，掌聲還沒停，明天繼續閃亮。", "這一集的舞台結束了，夢想還在下一集等著。"],
  },
  { // 古代劇 · 長安月
    scenes: ["長安城樓上", "邊關軍營", "宮宴大殿", "驛站燈下", "江南水鄉", "凱旋的長街"],
    openers: [
      "（{scene}，月色如水）{hero}遙遙相望，這一集是「{beat}」。",
      "烽火台的煙還沒散，{scene}傳來急報——「{beat}」，刻不容緩。",
      "更鼓敲過三更，{hero}在{scene}提筆寫下家書。",
      "長安的風吹起衣角，故事從{scene}徐徐展開。",
    ],
    lines: [
      "長安月下，故人歸。",
      "這江山，我陪你看。",
      "邊關告急，臣即刻出征。",
      "平安回來，本宮等你凱旋。",
      "家書抵萬金，你可收到？",
      "收到了，每一字都讀了三遍。",
      "「{beat}」，是天意，也是人心。",
      "宮宴之上，話裡有話，小心。",
      "有你在側，我什麼都不怕。",
      "待天下安定，我們去江南看雨。",
    ],
    closers: ["{scene}的月亮沉下去了，明日朝堂，又是一場風波。", "這一集先收在{scene}，且看下回分解。"],
  },
  { // 現代劇 · 城市心跳
    scenes: ["深夜地鐵車廂", "寫字樓茶水間", "新鄰居的門口", "火鍋店排隊區", "週末的海邊", "出租屋小廚房"],
    openers: [
      "（{scene}）城市還沒睡，{hero}的故事翻到「{beat}」這一頁。",
      "手機震個不停，{scene}的燈還亮著——加班的人，先吃口熱飯。",
      "門鈴響了，{hero}在{scene}第一次打照面：「{beat}」。",
      "人來人往的{scene}，誰的故事又要開始了？",
    ],
    lines: [
      "城市再大，也想回家。",
      "下班了，去吃火鍋吧，我請客。",
      "項目上線前夜，誰也別想睡。",
      "我買了咖啡，今晚陪你熬。",
      "新鄰居你好，以後多關照。",
      "「{beat}」這件事，成年人都懂。",
      "房租又漲了，但日子還得過。",
      "週末去看海吧，把煩惱吹走。",
      "你做的飯，比外賣好吃一百倍。",
      "在這座城市，有個小家真好。",
    ],
    closers: ["{scene}的燈熄了，城市心跳慢下來，明天繼續拚。", "這一集結束在{scene}，生活還在下一集。"],
  },
  { // 電影台 · 星空小屋
    scenes: ["星空下的小屋", "暴風雨夜的屋簷", "壁爐旁的舊沙發", "山路轉彎處", "清晨的湖邊", "掛滿照片的牆前"],
    openers: [
      "（{scene}，星星一顆顆亮起）守燈人推開門，這一集是「{beat}」。",
      "鏡頭慢慢推近{scene}，燈還亮著，像在等誰回家。",
      "風停了，{scene}只剩下蟲鳴和一盞燈的故事。",
      "（旁白）有些地方，一輩子只去一次，卻記一輩子——{scene}。",
    ],
    lines: [
      "星空下，燈還亮著。",
      "小屋裡有人等你，進來烤烤火。",
      "這封舊信，是年輕時寫的。",
      "讀給我聽吧，慢慢讀。",
      "暴風雨再大，燈不能滅。",
      "迷路的人，看見燈就有方向。",
      "「{beat}」，是這間小屋的規矩。",
      "你走以後，我每年都回來。",
      "那今年，留下來過冬吧。",
      "好，星星作證。",
    ],
    closers: ["{scene}的燈亮到天明，電影散場，故事留在心裡。", "片尾字幕升起，明晚同一時間，星空小屋再見。"],
  },
  { // 旅遊台 · 海邊假期
    scenes: ["陽光沙灘", "椰子攤旁", "衝浪板出租店", "海島夜市", "日落觀景台", "海邊小民宿"],
    openers: [
      "（{scene}，海風正好）{hero}脫下鞋子踩進沙裡——「{beat}」，假期開始！",
      "浪花一朵朵，{scene}的椰子已經開好了，這一集全是陽光。",
      "鏡頭掃過{scene}，主持人笑著說：今天帶大家玩個夠。",
      "防曬塗好了嗎？{hero}在{scene}集合，出發！",
    ],
    lines: [
      "海風把煩惱都吹走了。",
      "學衝浪摔了十次，第十一次站起來了！",
      "椰子攤老闆說，甜的才給我們。",
      "日落時分，我們許個願吧。",
      "夜市的烤魷魚，香到走不動路。",
      "「{beat}」，是假期最難忘的一幕。",
      "下一個假期，還來這裡。",
      "拍張照片，寄給家裡人看。",
      "海水好藍，像假的一樣。",
      "捨不得走，那就多住一天。",
    ],
    closers: ["{scene}的夕陽沉進海裡，明天帶大家去浮潛。", "這一集的假期先存檔，下一集繼續曬太陽。"],
  },
  { // 生活台 · 森林茶會
    scenes: ["森林裡的茶席", "老茶樹下", "雨天的木屋窗邊", "山泉旁", "竹林小徑", "茶會長桌邊"],
    openers: [
      "（{scene}，茶香慢慢散開）茶師傅提起壺，這一集是「{beat}」。",
      "鳥鳴裡，{scene}的第一泡茶好了，客人請坐。",
      "雨打竹葉，{hero}在{scene}圍爐煮茶，時間慢下來。",
      "（輕音樂）森林裡的時間走得慢，故事從{scene}開始。",
    ],
    lines: [
      "茶好了，慢慢喝。",
      "新茶上市，今年的雨水剛剛好。",
      "老茶樹的故事，講了一百年。",
      "雨天留客，喝完這壺再走。",
      "「{beat}」，急不得，茶也一樣。",
      "遠客帶來山外的消息，邊喝邊聊。",
      "這杯茶，有春天的味道。",
      "慢慢喝，慢慢過，日子就甜了。",
      "茶渣倒在樹下，謝謝大自然。",
      "明天茶會，記得帶你做的點心。",
    ],
    closers: ["{scene}的茶香還沒散，明天同一時間，茶會再開席。", "這一壺喝完了，生活台陪你慢慢過。"],
  },
  { // 新聞台 · 阿德萊德晚間新聞
    scenes: ["新聞直播間", "社區麵包店門口", "週末市集", "海邊日落現場", "鄰里互助站", "氣象圖前"],
    openers: [
      "（{scene}）歡迎收看阿德萊德晚間新聞，我是主播小安，先看「{beat}」。",
      "各位觀眾晚上好，鏡頭切到{scene}，帶您直擊現場。",
      "今晚的新聞從{scene}說起，這一集的頭條是「{beat}」。",
      "（新聞片頭）阿德萊德晚間新聞，準時與您見面。",
    ],
    lines: [
      "今天天氣晴朗，適合出門散步。",
      "小家附近新開了一家麵包店，排起長隊。",
      "週末市集人氣旺，本地農產最受歡迎。",
      "海邊日落直播，吸引上千人線上觀看。",
      "鄰里互助暖心事，獨居老人有人陪聊天。",
      "「{beat}」，是今晚最受關注的消息。",
      "交通方面，市中心道路暢通。",
      "提醒市民，海邊風大，注意安全。",
      "明日天氣與提醒，稍後詳細播報。",
      "感謝收看，我們明天同一時間見。",
    ],
    closers: ["以上是今晚在{scene}的報導，主播小安祝您晚安。", "新聞播報完畢，明晚七點，阿德萊德晚間新聞再見。"],
  },
  { // 綜藝台 · 週末大笑場
    scenes: ["大笑場舞台", "默契考驗區", "你畫我猜白板前", "即興小劇場", "觀眾席中間", "懲罰轉盤旁"],
    openers: [
      "（{scene}，彩帶飛起來）週末大笑場開場啦！這一集玩「{beat}」！",
      "主持人還沒說話，{scene}已經笑成一團，遊戲開始！",
      "倒數三二一，{hero}在{scene}站好——笑點馬上來。",
      "（歡呼聲）歡迎來到{scene}，今晚誰先笑誰輸！",
    ],
    lines: [
      "哈哈哈哈哈，這個也太好笑了！",
      "默契大考驗，你猜我畫的是什麼？",
      "這畫的是貓？明明像一顆土豆！",
      "即興小劇場，題目是：貓當老闆。",
      "觀眾點題挑戰，難度直接拉滿。",
      "「{beat}」這一關，全員笑翻。",
      "懲罰轉盤轉起來，誰都逃不掉。",
      "我笑到肚子痛，救命。",
      "壓軸全員大笑，掌聲送給大家！",
      "下週同一時間，笑點不重樣。",
    ],
    closers: ["{scene}的笑聲還沒停，下週大笑場，記得準時來笑。", "這一集笑夠了，明天綜藝台還有新遊戲。"],
  },
  { // 動畫台 · libie 的冒險
    scenes: ["花園草坪", "貓隧道口", "窗邊的鳥巢旁", "沙發底下", "陽台花盆間", "小窩旁邊"],
    openers: [
      "（{scene}，蝴蝶飛過）libie 豎起尾巴，這一集是「{beat}」！喵！",
      "陽光灑在{scene}，libie 伸了個懶腰，冒險開始啦。",
      "小鳥在{scene}叫個不停，libie 的耳朵動了動。",
      "（歡快音樂）libie 的冒險，現在出發——「{beat}」！",
    ],
    lines: [
      "libie，沖呀！",
      "喵～抓到蝴蝶了！",
      "貓隧道大探險，裡面有什麼？",
      "幫鄰居找鑰匙，鼻子最靈了。",
      "雨天窗邊看鳥，尾巴搖個不停。",
      "「{beat}」，libie 一點都不怕。",
      "小魚乾獎勵，冒險家的補給。",
      "跳上沙發，佔領最高點！",
      "回家趴在沙發上，今天好開心。",
      "喵嗚，明天再去冒險。",
    ],
    closers: ["{scene}安靜下來，libie 捲成一團睡著了，明天見。", "這一集冒險結束，libie 的小窩在等牠。"],
  },
  { // 音樂台 · 晚安音樂會
    scenes: ["音樂廳舞台", "鋼琴旁", "雨夜的窗前", "小提琴合奏區", "觀眾點歌席", "安可曲燈光下"],
    openers: [
      "（{scene}，燈光漸暗）晚安音樂會開場，第一首是「{beat}」。",
      "鋼琴家晚晴走進{scene}，全場安靜下來，音符要開始了。",
      "雨聲裡，{scene}響起即興的旋律，這一集慢慢聽。",
      "（掌聲）歡迎來到{scene}，今晚用音樂說晚安。",
    ],
    lines: [
      "晚安，好夢。",
      "這首歌，送給你。",
      "一首老歌的故事，藏著年輕的時候。",
      "小提琴加入合奏，音色亮起來了。",
      "觀眾點歌時間，你想聽哪一首？",
      "「{beat}」，是今晚最溫柔的一段。",
      "雨夜即興演奏，靈感擋不住。",
      "安可曲送給還沒睡的人。",
      "音樂停了，心還在輕輕搖晃。",
      "明晚同一時間，再為你彈一首。",
    ],
    closers: ["{scene}的最後一個音符落下，晚安，明天見。", "音樂會結束，帶著旋律去睡覺吧。"],
  },
  { // 體育台 · 足球之夜
    scenes: ["球場中圈", "看台歡呼區", "禁區前沿", "門將身前", "加時賽場邊", "頒獎台旁"],
    openers: [
      "（{scene}，哨聲響起）足球之夜開球！這一集是「{beat}」！",
      "看台的歡呼蓋過解說，{hero}在{scene}列隊，戰鬥開始。",
      "燈光打滿{scene}，今晚的對決，誰也不想輸。",
      "（全場倒數）「{beat}」，解說員的聲音都抖了。",
    ],
    lines: [
      "射門——進了！",
      "全場歡呼，旗幟揮起來！",
      "落後一球的下半場，拚了。",
      "門將的神撲救，太精彩了！",
      "絕平進球，補時最後一分鐘！",
      "「{beat}」，是今晚的高光時刻。",
      "加時賽拼到最後，腿都抽筋了。",
      "隊長阿峰帶球突破，過了兩個！",
      "這場比賽，值回票價。",
      "下一場，我們主場見。",
    ],
    closers: ["{scene}的歡呼還沒散，足球之夜，明晚繼續。", "哨聲吹響這一集的結束，勝負留給下一場。"],
  },
  { // 紀錄片 · 深海世界
    scenes: ["深海熱泉旁", "會發光的魚群中", "海底火山口", "珊瑚森林", "巨型章魚領地", "潛水器窗外"],
    openers: [
      "（{scene}，一片幽藍）探險隊潛入深處，這一集是「{beat}」。",
      "陽光到不了的地方，{scene}藏著另一個世界。",
      "鏡頭緩緩下降，{scene}的生物一隻隻亮起燈。",
      "（旁白低沉）深海裡，藏著人類還沒讀完的故事。",
    ],
    lines: [
      "牠們在黑暗中發光。",
      "會發光的魚群，像海底的星河。",
      "海底火山口，熱泉養活了一整片生態。",
      "巨型章魚現身，動作優雅又神秘。",
      "珊瑚森林，是無數生命的家。",
      "「{beat}」，是深海給我們的禮物。",
      "水壓巨大，生命依然頑強。",
      "探險隊記錄下珍貴的影像。",
      "保護海洋，就是保護這個世界。",
      "帶著影像，我們慢慢浮出水面。",
    ],
    closers: ["{scene}漸漸遠去，深海世界，明晚繼續探索。", "紀錄片結束，海洋的故事還沒講完。"],
  },
  { // 美食台 · 廚房小教室
    scenes: ["廚房灶台前", "備菜檯邊", "火鍋桌旁", "烤箱門口", "菜市場攤位", "餐桌中央"],
    openers: [
      "（{scene}，鍋已經熱了）廚房小教室開課，今天做「{beat}」！",
      "圍裙繫好，{scene}的食材排排站，這一集香氣四溢。",
      "主持人掀開鍋蓋，{scene}一下子熱鬧起來——開飯啦。",
      "（滋滋聲）歡迎來到{scene}，今天也要好好吃飯。",
    ],
    lines: [
      "鍋蓋一掀，香氣四溢。",
      "今天做番茄炒蛋，先炒蛋再下番茄。",
      "火鍋湯底秘訣，是炒過的香料。",
      "手作麵包出爐，外脆內軟。",
      "夏日涼麵，醬汁要冰鎮過。",
      "「{beat}」，步驟記好，不會失敗。",
      "給 libie 的貓飯，不放鹽。",
      "一桌家常菜，最暖人心。",
      "嚐一口，味道剛剛好。",
      "明天教大家做新的菜，記得來看。",
    ],
    closers: ["{scene}的香氣還沒散，明天廚房小教室，準時開飯。", "這一集吃飽了，下一集繼續下廚。"],
  },
  { // 天氣台 · 明日天氣
    scenes: ["氣象圖前", "海邊觀測站", "城市上空", "週末野餐地圖", "雨帶監測屏", "陽光指數表旁"],
    openers: [
      "（{scene}）大家好，我是天氣主播小晴，先看「{beat}」。",
      "鏡頭切到{scene}，明天的天氣，有幾個重點要提醒。",
      "出門前先看天氣，{scene}的雲圖已經更新了。",
      "（天氣片頭）明日天氣，準時為您播報。",
    ],
    lines: [
      "明天晴，記得防曬。",
      "海邊風大，帶件外套。",
      "週末適合野餐，陽光剛剛好。",
      "雨帶慢慢靠近，傘要帶好。",
      "晴空萬里的一天，心情也放晴。",
      "「{beat}」，是明天的天氣重點。",
      "早晚溫差大，洋蔥式穿搭最穩。",
      "紫外線偏強，帽子墨鏡別忘。",
      "阿德萊德明日最高溫，舒適宜人。",
      "天氣播報完畢，祝大家好心情。",
    ],
    closers: ["以上是{scene}的最新天氣，明晚同一時間再見。", "明日天氣播報結束，出門記得看天。"],
  },
];


/** Second dialogue pool by mood, woven between the channel's own lines so
    an episode's sixty lines do not cycle the same ten. */
const TV_MOOD_LINES: Record<string, readonly string[]> = {
  scared: [
    "（腳步聲停在門外）誰？說話！",
    "燈閃了一下，影子比剛才長了。",
    "這扇門，我明明鎖好了。",
    "「{beat}」之後，屋子就不一樣了。",
    "你看牆上，那個影子不是我們的。",
    "電話響了，接起來只有呼吸聲。",
    "我們背靠背，慢慢往門口移。",
    "天亮之前，千萬別睡著。",
    "它在學我們說話，你聽出來了嗎？",
    "跑！別回頭，往有光的地方跑！",
  ],
  cry: [
    "眼淚掉下來，我才發現自己還在乎。",
    "有些話，晚說一天就晚了一輩子。",
    "「{beat}」那天，我哭了一整夜。",
    "如果重來，我一定先開口。",
    "你轉身的時候，我差點喊出聲。",
    "回憶太重，我一個人搬不動。",
    "這封信，我讀了一遍又一遍。",
    "別哭了，我心裡比你還難受。",
    "命運總愛開玩笑，偏偏是我們。",
    "下一集，我們還能再見嗎？",
  ],
  love: [
    "你笑起來的時候，世界都亮了。",
    "「{beat}」，是我最想留住的時刻。",
    "靠近一點，我有話只說給你聽。",
    "心跳這麼快，你要負責。",
    "以後每個週末，都陪我好不好？",
    "你記得我的喜好，我記得你的夢想。",
    "吵架歸吵架，手不許鬆開。",
    "這輩子，就認定你了。",
    "星星都看著呢，我們說好了。",
    "明天見，我已經開始想你了。",
  ],
  laugh: [
    "哈哈哈，這個梗我能笑一年！",
    "「{beat}」這一幕，必須重播！",
    "我笑到拍桌子，誰來救救我。",
    "這反應絕了，編劇都寫不出來。",
    "全場起立鼓掌，笑點封神。",
    "你再說一遍，我錄下來當鈴聲。",
    "快樂就是這麼簡單，笑就對了。",
    "下一輪更刺激，準備好了嗎？",
    "肚子笑痛了，但停不下來。",
    "這一集的快樂，夠用一整週。",
  ],
  calm: [
    "慢慢來，日子還長。",
    "「{beat}」，值得靜靜體會。",
    "風很輕，心也很輕。",
    "這樣的時光，最養人。",
    "不急，不躁，一切剛剛好。",
    "把煩惱放下，先喝口熱的。",
    "安靜也是一種熱鬧，心裡的。",
    "明天會更好，今晚先休息。",
    "這樣的夜晚，適合想想心事。",
    "歲月靜好，說的就是現在。",
  ],
  focus: [
    "最新消息，我們持續追蹤。",
    "「{beat}」，相關部門已作出回應。",
    "現場畫面顯示，情況一切平穩。",
    "專家提醒，市民無需過度擔心。",
    "更多詳情，請留意後續報導。",
    "這則消息，引起廣泛關注。",
    "我們連線現場記者，了解最新進展。",
    "提醒大家，出門前查看最新資訊。",
    "今晚的重點新聞，就是這些。",
    "感謝您的收看，我們稍後再見。",
  ],
};

const MOOD_POOL: Record<TvMood, string> = {
  scared: "scared", cry: "cry", love: "love", star: "love", moved: "love",
  laugh: "laugh", smile: "laugh", excited: "laugh", calm: "calm", focus: "focus",
};

/** One episode's full dialogue: six acts following the story beats, each
    act opening on its own scene with the channel's own opening line, and
    the picks rotating with the episode so openings differ every day. */
function episodeLines(channel: number, hero: string, segments: readonly string[], episode: number): string[] {
  const script = TV_SCRIPTS[channel] ?? TV_SCRIPTS[0]!;
  const fill = (text: string, beat: string, scene: string) =>
    text.replaceAll("{hero}", hero).replaceAll("{beat}", beat).replaceAll("{scene}", scene);
  const pick = <T,>(arr: readonly T[], seed: number): T =>
    arr[((seed % arr.length) + arr.length) % arr.length]!;
  const lines: string[] = [];
  segments.forEach((beat, act) => {
    const scene = pick(script.scenes, episode * 2 + act);
    lines.push(fill(pick(script.openers, episode - 1 + act), beat, scene));
    // Eight dialogue lines alternating the channel's own pool with its
    // mood pool, starting further along each act and each episode, so
    // they never loop the same pair.
    const moodLines = TV_MOOD_LINES[MOOD_POOL[TV_CHANNELS[channel]?.mood ?? "smile"]]!;
    const start = episode * 5 + act * 3;
    for (let i = 0; i < 8; i++) {
      const pool = i % 2 === 0 ? script.lines : moodLines;
      lines.push(fill(pick(pool, start + Math.floor(i / 2)), beat, scene));
    }
    lines.push(
      act === segments.length - 1
        ? fill(pick(script.closers, episode - 1), beat, scene)
        : fill(pick(script.lines, start + 4), beat, scene),
    );
  });
  return lines;
}

export function tvEpisode(channel: number, dateKey: string): TvEpisode {
  const arc = TV_ARCS[channel] ?? TV_ARCS[0]!;
  const [y = 2026, m = 12, d = 28] = dateKey.split("-").map(Number);
  const days = Math.max(0, Math.round((Date.UTC(y, m - 1, d) - EPISODE_EPOCH) / 86_400_000));
  const episode = days + 1 + ((channel * 3) % 17);
  const beat = arc.beats[(episode - 1) % arc.beats.length]!;
  const prev = arc.beats[(episode - 2 + arc.beats.length * 2) % arc.beats.length]!;
  const next = arc.beats[episode % arc.beats.length]!;
  const segments = Array.from({ length: 6 }, (_, i) =>
    arc.beats[(episode - 1 + i) % arc.beats.length]!);
  return {
    episode,
    dateKey,
    dateLabel: `${m}月${d}日`,
    title: beat,
    synopsis: `上一集${arc.hero}經歷了「${prev}」；這一集來到「${beat}」，故事繼續往前走，結尾留下「${next}」的伏筆，明天更新下一集。`,
    segments,
    lines: episodeLines(channel, arc.hero, segments, episode),
  };
}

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
