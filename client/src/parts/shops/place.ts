/* 衣服店 and 首飾店 — two little shops, same shell.
   Clothing: rails of recognisable garments on hangers (T恤 with sleeves,
   牛仔褲 with two legs, 正裝 with lapels and tie, 一字肩晚裝 with a flared
   skirt), mannequins, two fitting rooms with curtains and mirrors, and a
   shoe wall with a try-on bench and a low shoe mirror.
   Jewellery: glass cases with necklaces on busts, earrings, rings,
   watches and bracelets, plus try-on mirrors with stools.
   A shopkeeper stands at the counter; buying happens in the panel. */
import * as THREE from "three";
import { dailyNewArrivals } from "../../wardrobe";
import { cyl, mat, put, rbox, sph, torus, type Anchor, type ColorName } from "../shared/kit";

const PI = Math.PI;

/* garment colours beyond the shared palette, cached like kit materials */
const hexMats = new Map<string, THREE.MeshStandardMaterial>();
function cloth(hex: string, finish: "fabric" | "gloss" | "metal" = "fabric"): THREE.MeshStandardMaterial {
  const key = `${hex}|${finish}`;
  let m = hexMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: finish === "fabric" ? 0.95 : finish === "gloss" ? 0.25 : 0.3,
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
function wall(parent: THREE.Object3D, x: number, z: number, len: number, ry: number, h: number, color: ColorName = "cream"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(len, h, 0.18, 0.03), mat(color, "satin"), { at: [0, h / 2, 0] });
  put(g, rbox(len, 0.07, 0.24, 0.02), mat("oak", "satin"), { at: [0, h + 0.02, 0] });
}
function lamp(parent: THREE.Object3D, x: number, z: number): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, cyl(0.012, 0.012, 0.55, 6), mat("charcoal"), { at: [0, 2.05, 0], shadow: false });
  put(g, cyl(0.09, 0.24, 0.18, 16, true), mat("brass", "metal"), { at: [0, 1.74, 0] });
  put(g, sph(0.085, 12, 9), mat("glowWarm", "glow"), { at: [0, 1.66, 0], shadow: false });
}

/* ---------------- garments on hangers ----------------
   Each garment is a flat extruded outline with the details that make it
   read as that piece of clothing, hanging from a real hanger. The group
   origin is the rail bar; the garment hangs below it. */
type GarmentKind = "tee" | "jeans" | "jacket" | "suit" | "gown" | "dress" | "skirt" | "coat";

