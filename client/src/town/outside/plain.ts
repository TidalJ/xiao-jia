import { board, doubleDoor, SATIN, wallLamp, walls } from "../kit";
import type { Paint } from "../mesh";
import type { Outside } from "../types";
import { airBox, crate, flatRoof, foot, greens, panes, reveal, wallAt } from "./it";

/* The plain house: walls, flat roof, windows, door and name, all from the kit. A new place starts with this one. */

export interface PlainHouse {
  name: string;
  /** Half its width, back and front wall, height. */
  x: number; z1: number; z2: number; h: number;
  wall: Paint; base: Paint; accent: Paint; frame?: Paint;
  /** Lower edge and height of the shop windows. */
  window: { y: number; h: number };
  sign: { w: number; bg: string; fg: string };
}
const LIT = [0.9, 0.7, 0.95, 0.6, 0.85];

export const plainHouse = (o: PlainHouse): Outside => (s) => {
  const { b, entry: e } = s, { x, z1, z2, h, frame = "porcelain" } = o, H = 2.1, side = e.w / 2 + 0.75, lit = (i: number) => LIT[i % 5]!;
  walls(b, { x1: -x, z1, x2: x, z2, h, color: o.wall, door: { x: e.x, w: e.w, h: H } });
  foot(b, -x, z1, x, z2, 0.36, o.base, e);
  reveal(b, e.x, e.w, z2, H);
  flatRoof(b, -x, z1, x, z2, h, 0.42, o.wall, "stone", o.accent);
  const front = wallAt(0, z2), n = Math.max(2, Math.round((x - side - 0.5) / 1.5)), w = { ...o.window, frame, lit };
  panes(b, front, { ...w, u1: -x + 0.5, u2: e.x - side, n });
  panes(b, front, { ...w, u1: e.x + side, u2: x - 0.5, n });
  for (const k of [-1, 1]) {
    const m = (z1 + z2) / 2;
    panes(b, wallAt(k * x, m, (k * Math.PI) / 2), { u1: -2, u2: 2, y: 1, h: 1, n: 3, lit, frame });
    // a roof over the windows, green below them
    const a = k < 0 ? -x + 0.4 : e.x + side - 0.1, c = k < 0 ? e.x - side + 0.1 : x - 0.4;
    crate(b, c - a, 0.1, 0.7, [(a + c) / 2, o.window.y + o.window.h + 0.2, z2 + 0.35], o.accent, SATIN);
    greens(b, (a + c) / 2, z2 + 0.24, c - a - 0.3, { seed: k + 3 });
    s.solid((a + c) / 2, z2 + 0.24, c - a - 0.3, 0.34);
    wallLamp(s, e.x + k * (e.w / 2 + 0.4), 1.85, z2);
  }
  doubleDoor(s, { x: e.x, z: z2, w: e.w, h: H, color: o.accent, frame, slide: true });
  board(s, o.name, { x: e.x, y: h + 0.12, z: z2 + 0.08, w: o.sign.w, h: 0.78, bg: o.sign.bg, fg: o.sign.fg, frame: o.accent });
  panes(b, wallAt(0, z1, Math.PI), { u1: -x / 2, u2: x / 2, y: 1.1, h: 0.8, n: 4, lit, frame });
  airBox(b, x * 0.45, h + 0.05, (z1 + z2) / 2 - 1);
};

export const babyshop = plainHouse({ name: "母嬰店", x: 6.6, z1: -4.7, z2: 4.72, h: 2.75, wall: "#f7dfd6", base: "#d9a59b", accent: "#d27f86",
  window: { y: 0.8, h: 1.25 }, sign: { w: 3.2, bg: "#fff8ec", fg: "#b04468" } });
export const carshop = plainHouse({ name: "車行", x: 9.5, z1: -6.5, z2: 6.5, h: 3.1, wall: "#f2ede2", base: "#8d979f", accent: "#2c4a6e",
  frame: "#4a5560", window: { y: 0.42, h: 1.95 }, sign: { w: 3.4, bg: "#2c4a6e", fg: "#fdf6ec" } });
