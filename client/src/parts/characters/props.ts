/* Things people hold. Origin = the point the fist closes around; the working end points to +Z, up is +Y.
   Things held with both hands (phone, book, dish, basket…): origin = their centre, the side the holder sees faces -Z / up.
   Grips in detail:
     cup, mug, cream      origin on the axis, half way up; a handle points to -Z, the straw leans to +Z
     bowl                 origin under the foot, so it stands on the open palm
     plate                origin on the rim, the plate reaches away to +Z, eating side up
     dumbbell             bar along Z        chopsticks, spatula, riceScoop, toothbrush, brushes, scoops: handle through the origin along Z
     knife                spine up, edge down (-Y)        veg: cut end at +Z
     cuppingCup           opening faces +Z, its rim 0.034 in front of the origin
     shirt                origin at the middle of the hanger, front to +Z        hoop: centre, axis +Y
     roll                 axis along X, the loose sheet hangs down in front (+Z)
   Worn effects (sweat, zzz, sparkles, mouthFoam, hairFoam, headTowel, heart): origin = head joint (skull centre), +Z the face.
   handFoam: origin = hand joint. zzz, heart and the string of the cat wand always follow the real up and down. */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, put, sph, torus, type ColorName, type Finish } from "../shared/kit";
import { hairSdf, onFace } from "./head";
import { ball, blend, both, box, cut, egg, half, join, limb, mesh, mirror, strand, type Part, type Paint, type Sdf, type V3 } from "./sdf";
import type { DrinkVariant } from "./types";
export type PropId = "phone" | "book" | "cup" | "chopsticks" | "bowl" | "knife" | "veg" | "spatula" | "riceScoop" | "dish" | "sponge" | "plate"
  | "toothbrush" | "mug" | "cream" | "roll" | "paperSheet" | "loofah" | "dumbbell" | "hoop" | "gamepad" | "remote" | "wand" | "catBrush" | "catFood" | "litterScoop"
  | "shirt" | "laundry" | "handTowel" | "cuppingCup" | "headTowel" | "sweat" | "tears" | "zzz" | "sparkles" | "mouthFoam" | "hairFoam" | "handFoam" | "heart"
  | "basket" | "bag" | "towelFold" | "bookShut" | "clipboard" | "pen" | "medicine" | "wateringCan" | "wipeCloth" | "thermometer" | "scopeNeck" | "scopeDisc" | "bandageRoll";
export interface Prop { id: PropId; obj: THREE.Group; /** t seconds, k 0..1 how far the action is blended in */ tick?(t: number, k: number): void }
type Kind = "tuan" | "shu";
type Tick = (t: number, k: number) => void;
interface Made { g: THREE.Group; tick?: Tick }

/* ---- small helpers ---- */
const HEX = { tuan: { main: "#5b7fa6", hoop: "#3fa7c9", puff: "#bfe3f2", brush: "#3fa7c9" }, shu: { main: "#e58aa5", hoop: "#e58aa5", puff: "#ffd3e2", brush: "#e58aa5" } } as const;
const ownMats = new Map<string, THREE.MeshStandardMaterial>();
/** a colour of the game that the palette lacks */
const own = (hex: string, finish: Finish = "satin") => {
  const key = `${hex}|${finish}`; let m = ownMats.get(key);
  if (!m) { m = mat("cream", finish).clone(); m.color.set(hex); m.name = key; ownMats.set(key, m); }
  return m;
};
const lead = (k: Kind): ColorName => (k === "tuan" ? "denim" : "blush");
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, name: "prop-soft" });
const glossMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, name: "prop-gloss" });
const foamMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, name: "prop-foam", emissive: "#ffffff", emissiveIntensity: 0.08 });
const melt = (parts: Part[], m: THREE.Material = softMat) => { const o = new THREE.Mesh(join(parts, false), m); o.castShadow = o.receiveShadow = true; return o; };
const shape = (sdf: Sdf, r: V3, cell: number, paint: Paint, c: V3 = [0, 0, 0], shade = 0.5) =>
  mesh({ sdf, from: [c[0] - r[0], c[1] - r[1], c[2] - r[2]], to: [c[0] + r[0], c[1] + r[1], c[2] + r[2]], cell, paint, shade });
/** flat plate with round corners and a soft edge, centred, thickness along Z */
const slabs = new Map<string, THREE.BufferGeometry>();
const slab = (w: number, h: number, d: number, r: number, b = 0.002, cs = 4) => {
  const key = [w, h, d, r, b, cs].join(); let g = slabs.get(key);
  if (!g) {
    const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b, q = Math.max(0.0005, r - b);
    s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -Math.PI / 2, 0, false); s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, Math.PI / 2, false);
    s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5, false);
    g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0002, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: cs });
    g.translate(0, 0, -d / 2 + b); slabs.set(key, g);
  }
  return g;
};
/** a soft, slightly thick sheet: grid lines us (x) and vs (y), `at` bends it, `tint` colours it; both sides, round edges */
function cloth(us: number[], vs: number[], thick: number, at: (x: number, y: number, o: number) => V3, tint: (x: number, y: number) => string): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), nx = us.length, ny = vs.length, X = Math.max(...us.map(Math.abs)), Y = Math.max(...vs.map(Math.abs)), pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  for (const s of [1, -1]) for (const v of vs) for (const u of us) { const rim = Math.max(Math.abs(u) / X, Math.abs(v) / Y); pos.push(...at(u, v, s * thick * 0.5 * (rim > 0.999 ? 0.35 : 1))); c.set(tint(u, v)); col.push(c.r, c.g, c.b); }
  const id = (s: number, i: number, j: number) => s * nx * ny + j * nx + i;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { idx.push(id(0, i, j), id(0, i + 1, j), id(0, i + 1, j + 1), id(0, i, j), id(0, i + 1, j + 1), id(0, i, j + 1)); idx.push(id(1, i, j), id(1, i + 1, j + 1), id(1, i + 1, j), id(1, i, j), id(1, i, j + 1), id(1, i + 1, j + 1)); }
  const rim: [number, number][] = []; for (let i = 0; i < nx - 1; i++) rim.push([i, 0]); for (let j = 0; j < ny - 1; j++) rim.push([nx - 1, j]); for (let i = nx - 1; i > 0; i--) rim.push([i, ny - 1]); for (let j = ny - 1; j > 0; j--) rim.push([0, j]);
  rim.forEach(([i, j], q) => { const [a, b] = rim[(q + 1) % rim.length]!; idx.push(id(0, i, j), id(1, i, j), id(1, a, b), id(0, i, j), id(1, a, b), id(0, a, b)); });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const softMesh = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, softMat); m.castShadow = m.receiveShadow = true; return m; };
const mover = (parent: THREE.Object3D, name: string, at: V3 = [0, 0, 0]) => { const g = new THREE.Group(); g.name = `mv-${name}`; g.position.set(...at); parent.add(g); return g; };
const wave = (t: number, period: number, off = 0) => (((t / period + off) % 1) + 1) % 1;
const bump = (u: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, u)));

const qa = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), ma = new THREE.Matrix4();
/** keeps a group upright in the world, whatever the head or hand does */
const upright = (g: THREE.Group) => { g.parent?.getWorldQuaternion(qa); g.quaternion.copy(qa.invert()); };
/** turns a flat shape to the camera at draw time */
const faceCamera = (m: THREE.Mesh) => {
  m.onBeforeRender = (_r, _s, cam) => {
    va.setFromMatrixPosition(m.matrixWorld); vb.setFromMatrixScale(m.matrixWorld);
    cam.getWorldQuaternion(qa); if (m.userData.roll) qa.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), m.userData.roll as number));
    m.matrixWorld.copy(ma.compose(va, qa, vb));
  };
  m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
  return m;
};
/** two soft wisps above a hot drink or dish */
function steam(parent: THREE.Object3D, y: number, r: number): Tick {
  const m = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false });
  const wisps = [0, 1].map((i) => {
    const h = 0.075, c = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map((q) => new THREE.Vector3(Math.sin(q * 1.5 + i) * 0.007, (q / 4) * h, Math.cos(q * 1.2 + i) * 0.004)));
    const g = new THREE.TubeGeometry(c, 6, 1, 4), p = g.attributes.position as THREE.BufferAttribute;
    for (let s = 0; s <= 6; s++) for (let q = 0; q <= 4; q++) { const k = s * 5 + q, o = c.getPointAt(s / 6), R = 0.0062 * Math.sin(Math.PI * (0.06 + 0.88 * (s / 6))); p.setXYZ(k, o.x + (p.getX(k) - o.x) * R, o.y + (p.getY(k) - o.y) * R, o.z + (p.getZ(k) - o.z) * R); }
    const w = new THREE.Mesh(g, m.clone()); w.name = "mv-steam"; w.position.set(Math.cos(i * 3.1 + 0.4) * r, y, Math.sin(i * 3.1 + 0.4) * r); parent.add(w); return w;
  });
  return (t, k) => wisps.forEach((w, i) => { const u = wave(t, 2.8, i / 2); w.position.y = y + u * 0.035; w.scale.set(0.7 + u * 0.7, 0.5 + u * 0.6, 1); w.rotation.y = t * 0.5 + i; (w.material as THREE.MeshBasicMaterial).opacity = bump(u) * 0.5 * k; });
}