function shapeMesh(points: [number, number][], material: THREE.Material, depth = 0.035): THREE.Mesh {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

function hanger(parent: THREE.Object3D): void {
  put(parent, torus(0.035, 0.007, 6, 14, PI), mat("steel", "metal"), { at: [0, 0.035, 0], rot: [0, 0, 0] });
  put(parent, cyl(0.007, 0.007, 0.07, 6), mat("steel", "metal"), { at: [0, -0.02, 0] });
  for (const s of [-1, 1])
    put(parent, cyl(0.008, 0.008, 0.24, 6), mat("walnut", "satin"), { at: [s * 0.1, -0.085, 0], rot: [0, 0, s * 1.18] });
  put(parent, cyl(0.007, 0.007, 0.4, 6), mat("walnut", "satin"), { at: [0, -0.135, 0], rot: [0, 0, PI / 2] });
}

function garment(kind: GarmentKind, hex: string): THREE.Group {
  const g = new THREE.Group();
  hanger(g);
  const m = cloth(hex);
  const top = -0.1; // shoulders just under the hanger bar
  if (kind === "tee") {
    g.add(shapeMesh([
      [-0.07, top], [-0.17, top - 0.02], [-0.27, top - 0.16], [-0.19, top - 0.23], [-0.155, top - 0.17],
      [-0.15, top - 0.52], [0.15, top - 0.52], [0.155, top - 0.17], [0.19, top - 0.23], [0.27, top - 0.16],
      [0.17, top - 0.02], [0.07, top], [0.04, top - 0.045], [-0.04, top - 0.045],
    ], m));
    put(g, torus(0.055, 0.012, 6, 16, PI), cloth(hex), { at: [0, top - 0.01, 0.02], rot: [0, 0, PI] }); // collar rib
    put(g, rbox(0.09, 0.07, 0.012, 0.005), cloth("#ffffff"), { at: [-0.07, top - 0.24, 0.026] }); // chest print
  } else if (kind === "jeans") {
    const y = top - 0.03;
    g.add(shapeMesh([
      [-0.16, y], [0.16, y], [0.145, y - 0.62], [0.045, y - 0.62], [0.012, y - 0.3],
      [-0.012, y - 0.3], [-0.045, y - 0.62], [-0.145, y - 0.62],
    ], m, 0.045));
    put(g, rbox(0.33, 0.055, 0.055, 0.01), cloth(hex), { at: [0, y - 0.01, 0] }); // waistband
    put(g, sph(0.016, 8, 6), mat("brass", "metal"), { at: [0, y - 0.01, 0.032] }); // button
    for (const s of [-1, 1]) {
      put(g, rbox(0.085, 0.09, 0.012, 0.005), cloth(hex), { at: [s * 0.095, y - 0.1, 0.028], rot: [0, 0, s * 0.18] }); // pockets
      put(g, rbox(0.1, 0.035, 0.05, 0.008), cloth("#dfe9f2"), { at: [s * 0.095, y - 0.605, 0] }); // turned-up cuffs
    }
  } else if (kind === "jacket" || kind === "suit" || kind === "coat") {
    const len = kind === "coat" ? 0.82 : 0.62;
    g.add(shapeMesh([
      [-0.06, top], [-0.18, top - 0.02], [-0.225, top - len + 0.14], [-0.155, top - len + 0.12], [-0.15, top - 0.3],
      [-0.155, top - len], [0.155, top - len], [0.15, top - 0.3], [0.155, top - len + 0.12], [0.225, top - len + 0.14],
      [0.18, top - 0.02], [0.06, top],
    ], m, 0.045));
    // shirt V, lapels, buttons; a tie on the suit
    const shirt = shapeMesh([[-0.055, top - 0.01], [0.055, top - 0.01], [0, top - 0.3]], cloth("#fdfcfa"), 0.012);
    shirt.position.z = 0.026;
    g.add(shirt);
    for (const s of [-1, 1])
      put(g, rbox(0.055, 0.24, 0.014, 0.005), cloth(hex), { at: [s * 0.062, top - 0.15, 0.032], rot: [0, 0, s * 0.32] });
    if (kind === "suit") {
      put(g, rbox(0.035, 0.2, 0.014, 0.005), cloth("#8a2432"), { at: [0, top - 0.16, 0.04] });
      put(g, sph(0.02, 8, 6), cloth("#8a2432"), { at: [0, top - 0.045, 0.04] });
    }
    for (let i = 0; i < 3; i++)
      put(g, sph(0.014, 8, 6), mat("brass", "metal"), { at: [0, top - 0.36 - i * 0.11, 0.032] });
    if (kind === "coat") put(g, rbox(0.32, 0.045, 0.055, 0.01), cloth("#5a4632"), { at: [0, top - 0.42, 0] }); // belt
  } else if (kind === "gown") {
    // 一字肩: straight off-shoulder neckline, fitted waist, flared skirt
    g.add(shapeMesh([
      [-0.16, top - 0.04], [-0.05, top - 0.075], [0, top - 0.055], [0.05, top - 0.075], [0.16, top - 0.04],
      [0.115, top - 0.3], [0.13, top - 0.36], [0.27, top - 1.02], [0.12, top - 1.06], [-0.12, top - 1.06],
      [-0.27, top - 1.02], [-0.13, top - 0.36], [-0.115, top - 0.3],
    ], m, 0.04));
    put(g, rbox(0.34, 0.055, 0.05, 0.02), cloth(hex), { at: [0, top - 0.045, 0] }); // off-shoulder band
    put(g, rbox(0.26, 0.05, 0.05, 0.015), cloth("#f3d48a", "gloss"), { at: [0, top - 0.34, 0] }); // sash
    put(g, sph(0.035, 10, 8), cloth("#f3d48a", "gloss"), { at: [0.14, top - 0.34, 0.02], scale: [1.4, 0.8, 0.7] }); // bow
    for (let i = 0; i < 9; i++) // sparkles on the skirt
      put(g, sph(0.011, 6, 5), cloth("#ffffff", "gloss"), {
        at: [Math.sin(i * 2.4) * (0.08 + (i % 3) * 0.05), top - 0.5 - i * 0.055, 0.028], shadow: false,
      });
  } else if (kind === "dress") {
    g.add(shapeMesh([
      [-0.13, top - 0.02], [-0.045, top - 0.07], [0.045, top - 0.07], [0.13, top - 0.02],
      [0.1, top - 0.28], [0.24, top - 0.68], [0.1, top - 0.72], [-0.1, top - 0.72], [-0.24, top - 0.68], [-0.1, top - 0.28],
    ], m, 0.04));
    for (const s of [-1, 1]) put(g, cyl(0.008, 0.008, 0.09, 5), cloth(hex), { at: [s * 0.11, top + 0.02, 0] }); // straps
    put(g, rbox(0.21, 0.04, 0.045, 0.01), cloth("#ffffff"), { at: [0, top - 0.29, 0] }); // waist ribbon
    for (let i = 0; i < 6; i++) // floral dots
      put(g, sph(0.016, 7, 6), cloth("#ffffff"), { at: [Math.sin(i * 2.1) * 0.11, top - 0.42 - (i % 3) * 0.1, 0.026], shadow: false });
  } else { // skirt
    const y = top - 0.04;
    g.add(shapeMesh([[-0.13, y], [0.13, y], [0.23, y - 0.46], [0.1, y - 0.5], [-0.1, y - 0.5], [-0.23, y - 0.46]], m, 0.04));
    put(g, rbox(0.27, 0.045, 0.05, 0.01), cloth(hex), { at: [0, y - 0.01, 0] });
    for (let i = -3; i <= 3; i++) // pleats
      put(g, rbox(0.014, 0.42, 0.012, 0.004), cloth("#ffffff"), { at: [i * 0.052, y - 0.26, 0.026], rot: [0, 0, -i * 0.045] });
  }
  // price tag swinging at the side
  put(g, rbox(0.07, 0.1, 0.008, 0.004), cloth("#fff8ec"), { at: [0.21, top - 0.3, 0.03], rot: [0, 0, 0.16] });
  return g;
}

interface RailSpec { label: string; items: [GarmentKind, string][] }
function rail(parent: THREE.Object3D, x: number, z: number, ry: number, spec: RailSpec): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  for (const sx of [-1.25, 1.25]) {
    put(g, cyl(0.028, 0.028, 1.58, 8), mat("steel", "metal"), { at: [sx, 0.79, 0] });
    put(g, rbox(0.34, 0.035, 0.42, 0.01), mat("steel", "metal"), { at: [sx, 0.02, 0] }); // feet
    put(g, sph(0.045, 10, 8), mat("brass", "metal"), { at: [sx, 1.62, 0] });
  }
  put(g, cyl(0.022, 0.022, 2.56, 8), mat("steel", "metal"), { at: [0, 1.56, 0], rot: [0, 0, PI / 2] });
  spec.items.forEach(([kind, hex], i) => {
    const piece = garment(kind, hex);
    piece.position.set(-1.05 + i * 0.42, 1.56, (i % 2 ? 0.035 : -0.02));
    piece.rotation.y = (i % 3 - 1) * 0.07;
    g.add(piece);
  });
  // folded stacks on a low shelf under the rail
  put(g, rbox(2.4, 0.045, 0.4, 0.01), mat("oak", "satin"), { at: [0, 0.3, 0] });
  spec.items.slice(0, 4).forEach(([, hex], i) => {
    for (let k = 0; k < 3; k++)
      put(g, rbox(0.4, 0.07, 0.3, 0.025), cloth(k === 1 ? "#ffffff" : hex), { at: [-0.88 + i * 0.58, 0.36 + k * 0.072, 0] });
  });
  sign(g, spec.label, 1.15, [0, 1.92, 0.05]);
}

