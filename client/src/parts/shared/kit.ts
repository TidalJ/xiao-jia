/* Shared kit for every furniture / object / character module of 小團 & 小鼠's home.
   Read RULES.md first. Don't edit this file from a part: put extras in your own module and tell the lead. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** A standing adult character is 1.41 units tall. Everything is sized against that. */
export const PERSON_H = 1.41;
export const SIZE = {
  seatH: 0.40, tableH: 0.64, counterH: 0.78, bedH: 0.42, doorH: 1.85, wallCutH: 1.05, wallFullH: 2.2,
  /** half width a walking character needs */ bodyR: 0.24, /** clear strip in front of a usable piece */ reach: 0.62,
} as const;

/** One warm palette for the whole home. Pick from here, don't invent new hex values. */
export const C = {
  // neutrals
  cream: "#fbf3e6", linen: "#efe3d0", sand: "#dcc7a6", stone: "#b9b2a8", charcoal: "#4a4650", ink: "#2e2c34",
  // woods (light to dark): at most two in one room
  oak: "#d9b07c", honey: "#c08a55", walnut: "#8a5a3c",
  // soft colours, one or two leads per room
  sage: "#9db59a", pine: "#5f8a78", sky: "#a9cbd9", denim: "#5f83a6", blush: "#eab6b4", rose: "#d27f86",
  butter: "#f3d48a", apricot: "#eda36c", terracotta: "#c8694a", lilac: "#b9a8d0",
  // hard materials
  porcelain: "#fdfcfa", steel: "#c3c9ce", brass: "#d6a757", glass: "#cfe6ec", water: "#8fd0e0", leaf: "#6fa45c", leafDark: "#44784a", soil: "#6b4a36",
  screenOff: "#23262e", glowWarm: "#ffd9a0", glowCool: "#bfe4ff",
} as const;
export type ColorName = keyof typeof C;

export type Finish = "matte" | "satin" | "gloss" | "metal" | "fabric" | "glass" | "glow";
const FINISH: Record<Finish, THREE.MeshStandardMaterialParameters> = {
  matte: { roughness: 0.9, metalness: 0 }, satin: { roughness: 0.55, metalness: 0 }, gloss: { roughness: 0.22, metalness: 0 },
  metal: { roughness: 0.32, metalness: 0.75 }, fabric: { roughness: 1, metalness: 0 },
  glass: { roughness: 0.08, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false },
  glow: { roughness: 1, metalness: 0, emissiveIntensity: 1.1 },
};
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Shared material. No image textures and no grain: colour + finish only, so pieces merge. */
export function mat(color: ColorName, finish: Finish = "matte"): THREE.MeshStandardMaterial {
  const key = `${color}|${finish}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: C[color], ...FINISH[finish] });
    if (finish === "glow") m.emissive = new THREE.Color(C[color]);
    m.name = key;
    mats.set(key, m);
  }
  return m;
}

const geos = new Map<string, THREE.BufferGeometry>();
const geo = <T extends THREE.BufferGeometry>(k: string, make: () => T): T => {
  let g = geos.get(k) as T | undefined;
  if (!g) geos.set(k, (g = make()));
  return g;
};
type P3 = [number, number, number];
export interface PutOpts { at?: P3; rot?: P3; scale?: P3 | number; shadow?: boolean; name?: string }
export function put(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, o: PutOpts = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  if (o.at) mesh.position.set(...o.at);
  if (o.rot) mesh.rotation.set(...o.rot);
  if (typeof o.scale === "number") mesh.scale.setScalar(o.scale); else if (o.scale) mesh.scale.set(...o.scale);
  mesh.castShadow = o.shadow ?? true; mesh.receiveShadow = true;
  if (o.name) mesh.name = o.name;
  parent.add(mesh);
  return mesh;
}
/** Rounded box, centred. r = corner radius: 0.02 for trim, 0.05 to 0.12 for cushions and bodies. */
export const rbox = (w: number, h: number, d: number, r = 0.03, seg = 2) =>
  geo(`rb${[w, h, d, r, seg]}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
export const cyl = (rt: number, rb: number, h: number, seg = 18, open = false) => geo(`cy${[rt, rb, h, seg, open]}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
export const sph = (r: number, w = 18, h = 12) => geo(`sp${[r, w, h]}`, () => new THREE.SphereGeometry(r, w, h));
export const caps = (r: number, len: number, c = 5, seg = 12) => geo(`ca${[r, len, c, seg]}`, () => new THREE.CapsuleGeometry(r, len, c, seg));
export const torus = (r: number, t: number, rs = 8, ts = 24, arc = Math.PI * 2) => geo(`to${[r, t, rs, ts, arc]}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
/** Turned shapes: bowls, pots, basins, vases. pts = [radius, y] from bottom to top. */
export const lathe = (pts: [number, number][], seg = 22) => geo(`la${pts}|${seg}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));

/* ---- what a piece tells the rest of the game ---- */
export type PoseName = "stand" | "sit" | "sleep" | "spa" | "prone";
export interface Anchor {
  /** e.g. "seat-left", "use", "lie-tuan" */ name: string;
  /** where the character's feet / hips / back origin goes, in the piece's own space */ at: P3;
  /** direction the character looks, radians around y; 0 looks along +Z (away from the piece's back) */ facing: number;
  pose: PoseName;
  /** free floor spot the character walks to first, in the piece's own space; must lie outside the footprint */ approach: [number, number];
}
export interface PieceInfo {
  /** same label the game uses in `Interactive.label`, when the piece is interactive */ label?: string;
  /** solid floor area: width (x), depth (z), centred on the origin. Rugs and wall pieces: [0, 0] */ footprint: [number, number];
  height: number;
  anchors: Anchor[];
  /** wall pieces hang with their back at z = 0 */ mount?: "floor" | "wall" | "surface";
}
export type Piece = THREE.Group & { userData: { piece: PieceInfo; animate?: (k: number, t: number) => void } };
/** Finish a piece: origin at floor centre, front towards +Z. `animate(k, t)`: k 0..1 = off..on (door, drawer, lid), t = seconds. */
export function piece(name: string, g: THREE.Group, info: PieceInfo, animate?: (k: number, t: number) => void): Piece {
  g.name = name;
  g.userData.piece = info;
  if (animate) g.userData.animate = animate;
  return g as Piece;
}

/** Merge everything that never moves, by material. Moving parts: put them in a child whose name starts with "mv-". */
export function mergeStatic(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const byMat = new Map<THREE.Material, { gs: THREE.BufferGeometry[]; cast: boolean }>();
  const drop: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (o !== root && o.name.startsWith("mv-")) return;
    if (o instanceof THREE.Mesh && !Array.isArray(o.material)) {
      let g = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
      if (g.index) g = g.toNonIndexed();
      for (const a of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(a)) g.deleteAttribute(a);
      const e = byMat.get(o.material) ?? { gs: [], cast: false };
      e.gs.push(g); e.cast ||= o.castShadow; byMat.set(o.material, e); drop.push(o);
    }
    for (const c of [...o.children]) walk(c);
  };
  walk(root);
  for (const m of drop) m.removeFromParent();
  for (const [m, e] of byMat) {
    const merged = mergeGeometries(e.gs, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m);
    mesh.castShadow = e.cast; mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}
