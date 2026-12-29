/* 母嬰店 — maternity clothes on rails (wide-belly dresses), tiny baby
   onesies, milk bottles with teats, formula cans with labels, nappy
   packs, a stroller, a crib, toys (ball, teddy, blocks, rattle), a
   daily-new-arrivals table in today's colours, and a shopkeeper at the
   counter. Everything on the shelves is a recognisable thing. */
import * as THREE from "three";
import { dailyBabyNewArrivals } from "../../babyshop";
import { cyl, mat, put, rbox, sph, torus, type Anchor } from "../shared/kit";
import type { ShopPlace } from "../shops/place";

const PI = Math.PI;
const hexMats = new Map<string, THREE.MeshStandardMaterial>();
function cloth(hex: string, finish: "fabric" | "gloss" | "metal" = "fabric"): THREE.MeshStandardMaterial {
  const key = `${hex}|${finish}`;
  let m = hexMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex, roughness: finish === "fabric" ? 0.95 : finish === "gloss" ? 0.25 : 0.3,
      metalness: finish === "metal" ? 0.8 : 0,
    });
    hexMats.set(key, m);
  }
  return m;
}
function textTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 640; c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = bg; g.fillRect(0, 0, 640, 160);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, 628, 148);
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `700 ${Math.min(84, 560 / Math.max(2, text.length))}px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
  g.fillText(text, 320, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function sign(parent: THREE.Object3D, text: string, w: number, at: [number, number, number], ry = 0, bg = "#fff8ec", fg = "#433b31"): void {
  const board = new THREE.Group(); board.position.set(...at); board.rotation.y = ry; parent.add(board);
  put(board, rbox(w + 0.08, w / 4 + 0.08, 0.045, 0.02), mat("walnut", "satin"), { at: [0, 0, -0.012] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshStandardMaterial({ map: textTexture(text, bg, fg), roughness: 0.7 }));
  face.position.z = 0.014; board.add(face);
}
function wall(parent: THREE.Object3D, x: number, z: number, len: number, ry: number, h: number): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(len, h, 0.18, 0.03), mat("cream", "satin"), { at: [0, h / 2, 0] });
  put(g, rbox(len, 0.07, 0.24, 0.02), mat("oak", "satin"), { at: [0, h + 0.02, 0] });
}
function lamp(parent: THREE.Object3D, x: number, z: number): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, cyl(0.012, 0.012, 0.55, 6), mat("charcoal"), { at: [0, 2.05, 0], shadow: false });
  put(g, cyl(0.09, 0.24, 0.18, 16, true), mat("brass", "metal"), { at: [0, 1.74, 0] });
  put(g, sph(0.085, 12, 9), mat("glowWarm", "glow"), { at: [0, 1.66, 0], shadow: false });
}
function shapeMesh(points: [number, number][], material: THREE.Material, depth = 0.04): THREE.Mesh {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function hanger(parent: THREE.Object3D, wide = 0.4): void {
  put(parent, torus(0.035, 0.007, 6, 14, PI), mat("steel", "metal"), { at: [0, 0.035, 0] });
  put(parent, cyl(0.007, 0.007, 0.07, 6), mat("steel", "metal"), { at: [0, -0.02, 0] });
  for (const s of [-1, 1])
    put(parent, cyl(0.008, 0.008, wide * 0.6, 6), mat("walnut", "satin"), { at: [s * wide * 0.25, -0.085, 0], rot: [0, 0, s * 1.18] });
  put(parent, cyl(0.007, 0.007, wide, 6), mat("walnut", "satin"), { at: [0, -0.135, 0], rot: [0, 0, PI / 2] });
}
/** A maternity dress: empire waist, the skirt bellied out for the bump. */
function maternityDress(hex: string): THREE.Group {
  const g = new THREE.Group(); hanger(g, 0.44);
  const top = -0.1;
  g.add(shapeMesh([
    [-0.07, top], [-0.18, top - 0.02], [-0.26, top - 0.18], [-0.18, top - 0.24], [-0.16, top - 0.34],
    [-0.27, top - 0.78], [0.27, top - 0.78], [0.16, top - 0.34], [0.18, top - 0.24], [0.26, top - 0.18],
    [0.18, top - 0.02], [0.07, top], [0.04, top - 0.05], [-0.04, top - 0.05],
  ], cloth(hex)));
  put(g, sph(0.17, 14, 10), cloth(hex), { at: [0, top - 0.5, 0.05], scale: [1.05, 1.25, 0.62] }); // the belly room
  put(g, rbox(0.34, 0.045, 0.055, 0.01), cloth("#ffffff"), { at: [0, top - 0.33, 0.01] }); // empire sash
  return g;
}
/** A tiny baby onesie with leg holes and snaps. */
function onesie(hex: string): THREE.Group {
  const g = new THREE.Group(); hanger(g, 0.26);
  const top = -0.1;
  g.add(shapeMesh([
    [-0.045, top], [-0.11, top - 0.015], [-0.16, top - 0.1], [-0.11, top - 0.15], [-0.1, top - 0.3],
    [-0.075, top - 0.38], [-0.02, top - 0.345], [0, top - 0.36], [0.02, top - 0.345], [0.075, top - 0.38],
    [0.1, top - 0.3], [0.11, top - 0.15], [0.16, top - 0.1], [0.11, top - 0.015], [0.045, top],
    [0.025, top - 0.035], [-0.025, top - 0.035],
  ], cloth(hex), 0.03));
  for (const sx of [-0.035, 0, 0.035]) put(g, sph(0.011, 8, 6), mat("steel", "metal"), { at: [sx, top - 0.355, 0.02] });
  put(g, sph(0.035, 10, 8), cloth("#ffffff"), { at: [0, top - 0.2, 0.022], scale: [1, 1, 0.4] }); // chest print
  return g;
}
function rail(parent: THREE.Object3D, x: number, z: number, ry: number, label: string, items: THREE.Group[]): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  for (const s of [-1.25, 1.25]) put(g, cyl(0.025, 0.025, 1.62, 8), mat("steel", "metal"), { at: [s, 0.81, 0] });
  put(g, cyl(0.022, 0.022, 2.6, 8), mat("steel", "metal"), { at: [0, 1.6, 0], rot: [0, 0, PI / 2] });
  put(g, rbox(2.7, 0.05, 0.5, 0.015), mat("oak", "satin"), { at: [0, 0.06, 0] });
  items.forEach((item, i) => { item.position.set(-1.05 + i * (2.1 / Math.max(1, items.length - 1)), 1.58, 0); g.add(item); });
  sign(g, label, 1.15, [0, 1.92, 0.05]);
}
/** A milk bottle: clear body, milk inside, teat and cap. */
function bottle(parent: THREE.Object3D, x: number, y: number, z: number, capHex: string): void {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  put(g, cyl(0.045, 0.05, 0.17, 14), cloth("#fdf6ec", "gloss"), { at: [0, 0.085, 0] });
  put(g, cyl(0.041, 0.046, 0.11, 14), cloth("#ffffff", "gloss"), { at: [0, 0.058, 0] }); // milk
  for (let i = 0; i < 3; i++) put(g, rbox(0.03, 0.006, 0.005, 0.002), cloth("#8a8f96"), { at: [0, 0.05 + i * 0.04, 0.049] }); // measure marks
  put(g, cyl(0.05, 0.05, 0.035, 14), cloth(capHex, "gloss"), { at: [0, 0.185, 0] }); // ring
  put(g, cyl(0.008, 0.026, 0.055, 10), cloth("#f2c9a4", "gloss"), { at: [0, 0.23, 0] }); // teat
}
/** A formula can with a label band and lid. */
function formulaCan(parent: THREE.Object3D, x: number, y: number, z: number, hex: string): void {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  put(g, cyl(0.085, 0.085, 0.24, 18), cloth("#fdfcfa", "gloss"), { at: [0, 0.12, 0] });
  put(g, cyl(0.087, 0.087, 0.13, 18), cloth(hex), { at: [0, 0.12, 0] }); // label
  put(g, sph(0.04, 12, 9), cloth("#ffffff"), { at: [0, 0.13, 0.082], scale: [1, 1, 0.35] }); // baby face on label
  put(g, cyl(0.09, 0.09, 0.03, 18), cloth(hex, "gloss"), { at: [0, 0.255, 0] }); // lid
}
function shelfUnit(parent: THREE.Object3D, x: number, z: number, ry: number, label: string, fill: (g: THREE.Group, shelfY: number, row: number) => void): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(2.5, 1.7, 0.08, 0.02), mat("cream", "satin"), { at: [0, 0.85, -0.24] });
  for (const s of [-1.22, 1.22]) put(g, rbox(0.07, 1.7, 0.55, 0.015), mat("oak", "satin"), { at: [s, 0.85, 0] });
  [0.12, 0.68, 1.24].forEach((y, row) => {
    put(g, rbox(2.5, 0.05, 0.55, 0.015), mat("oak", "satin"), { at: [0, y, 0] });
    fill(g, y + 0.025, row);
  });
  put(g, rbox(2.5, 0.06, 0.58, 0.015), mat("oak", "satin"), { at: [0, 1.73, 0] });
  sign(g, label, 1.3, [0, 1.98, 0.05]);
}
function teddy(parent: THREE.Object3D, x: number, y: number, z: number, hex = "#c9a06a"): void {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  put(g, sph(0.13, 14, 11), cloth(hex), { at: [0, 0.15, 0], scale: [1, 1.1, 0.85] });
  put(g, sph(0.1, 14, 11), cloth(hex), { at: [0, 0.38, 0] });
  for (const s of [-1, 1]) {
    put(g, sph(0.045, 10, 8), cloth(hex), { at: [s * 0.085, 0.465, 0] }); // ears
    put(g, sph(0.05, 10, 8), cloth(hex), { at: [s * 0.15, 0.2, 0.03], scale: [0.7, 1.3, 0.7] }); // arms
    put(g, sph(0.06, 10, 8), cloth(hex), { at: [s * 0.1, 0.05, 0.1], scale: [0.8, 0.6, 1.2] }); // feet
  }
  put(g, sph(0.055, 12, 9), cloth("#f6ead6"), { at: [0, 0.345, 0.075], scale: [1, 0.75, 0.6] }); // muzzle
  put(g, sph(0.018, 8, 6), cloth("#433b31"), { at: [0, 0.365, 0.12] });
  for (const s of [-1, 1]) put(g, sph(0.014, 8, 6), cloth("#433b31"), { at: [s * 0.04, 0.415, 0.088] });
  put(g, sph(0.085, 12, 9), cloth("#f6ead6"), { at: [0, 0.15, 0.085], scale: [0.85, 1.05, 0.5] }); // belly
}

/** In short steps, so that the picture goes on meanwhile. */
export function* buildBabyShop(): Generator<void, ShopPlace> {
  const group = new THREE.Group(); group.name = "babyshop";
  const obstacles: [number, number, number, number][] = [];
  put(group, rbox(13, 0.08, 9.4, 0.02), mat("linen", "satin"), { at: [0, -0.04, 0] }); yield;
  put(group, rbox(7.5, 0.025, 3.4, 0.03), cloth("#f9e7e0"), { at: [0, 0.013, -0.6], shadow: false }); yield; // soft rug
  wall(group, 0, -4.6, 13, 0, 2.2); yield;
  wall(group, -6.5, 0, 9.4, PI / 2, 2.2); yield;
  wall(group, 6.5, 0, 9.4, PI / 2, 2.2); yield;
  wall(group, -4.4, 4.6, 4.2, 0, 1.05); yield;
  wall(group, 4.4, 4.6, 4.2, 0, 1.05); yield;
  sign(group, "母嬰店", 3.2, [0, 2.0, -4.45], 0, "#fdf3e6", "#b34f68"); yield;
  lamp(group, -3.4, -1.6); lamp(group, 0, -1.6); lamp(group, 3.4, -1.6); lamp(group, 0, 1.8); yield;

  const daily = dailyBabyNewArrivals(); yield;
  // back rails: maternity dresses (two rails), baby onesies
  rail(group, -4.5, -3.55, 0, "孕婦裝",
    ["#f2a8bc", "#a8c3a0", "#f6ead6", "#b9a8d0", "#8fb2cc", "#f0a08a"].map(maternityDress)); yield;
  rail(group, -1.5, -3.55, 0, "孕婦裙 · 托腹褲",
    ["#c94f72", "#f5d67b", "#a9cbd9", "#e8c39a", "#d27f86", "#7d9b76"].map(maternityDress)); yield;
  rail(group, 1.5, -3.55, 0, "嬰兒衣服",
    ["#f6c9d4", "#bcd2e4", "#f5d67b", "#a8c3a0", "#ffffff", "#f0a08a", "#b9a8d0"].map(onesie)); yield;
  obstacles.push([-4.5, -3.55, 2.7, 0.55], [-1.5, -3.55, 2.7, 0.55], [1.5, -3.55, 2.7, 0.55]);
  // bottles + formula shelf, back right
  shelfUnit(group, 4.5, -3.6, 0, "奶瓶 · 奶粉", (g, y, row) => {
    if (row === 2) for (let i = 0; i < 6; i++) bottle(g, -1.0 + i * 0.4, y, 0.05, ["#e58aa5", "#8fb2cc", "#a8c3a0"][i % 3]!);
    else if (row === 1) for (let i = 0; i < 5; i++) formulaCan(g, -0.92 + i * 0.46, y, 0.02, ["#f2c14e", "#8fb2cc", "#e58aa5"][i % 3]!);
    else for (let i = 0; i < 5; i++) formulaCan(g, -0.92 + i * 0.46, y, 0.02, ["#a8c3a0", "#f2c14e", "#b9a8d0"][i % 3]!);
  }); yield;
  obstacles.push([4.5, -3.6, 2.6, 0.7]);
  // nappies + wipes along the left wall
  shelfUnit(group, -5.95, -0.7, PI / 2, "尿布 · 濕巾", (g, y, row) => {
    for (let i = 0; i < 4; i++) {
      const hex = ["#ffffff", "#f6c9d4", "#bcd2e4", "#f5d67b"][(i + row) % 4]!;
      put(g, rbox(0.5, 0.42, 0.34, 0.05), cloth(hex), { at: [-0.9 + i * 0.6, y + 0.21, 0] }); // nappy pack
      put(g, sph(0.09, 12, 9), cloth("#f6c9a4"), { at: [-0.9 + i * 0.6, y + 0.24, 0.175], scale: [1, 1, 0.3] }); // baby on pack
      put(g, rbox(0.3, 0.07, 0.02, 0.008), cloth("#e58aa5"), { at: [-0.9 + i * 0.6, y + 0.4, 0.175] });
    }
  }); yield;
  obstacles.push([-5.95, -0.7, 0.7, 2.6]);
  // toys low shelf, left front
  const toys = new THREE.Group(); toys.position.set(-5.8, 0, 1.9); toys.rotation.y = PI / 2; group.add(toys); yield;
  put(toys, rbox(2.4, 0.55, 0.6, 0.03), mat("oak", "satin"), { at: [0, 0.28, 0] }); yield;
  put(toys, rbox(2.45, 0.05, 0.65, 0.015), mat("walnut", "satin"), { at: [0, 0.58, 0] }); yield;
  teddy(toys, -0.85, 0.6, 0); yield;
  const ball = new THREE.Group(); ball.position.set(-0.25, 0.78, 0.05); toys.add(ball); yield;
  put(ball, sph(0.17, 18, 13), cloth("#f2c14e", "gloss"), { at: [0, 0, 0] }); yield;
  put(ball, torus(0.17, 0.028, 8, 24), cloth("#c94f72", "gloss"), { at: [0, 0, 0], rot: [PI / 2.4, 0.4, 0] }); yield;
  put(ball, torus(0.17, 0.028, 8, 24), cloth("#5b7fa6", "gloss"), { at: [0, 0, 0], rot: [0.3, PI / 2.2, 0] }); yield;
  ["#e08a4c", "#7d9b76", "#c94f72", "#5b7fa6"].forEach((hex, i) =>
    put(toys, rbox(0.17, 0.17, 0.17, 0.02), cloth(hex), { at: [0.35 + (i % 2) * 0.19, 0.69 + Math.floor(i / 2) * 0.18, 0], rot: [0, i * 0.3, 0] })); yield;
  const rattle = new THREE.Group(); rattle.position.set(0.95, 0.62, 0.1); rattle.rotation.z = 0.5; toys.add(rattle); yield;
  put(rattle, cyl(0.022, 0.028, 0.24, 8), cloth("#e8c39a"), { at: [0, 0.1, 0] }); yield;
  put(rattle, sph(0.075, 14, 11), cloth("#a8c3a0", "gloss"), { at: [0, 0.28, 0] }); yield;
  sign(toys, "玩具", 0.85, [0, 1.25, 0.1]); yield;
  obstacles.push([-5.8, 1.9, 0.75, 2.5]);
  // stroller, right side
  const stroller = new THREE.Group(); stroller.position.set(5.35, 0, -0.7); stroller.rotation.y = -PI / 2 + 0.25; group.add(stroller); yield;
  put(stroller, rbox(0.62, 0.34, 1.05, 0.09), cloth("#7d9b76"), { at: [0, 0.72, 0] }); yield; // bassinet
  put(stroller, rbox(0.54, 0.1, 0.92, 0.05), cloth("#f6ead6"), { at: [0, 0.9, 0] }); yield; // mattress
  put(stroller, sph(0.11, 12, 9), cloth("#f6c9a4"), { at: [0, 0.98, -0.28] }); yield; // doll baby head
  put(stroller, rbox(0.34, 0.09, 0.5, 0.04), cloth("#f6c9d4"), { at: [0, 0.96, 0.12] }); yield; // blanket
  put(stroller, cyl(0.34, 0.34, 0.58, 16, true), cloth("#5f7a58"), { at: [0, 0.92, -0.42], rot: [0, 0, PI / 2], scale: [1, 1, 1] }); yield; // canopy
  for (const [wx, wz, wr] of [[-0.3, -0.42, 0.17], [0.3, -0.42, 0.17], [-0.3, 0.42, 0.13], [0.3, 0.42, 0.13]] as const) {
    put(stroller, cyl(wr, wr, 0.05, 16), cloth("#2e2c34"), { at: [wx, wr, wz], rot: [0, 0, PI / 2] });
    put(stroller, cyl(0.02, 0.02, 0.55, 8), mat("steel", "metal"), { at: [wx * 0.9, 0.42, wz * 0.9], rot: [wz > 0 ? 0.25 : -0.25, 0, 0] });
    yield;
  }
  put(stroller, cyl(0.022, 0.022, 0.6, 8), mat("walnut", "satin"), { at: [0, 1.08, 0.68], rot: [0, 0, PI / 2] }); yield; // handle
  for (const s of [-1, 1]) { put(stroller, cyl(0.018, 0.018, 0.45, 8), mat("steel", "metal"), { at: [s * 0.28, 0.92, 0.56], rot: [0.6, 0, 0] }); yield; }
  sign(group, "嬰兒車", 0.95, [5.35, 1.65, -0.7], -PI / 2); yield;
  obstacles.push([5.35, -0.7, 1.25, 0.95]);
  // crib, right front
  const crib = new THREE.Group(); crib.position.set(4.7, 0, 1.75); crib.rotation.y = -PI / 2; group.add(crib); yield;
  put(crib, rbox(0.78, 0.14, 1.45, 0.03), mat("oak", "satin"), { at: [0, 0.42, 0] }); yield;
  put(crib, rbox(0.7, 0.12, 1.36, 0.05), cloth("#fdf6ec"), { at: [0, 0.55, 0] }); yield; // mattress
  put(crib, rbox(0.62, 0.07, 0.8, 0.04), cloth("#f6c9d4"), { at: [0, 0.63, 0.22] }); yield; // blanket
  put(crib, sph(0.1, 12, 9), cloth("#f6c9a4"), { at: [0, 0.66, -0.45] }); yield; // doll head
  for (const sx of [-0.38, 0.38]) {
    put(crib, cyl(0.025, 0.025, 1.45, 8), mat("oak", "satin"), { at: [sx, 0.92, 0], rot: [PI / 2, 0, 0] });
    for (let i = 0; i < 9; i++) put(crib, cyl(0.014, 0.014, 0.5, 6), mat("oak", "satin"), { at: [sx, 0.67, -0.64 + i * 0.16] });
    yield;
  }
  for (const sz of [-0.72, 0.72]) {
    put(crib, rbox(0.8, 0.62, 0.06, 0.02), mat("oak", "satin"), { at: [0, 0.66, sz] });
    for (const sx of [-0.36, 0.36]) put(crib, cyl(0.03, 0.03, 0.42, 8), mat("walnut", "satin"), { at: [sx, 0.21, sz] });
    yield;
  }
  sign(group, "嬰兒床", 0.95, [4.7, 1.5, 1.75], -PI / 2);
  // child safety seat on a display stand, pink with headrest + harness
  const carseat = new THREE.Group(); carseat.position.set(3.1, 0, 2.6); carseat.rotation.y = -0.5; group.add(carseat);
  put(carseat, rbox(0.7, 0.08, 0.7, 0.03), mat("oak", "satin"), { at: [0, 0.34, 0] });
  for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]] as const)
    put(carseat, cyl(0.025, 0.025, 0.34, 8), mat("walnut", "satin"), { at: [lx, 0.17, lz] });
  put(carseat, rbox(0.46, 0.16, 0.46, 0.06), cloth("#e8a0b4"), { at: [0, 0.46, 0] });
  put(carseat, rbox(0.46, 0.62, 0.14, 0.06), cloth("#e8a0b4"), { at: [0, 0.8, -0.2], rot: [-0.16, 0, 0] });
  put(carseat, rbox(0.32, 0.2, 0.11, 0.05), cloth("#f6c9d4"), { at: [0, 1.14, -0.27], rot: [-0.16, 0, 0] });
  for (const sd of [-1, 1]) {
    put(carseat, rbox(0.05, 0.44, 0.02, 0.008), cloth("#2e2c34"), { at: [sd * 0.1, 0.82, -0.09], rot: [0.12, 0, sd * 0.18] });
    put(carseat, rbox(0.09, 0.36, 0.32, 0.04), cloth("#f6c9d4"), { at: [sd * 0.25, 0.7, -0.05] });
  }
  put(carseat, rbox(0.09, 0.11, 0.03, 0.01), cloth("#c94f4f", "gloss"), { at: [0, 0.6, 0.03] });
  sign(group, "兒童安全座椅", 1.05, [3.1, 1.55, 2.6], -0.5);
  obstacles.push([3.1, 2.6, 0.9, 0.9]);
  obstacles.push([4.7, 1.75, 1.6, 0.95]);
  // centre table: today's new arrivals in today's colours
  const table = new THREE.Group(); table.position.set(0, 0, -0.95); group.add(table); yield;
  put(table, rbox(2.3, 0.07, 1.0, 0.02), mat("oak", "satin"), { at: [0, 0.62, 0] }); yield;
  for (const [lx, lz] of [[-1.05, -0.4], [1.05, -0.4], [-1.05, 0.4], [1.05, 0.4]] as const)
    { put(table, cyl(0.03, 0.03, 0.62, 8), mat("walnut", "satin"), { at: [lx, 0.31, lz] }); yield; }
  daily.maternity.forEach((item, i) => {
    for (let k = 0; k < 3; k++)
      put(table, rbox(0.44, 0.075, 0.36, 0.03), cloth(k === 1 ? "#ffffff" : item.color), { at: [-0.82 + i * 0.55, 0.7 + k * 0.078, -0.18] });
  }); yield;
  daily.baby.forEach((item, i) => {
    const o = onesie(item.color); o.scale.setScalar(0.85); o.position.set(-0.82 + i * 0.55, 1.12, 0.28); table.add(o);
  }); yield;
  sign(group, "今日新款", 1.05, [0, 1.5, -0.95], 0, "#fdf3e6", "#b34f68"); yield;
  obstacles.push([0, -0.95, 2.4, 1.1]);
  // try-on mirror near the maternity rails
  const mirror = new THREE.Group(); mirror.position.set(-5.95, 0, 3.35); mirror.rotation.y = PI / 2; group.add(mirror); yield;
  put(mirror, rbox(0.95, 1.7, 0.06, 0.02), mat("walnut", "satin"), { at: [0, 0.95, 0] }); yield;
  put(mirror, rbox(0.82, 1.56, 0.02, 0.01), cloth("#cfe6ec", "gloss"), { at: [0, 0.95, 0.035] }); yield;
  sign(mirror, "試衣鏡", 0.8, [0, 2.0, 0.05]); yield;
  obstacles.push([-5.95, 3.35, 0.35, 1.05]);
  // counter + till, shopkeeper behind it, bags with baby things
  put(group, rbox(2.6, 0.82, 0.7, 0.03), mat("walnut", "satin"), { at: [0, 0.41, 2.6] }); yield;
  put(group, rbox(2.7, 0.06, 0.8, 0.02), mat("oak", "satin"), { at: [0, 0.85, 2.6] }); yield;
  put(group, rbox(0.42, 0.3, 0.36, 0.03), mat("charcoal", "satin"), { at: [0.7, 1.03, 2.6] }); yield;
  put(group, rbox(0.34, 0.22, 0.03, 0.01), mat("glowCool", "glow"), { at: [0.7, 1.12, 2.42], rot: [-0.3, 0, 0], shadow: false }); yield;
  for (const [bx, hex] of [[-0.75, "#f6c9d4"], [-0.35, "#bcd2e4"]] as const) {
    put(group, rbox(0.3, 0.38, 0.16, 0.02), cloth(hex), { at: [bx, 1.07, 2.62] });
    put(group, torus(0.07, 0.01, 6, 14, PI), cloth("#8a5a3c"), { at: [bx, 1.27, 2.62] });
    yield;
  }
  bottle(group, -1.05, 0.88, 2.55, "#e58aa5"); yield;
  sign(group, "收銀台", 1.1, [0, 1.55, 2.95]); yield;
  obstacles.push([0, 2.6, 2.7, 0.85]);
  put(group, cyl(0.2, 0.15, 0.34, 14), mat("terracotta", "satin"), { at: [5.8, 0.17, 3.8] }); yield;
  put(group, sph(0.34, 12, 9), mat("leaf"), { at: [5.8, 0.78, 3.8] }); yield;
  obstacles.push([5.8, 3.8, 0.5, 0.5]);

  const keeper: Anchor = { name: "shopkeeper", at: [0, 0, 3.35], facing: PI, pose: "stand", approach: [0, 3.9] };
  const customer: Anchor = { name: "customer", at: [-5.35, 0, -2.5], facing: PI, pose: "stand", approach: [-5.35, -1.9] };
  return {
    group, size: [13.4, 9.8], obstacles, spots: {},
    people: [
      { kind: "cashier", at: keeper, does: "talk" },
      { kind: "shopper", at: customer, does: "browseClothes" },
    ],
  };
}
