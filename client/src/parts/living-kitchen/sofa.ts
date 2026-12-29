/* 大沙發: L-shaped sofa for the living room. Long run along +X/-X facing +Z, chaise on one end. */
import * as THREE from "three";
import { mat, put, rbox, piece, SIZE, type Anchor, type ColorName, type Piece } from "./lite";
import { mergeStatic } from "./bake";
import { cushion, leg, piping, pillow } from "./soft";

type P3 = [number, number, number];
export interface SofaOpts { color?: ColorName; /** which end the chaise is on, seen from the front */ chaise?: "left" | "right"; width?: number }

/** 大沙發. Width 3.3, depth 0.94 (chaise 1.95). Seats at 0.40 and only as deep as our short people need: hips 0.18 behind the front edge
    so that the knees bend past it, plump back cushions right behind them. Chaise big enough for libie's nest. */
export function buildSofa(o: SofaOpts = {}): Piece {
  const body = mat(o.color ?? "sage", "fabric"), seatM = body, oak = mat("honey", "satin");
  const W = o.width ?? 3.3, D = 0.94, CD = 1.95, s = (o.chaise ?? "right") === "right" ? 1 : -1;
  const g = new THREE.Group();
  const armW = 0.24, backT = 0.24, baseTop = 0.25, legH = 0.09, seatH = SIZE.seatH;
  const inW = W - 2 * armW, chW = 1.06, mainW = inW - chW + 0.0;
  const z0 = -D / 2, hips = z0 + D + 0.02 - 0.18; // back edge; hips of whoever sits here
  // base frame, floating on legs
  put(g, rbox(W - 0.04, baseTop - legH, D - 0.06, 0.05, 3), body, { at: [0, (baseTop + legH) / 2, 0] });
  put(g, rbox(chW - 0.03, baseTop - legH, CD - 0.06, 0.05, 3), body, { at: [s * (W / 2 - armW - chW / 2), (baseTop + legH) / 2, z0 + CD / 2] });
  // back: a thick roll with a soft top
  put(g, cushion(W - 0.02, 0.62, backT, 0.11, 0.02, 3), body, { at: [0, 0.09 + 0.31, z0 + backT / 2] });
  // arms: rounded slabs that lean out a little
  const armD = D - 0.02;
  put(g, cushion(armW, 0.5, armD, 0.1, 0.02, 2), body, { at: [-s * (W / 2 - armW / 2), 0.09 + 0.25, 0] });
  put(g, cushion(armW, 0.5, armD, 0.1, 0.02, 2), body, { at: [s * (W / 2 - armW / 2), 0.09 + 0.25, 0] });
  // seat cushions: two on the long run, one long one on the chaise
  const seatD = D - backT - 0.01, seatT = seatH - baseTop + 0.0, n = 2, cw = mainW / n;
  const pipe = (w: number, d: number, at: P3) => put(g, piping(w - 0.006, d - 0.006, 0.05, 0.0078), mat("cream", "fabric"), { at, shadow: false });
  for (let i = 0; i < n; i++) {
    const x = -s * (W / 2 - armW - cw * (i + 0.5));
    put(g, cushion(cw - 0.012, seatT, seatD, 0.055, 0.022, 3), seatM, { at: [x, baseTop + seatT / 2, z0 + backT + seatD / 2 + 0.02] });
    pipe(cw - 0.012, seatD, [x, baseTop + seatT - 0.022, z0 + backT + seatD / 2 + 0.02]);
  }
  const cx = s * (W / 2 - armW - chW / 2), cd = CD - backT - 0.01;
  // where the arm ends, the chaise widens past it
  put(g, cushion(chW - 0.012, seatT, cd, 0.055, 0.022, 3), seatM, { at: [cx, baseTop + seatT / 2, z0 + backT + cd / 2 + 0.02] });
  pipe(chW - 0.012, cd, [cx, baseTop + seatT - 0.022, z0 + backT + cd / 2 + 0.02]);
  // back cushions: plump, leaning back
  const bw = [cw, cw, chW], bx = [-s * (W / 2 - armW - cw * 0.5), -s * (W / 2 - armW - cw * 1.5), cx];
  bw.forEach((w, i) => put(g, cushion(w - 0.03, 0.42, 0.25, 0.1, 0.045, 3), body, { at: [bx[i]!, seatH + 0.195, z0 + backT + 0.205], rot: [-0.29, 0, 0] }));
  // legs
  const L: [number, number][] = [[-W / 2 + 0.13, z0 + 0.13], [W / 2 - 0.13, z0 + 0.13], [-s * (W / 2 - 0.13), -z0 - 0.13], [s * (W / 2 - 0.13), -z0 - 0.13], [s * (W / 2 - armW - 0.1), z0 + CD - 0.14], [s * (W / 2 - armW - chW + 0.1), z0 + CD - 0.14]];
  for (const [x, z] of L) put(g, leg(legH + 0.02, 0.036, 0.024), oak, { at: [x, legH + 0.02, z] });
  // throw pillows
  const P = (c: ColorName, x: number, z: number, ry: number, rz = 0, w = 0.36) => put(g, pillow(w, w, 0.17), mat(c, "fabric"), { at: [x, seatH + w * 0.5 + 0.005, z], rot: [-0.3, ry, rz] });
  // beside the people, never behind them: one against the arm, one where the chaise starts, one in the chaise's corner
  P("blush", -s * (W / 2 - armW - 0.1), hips - 0.06, s * 1.22, 0.04, 0.33);
  P("cream", -s * (W / 2 - armW - cw * 2 - 0.03), hips - 0.03, -s * 0.1, -0.05, 0.35);
  P("butter", s * (W / 2 - armW - 0.22), hips - 0.03, -s * 0.35, -0.04, 0.33);
  mergeStatic(g);
  const front = z0 + D + 0.34;
  const seat = (name: string, x: number): Anchor => ({ name, at: [x, seatH, hips], facing: 0, pose: "sit", approach: [x, front] });
  const out = piece("sofa", g, {
    label: "大沙發", footprint: [W, D], height: 0.8,
    anchors: [seat("seat-tuan", bx[0]!), seat("seat-shu", bx[1]!), { name: "cat", at: [cx, seatH + 0.02, z0 + CD - 0.55], facing: 0, pose: "prone", approach: [cx, z0 + CD + 0.34] }],
  });
  /** solid floor as [x, z, w, d]: the footprint alone misses the chaise */
  out.userData = Object.assign(out.userData, { rects: [[0, 0, W, D], [cx, z0 + CD / 2, chW, CD]] });
  return out;
}