/* ---- phone with the 小紅書 feed ---- */
function paintFeed(cv: HTMLCanvasElement, kind: Kind) {
  cv.width = 512; cv.height = 1024;
  const x = cv.getContext("2d")!; x.scale(2, 2);
  x.fillStyle = "#f5f5f7"; x.fillRect(0, 0, 256, 512);
  const pics = kind === "tuan" ? ["#5b7fa6", "#93ad8a", "#f2c14e", "#e58aa5", "#3fa7c9", "#c96f35", "#8fb2cc", "#a8c3a0"] : ["#e58aa5", "#f5b8cc", "#f2c14e", "#93ad8a", "#ff8fab", "#8fb2cc", "#e8a87c", "#b8d8b8"];
  const titles = ["libie 今天好乖", "小家佈置分享", "晚餐這樣做", "週末去哪玩", "貓咪日常", "好物推薦", "穿搭靈感", "家居小技巧"];
  const H = [[92, 72, 86, 78], [74, 90, 76, 88]] as const; // two columns of different cards that both add up to one loop
  H.forEach((col, c) => {
    let y = 3; const gap = (512 - 4 * 46 - col.reduce((a, b) => a + b, 0)) / 4;
    col.forEach((h, r) => {
      const i = r * 2 + c, X = 5 + c * 125, W = 121, a = pics[i % 8]!;
      x.fillStyle = "#ffffff"; x.beginPath(); x.roundRect(X, y, W, h + 42, 9); x.fill();
      x.save(); x.beginPath(); x.roundRect(X, y, W, h, [9, 9, 0, 0]); x.clip(); x.fillStyle = a; x.fillRect(X, y, W, h);
      x.fillStyle = "rgba(255,255,255,.85)";
      if (i % 4 === 0) { // a cat's head
        x.beginPath(); x.arc(X + W / 2, y + h * 0.66, h * 0.27, 0, 7); x.fill();
        for (const s of [-1, 1]) { x.beginPath(); x.moveTo(X + W / 2 + s * h * 0.26, y + h * 0.62); x.lineTo(X + W / 2 + s * h * 0.25, y + h * 0.25); x.lineTo(X + W / 2 + s * h * 0.05, y + h * 0.42); x.fill(); }
        x.fillStyle = a; for (const s of [-1, 1]) { x.beginPath(); x.arc(X + W / 2 + s * h * 0.11, y + h * 0.64, 3.4, 0, 7); x.fill(); }
      } else if (i % 4 === 2) { // a bowl
        x.beginPath(); x.arc(X + W / 2, y + h * 0.5, h * 0.3, 0, Math.PI); x.fill(); x.fillStyle = "rgba(255,255,255,.55)"; x.beginPath(); x.ellipse(X + W / 2, y + h * 0.5, h * 0.24, h * 0.13, 0, Math.PI, 0); x.fill();
      } else { // sun and hills
        x.beginPath(); x.arc(X + W * 0.74, y + h * 0.3, 10, 0, 7); x.fill(); x.fillStyle = "rgba(255,255,255,.45)";
        x.beginPath(); x.ellipse(X + W * 0.3, y + h, W * 0.46, h * 0.42, 0, Math.PI, 0); x.fill(); x.beginPath(); x.ellipse(X + W * 0.82, y + h, W * 0.36, h * 0.3, 0, Math.PI, 0); x.fill();
      }
      x.restore();
      x.fillStyle = "#333"; x.font = "600 13px sans-serif"; x.fillText(titles[i]!, X + 7, y + h + 17, W - 14);
      x.fillStyle = pics[(i + 3) % 8]!; x.beginPath(); x.arc(X + 12, y + h + 30, 5.5, 0, 7); x.fill(); x.fillStyle = "#c9c9ce"; x.beginPath(); x.roundRect(X + 21, y + h + 27, 34, 6, 3); x.fill();
      x.fillStyle = "#ff2442"; x.font = "12px sans-serif"; x.fillText("♥", X + W - 42, y + h + 34); x.fillStyle = "#999"; x.font = "11px sans-serif"; x.fillText(String(120 + i * 37), X + W - 29, y + h + 34);
      y += h + 46 + gap;
    });
  });
}
function paintBar(cv: HTMLCanvasElement) {
  cv.width = 512; cv.height = 120; const x = cv.getContext("2d")!; x.scale(2, 2);
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, 256, 60); x.fillStyle = "#ff2442"; x.beginPath(); x.roundRect(9, 17, 76, 30, 9); x.fill();
  x.fillStyle = "#ffffff"; x.font = "800 21px 'PingFang TC','Microsoft JhengHei',sans-serif"; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText("小紅書", 47, 33);
  x.fillStyle = "#f0f0f3"; x.beginPath(); x.roundRect(94, 17, 153, 30, 15); x.fill(); x.fillStyle = "#a0a0a8"; x.textAlign = "left"; x.font = "15px sans-serif"; x.fillText("搜尋", 126, 33);
  x.strokeStyle = "#a0a0a8"; x.lineWidth = 2.4; x.beginPath(); x.arc(111, 31, 5.5, 0, 7); x.moveTo(115, 35); x.lineTo(119, 39.5); x.stroke();
}
function phone(kind: Kind): Made {
  const g = new THREE.Group();
  put(g, slab(0.105, 0.19, 0.012, 0.017, 0.003, 4), mat(lead(kind), "satin"), { at: [0, 0, 0.001] });
  put(g, slab(0.1, 0.185, 0.003, 0.015, 0.0008, 2), mat("ink", "gloss"), { at: [0, 0, -0.0055] });
  put(g, slab(0.04, 0.044, 0.005, 0.012, 0.0015, 2), mat(lead(kind), "gloss"), { at: [-0.024, 0.065, 0.008] });
  for (const [x, y] of [[-0.033, 0.074], [-0.015, 0.056]] as const) put(g, cyl(0.0075, 0.0085, 0.004, 9), mat("ink", "gloss"), { at: [x, y, 0.0115], rot: [Math.PI / 2, 0, 0] });
  mergeStatic(g);
  const cv = document.createElement("canvas"), cb = document.createElement("canvas"); cv.width = cv.height = cb.width = cb.height = 2;
  const tex = new THREE.CanvasTexture(cv), bar = new THREE.CanvasTexture(cb); for (const q of [tex, bar]) { q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; } tex.wrapT = THREE.RepeatWrapping;
  const W = 0.092, HF = 0.152, HB = W * (60 / 256); tex.repeat.y = (HF / W) * 0.5;
  const scr = (t: THREE.Texture, h: number, y: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.rotation.y = Math.PI; m.position.set(0, y, -0.0074); g.add(m); };
  scr(tex, HF, 0.0885 - HB - HF / 2); scr(bar, HB, 0.0885 - HB / 2);
  let painted = false; const ph = kind === "shu" ? 0.5 : 0;
  return { g, tick(t, k) {
    if (!painted && k > 0.02) { painted = true; paintFeed(cv, kind); paintBar(cb); tex.dispose(); bar.dispose(); tex.needsUpdate = bar.needsUpdate = true; }
    // a flick of the thumb, a rest to read, the next flick
    const u = wave(t + ph, 2.4), n = Math.floor((t + ph) / 2.4), e = u < 0.3 ? 1 - (1 - u / 0.3) ** 3 : 1; tex.offset.y = -(((n + e) * 0.27) % 1);
  } };
}

/* ---- open book ---- */
function book(kind: Kind): Made {
  const g = new THREE.Group(), cover = own(kind === "tuan" ? "#3f7a8c" : "#c96a7a", "satin"), paper = own("#fff8ec", "matte"), inkM = own("#b8a888", "matte");
  const W = 0.126, H = 0.172, top = (u: number) => 0.005 + 0.011 * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - u * 0.35) + 0.005 * (1 - u);
  /** a strip of a page between u0 and u1 (0 spine, 1 outer edge), lying on the curve of the paper, seen from -Z */
  const strip = (h: THREE.Group, side: 1 | -1, u0: number, u1: number, y: number, t: number, lift: number, m: THREE.Material, n: number) => {
    const q = new THREE.PlaneGeometry(1, t, n, 1), a = q.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { const f = a.getX(i) + 0.5, u = side > 0 ? u1 + (u0 - u1) * f : u0 + (u1 - u0) * f; a.setXYZ(i, side * u * W, a.getY(i) + y, -top(u) - lift); }
    q.computeVertexNormals(); put(h, q, m, { shadow: false });
  };
  const leaf = (side: 1 | -1) => {
    const h = new THREE.Group(); h.rotation.y = side * 0.2; h.position.z = 0.002; g.add(h);
    put(h, slab(W + 0.008, H + 0.012, 0.005, 0.008, 0.0012, 2), cover, { at: [side * (W / 2 + 0.003), 0, 0.0025] });
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(W, 0); for (let i = 5; i >= 0; i--) s.lineTo((i / 5) * W, top(i / 5) - 0.0004);
    const e = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, steps: 1 }); e.translate(0, 0, -H / 2); e.rotateX(-Math.PI / 2); // the profile now rises to -Z
    if (side < 0) e.rotateY(Math.PI), e.rotateX(Math.PI);
    put(h, e, paper); strip(h, side, 0, 1, 0, H, 0, paper, 7);
    // the holder reads from left (+X) to right (-X): a picture on the first page, text on the second
    if (side > 0) { strip(h, side, 0.14, 0.86, 0.036, 0.062, 0.0014, own(kind === "tuan" ? "#a9cbd9" : "#f5c9cf", "matte"), 5); for (let i = 0; i < 3; i++) strip(h, side, i === 2 ? 0.42 : 0.14, 0.86, -0.018 - i * 0.02, 0.006, 0.0014, inkM, 5); }
    else for (let i = 0; i < 5; i++) strip(h, side, 0.14, i === 4 ? 0.5 : 0.84, 0.056 - i * 0.021, 0.006, 0.0014, inkM, 5);
  };
  leaf(1); leaf(-1);
  put(g, slab(0.016, H + 0.012, 0.006, 0.003, 0.0015, 2), cover, { at: [0, 0, 0.006] });
  put(g, slab(0.008, 0.05, 0.0016, 0.002, 0.0005, 1), mat("butter", "fabric"), { at: [0.012, -H / 2 - 0.018, -0.004] });
  mergeStatic(g);
  // one loose page turns now and then
  const page = mover(g, "page", [0, 0, -0.004]), pg = new THREE.PlaneGeometry(W * 0.94, H * 0.97, 6, 1); pg.translate(W * 0.47, 0, 0);
  const pm = new THREE.MeshStandardMaterial({ color: "#fff8ec", roughness: 0.9, side: THREE.DoubleSide }), sheet = new THREE.Mesh(pg, pm); sheet.castShadow = false; page.add(sheet); const rest = (pg.attributes.position as THREE.BufferAttribute).array.slice();
  return { g, tick(t) {
    const u = Math.min(1, wave(t, 6.5) / 0.16), a = Math.PI * u * u * (3 - 2 * u); page.visible = u > 0.02 && u < 0.98;
    page.rotation.y = Math.PI - 0.26 - a * (1 - 0.52 / Math.PI); // from the right page (-X) over the holder's side to the left page
    const p = pg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((rest[i * 3]! / W) * Math.PI) * 0.02 * bump(u)); p.needsUpdate = true;
  } };
}

