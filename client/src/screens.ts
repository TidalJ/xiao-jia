import * as THREE from "three";
import type { HomeBuild } from "./furnish";
import { TV_CHANNELS, drawTvScreen } from "./tv";
import { VIDEO_CLIPS } from "./engine/assetManifest";
import { createVideoScreen, type VideoScreen } from "./engine/videoScreen";

export { TV_CHANNELS, drawTvScreen };

/* ------------------------------------------------------------------ */
/* Everything that is drawn on a canvas inside the home: the TV        */
/* channels (in tv.ts), the two computers, the month sheet and the     */
/* week menu on the fridge, and the read-out of the scale.             */
/* ------------------------------------------------------------------ */

/** Weight in kg derived from each person's saved workout count. */
export function weightOf(kind: "tuan" | "shu", fit: number): number {
  const w = kind === "tuan" ? 70 - fit * 0.08 : 54 - fit * 0.06;
  return Math.round(Math.max(w, kind === "tuan" ? 62 : 47.5) * 10) / 10;
}

export type PcMode = "work" | "game" | "browser";

export function drawPcScreen(
  ctx: CanvasRenderingContext2D, w: number, h: number, t: number, mode: PcMode,
) {
  if (mode === "browser") {
    ctx.fillStyle = "#f4f6f8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#dfe6ea";
    ctx.fillRect(0, 0, w, h * 0.16);
    for (const [i, c] of ["#e07a3f", "#f2c14e", "#93ad8a"].entries()) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(16 + i * 20, h * 0.08, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(w * 0.24, h * 0.03, w * 0.68, h * 0.1, 8);
    ctx.fill();
    ctx.fillStyle = "#8a6f52";
    ctx.font = `700 ${Math.max(10, h * 0.06)}px sans-serif`;
    ctx.fillText("搜索或輸入網址…", w * 0.28, h * 0.105);
    ctx.fillStyle = "#3fa7c9";
    ctx.font = `800 ${h * 0.16}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("小家瀏覽器", w / 2, h * 0.42);
    ctx.textAlign = "left";
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ["#e58aa5", "#8fb2cc", "#a8c3a0"][i] ?? "#ccc";
      ctx.beginPath();
      ctx.roundRect(w * (0.14 + i * 0.26), h * 0.56 + Math.sin(t * 2 + i) * 3, w * 0.2, h * 0.2, 10);
      ctx.fill();
    }
  } else if (mode === "work") {
    ctx.fillStyle = "#23272f";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2e333d";
    ctx.fillRect(0, 0, w * 0.22, h);
    const colors = ["#e58aa5", "#8fb2cc", "#a8c3a0", "#f2c14e", "#c9b8e8"];
    for (let row = 0; row < 12; row++) {
      const y = 14 + row * ((h - 24) / 12);
      const indent = (row % 4) * 14;
      let x = w * 0.26 + indent;
      for (let seg = 0; seg < 3; seg++) {
        const len = 26 + ((row * 31 + seg * 47) % 60);
        ctx.fillStyle = colors[(row + seg) % colors.length] ?? "#ffffff";
        ctx.fillRect(x, y, Math.min(len, w - x - 8), 5);
        x += len + 12;
        if (x > w - 30) break;
      }
    }
    const cursorRow = Math.floor(t * 1.4) % 12;
    ctx.fillStyle = Math.sin(t * 6) > 0 ? "#ffffff" : "transparent";
    ctx.fillRect(w * 0.26 + (cursorRow % 4) * 14 + 90, 12 + cursorRow * ((h - 24) / 12), 7, 9);
    ctx.fillStyle = "#3fa7c9";
    ctx.fillRect(0, h - 16, w, 16);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${Math.max(10, h * 0.055)}px sans-serif`;
    ctx.fillText("工作模式 · 文件編輯中", 10, h - 4);
  } else {
    // MOBA battlefield: lanes, river, heroes, skill effects, health bars
    ctx.fillStyle = "#3d6b35";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#c9b98a";
    ctx.lineWidth = h * 0.07;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.5, h * 0.5);
    ctx.lineTo(w, h);
    ctx.stroke();
    ctx.strokeStyle = "#3fa7c9";
    ctx.lineWidth = h * 0.09;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.quadraticCurveTo(w * 0.5, h * 0.55, w, h * 0.75);
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? "#2e5527" : "#4a7d4f";
      ctx.beginPath();
      ctx.arc(((i * 67) % 100) / 100 * w, ((i * 41) % 100) / 100 * h, h * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    const heroes = [
      { c: "#3fa7c9", ph: 0 }, { c: "#5b7fa6", ph: 2.1 }, { c: "#e58aa5", ph: 4.2 },
      { c: "#e07a3f", ph: 1.2 }, { c: "#c94f4f", ph: 3.3 }, { c: "#c69a72", ph: 5.4 },
    ];
    heroes.forEach((hero, i) => {
      const lane = i % 3;
      const prog = 0.5 + Math.sin(t * 0.55 + hero.ph) * 0.34;
      const x = prog * w;
      const y = lane === 0 ? (1 - prog) * h * 0.85 + h * 0.07
        : lane === 1 ? prog * h * 0.85 + h * 0.07
        : h * 0.5 + Math.sin(t * 0.9 + hero.ph) * h * 0.14;
      if (Math.sin(t * 2.2 + hero.ph) > 0.72) {
        ctx.strokeStyle = "rgba(255,217,123,0.9)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, h * 0.09 + Math.sin(t * 10) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = hero.c;
      ctx.beginPath();
      ctx.arc(x, y, h * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(x - h * 0.055, y - h * 0.1, h * 0.11, 5);
      ctx.fillStyle = "#7dd87d";
      ctx.fillRect(x - h * 0.055, y - h * 0.1, h * 0.11 * (0.55 + 0.45 * Math.sin(t * 0.8 + hero.ph)), 5);
    });
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 0, w, h * 0.11);
    ctx.fillStyle = "#ffd97b";
    ctx.font = `800 ${Math.max(11, h * 0.07)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("英雄聯盟 · 團戰中", w / 2, h * 0.08);
    ctx.textAlign = "left";
  }
}

/* ---------------- on the fridge ---------------- */

const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const INK = "#4a3a33";
const SOFT = "#a8988a";

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, color: string, weight = 700) {
  ctx.font = `${weight} ${px}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** Month sheet, 256 x 320: today ringed. `month` is 1..12. */
export function drawMonthSheet(
  ctx: CanvasRenderingContext2D, now: { year: number; month: number; day: number },
) {
  const { year, month, day } = now;
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = "#d27f86";
  ctx.fillRect(0, 0, 256, 62);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  text(ctx, `${month}月`, 18, 33, 34, "#ffffff", 800);
  ctx.textAlign = "right";
  text(ctx, String(year), 238, 35, 18, "rgba(255,255,255,0.85)", 700);
  ctx.textAlign = "center";
  const cx = (i: number) => 26 + i * 34;
  ["日", "一", "二", "三", "四", "五", "六"].forEach((d, i) => text(ctx, d, cx(i), 82, 15, i % 6 ? SOFT : "#d27f86", 700));
  const rows = Math.ceil((first + days) / 7);
  const dy = rows > 5 ? 31 : 36;
  for (let d = 1; d <= days; d++) {
    const i = first + d - 1;
    const x = cx(i % 7);
    const y = 112 + Math.floor(i / 7) * dy;
    if (d === day) {
      ctx.fillStyle = "#f3d48a";
      ctx.beginPath();
      ctx.arc(x, y - 1, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, String(d), x, y, 18, d < day ? SOFT : i % 7 % 6 ? INK : "#c4666e", d === day ? 800 : 600);
  }
  ctx.fillStyle = "#5f83a6";
  ctx.beginPath(); ctx.arc(66, 303, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e58aa5";
  ctx.beginPath(); ctx.arc(84, 303, 6, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = "left";
  text(ctx, "小團小鼠行程", 98, 304, 15, "#8a6f52", 700);
}

/** Week menu, 256 x 320: seven rows, a little dish for each day, today's row tinted. */
export function drawWeekMenu(ctx: CanvasRenderingContext2D, weekday: number) {
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = "#9db59a";
  ctx.fillRect(0, 0, 256, 58);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  text(ctx, "一周菜譜", 128, 31, 29, "#ffffff", 800);
  const today = (weekday + 6) % 7; // the week starts on Monday
  const plates: [string, string][] = [
    ["#cf4b35", "#f3d48a"], ["#6fa45c", "#a9cf8f"], ["#8a4f30", "#c98a5a"], ["#f3d48a", "#eda36c"],
    ["#eda36c", "#6fa45c"], ["#c8694a", "#f7e2b0"], ["#6fa45c", "#cf4b35"],
  ];
  ["一", "二", "三", "四", "五", "六", "日"].forEach((d, i) => {
    const y = 79 + i * 35;
    if (i === today) {
      ctx.fillStyle = "#fbeecb";
      ctx.beginPath();
      ctx.roundRect(8, y - 16, 240, 32, 12);
      ctx.fill();
    }
    text(ctx, d, 30, y + 1, 19, i === today ? INK : "#8a7a6c", 800);
    // the plate
    ctx.fillStyle = "#e6ded2";
    ctx.beginPath(); ctx.arc(68, y, 13.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(68, y, 12, 0, Math.PI * 2); ctx.fill();
    const [a, b] = plates[i]!;
    for (let j = 0; j < 5; j++) {
      const an = j * 1.257 + i;
      ctx.fillStyle = j % 2 ? b : a;
      ctx.beginPath(); ctx.arc(68 + Math.cos(an) * 4.2, y + Math.sin(an) * 4.2, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    // handwriting that is too small to read
    ctx.strokeStyle = i === today ? "#8a6f52" : "#c9bbab";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    const len = 86 + ((i * 37) % 50);
    for (let x = 0; x <= len; x += 4) {
      const yy = y + Math.sin(x * 0.42 + i) * 2.6;
      if (x === 0) ctx.moveTo(98, yy); else ctx.lineTo(98 + x, yy);
    }
    ctx.stroke();
  });
}

/** Read-out of the scale, 256 x 110: both weights. */
export function drawScale(ctx: CanvasRenderingContext2D, fit: { tuan: number; shu: number }) {
  ctx.fillStyle = "#12303a";
  ctx.fillRect(0, 0, 256, 110);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  text(ctx, `小團 ${weightOf("tuan", fit.tuan).toFixed(1)}kg`, 128, 44, 34, "#7fe8d8", 800);
  text(ctx, `小鼠 ${weightOf("shu", fit.shu).toFixed(1)}kg`, 128, 90, 34, "#ffd9ec", 800);
}

/** Name of the dish above the table, 256 x 72. */
export function drawDishTag(ctx: CanvasRenderingContext2D, name: string) {
  ctx.clearRect(0, 0, 256, 72);
  ctx.font = `700 30px ${FONT}`;
  const w = Math.min(250, ctx.measureText(name).width + 48);
  ctx.fillStyle = "rgba(74,58,51,0.86)";
  ctx.beginPath();
  ctx.roundRect(128 - w / 2, 10, w, 52, 26);
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  text(ctx, name, 128, 37, 30, "#fff8ec", 700);
}

/* ---------------- canvases on the pieces ---------------- */

/** Date in the time zone the game's clock uses. */
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "Australia/Adelaide", year: "numeric", month: "numeric", day: "numeric" });
function today(): { year: number; month: number; day: number } {
  const parts = DATE.formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 1);
  return { year: get("year"), month: get("month"), day: get("day") };
}

export interface Sheet { ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture; w: number; h: number }
/** A canvas of w x h drawing units, `sharp` real pixels per unit. Null where there is no 2D canvas. */
export function makeSheet(w: number, h: number, sharp: number): Sheet | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { ctx, texture, w, h };
}
type Plane = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
/** Gives a plane a plain, unlit picture material of its own. */
function show(plane: Plane, sheet: Sheet, color = "#ffffff") {
  plane.material = new THREE.MeshBasicMaterial({ map: sheet.texture, color, toneMapped: false });
  plane.castShadow = false;
}

const OFF = new THREE.Color("#23262e");
const LIT = new THREE.Color("#ffffff");
const FPS = 8;
const FAR = 16;

/** A picture that moves: drawn at most eight times a second, and only while someone could see it. */
class LiveScreen {
  private planes: { mat: THREE.MeshBasicMaterial; at: THREE.Vector3; out: THREE.Vector3 }[] = [];
  private sheet: Sheet | null = null;
  private lit = 0;
  private wait = 0;
  private key = "";
  constructor(planes: Plane[], w: number, h: number) {
    if (!planes.length) return;
    this.sheet = makeSheet(w, h, 2);
    if (!this.sheet) return;
    for (const p of planes) {
      show(p, this.sheet, "#23262e");
      p.material.map = null; // a dark, switched-off screen
      p.updateWorldMatrix(true, false);
      this.planes.push({
        mat: p.material, at: new THREE.Vector3().setFromMatrixPosition(p.matrixWorld),
        out: new THREE.Vector3(0, 0, 1).transformDirection(p.matrixWorld),
      });
    }
  }
  private seen(camera: THREE.Vector3): boolean {
    for (const { at, out } of this.planes) {
      const x = camera.x - at.x, y = camera.y - at.y, z = camera.z - at.z;
      if (x * x + y * y + z * z < FAR * FAR && x * out.x + y * out.y + z * out.z > 0) return true;
    }
    return false;
  }
  /** `key`: what is on; a new key is drawn at once. `moving`: the picture changes by itself. */
  update(dt: number, on: boolean, key: string, moving: boolean, camera: THREE.Vector3, draw: (s: Sheet) => void) {
    const s = this.sheet;
    if (!s) return;
    const goal = on ? 1 : 0;
    if (this.lit !== goal) {
      const was = this.lit;
      this.lit = on ? Math.min(1, was + dt / 0.35) : Math.max(0, was - dt / 0.25);
      for (const p of this.planes) {
        if ((was === 0) !== (this.lit === 0)) { p.mat.map = this.lit === 0 ? null : s.texture; p.mat.needsUpdate = true; }
        p.mat.color.lerpColors(OFF, LIT, this.lit);
      }
    }
    if (this.lit === 0) { this.key = ""; return; }
    this.wait -= dt;
    const fresh = key !== this.key;
    if (!fresh && (!moving || this.wait > 0 || !this.seen(camera))) return;
    this.key = key;
    this.wait = 1 / FPS;
    draw(s);
    s.texture.needsUpdate = true;
  }
}

export interface ScreensInput {
  tv: boolean; tvFilm: number; tvPlaying: boolean;
  pc: boolean; pcMode: PcMode;
  fitness: { tuan: number; shu: number };
  camera: THREE.Vector3;
}
export interface Screens { update(dt: number, t: number, input: ScreensInput): void }

/** Finds the picture planes of the placed pieces and keeps them drawn. Any of the pieces may be missing. */
export function createScreens(home: HomeBuild): Screens {
  const data = (id: string) => (home.items[id]?.piece.userData ?? {}) as {
    screens?: Record<string, Plane> | Plane[]; display?: Plane;
  };
  const named = (id: string, name: string) => (data(id).screens as Record<string, Plane> | undefined)?.[name];
  const tvPlane = named("tv-stand", "tv");
  const tv = new LiveScreen(tvPlane ? [tvPlane] : [], 320, 182);
  let tvClip: VideoScreen | null = null;
  let tvClipOn = false;
  const pc = new LiveScreen(Object.values(data("desk").screens ?? {}), 320, 200);

  // paper on the fridge doors
  const monthPlane = named("fridge", "calendar");
  const menuPlane = named("fridge", "recipe");
  const month = monthPlane ? makeSheet(256, 320, 1.5) : null;
  const menu = menuPlane ? makeSheet(256, 320, 1.5) : null;
  if (monthPlane && month) show(monthPlane, month);
  if (menuPlane && menu) show(menuPlane, menu);
  let drawnDay = -1;
  let dayCheck = 0;

  const scalePlane = data("scale").display;
  const scale = scalePlane ? makeSheet(256, 110, 2) : null;
  if (scalePlane && scale) show(scalePlane, scale);
  let fitTuan = NaN;
  let fitShu = NaN;

  // kept between frames, so that no closure is made in the loop
  let film = 0, playing = false, mode: PcMode = "work", time = 0;
  const drawTv = (s: Sheet) => { s.ctx.save(); drawTvScreen(s.ctx, s.w, s.h, time, film, playing); s.ctx.restore(); };
  const drawPc = (s: Sheet) => { s.ctx.save(); drawPcScreen(s.ctx, s.w, s.h, time, mode); s.ctx.restore(); };
  const TV_KEY = TV_CHANNELS.map((_, i) => [`${i}|`, `${i}|on`] as const);

  return {
    update(dt, t, input) {
      time = t;
      film = input.tvFilm; playing = input.tvPlaying; mode = input.pcMode;
      const clipUrl = VIDEO_CLIPS.tv;
      if (clipUrl && tvPlane && typeof document !== "undefined") {
        const want = input.tv && input.tvPlaying;
        if (want && !tvClip) tvClip = createVideoScreen(clipUrl);
        if (want !== tvClipOn) {
          tvClipOn = want;
          if (want && tvClip) {
            tvPlane.material.map = tvClip.texture;
            tvPlane.material.color.set("#ffffff");
            tvPlane.material.needsUpdate = true;
            tvClip.play();
          } else {
            tvClip?.pause();
            tvPlane.material.map = null;
            tvPlane.material.color.set("#1c1f27");
            tvPlane.material.needsUpdate = true;
          }
        }
      } else {
        tv.update(dt, input.tv, (TV_KEY[film] ?? TV_KEY[0]!)[playing ? 1 : 0], playing, input.camera, drawTv);
      }
      pc.update(dt, input.pc, mode, true, input.camera, drawPc);
      dayCheck -= dt;
      if (dayCheck <= 0) {
        dayCheck = 60;
        const now = today();
        if (now.day !== drawnDay) {
          drawnDay = now.day;
          if (month) { drawMonthSheet(month.ctx, now); month.texture.needsUpdate = true; }
          if (menu) {
            drawWeekMenu(menu.ctx, new Date(Date.UTC(now.year, now.month - 1, now.day)).getUTCDay());
            menu.texture.needsUpdate = true;
          }
        }
      }
      const { tuan, shu } = input.fitness;
      if (scale && (tuan !== fitTuan || shu !== fitShu)) {
        fitTuan = tuan; fitShu = shu;
        drawScale(scale.ctx, input.fitness);
        scale.texture.needsUpdate = true;
      }
    },
  };
}