/** A dress-form mannequin wearing the piece, on a stand. */
function mannequin(parent: THREE.Object3D, x: number, z: number, ry: number, kind: "gown" | "suit", hex: string): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, cyl(0.2, 0.24, 0.045, 18), mat("walnut", "satin"), { at: [0, 0.025, 0] });
  put(g, cyl(0.022, 0.022, 0.72, 8), mat("brass", "metal"), { at: [0, 0.4, 0] });
  // torso form
  put(g, sph(0.21, 16, 12), cloth("#e8ddc8"), { at: [0, 1.12, 0], scale: [1, 1.45, 0.72] });
  put(g, cyl(0.045, 0.055, 0.12, 10), cloth("#e8ddc8"), { at: [0, 1.46, 0] });
  put(g, sph(0.04, 10, 8), mat("walnut", "satin"), { at: [0, 1.55, 0] });
  if (kind === "gown") {
    put(g, cyl(0.185, 0.15, 0.34, 18), cloth(hex), { at: [0, 1.18, 0], scale: [1, 1, 0.74] }); // bodice
    put(g, torus(0.185, 0.035, 8, 22), cloth(hex), { at: [0, 1.34, 0], rot: [PI / 2, 0, 0], scale: [1, 0.74, 1] }); // 一字肩 band
    put(g, cyl(0.16, 0.42, 0.85, 22, true), cloth(hex), { at: [0, 0.62, 0] }); // flared skirt
    put(g, torus(0.16, 0.028, 8, 22), cloth("#f3d48a", "gloss"), { at: [0, 1.03, 0], rot: [PI / 2, 0, 0] }); // sash
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      put(g, sph(0.013, 6, 5), cloth("#ffffff", "gloss"), {
        at: [Math.cos(a) * (0.22 + (i % 3) * 0.07), 0.85 - (i % 4) * 0.16, Math.sin(a) * (0.22 + (i % 3) * 0.07)], shadow: false,
      });
    }
  } else {
    put(g, cyl(0.2, 0.165, 0.52, 18), cloth(hex), { at: [0, 1.1, 0], scale: [1, 1, 0.74] }); // jacket
    put(g, rbox(0.13, 0.34, 0.03, 0.01), cloth("#fdfcfa"), { at: [0, 1.2, 0.135] }); // shirt
    put(g, rbox(0.04, 0.26, 0.02, 0.006), cloth("#8a2432"), { at: [0, 1.18, 0.155] }); // tie
    for (const s of [-1, 1]) put(g, cyl(0.075, 0.06, 0.62, 10), cloth(hex), { at: [s * 0.1, 0.55, 0] }); // trouser legs
  }
}

