/* Office chair on castors. Label: none (part of 小團工位 and of the colleagues' desks). */
import * as THREE from "three";
import { less, mat, put, rbox, cyl, piece, type ColorName, type Piece } from "./lod";
import { anchor, bendX, bendY, finish, leg, mover, pad, tube, upright } from "./util";

export function buildOfficeChair(seat: ColorName = "denim", headrest = false, swivel = 0): Piece {
  const g = new THREE.Group(), shellM = mat("cream", "satin"), dark = mat("charcoal", "satin"), fab = mat(seat, "fabric"), steel = mat("steel", "metal");
  // star foot: five tapered arms that slope down to the castors
  put(g, cyl(0.05, 0.062, 0.07, 14), dark, { at: [0, 0.105, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, s = Math.sin(a), c = Math.cos(a);
    leg(g, dark, [s * 0.03, 0.115, c * 0.03], [s * 0.255, 0.075, c * 0.255], 0.03, 0.019, 7);
    put(g, cyl(0.012, 0.012, 0.03, 6), steel, { at: [s * 0.25, 0.062, c * 0.25] });
    put(g, cyl(0.03, 0.03, 0.042, 9), dark, { at: [s * 0.25, 0.03, c * 0.25], rot: [0, a, Math.PI / 2] });
  }
  put(g, cyl(0.03, 0.03, 0.09, 16), dark, { at: [0, 0.175, 0] }); put(g, cyl(0.018, 0.018, 0.13, 14), steel, { at: [0, 0.26, 0] });
  const top = mover(g, "swivel", [0, 0, 0]); top.rotation.y = swivel;
  put(top, rbox(0.2, 0.035, 0.24, 0.015), dark, { at: [0, 0.315, 0] });
  put(top, cyl(0.008, 0.008, 0.12, 8), dark, { at: [0.14, 0.315, 0.03], rot: [0, 0, Math.PI / 2] }); put(top, rbox(0.045, 0.014, 0.026, 0.006), dark, { at: [0.205, 0.315, 0.03] });
  // seat: thick cushion with a waterfall front on a thin shell; top at 0.40
  put(top, less(pad(0.44, 0.42, 0.034, 0.12, 0.015, { edgeSeg: 1 }), 0, 1, 0, 0.9), dark, { at: [0, 0.336, 0.01] });
  const water = (_x: number, z: number) => (z > 0.08 ? -(((z - 0.08) / 0.15) ** 2) * 0.022 : 0);
  put(top, pad(0.48, 0.46, 0.078, 0.13, 0.037, { n: 5, puff: 0.01, side: 1, rings: 2, under: 1, edgeSeg: 3, shape: water }), fab, { at: [0, 0.372, 0.02] });
  // spine and a back that is curved both ways
  put(top, tube([[0, 0.315, -0.1], [0, 0.325, -0.2], [0, 0.4, -0.262], [0, 0.56, -0.272], [0, 0.68, -0.262]], 0.021, 10, 8), dark);
  const shell = bendY(bendX(upright(pad(0.44, 0.52, 0.026, 0.15, 0.012, { n: 5, side: 2, rings: 2, edgeSeg: 2 })), 0.62), 1.5); put(top, less(shell, 0, 0, 1, 0.9), shellM, { at: [0, 0.72, -0.25], rot: [-0.09, 0, 0] });
  const back = bendY(bendX(upright(pad(0.425, 0.505, 0.068, 0.145, 0.032, { n: 5, side: 2, rings: 2, puff: 0.006, edgeSeg: 3 })), 0.6), 1.5); put(top, less(back, 0, 0, -1, 0.9), fab, { at: [0, 0.72, -0.222], rot: [-0.09, 0, 0] });
  if (headrest) { put(top, tube([[0, 0.93, -0.285], [0, 1.0, -0.305], [0, 1.05, -0.29]], 0.013, 8, 8), dark); put(top, bendX(upright(pad(0.28, 0.14, 0.066, 0.06, 0.032, { n: 4, side: 1, rings: 2, edgeSeg: 3 })), 0.4), fab, { at: [0, 1.06, -0.265], rot: [-0.05, 0, 0] }); }
  // arm rests: a bent tube from under the seat, a soft pad on top
  for (const s of [-1, 1]) {
    put(top, tube([[s * 0.1, 0.318, -0.02], [s * 0.22, 0.318, -0.03], [s * 0.268, 0.36, -0.035], [s * 0.272, 0.5, -0.035]], 0.014, 9, 6), dark);
    put(top, pad(0.062, 0.23, 0.026, 0.03, 0.012, { n: 3, edgeSeg: 1 }), dark, { at: [s * 0.272, 0.512, -0.005] });
  }
  finish(g);
  return piece("office-chair", g, { footprint: [0.6, 0.6], height: headrest ? 1.13 : 0.97, anchors: [anchor("seat", "sit", [0, 0.4, 0.03], 0, [0, 0.62])] },
    (k) => { top.rotation.y = swivel + k * 0.6; });
}