/* ---- drinks ---- */
function cup(kind: Kind, v: DrinkVariant): Made {
  const g = new THREE.Group(); let tick: Tick | undefined;
  const handle = (r: number, y: number, z: number, m: THREE.Material) => put(g, torus(r, 0.0062, 5, 10, Math.PI * 1.1), m, { at: [0, y, z], rot: [0, Math.PI / 2, 0], scale: [1, 1.15, 1] }).rotateZ(-Math.PI * 0.55);
  if (v === "coffee") {
    const m = mat(lead(kind), "gloss");
    put(g, lathe([[0, -0.05], [0.03, -0.05], [0.036, -0.046], [0.0405, -0.03], [0.042, 0], [0.042, 0.043], [0.0405, 0.0475], [0.0375, 0.046], [0.037, 0.03]], 20), m);
    put(g, lathe([[0.0375, 0.0335], [0.033, 0.0345], [0, 0.0345]], 18), own("#5a3420", "gloss"), { shadow: false });
    handle(0.024, -0.002, -0.04, m); mergeStatic(g); tick = steam(g, 0.045, 0.014);
  } else if (v === "latte") {
    put(g, lathe([[0, -0.06], [0.03, -0.06], [0.0315, -0.057], [0.0425, 0.052], [0.0455, 0.0555], [0.0435, 0.0605], [0.0405, 0.057], [0.0395, 0.045]], 18), mat("porcelain", "satin"));
    put(g, lathe([[0.0343, -0.032], [0.0362, -0.0335], [0.042, 0.022], [0.0402, 0.0235]], 18), own("#d9b184", "matte"));
    put(g, lathe([[0.041, 0.046], [0.036, 0.049], [0, 0.05]], 18), own("#f2e2c8", "matte"), { shadow: false });
    put(g, heartGeo(0.036, 0.002), own("#b07a4c", "matte"), { at: [0, 0.0505, 0], rot: [-Math.PI / 2, 0, Math.PI], shadow: false });
    mergeStatic(g); tick = steam(g, 0.06, 0.014);
  } else if (v === "milktea" || v === "pearl") {
    const tea = own("#d3a273", "satin");
    put(g, lathe([[0, -0.057], [0.029, -0.057], [0.031, -0.054], [0.0405, 0.034]], 16), tea);
    put(g, lathe([[0.0405, 0.034], [0.0415, 0.047]], 16), own("#f7ead6", "matte"));
    if (v === "pearl") {
      const s = sph(0.0086, 6, 4), p = own("#3a2520", "satin");
      for (let i = 0; i < 9; i++) { const row = i < 5 ? 0 : 1, a = (i / (row ? 4 : 5)) * Math.PI * 2 + row * 0.5 + (i % 3) * 0.12, y = -0.0465 + row * 0.0135 + (i % 2) * 0.002, r = 0.0283 + row * 0.0016; put(g, s, p, { at: [Math.cos(a) * r, y, Math.sin(a) * r], shadow: false }); }
    } else put(g, lathe([[0.0335, -0.034], [0.0349, -0.0355], [0.0388, 0.004], [0.0373, 0.0055]], 16), mat(lead(kind), "satin"));
    put(g, lathe([[0.0445, 0.051], [0.0455, 0.056], [0.043, 0.0595], [0.035, 0.0615], [0, 0.0645]], 16), mat("porcelain", "satin"));
    put(g, cyl(0.0052, 0.0052, 0.09, 8), own("#ff8fab", "satin"), { at: [0, 0.093, 0.012], rot: [0.16, 0, 0] });
    mergeStatic(g);
    const shell = new THREE.Mesh(lathe([[0.0305, -0.0605], [0.0335, -0.057], [0.0435, 0.052]], 16), mat("glass", "glass")); shell.renderOrder = 2; g.add(shell);
  } else if (v === "tea") {
    const m = own("#b9d0bd", "gloss");
    put(g, lathe([[0, -0.036], [0.019, -0.036], [0.0205, -0.03], [0.029, -0.025], [0.038, -0.008], [0.0415, 0.022], [0.043, 0.034], [0.041, 0.0355], [0.038, 0.018]], 20), m);
    put(g, lathe([[0.0385, 0.0225], [0.034, 0.0235], [0, 0.0235]], 18), own("#c9a24a", "gloss"), { shadow: false });
    put(g, torus(0.042, 0.0017, 4, 20), mat("brass", "metal"), { at: [0, 0.0345, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
    mergeStatic(g); tick = steam(g, 0.034, 0.013);
  } else {
    put(g, lathe([[0, -0.047], [0.031, -0.047], [0.035, -0.043], [0.0375, 0.024], [0, 0.026]], 16), own("#b5552f", "gloss"));
    const date = own("#8f2b22", "satin"), goji = own("#e0483a", "satin");
    for (const [x, z, a] of [[-0.013, 0.008, 0.4], [0.015, 0.012, 2.1], [0.004, -0.016, 1.2]] as const) put(g, sph(0.0105, 8, 4), date, { at: [x, 0.0275, z], rot: [0, a, 0], scale: [1.35, 0.75, 0.95], shadow: false });
    for (const [x, z, a] of [[0.0, 0.002, 1], [-0.022, -0.009, 2], [0.022, -0.006, 0.2], [-0.004, 0.024, 0.9]] as const) put(g, sph(0.005, 5, 3), goji, { at: [x, 0.0285, z], rot: [0, a, 0], scale: [1.6, 0.8, 0.9], shadow: false });
    handle(0.024, -0.004, -0.041, mat(lead(kind), "gloss"));
    put(g, torus(0.0413, 0.0021, 3, 18), mat(lead(kind), "gloss"), { at: [0, 0.044, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
    mergeStatic(g);
    const shell = new THREE.Mesh(lathe([[0, -0.053], [0.034, -0.053], [0.0395, -0.047], [0.0415, 0.044]], 16), mat("glass", "glass")); shell.renderOrder = 2; g.add(shell); tick = steam(g, 0.044, 0.014);
  }
  return { g, tick };
}
const hearts = new Map<string, THREE.BufferGeometry>();
function heartGeo(w: number, d: number): THREE.BufferGeometry {
  const key = `${w}|${d}`; let g = hearts.get(key); if (g) return g;
  const s = new THREE.Shape(), u = w / 2; s.moveTo(0, -u); s.bezierCurveTo(-u * 0.35, -u * 0.62, -u, -u * 0.25, -u, u * 0.3); s.bezierCurveTo(-u, u * 0.95, -u * 0.22, u * 1.02, 0, u * 0.45); s.bezierCurveTo(u * 0.22, u * 1.02, u, u * 0.95, u, u * 0.3); s.bezierCurveTo(u, -u * 0.25, u * 0.35, -u * 0.62, 0, -u);
  const b = Math.min(d * 0.45, w * 0.12); g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: d > 0.006 ? 2 : 1, curveSegments: 6 }); g.translate(0, 0, -d / 2 + b); hearts.set(key, g); return g;
}

/* ---- table and kitchen ---- */
function chopsticks(kind: Kind): Made {
  const g = new THREE.Group(), L = 0.21, z0 = -0.055;
  const stick = (p: THREE.Object3D, x: number) => {
    put(p, cyl(0.0021, 0.004, L, 7), mat("walnut", "satin"), { at: [x, 0, z0 + L / 2], rot: [Math.PI / 2, 0, 0] });
    put(p, cyl(0.0044, 0.0044, 0.02, 7), mat(lead(kind), "satin"), { at: [x, 0, z0 + 0.012], rot: [Math.PI / 2, 0, 0] });
  };
  const a = new THREE.Group(); a.rotation.y = -0.03; a.position.x = -0.006; stick(a, 0); g.add(a); mergeStatic(g);
  const b = mover(g, "stick", [0.006, 0.003, 0]); stick(b, 0); mergeStatic(b); b.rotation.y = 0.03;
  return { g, tick: (t, k) => { b.rotation.y = 0.028 + 0.05 * k * Math.max(0, Math.sin(t * 3.4)); } };
}
const bowlShell: [number, number][] = [[0, 0], [0.026, 0], [0.027, 0.006], [0.035, 0.011], [0.052, 0.03], [0.0615, 0.0595], [0.0592, 0.0625], [0.055, 0.052]];
function bowl(kind: Kind): Made {
  const g = new THREE.Group();
  put(g, lathe(bowlShell, 20), mat("porcelain", "gloss"));
  put(g, lathe([[0.0553, 0.0345], [0.0565, 0.0345], [0.0598, 0.048], [0.0585, 0.0485]], 20), mat(lead(kind), "gloss"), { shadow: false }); mergeStatic(g);
  const rice: Sdf = blend(0.012, egg([0, 0.05, 0], [0.053, 0.03, 0.053]), ...[0, 1, 2, 3, 4, 5, 6].map((i) => ball([Math.cos(i * 2.4) * 0.028, 0.068 + (i % 3) * 0.004, Math.sin(i * 2.4) * 0.028], 0.013)), ball([0.002, 0.08, 0], 0.013));
  g.add(melt([shape(both(0.002, rice, half([0, 0.046, 0], [0, -1, 0])), [0.06, 0.025, 0.06], 0.0145, "#fffaf0", [0, 0.074, 0], 0.35)]));
  return { g };
}
function plateShell(r: number): [number, number][] { return [[0, 0], [r * 0.55, 0], [r * 0.58, 0.004], [r * 0.7, 0.008], [r, 0.0195], [r * 0.985, 0.0225], [r * 0.6, 0.0095], [0, 0.008]]; }
function dish(): Made {
  const g = new THREE.Group(), r = 0.118;
  put(g, lathe(plateShell(r), 22), mat("porcelain", "gloss"), { at: [0, -0.012, 0] });
  // tomato and egg, the dish on every home table
  for (const [i, x, z, s] of [[0, 0.03, 0.02, 1], [1, -0.036, 0.022, 0.95], [2, -0.006, -0.042, 1], [3, 0.05, -0.024, 0.85]] as const) put(g, sph(0.02, 7, 4), own(i % 2 ? "#d9503c" : "#e2624a", "gloss"), { at: [x, 0.02 + (i === 0 ? 0.008 : 0.002), z], rot: [0.3, i * 1.4, 0.4], scale: [1.15 * s, 0.7 * s, 0.85 * s] });
  for (let i = 0; i < 5; i++) put(g, cyl(0.0056, 0.0066, 0.0045, 5), mat("leaf", "satin"), { at: [Math.cos(i * 2.4 + 0.5) * (0.012 + i * 0.006), 0.0385 - i * 0.002, Math.sin(i * 2.4 + 0.5) * (0.012 + i * 0.006)], rot: [0.4 * Math.sin(i * 3), i, 0.3 * Math.cos(i * 2)], shadow: false });
  mergeStatic(g);
  const eggS = blend(0.012, ...([[0, 0.004, 0, 0.034], [0.035, 0.0, -0.008, 0.026], [-0.034, 0.0, -0.002, 0.027], [0.012, 0.0, 0.04, 0.024], [-0.018, 0.0, 0.043, 0.02], [0.018, 0.0, -0.045, 0.022], [-0.03, 0.0, -0.04, 0.02]] as const).map(([x, y, z, q]) => egg([x, y, z], [q, q * 0.95, q])));
  g.add(melt([shape(both(0.002, eggS, half([0, -0.004, 0], [0, -1, 0])), [0.078, 0.038, 0.078], 0.0235, "#f7cf5e", [0, 0.018, 0], 0.5)]));
  return { g, tick: steam(g, 0.045, 0.026) };
}
function plate(kind: Kind): Made {
  const g = new THREE.Group(), r = 0.092;
  put(g, lathe(plateShell(r), 24), mat("porcelain", "gloss"), { at: [0, -0.02, r - 0.004] });
  put(g, torus(r * 0.84, 0.0018, 3, 24), mat(lead(kind), "satin"), { at: [0, -0.0028, r - 0.004], rot: [Math.PI / 2, 0, 0], shadow: false });
  mergeStatic(g); return { g };
}
function knife(): Made {
  const g = new THREE.Group(), s = new THREE.Shape();
  s.moveTo(0.028, 0.012); s.lineTo(0.028, -0.024); s.quadraticCurveTo(0.03, -0.0275, 0.036, -0.0275); s.lineTo(0.09, -0.0265); s.quadraticCurveTo(0.14, -0.022, 0.166, 0.006); s.quadraticCurveTo(0.167, 0.0095, 0.161, 0.0105); s.lineTo(0.034, 0.0145); s.quadraticCurveTo(0.028, 0.0145, 0.028, 0.012);
  const b = new THREE.ExtrudeGeometry(s, { depth: 0.0016, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0012, bevelSegments: 1, curveSegments: 4 }); b.translate(0, 0, -0.0008); b.rotateY(-Math.PI / 2);
  put(g, b, mat("steel", "metal"));
  put(g, slab(0.0125, 0.024, 0.01, 0.005, 0.0015, 1), mat("charcoal", "satin"), { at: [0, 0.002, 0.029] });
  put(g, cyl(0.011, 0.0125, 0.08, 10), mat("walnut", "satin"), { at: [0, 0.001, -0.014], rot: [Math.PI / 2, 0, 0], scale: [0.78, 1, 1.05] });
  put(g, sph(0.0125, 10, 6), mat("walnut", "satin"), { at: [0, 0.0005, -0.054], scale: [0.78, 1.05, 0.7] });
  for (const z of [-0.036, 0.004]) put(g, cyl(0.0024, 0.0024, 0.0205, 7), mat("steel", "metal"), { at: [0, 0.001, z], rot: [0, 0, Math.PI / 2], shadow: false });
  mergeStatic(g); return { g };
}
function veg(): Made {
  const g = new THREE.Group();
  const pts: [number, number][] = [[0, -0.055], [0.008, -0.0545], [0.0185, -0.048], [0.0225, -0.036], [0.0215, 0.0], [0.0175, 0.05], [0.0165, 0.0515]];
  put(g, lathe(pts, 14), own("#ee8a3c", "satin"), { rot: [Math.PI / 2, 0, 0] });
  for (const z of [-0.026, -0.004, 0.02]) put(g, torus(0.0216 - (z + 0.03) * 0.045, 0.001, 3, 6, 1.7), own("#d9742a", "matte"), { at: [0, 0, z], rot: [0, 0, z * 60], shadow: false });
  put(g, cyl(0.0165, 0.0165, 0.001, 14), own("#f6a85c", "matte"), { at: [0, 0, 0.0518], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(g, cyl(0.0075, 0.0075, 0.001, 10), own("#fbc987", "matte"), { at: [0, 0, 0.0524], rot: [Math.PI / 2, 0, 0], shadow: false });
  mergeStatic(g);
  const fr = [-0.6, 0, 0.6].map((a, i) => strand([[Math.sin(a) * 0.004, 0, -0.053], [Math.sin(a) * 0.02, 0.006 + i * 0.002, -0.072], [Math.sin(a) * 0.036, 0.016 - Math.abs(a) * 0.008, -0.093]], [0.0045, 0.0085, 0.0045], 5));
  g.add(melt([shape(blend(0.004, ...fr), [0.034, 0.026, 0.034], 0.0086, (_x, y) => (y > 0.012 ? "#83b56b" : "#6fa45c"), [0, 0.008, -0.075])]));
  return { g };
}
function spatula(): Made {
  const g = new THREE.Group();
  const s = blend(0.012, strand([[0, 0, -0.055], [0, 0.001, 0.05], [0, -0.002, 0.13]], [0.0078, 0.0062, 0.0066], 6), both(0.006, egg([0, -0.006, 0.172], [0.028, 0.0085, 0.044]), half([0, 0, 0.206], [0, 0, 1])));
  const c = new THREE.Color(C.oak), d = new THREE.Color(C.honey), o = new THREE.Color();
  g.add(melt([shape(s, [0.033, 0.018, 0.142], 0.0098, (_x, _y, z) => o.copy(d).lerp(c, Math.max(0, Math.min(1, (z + 0.03) / 0.16))), [0, 0, 0.076], 0.3)])); return { g };
}
function riceScoop(): Made {
  const g = new THREE.Group();
  const s = blend(0.014, limb([0, 0, -0.045], [0, 0, 0.045], 0.0092, 0.0078), cut(0.006, egg([0, -0.004, 0.098], [0.0335, 0.0105, 0.046]), egg([0, 0.0145, 0.1], [0.03, 0.013, 0.043])));
  g.add(melt([shape(s, [0.038, 0.018, 0.106], 0.0094, "#fdfcfa", [0, 0, 0.047], 0.35)], glossMat));
  const rice = blend(0.006, ...[0, 1, 2, 3, 4].map((i) => ball([Math.cos(i * 2.5) * 0.012, 0.007 + (i % 2) * 0.004, 0.1 + Math.sin(i * 2.5) * 0.016], 0.011)));
  g.add(melt([shape(rice, [0.03, 0.018, 0.036], 0.0098, "#fffaf0", [0, 0.01, 0.1], 0.35)])); return { g };
}
const bubbles = (list: readonly (readonly [number, number, number, number])[], k = 0.006): Sdf => blend(k, ...list.map(([x, y, z, r]) => ball([x, y, z], r)));
const FOAM: Paint = (_x, _y, _z, n) => (n[1] < -0.2 ? "#dcebf5" : "#fbfdff");
function sponge(): Made {
  const g = new THREE.Group();
  put(g, slab(0.062, 0.09, 0.024, 0.014, 0.005, 2), mat("butter", "matte"), { at: [0, 0.004, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, slab(0.062, 0.09, 0.011, 0.014, 0.003, 2), mat("pine", "fabric"), { at: [0, -0.0125, 0], rot: [Math.PI / 2, 0, 0] });
  mergeStatic(g);
  g.add(melt([shape(bubbles([[0.013, -0.012, 0.044, 0.0165], [-0.015, -0.011, 0.043, 0.0195], [-0.032, -0.005, 0.026, 0.0135], [0.033, -0.006, 0.031, 0.0135], [0.0, 0.004, 0.049, 0.01]], 0.007), [0.05, 0.034, 0.036], 0.0118, FOAM, [0, -0.008, 0.038], 0.2)], foamMat));
  return { g };
}

/* ---- bathroom ---- */
function toothbrush(kind: Kind): Made {
  const g = new THREE.Group(), m = own(HEX[kind].brush, "gloss");
  const c = new THREE.CatmullRomCurve3([[0, 0, -0.055], [0, 0.0015, -0.02], [0, 0, 0.02], [0, -0.0025, 0.06], [0, 0, 0.1]].map((p) => new THREE.Vector3(...(p as V3))));
  const t = new THREE.TubeGeometry(c, 10, 1, 6), p = t.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i <= 10; i++) { const o = c.getPointAt(i / 10), r = [0.004, 0.0062, 0.0067, 0.0067, 0.0066, 0.006, 0.0048, 0.0037, 0.0036, 0.0046, 0.0034][i]!; for (let q = 0; q <= 6; q++) { const k = i * 7 + q; p.setXYZ(k, o.x + (p.getX(k) - o.x) * r * 1.2, o.y + (p.getY(k) - o.y) * r * 0.9, o.z + (p.getZ(k) - o.z) * r); } }
  t.computeVertexNormals(); put(g, t, m); put(g, sph(0.0045, 7, 5), m, { at: [0, 0, -0.055], shadow: false });
  put(g, slab(0.0145, 0.03, 0.006, 0.006, 0.0015, 2), m, { at: [0, 0.0015, 0.092], rot: [Math.PI / 2, 0, 0] });
  put(g, slab(0.0115, 0.025, 0.012, 0.004, 0.001, 1), mat("porcelain", "matte"), { at: [0, 0.0095, 0.092], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 3; i++) put(g, sph(0.0052 - i * 0.0006, 7, 5), own("#bfe8d8", "gloss"), { at: [0, 0.0175 + i * 0.0008, 0.084 + i * 0.0075], scale: [1, 0.8, 1.15], shadow: false });
  mergeStatic(g); return { g };
}
function mug(kind: Kind): Made {
  const g = new THREE.Group();
  put(g, lathe([[0, -0.042], [0.0275, -0.042], [0.031, -0.038], [0.035, 0.038], [0.0342, 0.042], [0.0322, 0.04], [0.031, 0.02]], 18), mat(lead(kind), "satin"));
  put(g, lathe([[0.0325, 0.024], [0, 0.0245]], 16), mat("water", "gloss"), { shadow: false });
  put(g, lathe([[0.0333, 0.008], [0.0345, 0.009], [0.0349, 0.017], [0.0338, 0.018]], 18), mat("porcelain", "satin"), { shadow: false });
  mergeStatic(g); return { g };
}
function cream(kind: Kind): Made {
  const g = new THREE.Group();
  put(g, lathe([[0, -0.019], [0.027, -0.019], [0.031, -0.015], [0.0315, 0.006], [0.029, 0.01], [0.0275, 0.0175], [0.0262, 0.0175], [0.026, 0.01]], 20), mat("porcelain", "gloss"));
  put(g, lathe([[0.0317, -0.009], [0.0326, -0.009], [0.0326, 0.0005], [0.0317, 0.0005]], 20), mat(lead(kind), "satin"), { shadow: false });
  put(g, lathe([[0.0265, 0.012], [0.018, 0.0155], [0.011, 0.0145], [0.0065, 0.018], [0, 0.026]], 14), own("#fff3ea", "satin"), { shadow: false });
  mergeStatic(g); return { g };
}
function roll(): Made {
  const g = new THREE.Group(), R = 0.05, W = 0.09, x = W / 2, paper = own("#fdfbf7", "matte");
  put(g, lathe([[0.0175, -x], [R - 0.003, -x], [R, -x + 0.004], [R, x - 0.004], [R - 0.003, x], [0.0175, x]], 22), paper, { rot: [0, 0, Math.PI / 2] });
  put(g, cyl(0.0178, 0.0178, W + 0.001, 14, true), new THREE.MeshStandardMaterial({ color: "#cdb48e", roughness: 1, side: THREE.DoubleSide }), { rot: [0, 0, Math.PI / 2], shadow: false });
  mergeStatic(g);
  const sheet = mover(g, "sheet"), N = 9, geo = new THREE.PlaneGeometry(W * 0.985, 1, 1, N), p = geo.attributes.position as THREE.BufferAttribute;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#fdfbf7", roughness: 1, side: THREE.DoubleSide })); m.castShadow = true; sheet.add(m);
  const lay = (t: number, k: number) => {
    let y = 0, z = R + 0.0012; // leaves the roll at the front and hangs, the lower end swings
    for (let i = 0; i <= N; i++) { const u = i / N, a = Math.sin(t * 7 - u * 2.2) * 0.32 * k * u + Math.sin(u * 3) * 0.08; if (i) { y -= Math.cos(a) * 0.0155; z += Math.sin(a) * 0.0155; } for (let q = 0; q < 2; q++) { p.setY(i * 2 + q, y); p.setZ(i * 2 + q, z); } }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  lay(0, 0); geo.computeBoundingSphere(); m.frustumCulled = false; return { g, tick: lay };
}
/** a sheet of toilet paper folded over the fingers, ready to wipe with */
function paperSheet(): Made {
  const g = new THREE.Group();
  g.add(softMesh(cloth(
    [-0.046, -0.03, -0.012, 0.012, 0.03, 0.046], [-0.055, -0.03, 0, 0.03, 0.055], 0.007,
    (x, y, o) => [x, o - Math.abs(x) * 0.25 - Math.max(0, y) * 0.35 + Math.sin(x * 90 + y * 60) * 0.002, y + 0.02],
    (_x, y) => (Math.abs(y) < 0.004 ? "#e8e2d4" : "#fdfbf7"),
  )));
  return { g };
}
function loofah(kind: Kind): Made {
  const g = new THREE.Group(), a = new THREE.Color(HEX[kind].puff), b = a.clone().lerp(new THREE.Color(HEX[kind].main), 0.45), o = new THREE.Color();
  const w = (x: number, y: number, z: number) => Math.sin(x * 150 + Math.sin(y * 90) * 1.6) * Math.sin(y * 140 + z * 60) * Math.sin(z * 150 + x * 40);
  const s: Sdf = (x, y, z) => (Math.hypot(x, y, z - 0.03) - 0.047 - w(x, y, z) * 0.009) * 0.72;
  g.add(melt([shape(s, [0.062, 0.062, 0.062], 0.0135, (x, y, z) => o.copy(b).lerp(a, Math.max(0, Math.min(1, 0.55 + w(x, y, z) * 1.6))), [0, 0, 0.03], 0.45)]));
  const cord = new THREE.Group(); put(cord, torus(0.021, 0.0024, 5, 16), mat("porcelain", "satin"), { at: [0, 0, -0.035], rot: [0, Math.PI / 2, 0], scale: [1, 0.55, 1] }); g.add(cord);
  return { g };
}
const towelTint = (kind: Kind, a: number, b: number) => { const base = kind === "tuan" ? "#dbe7ee" : "#fbe0e2", band = C[lead(kind)]; return (x: number) => (Math.abs(x) >= a - 1e-6 && Math.abs(x) <= b + 1e-6 ? band : base); };
const both2 = (a: number[]) => [...a.slice().reverse().map((x) => -x), ...a];
function handTowel(kind: Kind): Made {
  const g = new THREE.Group();
  // held by its two ends, softly curved round the head (-Z)
  g.add(softMesh(cloth(both2([0.018, 0.052, 0.082, 0.0835, 0.0985, 0.1, 0.122, 0.128]), [-0.086, -0.078, -0.03, 0.03, 0.078, 0.086], 0.017,
    (x, y, o) => [x, y - x * x * 0.7, o - x * x * 2.6 + 0.012 + Math.sin(x * 48 + y * 9) * 0.004 * (1 + y * 5)], towelTint(kind, 0.0835, 0.0985))));
  return { g };
}
function headTowel(kind: Kind): Made {
  const g = new THREE.Group(), hs = hairSdf[kind], front = kind === "tuan", cz = front ? 0.09 : 0.03, w = front ? 0.09 : 0.094, d = front ? 0.052 : 0.07;
  // three folded layers, resting on the real hair: in front of 小團's bun, between 小鼠's ears
  const land = (z: number) => { let y = 0.42; for (let i = 0; i < 80 && hs(0, y, z) > 0.0008; i++) y -= Math.max(0.0006, hs(0, y, z) * 0.7); return y; };
  const y0 = land(cz - d * 0.6), y1 = land(cz + d * 0.6), stack = new THREE.Group(); stack.position.set(0, (y0 + y1) / 2 + 0.006, cz); stack.rotation.x = Math.atan2(y0 - y1, d * 1.2); g.add(stack);
  const tint = towelTint(kind, w * 0.6, w * 0.72), white = kind === "tuan" ? "#dbe7ee" : "#fbe0e2";
  for (let i = 0; i < 3; i++) {
    const q = 1 - i * 0.025, us = both2((i < 2 ? [w * 0.5, w * 0.95, w] : [0.012, w * 0.35, w * 0.595, w * 0.6, w * 0.72, w * 0.725, w * 0.95, w]).map((v) => v * q)), vs = both2([d * 0.4, d * 0.9, d].map((v) => v * q));
    stack.add(softMesh(cloth(us, vs, 0.02, (x, z, o) => [x, i * 0.0185 + o - x * x * 2.1 - z * z * 1.2, -z], (x) => (i === 2 && tint(x / q) !== white ? tint(x / q) : "#fffdf8"))));
  }
  return { g };
}
function cuppingCup(): Made {
  const g = new THREE.Group();
  put(g, sph(0.027, 10, 4), own("#f2a9a0", "satin"), { at: [0, 0, 0.034], rot: [-Math.PI / 2, 0, 0], scale: [1.18, 0.5, 1.18].reverse() as V3, shadow: false });
  put(g, torus(0.0355, 0.0034, 5, 18), own("#a8c8d8", "gloss"), { at: [0, 0, 0.032] });
  put(g, lathe([[0.007, 0], [0.0085, 0.004], [0.0085, 0.014], [0.0065, 0.017], [0, 0.0175]], 9), mat("brass", "metal"), { at: [0, 0, -0.024], rot: [-Math.PI / 2, 0, 0] });
  mergeStatic(g);
  const dome = new THREE.Mesh(lathe([[0.036, 0], [0.0395, 0.02], [0.036, 0.04], [0.024, 0.054], [0.007, 0.0585]], 18), new THREE.MeshStandardMaterial({ color: "#d8f0f8", roughness: 0.1, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
  dome.rotation.x = -Math.PI / 2; dome.position.z = 0.032; dome.renderOrder = 2; g.add(dome); return { g };
}

/* ---- play and sport ---- */
function dumbbell(kind: Kind): Made {
  const g = new THREE.Group(), plateM = kind === "tuan" ? mat("charcoal", "satin") : own("#c94f4f", "satin");
  put(g, cyl(0.0095, 0.0095, 0.11, 10), mat("steel", "metal"), { rot: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1] as const) {
    put(g, lathe([[0, 0], [0.037, 0], [0.0425, 0.005], [0.0425, 0.02], [0.037, 0.0255], [0.0315, 0.027], [0.0345, 0.032], [0.0335, 0.046], [0.0155, 0.05], [0, 0.0535]], 16), plateM, { at: [0, 0, s * 0.045], rot: [s * Math.PI / 2, 0, 0] });
  }
  mergeStatic(g); return { g };
}
function hoop(kind: Kind): Made {
  const g = new THREE.Group(), r = mover(g, "ring");
  put(r, torus(0.33, 0.0135, 6, 36), own(HEX[kind].hoop, "gloss"), { rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) put(r, torus(0.33, 0.0148, 6, 2, 0.24), mat("cream", "gloss"), { rot: [Math.PI / 2, 0, (i / 6) * Math.PI * 2], shadow: false });
  mergeStatic(r); let last = 0; return { g, tick: (t, k) => { r.rotation.y += Math.min(0.1, Math.max(0, t - last)) * 5 * k; last = t; } };
}
function gamepad(kind: Kind): Made {
  const g = new THREE.Group();
  const s = blend(0.022, box([0, 0, 0.01], [0.062, 0.0145, 0.029], 0.012), mirror(strand([[0.053, -0.003, 0.012], [0.068, -0.006, -0.012], [0.076, -0.011, -0.046]], [0.0205, 0.0195, 0.0135], 4)));
  /** height of the shell at (x, z), so that sticks and buttons sit on it */
  const on = (x: number, z: number) => { let y = 0.05; for (let i = 0; i < 40; i++) { const d = s(x, y, z); if (d < 0.0003) break; y -= d; } return y; };
  g.add(melt([shape(s, [0.103, 0.032, 0.06], 0.0182, kind === "tuan" ? "#f4f1ec" : "#f7cdd2", [0, 0, -0.01], 0.35)]));
  const h = new THREE.Group(); g.add(h);
  const dark = mat("ink", "satin");
  for (const x of [-0.024, 0.024]) { const y = on(x, -0.004); put(h, cyl(0.0088, 0.0066, 0.0095, 10), dark, { at: [x, y + 0.004, -0.004] }); }
  const pad = on(-0.052, 0.018); for (const q of [0, Math.PI / 2]) put(h, slab(0.007, 0.021, 0.006, 0.002, 0.001, 1), dark, { at: [-0.052, pad + 0.0015, 0.018], rot: [-Math.PI / 2, 0, q], shadow: false });
  ([["rose", 0.0092, 0], ["denim", -0.0092, 0], ["butter", 0, 0.0092], ["pine", 0, -0.0092]] as const).forEach(([c, x, z]) => put(h, cyl(0.0043, 0.0047, 0.006, 7), mat(c, "satin"), { at: [0.052 + x, on(0.052 + x, 0.018 + z) + 0.0012, 0.018 + z], shadow: false }));
  for (const x of [-1, 1]) put(h, slab(0.034, 0.013, 0.012, 0.005, 0.002, 1), dark, { at: [x * 0.046, 0.004, 0.036], rot: [0, x * 0.16, 0] });
  mergeStatic(h); return { g };
}
function remote(): Made {
  const g = new THREE.Group();
  put(g, slab(0.034, 0.145, 0.014, 0.012, 0.0045, 3), mat("charcoal", "satin"), { at: [0, 0, 0.018], rot: [-Math.PI / 2, 0, 0] });
  put(g, cyl(0.0098, 0.0104, 0.003, 14), mat("stone", "satin"), { at: [0, 0.0078, 0.034], shadow: false });
  put(g, cyl(0.0042, 0.0042, 0.0042, 10), mat("charcoal", "satin"), { at: [0, 0.0082, 0.034], shadow: false });
  put(g, cyl(0.0034, 0.0036, 0.003, 9), mat("terracotta", "satin"), { at: [-0.0085, 0.0075, 0.074], shadow: false });
  for (let i = 0; i < 6; i++) put(g, cyl(0.0033, 0.0035, 0.0026, 7), mat("linen", "satin"), { at: [(i % 2 ? 1 : -1) * 0.0068, 0.0074, 0.011 - Math.floor(i / 2) * 0.0125], shadow: false });
  mergeStatic(g); return { g };
}

/* ---- for libie ---- */
function wand(kind: Kind): Made {
  const g = new THREE.Group(), tip: V3 = [0, 0.03, 0.34];
  const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, -0.05), new THREE.Vector3(0, 0.002, 0.08), new THREE.Vector3(0, 0.012, 0.2), new THREE.Vector3(...tip)]);
  put(g, new THREE.TubeGeometry(c, 7, 0.0038, 5), mat("honey", "satin"));
  put(g, cyl(0.0085, 0.0075, 0.075, 10), mat(lead(kind), "matte"), { at: [0, 0, -0.012], rot: [Math.PI / 2, 0, 0] }); put(g, sph(0.0085, 9, 6), mat(lead(kind), "matte"), { at: [0, 0, -0.05], shadow: false }); put(g, sph(0.0056, 7, 5), mat("brass", "metal"), { at: tip, shadow: false });
  mergeStatic(g);
  const a = mover(g, "string", tip), b = mover(a, "feather", [0, -0.12, 0]), L = 0.12;
  put(a, cyl(0.0011, 0.0011, L, 4), mat("linen", "matte"), { at: [0, -L / 2, 0], shadow: false }); mergeStatic(a);
  put(b, cyl(0.0011, 0.0011, 0.075, 4), mat("linen", "matte"), { at: [0, -0.0375, 0], shadow: false }); put(b, sph(0.0078, 9, 7), mat("brass", "metal"), { at: [0, -0.08, 0] });
  const plume = new THREE.Shape(); plume.moveTo(0, 0); plume.bezierCurveTo(0.016, -0.014, 0.018, -0.048, 0, -0.07); plume.bezierCurveTo(-0.018, -0.048, -0.016, -0.014, 0, 0);
  const pg = new THREE.ExtrudeGeometry(plume, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0014, bevelSegments: 1, curveSegments: 4 }); pg.translate(0, 0, -0.001);
  ([["rose", -0.42, 0.3], ["butter", 0, 1.4], ["sky", 0.42, 2.6]] as const).forEach(([q, z, y]) => put(b, pg, mat(q, "matte"), { at: [0, -0.084, 0], rot: [0, y, z] }));
  mergeStatic(b);
  const e = new THREE.Euler();
  return { g, tick(t, k) {
    upright(a); const s = 0.15 + 0.5 * k; e.set(Math.sin(t * 4.1) * s * 0.7, 0, Math.sin(t * 3.3) * s); a.quaternion.multiply(qa.setFromEuler(e));
    b.rotation.set(Math.sin(t * 4.1 - 0.9) * s * 0.8, t * 1.6, Math.sin(t * 3.3 - 0.9) * s);
  } };
}
function catBrush(kind: Kind): Made {
  const g = new THREE.Group();
  const s = blend(0.012, limb([0, 0, -0.05], [0, 0, 0.03], 0.0098, 0.0082), egg([0, 0, 0.078], [0.029, 0.0125, 0.042]));
  g.add(melt([shape(s, [0.034, 0.018, 0.094], 0.0115, C[lead(kind)], [0, 0, 0.032], 0.3)]));
  const h = new THREE.Group(); g.add(h);
  put(h, sph(0.024, 12, 4), mat("cream", "matte"), { at: [0, -0.0085, 0.078], scale: [0.95, 0.24, 1.42], shadow: false });
  for (let i = 0; i < 13; i++) { const r = Math.sqrt((i + 0.4) / 13), q = i * 2.4; put(h, cyl(0.0011, 0.0016, 0.014, 4), mat("steel", "metal"), { at: [Math.cos(q) * r * 0.019, -0.019, 0.078 + Math.sin(q) * r * 0.029], shadow: false }); }
  mergeStatic(h); return { g };
}
function catFood(): Made {
  const g = new THREE.Group();
  put(g, cyl(0.0075, 0.0085, 0.075, 9), mat("pine", "satin"), { at: [0, 0.002, -0.014], rot: [Math.PI / 2, 0, 0] }); put(g, sph(0.0088, 9, 6), mat("pine", "satin"), { at: [0, 0.002, -0.052], shadow: false });
  put(g, lathe([[0, -0.022], [0.024, -0.022], [0.029, -0.018], [0.0355, 0.016], [0.034, 0.0185], [0.031, 0.006]], 16), mat("pine", "satin"), { at: [0, 0, 0.055] });
  const kib = own("#a86a3c", "matte"), kib2 = own("#c4854f", "matte");
  put(g, lathe([[0.0325, 0.008], [0.02, 0.0165], [0, 0.0195]], 12), kib, { at: [0, 0, 0.055], shadow: false });
  for (let i = 0; i < 8; i++) { const r = Math.sqrt(i / 8) * 0.026, q = i * 2.4; put(g, sph(0.0068, 6, 4), i % 3 ? kib : kib2, { at: [Math.cos(q) * r, 0.0215 - r * 0.32, 0.055 + Math.sin(q) * r], rot: [i, i * 2, 0], scale: [1, 0.72, 1], shadow: false }); }
  mergeStatic(g); return { g };
}
function litterScoop(): Made {
  const g = new THREE.Group(), m = mat("sky", "satin");
  put(g, cyl(0.0075, 0.009, 0.09, 9), m, { at: [0, 0, -0.012], rot: [Math.PI / 2, 0, 0] }); put(g, sph(0.0092, 9, 6), m, { at: [0, 0, -0.057], shadow: false });
  const rail = (pts: V3[], r: number, seg: number) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), seg, r, 4), m);
  // rim, front lip and slats of an open basket
  rail([[0, 0, 0.026], [-0.03, 0.004, 0.036], [-0.039, 0.007, 0.07], [-0.037, -0.006, 0.118]], 0.005, 8); rail([[0, 0, 0.026], [0.03, 0.004, 0.036], [0.039, 0.007, 0.07], [0.037, -0.006, 0.118]], 0.005, 8);
  for (let i = -2; i <= 2; i++) rail([[i * 0.007, -0.002, 0.03], [i * 0.0135, -0.021, 0.046], [i * 0.0155, -0.023, 0.09], [i * 0.0165, -0.016, 0.12]], 0.0036, 6);
  put(g, slab(0.083, 0.014, 0.006, 0.003, 0.0015, 2), m, { at: [0, -0.013, 0.121], rot: [Math.PI / 2 - 0.25, 0, 0] });
  mergeStatic(g); return { g };
}

/* ---- laundry ---- */
function shirt(kind: Kind): Made {
  const g = new THREE.Group();
  const flat = (f: Sdf, q: number): Sdf => (x, y, z) => f(x, y, z / q) * q; // cloth: sleeves are flatter than tubes
  const sleeve = flat(both(0.008, limb([0.07, -0.034, 0], [0.16, -0.108, 0], 0.03, 0.036), half([0.132, -0.082, 0], [0.77, -0.64, 0])), 0.62);
  const s0 = blend(0.02, box([0, -0.14, 0], [0.09, 0.122, 0.0225], 0.02), limb([-0.068, -0.03, 0], [0.068, -0.03, 0], 0.0185), mirror(sleeve));
  const s1 = cut(0.008, s0, egg([0, 0.0, 0.012], [0.032, 0.026, 0.04]));
  const s: Sdf = (x, y, z) => { const w = Math.max(0, Math.min(1, (-y - 0.06) / 0.18)); return s1(x, y, z + Math.sin(x * 60) * 0.0055 * w) * 0.85; };
  const c = new THREE.Color(HEX[kind].main).getStyle();
  g.add(melt([shape(s, [0.17, 0.145, 0.038], 0.0252, c, [0, -0.13, 0], 0.4)]));
  const h = new THREE.Group(); g.add(h);
  put(h, torus(0.031, 0.0046, 4, 10, Math.PI), mat("cream", "matte"), { at: [0, -0.004, 0.012], rot: [0.28, 0, Math.PI], scale: [1, 0.82, 1] });
  put(h, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.08, -0.018, 0), new THREE.Vector3(0, 0.012, 0), new THREE.Vector3(0.08, -0.018, 0)]), 6, 0.0055, 5), mat("honey", "satin"));
  put(h, torus(0.015, 0.0022, 4, 10, Math.PI * 1.35), mat("steel", "metal"), { at: [0, 0.046, 0], rot: [0, 0, -Math.PI * 0.42] }); put(h, cyl(0.0022, 0.0022, 0.022, 6), mat("steel", "metal"), { at: [0, 0.021, 0] });
  put(h, slab(0.03, 0.03, 0.004, 0.005, 0.0012, 2), mat("cream", "matte"), { at: [-0.038, -0.088, 0.0225] });
  mergeStatic(h); return { g };
}
function laundry(): Made {
  const g = new THREE.Group();
  const lump = (c: V3, r: V3, rot: V3, f: number, ph: number): Sdf => { const e = egg(c, r, rot); return (x, y, z) => (e(x, y, z) - Math.sin((x + y * 0.6) * f + ph) * Math.sin(z * f * 0.8 + y * 30) * 0.007) * 0.85; };
  const list: [Sdf, string, V3, V3][] = [
    [lump([-0.062, -0.012, 0.005], [0.085, 0.056, 0.078], [0, 0.4, 0.15], 55, 0), "#a9cbd9", [-0.062, -0.012, 0.005], [0.1, 0.085, 0.1]],
    [lump([0.066, -0.014, 0.0], [0.083, 0.054, 0.08], [0, -0.5, -0.12], 60, 1), "#fbf3e6", [0.066, -0.014, 0], [0.1, 0.085, 0.1]],
    [lump([0.004, 0.044, -0.006], [0.078, 0.045, 0.068], [0.1, 0.2, 0.06], 58, 2), "#eab6b4", [0.004, 0.044, -0.006], [0.095, 0.07, 0.09]],
  ];
  g.add(melt(list.map(([s, c, at, r]) => shape(s, r, 0.031, c, at, 0.6))));
  // one sock that wants to escape
  const sock = strand([[0.088, 0.018, -0.05], [0.112, -0.012, -0.072], [0.114, -0.062, -0.076], [0.1, -0.082, -0.092]], [0.02, 0.019, 0.017, 0.015], 6);
  g.add(melt([shape(sock, [0.045, 0.075, 0.05], 0.0205, (_x, y) => (y < -0.07 ? "#f3d48a" : "#9db59a"), [0.1, -0.035, -0.072])]));
  return { g };
}

/* ---- effects around the head and hands ---- */
const dropGeo = (() => { let g: THREE.BufferGeometry | null = null; return () => (g ??= lathe([[0, -0.012], [0.007, -0.0105], [0.0115, -0.005], [0.012, 0.001], [0.0085, 0.01], [0.0035, 0.02], [0, 0.026]], 10)); })();
function sweat(): Made {
  const g = new THREE.Group(), m = mat("water", "gloss");
  const list = [[-0.205, 0.05, 0.095, -1], [0.212, 0.09, 0.07, 1], [-0.17, 0.135, 0.12, -1], [0.15, 0.16, 0.13, 1]].map(([x, y, z, s], i) => { const o = put(g, dropGeo(), m, { at: [x!, y!, z!], shadow: false }); o.receiveShadow = false; return { o, x: x!, y: y!, z: z!, s: s!, i }; });
  return { g, tick(t, k) { for (const d of list) { const u = wave(t, 1.5, d.i * 0.27 + (d.i > 1 ? 0.13 : 0)), e = 1 - (1 - u) ** 2; d.o.position.set(d.x + d.s * e * 0.05, d.y + 0.045 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - u * u * 0.05, d.z + e * 0.015); d.o.rotation.z = d.s * (-0.9 + u * 0.7); d.o.scale.setScalar(Math.max(0.001, k * Math.min(1, u * 6) * (1 - Math.max(0, u - 0.75) * 4) * (d.i > 1 ? 0.8 : 1))); } } };
}
/** tears welling at the eyes and rolling down both cheeks */
function tears(): Made {
  const g = new THREE.Group(), m = mat("water", "gloss");
  const list = [-1, 1].flatMap((side) => [0, 1].map((n) => {
    const o = put(g, dropGeo(), m, { at: [side * 0.078, -0.015, 0.165], shadow: false });
    o.receiveShadow = false;
    return { o, side, n };
  }));
  return { g, tick(t, k) { for (const d of list) { const u = wave(t, 1.15, d.n * 0.5 + (d.side > 0 ? 0.22 : 0)); d.o.position.set(d.side * (0.078 + u * 0.014), -0.015 - u * u * 0.19, 0.165 - u * 0.045); d.o.rotation.z = d.side * 0.12; d.o.scale.setScalar(Math.max(0.001, k * 1.25 * Math.min(1, u * 5) * (1 - Math.max(0, u - 0.82) * 5))); } } };
}
let zg: THREE.BufferGeometry | null = null;
function zGeo() {
  if (zg) return zg;
  const s = new THREE.Shape(([[-0.5, 0.6], [0.5, 0.6], [0.5, 0.4], [-0.17, -0.4], [0.5, -0.4], [0.5, -0.6], [-0.5, -0.6], [-0.5, -0.4], [0.17, 0.4], [-0.5, 0.4]] as const).map(([x, y]) => new THREE.Vector2(x * 0.9, y)).reverse());
  zg = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelOffset: -0.02, bevelSegments: 1 }); zg.translate(0, 0, -0.05); return zg;
}
function zzz(kind: Kind): Made {
  /* Letters drift up beside the head, offset to each sleeper's outer
     side so they pass clear of the nameplate (lying: plate centre is
     head + 0.36, half-width 0.21) instead of covering it. They draw
     over the plate (renderOrder 31 > plate 30, no depth test) so every
     Z stays whole, and the fade keeps a floor instead of shrinking the
     letter away to nothing. Size unchanged. */
  const g = new THREE.Group(), up = mover(g, "world"), side = 1, ph = kind === "shu" ? 0.5 : 0;
  const base = own(kind === "tuan" ? "#8fd8ff" : "#ffb3d9", "glow").clone();
  base.emissive.set(kind === "tuan" ? "#4db8ff" : "#ff7fb8"); base.emissiveIntensity = 0.95;
  base.transparent = true; base.depthTest = false; base.depthWrite = false;
  const zs = [0, 1, 2].map(() => { const o = faceCamera(new THREE.Mesh(zGeo(), base.clone())); o.renderOrder = 40; up.add(o); return o; });
  return { g, tick(t, k) { upright(up); zs.forEach((o, i) => { const u = wave(t, 3.6, ph - i / 3); o.position.set(side * (0.02 + u * 0.02) + Math.sin(u * 7) * 0.008, u * 0.14, 0.03) /* anchored just over the head */; o.userData.roll = Math.sin(u * 6 + i) * 0.16 - 0.08; o.scale.setScalar(Math.max(0.0001, k * (0.028 + u * 0.036))); (o.material as THREE.MeshStandardMaterial).opacity = k * (0.35 + 0.65 * Math.min(1, u * 6) * Math.min(1, (1 - u) * 4)); }); } };
}
let sg: THREE.BufferGeometry | null = null;
function starGeo() {
  if (sg) return sg;
  const s = new THREE.Shape(); s.moveTo(0, 1); for (const [cx, cy, x, y] of [[0.14, 0.14, 0.72, 0], [0.14, -0.14, 0, -1], [-0.14, -0.14, -0.72, 0], [-0.14, 0.14, 0, 1]] as const) s.quadraticCurveTo(cx, cy, x, y);
  sg = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.05, bevelOffset: -0.04, bevelSegments: 1, curveSegments: 3 }); return sg;
}
function sparkles(): Made {
  const g = new THREE.Group(), m = own("#ffd97b", "glow"); m.emissive.set("#ffc94d"); m.emissiveIntensity = 0.55;
  const at: V3[] = [[-0.235, 0.09, 0.12], [0.24, 0.02, 0.13], [-0.21, -0.1, 0.17], [0.2, 0.16, 0.12], [0.19, -0.13, 0.18], [-0.13, 0.225, 0.15]];
  const s = at.map((p) => { const o = faceCamera(new THREE.Mesh(starGeo(), m)); o.position.set(...p); g.add(o); return o; });
  return { g, tick(t, k) { s.forEach((o, i) => { const u = wave(t, 1.9, i * 0.29); o.userData.roll = (u - 0.5) * 0.5; o.scale.setScalar(Math.max(0.0001, k * bump(u) ** 1.5 * (0.034 + (i % 3) * 0.008))); o.position.y = at[i]![1] + u * 0.02; }); } };
}
function heart(): Made {
  const g = new THREE.Group(), up = mover(g, "world"), m = own("#ec7f8c", "gloss");
  const hs = [0, 1].map(() => { const o = faceCamera(new THREE.Mesh(heartGeo(0.1, 0.034), m)); up.add(o); return o; });
  return { g, tick(t, k) { upright(up); hs.forEach((o, i) => { const u = wave(t, 2.2, i * 0.5); o.position.set((i ? 0.075 : -0.03) + Math.sin(u * 6 + i * 2) * 0.018, 0.3 + u * 0.24, 0.02); o.userData.roll = Math.sin(t * 3 + i * 2) * 0.14; const pop = u < 0.16 ? 1.15 * (u / 0.16) : 1.15 - 0.15 * Math.min(1, (u - 0.16) / 0.12); o.scale.setScalar(Math.max(0.0001, k * (i ? 0.62 : 1) * pop * Math.min(1, (1 - u) * 4))); }); } };
}
/** single round bubbles that drift up and pop */
function loose(g: THREE.Object3D, at: V3[], r: number): Tick {
  const m = new THREE.MeshStandardMaterial({ color: "#f4fbff", roughness: 0.08, transparent: true, opacity: 0.6, depthWrite: false });
  const b = at.map((p) => { const o = new THREE.Mesh(sph(r, 9, 7), m); o.name = "mv-bubble"; o.position.set(...p); g.add(o); return o; });
  return (t, k) => b.forEach((o, i) => { const u = wave(t, 2.3 + i * 0.4, i * 0.37), p = at[i]!; o.position.set(p[0] + Math.sin(t * 1.7 + i) * 0.012, p[1] + u * 0.1, p[2]); o.scale.setScalar(Math.max(0.001, k * (0.55 + (i % 3) * 0.25) * Math.min(1, u * 5) * (u > 0.93 ? 0 : 1))); });
}
function mouthFoam(): Made {
  const g = new THREE.Group(), m = mover(g, "foam"), c = onFace(0, -0.1).p; m.position.copy(c);
  const p = (x: number, y: number, r: number): [number, number, number, number] => { const q = onFace(x, y - 0.1).p.sub(c); return [q.x, q.y, q.z + r * 0.3, r]; };
  m.add(melt([shape(bubbles([p(0, -0.012, 0.0155), p(-0.022, -0.004, 0.0125), p(0.021, -0.006, 0.0135), p(-0.012, -0.024, 0.0115), p(0.013, -0.027, 0.0115), p(-0.002, -0.034, 0.009)], 0.003), [0.046, 0.052, 0.035], 0.0085, FOAM, [0, -0.01, 0], 0.2)], foamMat));
  const f = loose(g, [[-0.05, -0.1, 0.18], [0.055, -0.11, 0.18]], 0.009);
  return { g, tick(t, k) { const q = Math.max(0.001, k); m.scale.set(q * (1 + Math.sin(t * 11) * 0.05), q * (1 + Math.cos(t * 9) * 0.07), q); f(t, k); } };
}
function hairFoam(kind: Kind): Made {
  const g = new THREE.Group(), m = mover(g, "foam"), hs = hairSdf[kind], list: [number, number, number, number][] = [];
  // lumps settle on the real hair, a soft peak in the middle
  const drop = (x: number, z: number, r: number) => { let y = 0.45; for (let i = 0; i < 60; i++) { const d = hs(x, y, z); if (d < 0.001 || y < 0) break; y -= Math.max(0.001, d * 0.8); } list.push([x, y + r * 0.25, z, r]); return y; };
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2, q = kind === "shu" && Math.abs(Math.cos(a)) > 0.8 ? 0.075 : 0.112; drop(Math.cos(a) * q, Math.sin(a) * 0.115 - 0.005, 0.037 + (i % 3) * 0.005); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26, q = kind === "shu" ? 0.055 : 0.045; drop(Math.cos(a) * q, Math.sin(a) * q - (kind === "shu" ? 0.01 : 0.03), kind === "shu" ? 0.043 : 0.034); }
  const y = drop(0, -0.01, 0.05); list.push(...(kind === "shu" ? [[0.004, y + 0.05, -0.012, 0.033], [0.012, y + 0.085, -0.012, 0.018]] : [[0.006, y + 0.042, -0.02, 0.022]]) as [number, number, number, number][]);
  m.position.set(0, 0.2, 0);
  m.add(melt([shape(bubbles(list.map(([a, b, c, r]) => [a, b - 0.2, c, r] as const), 0.012), [0.185, 0.15, 0.185], 0.031, FOAM, [0, 0.09, 0], 0.45)], foamMat));
  const f = loose(g, [[-0.16, 0.24, 0.1], [0.14, 0.3, 0.06], [0.02, 0.36, 0.1]], 0.016);
  return { g, tick(t, k) { const q = Math.max(0.001, k), s = Math.sin(t * 7); m.scale.set(q * (1 + s * 0.035), q * (1 - s * 0.05), q * (1 + Math.cos(t * 6) * 0.035)); m.rotation.y = Math.sin(t * 3.5) * 0.1; f(t, k); } };
}
function handFoam(): Made {
  const g = new THREE.Group(), m = mover(g, "foam", [0, -0.058, 0]);
  m.add(melt([shape(bubbles([[0.014, 0.012, 0.012, 0.0165], [-0.013, 0.01, -0.012, 0.0175], [0.012, -0.016, -0.014, 0.0185], [-0.01, -0.018, 0.017, 0.019], [0.009, -0.004, 0.032, 0.0125], [-0.004, 0.012, -0.03, 0.0115], [0.002, -0.04, 0.0, 0.0145], [-0.012, 0.026, 0.01, 0.011]], 0.0025), [0.04, 0.062, 0.05], 0.0125, FOAM, [0, -0.004, 0.002], 0.25)], foamMat));
  const f = loose(g, [[0.03, -0.05, 0.03], [-0.028, -0.07, -0.02]], 0.009);
  return { g, tick(t, k) { const q = Math.max(0.001, k); m.scale.set(q * (1 + Math.sin(t * 9) * 0.08), q * (1 + Math.cos(t * 8) * 0.06), q); f(t, k); } };
}