/* ---------------- shoes ---------------- */
type ShoeKind = "heels" | "sneakers" | "sandals" | "slippers" | "leather";
function shoe(parent: THREE.Object3D, x: number, y: number, z: number, ry: number, kind: ShoeKind, hex: string): void {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const m = cloth(hex, kind === "heels" || kind === "leather" ? "gloss" : "fabric");
  if (kind === "heels") {
    put(g, rbox(0.09, 0.035, 0.27, 0.015), m, { at: [0, 0.055, 0.01], rot: [0.32, 0, 0] }); // sloped sole
    put(g, cyl(0.013, 0.02, 0.11, 8), m, { at: [0, 0.055, -0.105] }); // heel spike
    put(g, sph(0.052, 12, 9), m, { at: [0, 0.045, 0.1], scale: [0.85, 0.62, 1.5] }); // toe box
    put(g, torus(0.045, 0.009, 6, 16, PI), m, { at: [0, 0.1, -0.055], rot: [0.5, 0, 0] }); // ankle strap
  } else if (kind === "sneakers") {
    put(g, rbox(0.1, 0.04, 0.28, 0.018), cloth("#ffffff"), { at: [0, 0.02, 0] }); // sole
    put(g, sph(0.058, 12, 9), m, { at: [0, 0.065, 0.015], scale: [0.88, 0.78, 2.3] }); // upper
    for (let i = 0; i < 3; i++)
      put(g, rbox(0.07, 0.012, 0.02, 0.004), cloth("#ffffff"), { at: [0, 0.1 - i * 0.012, 0.055 - i * 0.045], rot: [0.5, 0, 0] }); // laces
  } else if (kind === "sandals") {
    put(g, rbox(0.095, 0.025, 0.27, 0.012), cloth("#c9a06a"), { at: [0, 0.013, 0] });
    for (const dz of [0.075, 0.0]) put(g, torus(0.048, 0.011, 6, 16, PI), m, { at: [0, 0.03, dz], rot: [0, PI / 2, 0] });
    put(g, torus(0.042, 0.01, 6, 16, PI), m, { at: [0, 0.055, -0.085], rot: [0.4, PI / 2, 0] });
  } else if (kind === "slippers") {
    put(g, rbox(0.1, 0.03, 0.26, 0.015), cloth("#ffffff"), { at: [0, 0.015, 0] });
    put(g, sph(0.062, 12, 9), m, { at: [0, 0.045, 0.045], scale: [0.9, 0.72, 1.5] }); // fluffy top
    put(g, sph(0.028, 9, 7), cloth("#ffffff"), { at: [0, 0.095, 0.1] }); // pompom
  } else {
    put(g, rbox(0.095, 0.03, 0.28, 0.014), cloth("#3a2a1c"), { at: [0, 0.015, 0] });
    put(g, sph(0.056, 12, 9), m, { at: [0, 0.055, 0.01], scale: [0.88, 0.72, 2.35] });
    put(g, rbox(0.085, 0.045, 0.07, 0.01), cloth("#3a2a1c"), { at: [0, 0.022, -0.1] }); // heel block
  }
}
function shoePair(parent: THREE.Object3D, x: number, y: number, z: number, ry: number, kind: ShoeKind, hex: string): void {
  const c = Math.cos(ry), s = Math.sin(ry);
  shoe(parent, x - 0.065 * c, y, z + 0.065 * s, ry, kind, hex);
  shoe(parent, x + 0.065 * c, y, z - 0.065 * s, ry, kind, hex);
}

const SHOE_ROWS: [ShoeKind, string, string][] = [
  ["heels", "#b34f38", "高跟鞋"], ["heels", "#d8dce2", "高跟鞋"], ["sandals", "#e0a458", "涼鞋"],
  ["sneakers", "#ffffff", "波鞋"], ["sneakers", "#e08a4c", "波鞋"], ["leather", "#4a3220", "皮鞋"],
  ["slippers", "#e58aa5", "拖鞋"], ["sandals", "#61805a", "涼鞋"], ["sneakers", "#5b7fa6", "波鞋"],
];
function shoeWall(parent: THREE.Object3D, x: number, z: number, ry: number): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(2.5, 1.72, 0.1, 0.03), mat("oak", "satin"), { at: [0, 0.86, -0.16] });
  for (let row = 0; row < 3; row++) {
    const y = 0.34 + row * 0.5;
    put(g, rbox(2.36, 0.045, 0.42, 0.01), mat("walnut", "satin"), { at: [0, y, 0] });
    for (let i = 0; i < 3; i++) {
      const [kind, hex] = SHOE_ROWS[row * 3 + i]!;
      shoePair(g, -0.78 + i * 0.78, y + 0.025, 0.02, 0.12, kind, hex);
    }
  }
  sign(g, "鞋區 · 試鞋", 1.2, [0, 1.98, 0.02]);
}

/* ---------------- fitting rooms ---------------- */
function mirrorPanel(parent: THREE.Object3D, x: number, y: number, z: number, ry: number, w: number, h: number): void {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(w + 0.09, h + 0.09, 0.045, 0.02), mat("walnut", "satin"), { at: [0, 0, -0.015] });
  put(g, rbox(w, h, 0.02, 0.01), cloth("#cfe6ec", "gloss"), { at: [0, 0, 0.012], shadow: false });
  put(g, rbox(w * 0.34, h * 0.72, 0.006, 0.003), cloth("#ffffff", "gloss"), { at: [-w * 0.2, 0.04, 0.026], rot: [0, 0, 0.32], shadow: false }); // sheen
}

