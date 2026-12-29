import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, rbox, type ColorName, type Piece } from "./parts/shared/kit";

/** Free-standing rack with three fresh towels, one colour each, so a used one is never hung back up. */
export function buildTowelStand(): Piece {
  const g = new THREE.Group();
  const steel = mat("steel", "metal");
  const oak = mat("oak", "satin");
  for (const s of [-1, 1]) {
    put(g, rbox(0.05, 0.035, 0.34, 0.015), oak, { at: [s * 0.52, 0.018, 0] });
    put(g, cyl(0.017, 0.017, 1.08, 12), steel, { at: [s * 0.52, 0.56, 0] });
  }
  for (const y of [1.09, 0.3]) put(g, cyl(0.014, 0.014, 1.07, 12), steel, { at: [0, y, 0], rot: [0, 0, Math.PI / 2] });
  ([["rose", 0.52], ["denim", 0.6], ["sage", 0.46]] as [ColorName, number][]).forEach(([color, long], i) => {
    const x = (i - 1) * 0.33;
    const cloth = mat(color, "fabric");
    put(g, cyl(0.032, 0.032, 0.28, 14), cloth, { at: [x, 1.095, 0], rot: [0, 0, Math.PI / 2] });
    put(g, rbox(0.28, long, 0.03, 0.014), cloth, { at: [x, 1.095 - long / 2, 0.026], rot: [-0.02, 0, 0] });
    put(g, rbox(0.28, long * 0.72, 0.03, 0.014), cloth, { at: [x, 1.095 - long * 0.36, -0.026], rot: [0.02, 0, 0] });
    put(g, rbox(0.284, 0.035, 0.034, 0.01), mat("cream", "fabric"), { at: [x, 1.095 - long + 0.075, 0.034], shadow: false });
  });
  mergeStatic(g);
  return piece("towel-stand", g, { label: "毛巾架", footprint: [1.1, 0.34], height: 1.12, anchors: [] });
}