/* ---- carried about and used at the bedside ---- */
/** wicker basket with clothes, centre of its body = origin */
function basket(kind: Kind): Made {
  const g = new THREE.Group(), w = own("#d2a86f", "matte"), dark = own("#b98a52", "matte");
  put(g, lathe([[0, -0.062], [0.088, -0.062], [0.096, -0.055], [0.122, 0.052], [0.114, 0.052], [0.092, -0.045]], 20), w, { scale: [1, 1, 0.78] });
  for (const y of [-0.03, 0.002, 0.032]) put(g, torus(0.1 + (y + 0.055) * 0.24, 0.0042, 4, 22), dark, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.78, 1], shadow: false });
  put(g, torus(0.12, 0.0075, 5, 22), dark, { at: [0, 0.053, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.78, 1] });
  put(g, sph(0.062, 12, 7), own("#a9cbd9", "fabric"), { at: [-0.043, 0.044, 0.008], rot: [0, 0.4, 0.15], scale: [1.05, 0.62, 0.95] });
  put(g, sph(0.06, 12, 7), own("#fbf3e6", "fabric"), { at: [0.047, 0.042, -0.006], rot: [0, -0.5, -0.12], scale: [1.05, 0.6, 1] });
  put(g, sph(0.05, 12, 7), mat(lead(kind), "fabric"), { at: [0.004, 0.066, 0.006], rot: [0.1, 0.2, 0.06], scale: [1.1, 0.6, 0.95] });
  mergeStatic(g); return { g };
}
/** shopping bag: the fist holds the two handles, the bag hangs down (-Y), handles run along Z */
function bag(): Made {
  const g = new THREE.Group(), paper = own("#d9b98a", "matte"), rope = own("#8a5a3c", "matte");
  put(g, slab(0.13, 0.15, 0.078, 0.008, 0.002, 2), paper, { at: [0, -0.155, 0], rot: [0, Math.PI / 2, 0] });
  for (const x of [-0.022, 0.022]) put(g, torus(0.036, 0.0032, 4, 10, Math.PI), rope, { at: [x * 0.4, -0.078, 0], rot: [0, Math.PI / 2, 0], scale: [1, 1.9, 1], shadow: false });
  put(g, sph(0.024, 9, 7), own("#5f9a4e", "matte"), { at: [0.008, -0.078, 0.034], scale: [0.8, 1.2, 1] }); put(g, sph(0.02, 9, 7), own("#7fb562", "matte"), { at: [-0.012, -0.075, 0.018], scale: [0.8, 1.3, 1], shadow: false });
  put(g, sph(0.02, 9, 7), own("#e0483a", "satin"), { at: [0.004, -0.08, -0.03], shadow: false }); put(g, slab(0.035, 0.035, 0.002, 0.016, 0.0005, 4), own("#e58aa5", "matte"), { at: [0.04, -0.15, 0], rot: [0, Math.PI / 2, 0], shadow: false });
  mergeStatic(g); return { g };
}
/** folded bath towel, lies flat: the fold to the front (+Z) */
function towelFold(kind: Kind): Made {
  const g = new THREE.Group(), a = own(kind === "tuan" ? "#dbe7ee" : "#fbe0e2", "fabric"), b = mat(lead(kind), "fabric");
  for (let i = 0; i < 3; i++) put(g, slab(0.17 - i * 0.004, 0.115, 0.019, 0.012, 0.007, 3), a, { at: [0, -0.018 + i * 0.0185, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, slab(0.03, 0.118, 0.057, 0.012, 0.007, 3), b, { at: [0.045, 0, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  mergeStatic(g); return { g };
}
/** closed book, flat: spine at -X, cover up */
function bookShut(kind: Kind): Made {
  const g = new THREE.Group(), cover = own(kind === "tuan" ? "#3f7a8c" : "#c96a7a", "satin"), paper = own("#fff8ec", "matte");
  put(g, slab(0.128, 0.172, 0.018, 0.004, 0.001, 2), paper, { at: [0.002, 0, 0] });
  for (const s of [1, -1]) put(g, slab(0.134, 0.184, 0.0045, 0.008, 0.0012, 2), cover, { at: [0, 0, s * 0.0112] });
  put(g, slab(0.006, 0.184, 0.0265, 0.003, 0.0012, 2), cover, { at: [-0.066, 0, 0] });
  put(g, slab(0.07, 0.03, 0.001, 0.004, 0.0002, 2), own("#fbf3e6", "matte"), { at: [0.004, 0.035, -0.0142], shadow: false });
  mergeStatic(g); return { g };
}
/** board with a form; the holder sees the side facing -Z, clip at the top (+Y) */
function clipboard(): Made {
  const g = new THREE.Group(), ink = own("#9fb0bd", "matte");
  put(g, slab(0.125, 0.172, 0.006, 0.008, 0.0015, 2), own("#c08a55", "satin")); put(g, slab(0.11, 0.148, 0.0015, 0.003, 0.0004, 1), own("#fffdf8", "matte"), { at: [0, -0.006, -0.0042], shadow: false });
  put(g, slab(0.046, 0.016, 0.008, 0.003, 0.001, 2), mat("steel", "metal"), { at: [0, 0.077, -0.005], shadow: false });
  for (let i = 0; i < 5; i++) put(g, slab(i % 2 ? 0.06 : 0.082, 0.004, 0.0004, 0.001, 0.0001, 1), ink, { at: [i % 2 ? 0.011 : 0, 0.04 - i * 0.021, -0.0053], shadow: false });
  put(g, slab(0.016, 0.004, 0.0004, 0.001, 0.0001, 1), own("#d27f86", "matte"), { at: [0.03, 0.055, -0.0053], shadow: false }); put(g, slab(0.004, 0.016, 0.0004, 0.001, 0.0001, 1), own("#d27f86", "matte"), { at: [0.03, 0.055, -0.0054], shadow: false });
  mergeStatic(g); return { g };
}
/** pen: handle through the origin along Z, the tip 0.062 in front */
function pen(): Made {
  const g = new THREE.Group(); put(g, cyl(0.0042, 0.0042, 0.088, 8), own("#3f6d9e", "gloss"), { at: [0, 0, 0.006], rot: [Math.PI / 2, 0, 0] }); put(g, cyl(0.0042, 0.0008, 0.012, 8), mat("steel", "metal"), { at: [0, 0, 0.056], rot: [-Math.PI / 2, 0, 0], shadow: false });
  mergeStatic(g); return { g };
}
/** pill bottle, held like a cup */
function medicine(): Made {
  const g = new THREE.Group(); put(g, lathe([[0, -0.04], [0.025, -0.04], [0.027, -0.037], [0.027, 0.018], [0.021, 0.026], [0, 0.026]], 16), own("#e8a04a", "gloss"));
  put(g, cyl(0.0235, 0.0235, 0.02, 16), mat("porcelain", "satin"), { at: [0, 0.035, 0] }); put(g, cyl(0.0274, 0.0274, 0.034, 16, true), own("#fffdf8", "matte"), { at: [0, -0.012, 0], shadow: false }); put(g, slab(0.014, 0.004, 0.001, 0.001, 0.0002, 1), own("#c93b3b", "matte"), { at: [0, -0.012, 0.0276], shadow: false }); put(g, slab(0.004, 0.014, 0.001, 0.001, 0.0002, 1), own("#c93b3b", "matte"), { at: [0, -0.012, 0.0277], shadow: false });
  mergeStatic(g); return { g };
}
/** the fist closes round the top handle (along Z), body below, spout to the front: its rose is at (0, -0.028, 0.178) */
function wateringCan(kind: Kind): Made {
  const g = new THREE.Group(), body = new THREE.Group(), m = own(kind === "tuan" ? "#7fa8c4" : "#e9a3b4", "satin"); g.add(body);
  put(body, lathe([[0, -0.152], [0.05, -0.152], [0.054, -0.147], [0.049, -0.066], [0.04, -0.056], [0.036, -0.058], [0.044, -0.07]], 18), m);
  put(body, torus(0.043, 0.0058, 6, 14, Math.PI), m, { at: [0, -0.052, -0.002], rot: [0, Math.PI / 2, 0], scale: [1, 1.18, 1] });
  put(body, cyl(0.0068, 0.0115, 0.148, 9), m, { at: [0, -0.082, 0.112], rot: [0.86, 0, 0] }); put(body, cyl(0.021, 0.009, 0.02, 12), mat("brass", "metal"), { at: [0, -0.03, 0.172], rot: [0.86, 0, 0] });
  mergeStatic(body);
  const up = mover(g, "water", [0, -0.026, 0.182]), wm = new THREE.MeshStandardMaterial({ color: "#8fd0e0", roughness: 0.1, transparent: true, opacity: 0.75, depthWrite: false });
  const d = Array.from({ length: 7 }, () => { const o = new THREE.Mesh(sph(0.0062, 6, 5), wm); o.name = "mv-drop"; o.castShadow = false; up.add(o); return o; });
  return { g, tick(t, k) { const pour = (g.userData.pour as number | undefined) ?? 0; up.visible = pour > 0.25 && k > 0.9; if (!up.visible) return; upright(up); g.getWorldDirection(va); g.getWorldPosition(vb); d.forEach((o, i) => { const u = wave(t, 0.5, i / 7), s = 0.05 * u; o.position.set(va.x * s + ((i % 3) - 1) * 0.007, -0.23 * u * u - 0.02 * u, va.z * s + ((i % 2) - 0.5) * 0.008); o.scale.set(1, 1.5, 1); }); } };
}
/** folded cloth under the flat hand: lies in the plane of the palm */
function wipeCloth(kind: Kind): Made {
  const g = new THREE.Group(); put(g, slab(0.088, 0.1, 0.013, 0.014, 0.005, 3), own(kind === "tuan" ? "#f3d48a" : "#a8d3c4", "fabric"), { rot: [0, Math.PI / 2, 0] }); mergeStatic(g); return { g };
}
/** forehead thermometer: fist round the handle (Y), muzzle to +Z at 0.05 above the fist */
function thermometer(): Made {
  const g = new THREE.Group(), w = mat("porcelain", "satin");
  put(g, slab(0.022, 0.07, 0.03, 0.009, 0.004, 3), w, { at: [0, -0.004, 0], rot: [0.14, 0, 0] }); put(g, slab(0.032, 0.036, 0.074, 0.012, 0.005, 3), w, { at: [0, 0.046, 0.016] });
  put(g, cyl(0.0125, 0.015, 0.016, 12), own("#5f83a6", "satin"), { at: [0, 0.048, 0.059], rot: [Math.PI / 2, 0, 0], shadow: false }); put(g, slab(0.022, 0.02, 0.002, 0.004, 0.0006, 2), own("#9be3b0", "glow"), { at: [0, 0.049, -0.0215], shadow: false });
  mergeStatic(g); return { g };
}
/** the part round the neck, in chest space */
function scopeNeck(): Made {
  const g = new THREE.Group(), m = own("#4b6f8f", "satin"), r = 0.0052;
  const line = new THREE.CatmullRomCurve3([[-0.058, 0.04, 0.128], [-0.077, 0.115, 0.078], [-0.062, 0.158, -0.02], [0, 0.165, -0.066], [0.062, 0.158, -0.02], [0.077, 0.115, 0.078], [0.05, 0.03, 0.13], [0.0, 0.0, 0.138]].map((q) => new THREE.Vector3(q[0], q[1], q[2])));
  put(g, new THREE.TubeGeometry(line, 30, r, 6), m, { shadow: false }); mergeStatic(g);
  // the free tube is drawn from here to the hand by the movement
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 1, 6), m); t.name = "mv-tube"; t.castShadow = false; g.add(t); return { g };
}
function scopeDisc(): Made {
  const g = new THREE.Group(); put(g, cyl(0.02, 0.02, 0.011, 16), mat("steel", "metal"), { rot: [0, 0, Math.PI / 2] }); put(g, cyl(0.0165, 0.0165, 0.013, 16), own("#f4f7f9", "satin"), { rot: [0, 0, Math.PI / 2], shadow: false }); mergeStatic(g); return { g };
}
function bandageRoll(): Made {
  const g = new THREE.Group(); put(g, cyl(0.021, 0.021, 0.036, 16), own("#fbf6ec", "fabric")); put(g, cyl(0.0085, 0.0085, 0.0368, 10), own("#dcc7a6", "matte"), { shadow: false }); put(g, slab(0.055, 0.034, 0.002, 0.002, 0.0006, 1), own("#fbf6ec", "fabric"), { at: [0.026, 0, 0.0205], shadow: false }); mergeStatic(g); return { g };
}

const MAKE: Record<PropId, (k: Kind, o: { drink?: DrinkVariant }) => Made> = {
  phone, book, cup: (k, o) => cup(k, o.drink ?? "coffee"), chopsticks, bowl, knife, veg, spatula, riceScoop, dish, sponge, plate,
  toothbrush, mug, cream, roll, paperSheet, loofah, dumbbell, hoop, gamepad, remote, wand, catBrush, catFood, litterScoop,
  shirt, laundry, handTowel, cuppingCup, headTowel, sweat, tears, zzz, sparkles, mouthFoam, hairFoam, handFoam, heart,
  basket, bag, towelFold, bookShut, clipboard, pen, medicine, wateringCan, wipeCloth, thermometer, scopeNeck, scopeDisc, bandageRoll,
};
export function buildProp(id: PropId, kind: "tuan" | "shu", o: { drink?: DrinkVariant } = {}): Prop {
  const { g, tick } = MAKE[id](kind, o); g.name = `prop-${id}`; tick?.(0.6, 1);
  return tick ? { id, obj: g, tick } : { id, obj: g };
}