/** One fitting booth against the left wall; returns its curtain group. */
function fittingBooth(parent: THREE.Object3D, zc: number, curtainHex: string, garmentHex: string): THREE.Group {
  const g = new THREE.Group(); parent.add(g);
  const x0 = -6.42, x1 = -4.92, half = 0.86;
  // partitions (front wall has the curtained opening)
  for (const dz of [-half, half]) {
    put(g, rbox(x1 - x0, 1.95, 0.09, 0.02), mat("linen", "satin"), { at: [(x0 + x1) / 2, 0.975, zc + dz] });
    put(g, rbox(x1 - x0, 0.07, 0.13, 0.02), mat("oak", "satin"), { at: [(x0 + x1) / 2, 1.98, zc + dz] });
  }
  put(g, rbox(0.09, 0.42, half * 2, 0.02), mat("linen", "satin"), { at: [x1, 1.78, zc] }); // header above curtain
  put(g, cyl(0.02, 0.02, half * 2, 8), mat("brass", "metal"), { at: [x1, 1.56, zc], rot: [PI / 2, 0, 0] }); // curtain rail
  // inside: mirror on the back wall, hooks with a garment, stool, rug, light
  mirrorPanel(g, x0 + 0.07, 1.02, zc, PI / 2, 0.72, 1.5);
  const hanging = garment("dress", garmentHex);
  hanging.position.set(x0 + 0.32, 1.52, zc - 0.55);
  hanging.rotation.y = PI / 2;
  hanging.scale.setScalar(0.92);
  g.add(hanging);
  put(g, sph(0.03, 8, 6), mat("brass", "metal"), { at: [x0 + 0.14, 1.56, zc + 0.5] }); // hook
  put(g, cyl(0.17, 0.19, 0.07, 14), mat("rose", "fabric"), { at: [x0 + 0.42, 0.42, zc + 0.48] }); // stool seat
  put(g, cyl(0.03, 0.05, 0.4, 8), mat("walnut", "satin"), { at: [x0 + 0.42, 0.2, zc + 0.48] });
  put(g, rbox(1.15, 0.025, 1.35, 0.03), mat("blush", "fabric"), { at: [(x0 + x1) / 2, 0.013, zc], shadow: false });
  put(g, sph(0.07, 10, 8), mat("glowWarm", "glow"), { at: [(x0 + x1) / 2, 1.86, zc], shadow: false });
  sign(g, "試衣間", 0.85, [x1 + 0.06, 1.8, zc], PI / 2, "#fdf3e6", "#8a5a3c");
  // pleated curtain: bunches to one side when open
  const curtain = new THREE.Group();
  curtain.name = "mv-curtain";
  curtain.position.set(x1, 0, zc);
  g.add(curtain);
  for (let i = 0; i < 11; i++) {
    const dz = -0.78 + i * 0.156;
    put(curtain, cyl(0.055, 0.065, 1.5, 8), cloth(curtainHex), { at: [Math.sin(i * 2.6) * 0.035, 0.79, dz], scale: [0.62, 1, 1] });
  }
  put(curtain, rbox(0.05, 0.09, 1.66, 0.02), cloth(curtainHex), { at: [0, 1.52, 0] }); // gathered top
  return curtain;
}

/* ---------------- jewellery ---------------- */
function jewelPiece(parent: THREE.Object3D, x: number, y: number, z: number, kind: string, hex: string): void {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const gold = cloth("#d6a757", "metal");
  if (kind === "項鏈") {
    put(g, cyl(0.055, 0.1, 0.2, 12), cloth("#2e2c34"), { at: [0, 0.1, 0], scale: [1, 1, 0.7] }); // bust
    put(g, torus(0.075, 0.008, 6, 22), gold, { at: [0, 0.16, 0.015], rot: [0.5, 0, 0] }); // chain
    put(g, sph(0.028, 10, 8), cloth(hex, "gloss"), { at: [0, 0.085, 0.055] }); // pendant
  } else if (kind === "耳環") {
    put(g, rbox(0.13, 0.18, 0.02, 0.008), cloth("#fdf3e6"), { at: [0, 0.1, -0.02], rot: [-0.16, 0, 0] }); // card
    for (const s of [-1, 1]) {
      put(g, sph(0.013, 8, 6), gold, { at: [s * 0.035, 0.15, 0.005] });
      put(g, sph(0.026, 10, 8), cloth(hex, "gloss"), { at: [s * 0.035, 0.085, 0.01], scale: [1, 1.3, 1] });
    }
  } else if (kind === "戒指") {
    put(g, cyl(0.055, 0.065, 0.07, 12), cloth("#7a2436"), { at: [0, 0.035, 0] }); // cushion
    put(g, torus(0.038, 0.009, 6, 20), gold, { at: [0, 0.1, 0], rot: [0.35, 0, 0] });
    put(g, sph(0.022, 8, 6), cloth(hex, "gloss"), { at: [0, 0.14, 0.012] }); // stone
  } else if (kind === "手錶") {
    put(g, torus(0.062, 0.016, 8, 22), cloth(hex), { at: [0, 0.085, 0], rot: [0.25, 0, 0] }); // strap
    put(g, cyl(0.042, 0.042, 0.02, 16), gold, { at: [0, 0.145, 0.02], rot: [PI / 2 - 0.25, 0, 0] }); // case
    put(g, cyl(0.034, 0.034, 0.022, 16), cloth("#fdfcfa", "gloss"), { at: [0, 0.145, 0.021], rot: [PI / 2 - 0.25, 0, 0] }); // face
  } else if (kind === "手鐲" || kind === "手鏈") {
    put(g, cyl(0.045, 0.045, 0.16, 12), cloth("#2e2c34"), { at: [0, 0.08, 0], rot: [0, 0, PI / 2.4] }); // stand bar
    for (let i = 0; i < 3; i++)
      put(g, torus(0.055, 0.011, 7, 22), cloth(hex, i === 1 ? "gloss" : "metal"), { at: [-0.035 + i * 0.035, 0.075, 0.01], rot: [0.15, 0.25, 0] });
  } else { // 髮飾
    put(g, rbox(0.16, 0.03, 0.05, 0.01), gold, { at: [0, 0.06, 0], rot: [0, 0, 0.1] });
    for (let i = 0; i < 3; i++)
      put(g, sph(0.026, 9, 7), cloth(hex, "gloss"), { at: [-0.05 + i * 0.05, 0.1, 0.01], scale: [1, 0.75, 1] }); // blossoms
    put(g, rbox(0.14, 0.1, 0.015, 0.006), cloth("#fdf3e6"), { at: [0, 0.045, -0.035], rot: [-0.2, 0, 0] });
  }
}
function jewelCase(parent: THREE.Object3D, x: number, z: number, ry: number, label: string, kinds: [string, string][]): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(2.0, 0.68, 0.62, 0.03), mat("walnut", "satin"), { at: [0, 0.34, 0] });
  put(g, rbox(2.06, 0.05, 0.68, 0.015), mat("brass", "metal"), { at: [0, 0.7, 0] });
  put(g, rbox(1.86, 0.045, 0.5, 0.01), cloth("#3d3448"), { at: [0, 0.745, 0] }); // velvet pad
  kinds.forEach(([kind, hex], i) => jewelPiece(g, -0.68 + i * 0.45, 0.77, (i % 2 ? 0.1 : -0.08), kind, hex));
  put(g, rbox(1.94, 0.4, 0.58, 0.02), mat("glass", "glass"), { at: [0, 0.95, 0], shadow: false });
  for (const sx of [-0.97, 0.97]) put(g, rbox(0.035, 0.42, 0.035, 0.008), mat("brass", "metal"), { at: [sx, 0.94, 0.29] });
  put(g, rbox(1.98, 0.035, 0.035, 0.008), mat("brass", "metal"), { at: [0, 1.16, 0.29] });
  sign(g, label, 0.95, [0, 1.42, 0.3]);
}

