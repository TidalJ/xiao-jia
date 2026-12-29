/* Shared dressing for the travel destinations, the car showroom and the
   back garden: signs, trees, stalls, benches, lamps, fences and painted
   ground textures (grass, stone slabs, pavement, sand) so no scene is a
   flat colour block. */
import * as THREE from "three";
import { cyl, put, rbox, sph, torus } from "../shared/kit";

const PI = Math.PI;
const mats = new Map<string, THREE.MeshStandardMaterial>();
export function paint(hex: string, rough = 0.85): THREE.MeshStandardMaterial {
  const key = `${hex}|${rough}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
    mats.set(key, m);
  }
  return m;
}
export const woodMat = (hex = "#a97f4e") => paint(hex, 0.8);
export const leafMat = (hex = "#5f8a5a") => paint(hex, 0.95);

function signTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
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
export function sign(
  parent: THREE.Object3D, text: string, w: number,
  at: [number, number, number], ry = 0, bg = "#fff8ec", fg = "#433b31",
): THREE.Group {
  const board = new THREE.Group(); board.position.set(...at); board.rotation.y = ry; parent.add(board);
  put(board, rbox(w + 0.08, w / 4 + 0.08, 0.045, 0.02), woodMat("#8a5a3c"), { at: [0, 0, -0.012] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshStandardMaterial({ map: signTexture(text, bg, fg), roughness: 0.7 }));
  face.position.z = 0.014; board.add(face);
  return board;
}

/* Painted ground: grass speckle, stone slabs, pavement grid, sand, soil. */
const groundCache = new Map<string, THREE.CanvasTexture>();
export function groundTexture(kind: "grass" | "stone" | "pavement" | "sand" | "soil" | "deck"): THREE.CanvasTexture {
  const hit = groundCache.get(kind);
  if (hit) return hit;
  const c = document.createElement("canvas"); c.width = 512; c.height = 512;
  const g = c.getContext("2d")!;
  const base = { grass: "#8fbf7f", stone: "#c9c2b2", pavement: "#d8d4cc", sand: "#f2ddae", soil: "#7a5a3e", deck: "#c9a06a" }[kind];
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (kind === "grass") {
    for (let i = 0; i < 2600; i++) {
      g.strokeStyle = rnd() > 0.5 ? "rgba(90,140,80,0.55)" : "rgba(180,220,150,0.5)";
      g.lineWidth = 2;
      const x = rnd() * 512, y = rnd() * 512;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 6, y - 5 - rnd() * 6); g.stroke();
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = ["#f6ead6", "#f2c9d4", "#f3d48a"][i % 3]!;
      g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 3.2, 0, PI * 2); g.fill();
    }
  } else if (kind === "stone" || kind === "pavement") {
    const n = kind === "stone" ? 4 : 6, s = 512 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = (i + j) % 2 ? "rgba(255,255,255,0.08)" : "rgba(90,80,60,0.07)";
      g.fillRect(i * s, j * s, s, s);
    }
    g.strokeStyle = "rgba(100,92,76,0.55)"; g.lineWidth = 4;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke();
    }
    for (let i = 0; i < 500; i++) {
      g.fillStyle = "rgba(110,100,84,0.25)";
      g.fillRect(rnd() * 512, rnd() * 512, 3, 3);
    }
  } else if (kind === "sand") {
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(210,180,120,0.5)" : "rgba(255,246,220,0.6)";
      g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 1.8, 0, PI * 2); g.fill();
    }
    g.strokeStyle = "rgba(220,190,130,0.4)"; g.lineWidth = 5;
    for (let r = 0; r < 6; r++) {
      g.beginPath();
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, r * 90 + 40 + Math.sin(x / 60 + r) * 9);
      g.stroke();
    }
  } else if (kind === "soil") {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(60,40,24,0.4)" : "rgba(160,120,84,0.45)";
      g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 2 + rnd() * 4, 0, PI * 2); g.fill();
    }
  } else {
    for (let r = 0; r < 6; r++) {
      g.fillStyle = r % 2 ? "rgba(255,255,255,0.07)" : "rgba(90,60,30,0.08)";
      g.fillRect(0, r * 86, 512, 86);
      g.fillStyle = "rgba(90,60,30,0.4)"; g.fillRect(0, r * 86, 512, 3);
      g.strokeStyle = "rgba(120,84,44,0.25)"; g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = r * 86 + 22 + i * 22;
        g.beginPath(); g.moveTo(0, y);
        g.bezierCurveTo(150, y + 5, 340, y - 5, 512, y + 3); g.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3); tex.anisotropy = 4;
  groundCache.set(kind, tex);
  return tex;
}
export function ground(
  parent: THREE.Object3D, w: number, d: number,
  kind: "grass" | "stone" | "pavement" | "sand" | "soil" | "deck",
  at: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.08, d),
    new THREE.MeshStandardMaterial({ map: groundTexture(kind), roughness: 0.95 }),
  );
  m.position.set(at[0], at[1] - 0.04, at[2]);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function tree(parent: THREE.Object3D, x: number, z: number, s = 1, leaf = "#5f8a5a"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  put(g, cyl(0.09, 0.14, 1.15, 10), woodMat("#7a5a3a"), { at: [0, 0.58, 0] });
  put(g, sph(0.72, 16, 12), leafMat(leaf), { at: [0, 1.62, 0] });
  put(g, sph(0.52, 14, 10), leafMat(leaf), { at: [0.45, 1.3, 0.18] });
  put(g, sph(0.48, 14, 10), paint("#72906e", 0.95), { at: [-0.42, 1.36, -0.12] });
}
export function pine(parent: THREE.Object3D, x: number, z: number, s = 1): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  put(g, cyl(0.08, 0.12, 0.9, 9), woodMat("#6e4a2b"), { at: [0, 0.45, 0] });
  for (let i = 0; i < 3; i++)
    put(g, cyl(0.06, 0.78 - i * 0.2, 0.95, 12), leafMat(i % 2 ? "#41603b" : "#4b6b44"),
      { at: [0, 1.15 + i * 0.62, 0] });
}
export function palm(parent: THREE.Object3D, x: number, z: number, s = 1, lean = 0.16): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.z = lean; parent.add(g);
  for (let i = 0; i < 5; i++)
    put(g, cyl(0.075 - i * 0.008, 0.09 - i * 0.008, 0.55, 9), woodMat("#a98f66"),
      { at: [Math.sin(i * 0.32) * 0.16, 0.28 + i * 0.52, 0], rot: [0, 0, -0.3] });
  const top = new THREE.Group(); top.position.set(0.62, 2.85, 0); g.add(top);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    put(top, rbox(1.25, 0.035, 0.24, 0.015), leafMat("#5f9a5a"),
      { at: [Math.cos(a) * 0.55, 0.08 - Math.abs(Math.sin(a)) * 0.05, Math.sin(a) * 0.55], rot: [Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.5] });
  }
  for (let i = 0; i < 3; i++)
    put(top, sph(0.11, 10, 8), paint("#7a9a5a", 0.8), { at: [Math.cos(i * 2.1) * 0.16, -0.12, Math.sin(i * 2.1) * 0.16] });
}
export function bush(parent: THREE.Object3D, x: number, z: number, s = 1, flower = "#e8a0a8"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  put(g, sph(0.42, 14, 10), leafMat("#72906e"), { at: [0, 0.36, 0], scale: [1.15, 0.8, 1] });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    put(g, sph(0.055, 8, 6), paint(flower, 0.8),
      { at: [Math.cos(a) * 0.4, 0.42 + (i % 3) * 0.1, Math.sin(a) * 0.34], shadow: false });
  }
}
export function rock(parent: THREE.Object3D, x: number, z: number, s = 1): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  put(g, sph(0.5, 10, 8), paint("#9a958c", 0.95), { at: [0, 0.26, 0], scale: [1.2, 0.72, 0.95], rot: [0.2, x, 0.1] });
  put(g, sph(0.32, 9, 7), paint("#aaa49a", 0.95), { at: [0.42, 0.18, 0.2], scale: [1, 0.7, 0.9] });
}
export function lampPost(parent: THREE.Object3D, x: number, z: number, warm = "#ffd9a0"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, cyl(0.14, 0.17, 0.09, 12), paint("#3a3f44", 0.6), { at: [0, 0.045, 0] });
  put(g, cyl(0.03, 0.04, 1.85, 9), paint("#3a3f44", 0.6), { at: [0, 0.96, 0] });
  put(g, sph(0.15, 14, 10), new THREE.MeshStandardMaterial({
    color: warm, roughness: 0.4, emissive: new THREE.Color(warm), emissiveIntensity: 0.85,
  }), { at: [0, 1.98, 0], shadow: false });
  put(g, cyl(0.05, 0.19, 0.12, 12), paint("#3a3f44", 0.6), { at: [0, 2.14, 0] });
}
export function bench(parent: THREE.Object3D, x: number, z: number, ry = 0, color = "#a97f4e"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  for (let i = 0; i < 3; i++)
    put(g, rbox(1.7, 0.05, 0.14, 0.02), woodMat(color), { at: [0, 0.44, -0.16 + i * 0.16] });
  for (let i = 0; i < 2; i++)
    put(g, rbox(1.7, 0.13, 0.045, 0.02), woodMat(color), { at: [0, 0.68 + i * 0.2, -0.27], rot: [-0.16, 0, 0] });
  for (const sd of [-1, 1]) {
    put(g, rbox(0.07, 0.44, 0.5, 0.02), paint("#3a3f44", 0.6), { at: [sd * 0.74, 0.22, 0] });
    put(g, rbox(0.07, 0.62, 0.07, 0.02), paint("#3a3f44", 0.6), { at: [sd * 0.74, 0.68, -0.27], rot: [-0.16, 0, 0] });
  }
}
export function fence(parent: THREE.Object3D, x: number, z: number, len: number, ry = 0, color = "#c9b18c"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  const n = Math.max(2, Math.round(len / 0.55));
  for (let i = 0; i <= n; i++)
    put(g, rbox(0.09, 0.78, 0.045, 0.015), woodMat(color), { at: [-len / 2 + (i / n) * len, 0.39, 0] });
  for (const y of [0.28, 0.58])
    put(g, rbox(len, 0.07, 0.035, 0.012), woodMat(color), { at: [0, y, 0.035] });
}
/** Market stall with striped awning and goods on the counter. Faces +Z. */
export function stall(
  parent: THREE.Object3D, x: number, z: number, ry: number,
  awning: string, signText: string, goods: string[],
): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(2.3, 0.78, 0.85, 0.03), woodMat("#8a5a3c"), { at: [0, 0.39, 0] });
  put(g, rbox(2.44, 0.07, 0.98, 0.02), woodMat("#c9a06a"), { at: [0, 0.82, 0] });
  for (const sd of [-1, 1]) {
    put(g, cyl(0.035, 0.035, 1.85, 8), woodMat("#7a5a3a"), { at: [sd * 1.12, 0.93, 0.42] });
    put(g, cyl(0.035, 0.035, 1.65, 8), woodMat("#7a5a3a"), { at: [sd * 1.12, 0.83, -0.42] });
  }
  for (let i = 0; i < 6; i++)
    put(g, rbox(0.44, 0.045, 1.25, 0.015), paint(i % 2 ? "#fdf6ec" : awning, 0.9),
      { at: [-1.1 + i * 0.44, 1.92, 0.02], rot: [0.24, 0, 0] });
  sign(g, signText, 1.5, [0, 1.52, 0.5], 0, "#fff8ec", "#8a4a3a");
  goods.forEach((c, i) => {
    const gx = -0.85 + (i % 4) * 0.56, gz = i < 4 ? 0.18 : -0.18;
    put(g, rbox(0.42, 0.16, 0.34, 0.02), woodMat("#b98a5a"), { at: [gx, 0.94, gz] });
    for (let j = 0; j < 4; j++)
      put(g, sph(0.085, 10, 8), paint(c, 0.75),
        { at: [gx - 0.1 + (j % 2) * 0.2, 1.06, gz - 0.07 + Math.floor(j / 2) * 0.15] });
  });
}
/** Photo arch with flowers / lanterns, the check-in spot. Faces +Z. */
export function photoArch(parent: THREE.Object3D, x: number, z: number, ry: number, color: string, text: string): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  for (const sd of [-1, 1]) {
    put(g, cyl(0.055, 0.07, 2.15, 10), woodMat("#8a5a3c"), { at: [sd * 1.05, 1.08, 0] });
    put(g, sph(0.3, 12, 9), leafMat("#72906e"), { at: [sd * 1.05, 0.3, 0.1], scale: [1, 0.8, 1] });
  }
  put(g, torus(1.05, 0.05, 8, 26, PI), woodMat("#8a5a3c"), { at: [0, 2.12, 0] });
  for (let i = 0; i < 13; i++) {
    const a = (i / 12) * PI;
    put(g, sph(0.085, 9, 7), paint(i % 2 ? color : "#f6ead6", 0.8),
      { at: [Math.cos(a) * 1.05, 2.12 + Math.sin(a) * 1.05, 0.05], shadow: false });
  }
  sign(g, text, 1.35, [0, 2.42, 0.06], 0, "#fff8ec", "#8a4a3a");
}
export function stringLights(
  parent: THREE.Object3D, from: [number, number, number], to: [number, number, number],
  n = 9, color = "#ffd9a0",
): void {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= 0.42;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const pts = curve.getPoints(24);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: "#4a423c" }),
  );
  parent.add(line);
  for (let i = 1; i < n; i++) {
    const p = curve.getPoint(i / n);
    put(parent, sph(0.055, 9, 7), new THREE.MeshStandardMaterial({
      color, roughness: 0.4, emissive: new THREE.Color(color), emissiveIntensity: 0.9,
    }), { at: [p.x, p.y - 0.07, p.z], shadow: false });
  }
}