export interface ShopPlace {
  group: THREE.Group; size: [number, number];
  obstacles: [number, number, number, number][];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  update?: (t: number, night: boolean) => void;
  /** Fitting-room curtains, one per booth: 0 bunched open, 1 drawn closed. */
  setCurtains?: (ks: readonly number[]) => void;
}

/** In short steps, so that the picture goes on meanwhile. */
export function* buildShop(kind: "clothing" | "jewelry"): Generator<void, ShopPlace> {
  const group = new THREE.Group(); group.name = kind;
  const obstacles: [number, number, number, number][] = [];
  put(group, rbox(13, 0.08, 9.4, 0.02), mat(kind === "clothing" ? "linen" : "sand", "satin"), { at: [0, -0.04, 0] }); yield;
  wall(group, 0, -4.6, 13, 0, 2.2); yield;
  wall(group, -6.5, 0, 9.4, PI / 2, 2.2); yield;
  wall(group, 6.5, 0, 9.4, PI / 2, 2.2); yield;
  wall(group, -4.4, 4.6, 4.2, 0, 1.05); yield;
  wall(group, 4.4, 4.6, 4.2, 0, 1.05); yield;
  sign(group, kind === "clothing" ? "衣服店" : "首飾店", 3.2, [0, 2.0, -4.45],
    0, kind === "clothing" ? "#fdf3e6" : "#2e2c34", kind === "clothing" ? "#8a5a3c" : "#f3d48a"); yield;
  lamp(group, -3.4, -1.6); lamp(group, 0, -1.6); lamp(group, 3.4, -1.6); lamp(group, 0, 1.8); yield;

  const curtains: THREE.Group[] = [];
  if (kind === "clothing") {
    rail(group, -4.5, -3.55, 0, {
      label: "休閒T恤",
      items: [["tee", "#ffffff"], ["tee", "#a8c3a0"], ["tee", "#f0a08a"], ["tee", "#5b7fa6"], ["tee", "#f5d67b"], ["tee", "#3a3a3a"]],
    });
    rail(group, -1.5, -3.55, 0, {
      label: "牛仔",
      items: [["jeans", "#2c4a6e"], ["jeans", "#bcd2e4"], ["jacket", "#5b7fa6"], ["jeans", "#3a5a7c"], ["jacket", "#2c4a6e"], ["jeans", "#8fb2cc"]],
    });
    rail(group, 1.5, -3.55, 0, {
      label: "正裝",
      items: [["suit", "#1e1e24"], ["suit", "#2c3e5a"], ["jacket", "#e0d2b8"], ["suit", "#4a4a52"], ["coat", "#8a8f96"], ["jacket", "#766b5c"]],
    });
    rail(group, 4.5, -3.55, 0, {
      label: "晚裝",
      items: [["gown", "#8a2432"], ["gown", "#2c4a8a"], ["gown", "#c94f72"], ["gown", "#5a4a8a"], ["gown", "#1e5a4a"], ["gown", "#d4a017"]],
    });
    rail(group, -5.85, -1.35, PI / 2, {
      label: "連衣裙 · 裙子",
      items: [["dress", "#f5d67b"], ["dress", "#e58aa5"], ["skirt", "#f2c9d4"], ["dress", "#a8c3a0"], ["skirt", "#bcd2e4"], ["dress", "#f0a08a"]],
    });
    obstacles.push(
      [-4.5, -3.55, 2.7, 0.55], [-1.5, -3.55, 2.7, 0.55], [1.5, -3.55, 2.7, 0.55], [4.5, -3.55, 2.7, 0.55],
      [-5.85, -1.35, 0.55, 2.7],
    );
    // fitting rooms along the left wall; ONE wide full-length mirror
    // BETWEEN the two booths, so neither curtained doorway is blocked
    curtains.push(fittingBooth(group, 1.45, "#c9859b", "#e58aa5"));
    curtains.push(fittingBooth(group, 3.3, "#7d9b76", "#a8c3a0"));
    // collision is the partitions only — the booth interiors and their
    // curtained openings stay walkable, the walls do not
    for (const zc of [1.45, 3.3]) for (const dz of [-0.86, 0.86])
      obstacles.push([-5.67, zc + dz, 1.55, 0.16]);
    mirrorPanel(group, -4.58, 1.0, 2.38, PI / 2, 1.15, 1.62);
    obstacles.push([-4.58, 2.38, 0.2, 1.28]);
    sign(group, "試衣鏡", 0.9, [-4.5, 2.02, 2.38], PI / 2);
    put(group, rbox(0.7, 0.03, 2.9, 0.03), mat("sage", "fabric"), { at: [-4.05, 0.015, 2.38], shadow: false }); // runner rug
    // shoe wall + try-on bench + low shoe mirror on the right; the bench
    // sits west enough that the aisle in FRONT of it (east) is where they
    // stand, back onto the seat, and stand up forwards again
    shoeWall(group, 5.95, -0.9, -PI / 2);
    obstacles.push([5.95, -0.9, 0.6, 2.6]);
    const bench = new THREE.Group(); bench.position.set(4.18, 0, 0.2); group.add(bench);
    put(bench, rbox(0.56, 0.13, 1.95, 0.05), mat("rose", "fabric"), { at: [0, 0.36, 0] }); // cushioned seat, top 0.425
    put(bench, rbox(0.1, 0.42, 1.95, 0.03), mat("walnut", "satin"), { at: [-0.26, 0.45, 0] }); // low back, west side
    for (const dz of [-0.85, 0.85]) put(bench, rbox(0.44, 0.3, 0.09, 0.02), mat("walnut", "satin"), { at: [0, 0.15, dz] });
    sign(group, "試鞋座位", 0.95, [4.18, 1.05, 0.2], -PI / 2);
    obstacles.push([4.18, 0.2, 0.65, 2.05]);
    mirrorPanel(group, 5.5, 0.42, 0.2, -PI / 2, 1.5, 0.62); // angled shoe mirror
    obstacles.push([5.5, 0.2, 0.2, 1.6]);
    // shoe boxes and the pairs waiting to be tried, at the bench ends —
    // clear of the front aisle where feet land
    for (let i = 0; i < 3; i++)
      put(group, rbox(0.42, 0.15, 0.3, 0.02), cloth(["#f2c9d4", "#bcd2e4", "#f5d67b"][i]!), { at: [5.35, 0.08 + i * 0.155, 1.55], rot: [0, i * 0.14, 0] });
    shoePair(group, 5.15, 0, -1.05, -PI / 2 + 0.15, "heels", "#b34f38");
    shoePair(group, 5.15, 0, 1.35, -PI / 2 - 0.1, "sneakers", "#e08a4c");
    // mannequins flanking the way in, folded-clothes table in the middle
    mannequin(group, -2.75, 1.55, 0.35, "gown", "#c94f72");
    mannequin(group, 2.75, 1.55, -0.35, "suit", "#2c3e5a");
    obstacles.push([-2.75, 1.55, 0.75, 0.75], [2.75, 1.55, 0.75, 0.75]);
    const table = new THREE.Group(); table.position.set(0, 0, -0.95); group.add(table);
    put(table, rbox(2.2, 0.07, 0.95, 0.02), mat("oak", "satin"), { at: [0, 0.62, 0] });
    for (const [lx, lz] of [[-1.0, -0.38], [1.0, -0.38], [-1.0, 0.38], [1.0, 0.38]] as const)
      put(table, cyl(0.03, 0.03, 0.62, 8), mat("walnut", "satin"), { at: [lx, 0.31, lz] });
    // today's new arrivals on the middle table, in today's colours
    dailyNewArrivals().clothing.slice(0, 4).forEach((item, i) => {
      for (let k = 0; k < 3; k++)
        put(table, rbox(0.42, 0.075, 0.34, 0.03), cloth(k === 1 ? "#ffffff" : item.color), { at: [-0.78 + i * 0.52, 0.7 + k * 0.078, 0] });
    });
    sign(group, "今日新款", 1.05, [0, 1.25, -0.95], 0, "#fdf3e6", "#b34f38");
    obstacles.push([0, -0.95, 2.3, 1.05]);
  } else {
    jewelCase(group, -4.5, -3.45, 0, "項鏈", [["項鏈", "#f2c14e"], ["項鏈", "#e8c39a"], ["項鏈", "#f2ead8"], ["項鏈", "#d27f86"]]);
    jewelCase(group, -1.5, -3.45, 0, "耳環", [["耳環", "#f2ead8"], ["耳環", "#f5d67b"], ["耳環", "#e58aa5"], ["耳環", "#a9cbd9"]]);
    jewelCase(group, 1.5, -3.45, 0, "戒指", [["戒指", "#d8ecf5"], ["戒指", "#f2c14e"], ["戒指", "#e58aa5"], ["戒指", "#b9a8d0"]]);
    jewelCase(group, 4.5, -3.45, 0, "手錶", [["手錶", "#8a5a3a"], ["手錶", "#2e2c34"], ["手錶", "#9aa0a6"], ["手錶", "#7a2436"]]);
    jewelCase(group, -4.9, -0.7, PI / 3, "手鐲 · 手鏈", [["手鐲", "#7d9b76"], ["手鏈", "#d8dce2"], ["手鐲", "#f2c14e"], ["手鏈", "#e58aa5"]]);
    jewelCase(group, 4.9, -0.7, -PI / 3, "髮飾", [["髮飾", "#f2a8bc"], ["髮飾", "#f5d67b"], ["髮飾", "#b9a8d0"], ["髮飾", "#ffffff"]]);
    // today's new arrivals in the middle case, in today's colours
    jewelCase(group, 0, -0.95, 0, "今日新款",
      dailyNewArrivals().jewelry.map((item): [string, string] => [item.category, item.color]));
    obstacles.push(
      [-4.5, -3.45, 2.1, 0.75], [-1.5, -3.45, 2.1, 0.75], [1.5, -3.45, 2.1, 0.75], [4.5, -3.45, 2.1, 0.75],
      [-4.9, -0.7, 1.9, 1.3], [4.9, -0.7, 1.9, 1.3], [0, -0.95, 2.1, 0.75],
    );
    // try-on mirrors with stools, one each side
    for (const s of [-1, 1]) {
      mirrorPanel(group, s * 4.85, 1.05, 1.7, s < 0 ? PI / 2 : -PI / 2, 0.85, 1.55);
      sign(group, "試戴鏡", 0.85, [s * 4.8, 2.05, 1.7], s < 0 ? PI / 2 : -PI / 2);
      put(group, cyl(0.19, 0.21, 0.08, 14), mat("lilac", "fabric"), { at: [s * 4.35, 0.42, 2.55] });
      put(group, cyl(0.03, 0.05, 0.4, 8), mat("walnut", "satin"), { at: [s * 4.35, 0.2, 2.55] });
      // velvet tray with pieces waiting to be tried
      put(group, rbox(0.55, 0.05, 0.4, 0.015), cloth("#7a2436"), { at: [s * 4.3, 0.72, 0.95] });
      put(group, cyl(0.03, 0.05, 0.7, 8), mat("walnut", "satin"), { at: [s * 4.3, 0.35, 0.95] });
      jewelPiece(group, s * 4.3 - 0.13, 0.75, 0.95, "項鏈", "#f2c14e");
      jewelPiece(group, s * 4.3 + 0.14, 0.75, 0.95, "戒指", "#d8ecf5");
      obstacles.push([s * 4.85, 1.7, 0.4, 1.0], [s * 4.3, 0.95, 0.6, 0.5]);
    }
  } yield;

  // counter + till, shopkeeper behind it
  put(group, rbox(2.6, 0.82, 0.7, 0.03), mat("walnut", "satin"), { at: [0, 0.41, 2.6] }); yield;
  put(group, rbox(2.7, 0.06, 0.8, 0.02), mat("oak", "satin"), { at: [0, 0.85, 2.6] }); yield;
  put(group, rbox(0.42, 0.3, 0.36, 0.03), mat("charcoal", "satin"), { at: [0.7, 1.03, 2.6] }); yield;
  put(group, rbox(0.34, 0.22, 0.03, 0.01), mat("glowCool", "glow"), { at: [0.7, 1.12, 2.42], rot: [-0.3, 0, 0], shadow: false }); yield;
  // shopping bags waiting on the counter
  for (const [bx, hex] of [[-0.75, "#f2c9d4"], [-0.35, "#bcd2e4"]] as const) {
    put(group, rbox(0.3, 0.38, 0.16, 0.02), cloth(hex), { at: [bx, 1.07, 2.62] });
    put(group, torus(0.07, 0.01, 6, 14, PI), cloth("#8a5a3c"), { at: [bx, 1.27, 2.62] });
    yield;
  }
  sign(group, "收銀台", 1.1, [0, 1.55, 2.95]); yield;
  obstacles.push([0, 2.6, 2.7, 0.85]);
  put(group, cyl(0.2, 0.15, 0.34, 14), mat("terracotta", "satin"), { at: [5.8, 0.17, 3.8] }); yield;
  put(group, sph(0.34, 12, 9), mat("leaf"), { at: [5.8, 0.78, 3.8] }); yield;
  obstacles.push([5.8, 3.8, 0.5, 0.5]);

  const keeper: Anchor = {
    name: "shopkeeper", at: [0, 0, 3.35], facing: PI, pose: "stand", approach: [0, 3.9],
  };
  const boothZ = [1.45, 3.3];
  return {
    group, size: [13.4, 9.8], obstacles, spots: {},
    people: [{ kind: "cashier", at: keeper, does: "talk" }],
    setCurtains: curtains.length
      ? (ks: readonly number[]) => {
          curtains.forEach((curtain, i) => {
            const closed = Math.max(0, Math.min(1, ks[i] ?? ks[0] ?? 0));
            curtain.scale.z = 0.16 + 0.84 * closed;
            curtain.position.z = boothZ[i]! + (1 - closed) * 0.68;
          });
        }
      : undefined,
  };
}
