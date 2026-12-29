import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { buildBench, buildPond } from "./parts/garden/ground";
import { flowers, grassTufts, trees as partTrees, type FlowerKind, type PlantGroup, type Spot, type TreeKind } from "./parts/garden/plants";
import { C, cyl, lathe, sph } from "./parts/shared/kit";
import { HOME } from "./plan";
import { softBox, Soup } from "./shellMesh";
import type { Parts } from "./shellMesh";
import { SKY } from "./stage";
import { contactShadows } from "./surfaces";
import { COAST, HOLE } from "./town/coast";
import { EDGE } from "./town/mesh";
import { BACK_WAY, PLOT } from "./town/plan";
import type { ContactPatch } from "./surfaces";

/* ------------------------------------------------------------------ */
/* The garden around the house: a lawn that fades into the sky colour, */
/* a path to the front door, hedge, fence, trees and flowers. All of   */
/* the planting is one mesh. Nothing tall stands on the south side,    */
/* and a tree that would come between camera and target shrinks away.  */
/* ------------------------------------------------------------------ */

const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** Soft lump of leaves: a slightly uneven ball with shared normals. */
const lumps = new Map<number, THREE.BufferGeometry>();
function lump(seed: number, detail: number): THREE.BufferGeometry {
  const id = seed * 10 + detail;
  let g = lumps.get(id);
  if (!g) {
    const raw = new THREE.IcosahedronGeometry(1, detail);
    raw.deleteAttribute("uv");
    raw.deleteAttribute("normal");
    g = mergeVertices(raw, 1e-3);
    const p = g.getAttribute("position");
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + 0.07 * Math.sin(v.x * 4.1 + seed * 2.3) * Math.cos(v.y * 3.7 + seed) + 0.05 * Math.sin(v.z * 5.3 + seed * 1.7);
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    g.computeVertexNormals();
    lumps.set(id, g);
  }
  return g;
}

/** Tiny blossom, 20 triangles. */
let petal: THREE.BufferGeometry | undefined;
const blossom = (): THREE.BufferGeometry => {
  if (!petal) {
    const raw = new THREE.IcosahedronGeometry(1, 0);
    raw.deleteAttribute("uv");
    raw.deleteAttribute("normal");
    petal = mergeVertices(raw, 1e-3);
    petal.computeVertexNormals();
  }
  return petal;
};

const M = (x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

/** Leaves are darker underneath and fresher on top. */
const leafy = (deep: THREE.Color) => (c: THREE.Color, _x: number, y: number) => {
  c.lerp(deep, THREE.MathUtils.clamp(0.42 - y * 0.55, 0, 0.8));
};
const DEEP = new THREE.Color("#3f7a4c");
const GREENS = ["#8cbf6e", "#7db56a", "#9cc978", "#74ad68"];

/** Something tall in the garden: it goes out of the way like the furniture does. */
export interface TallPlant { id: string; x: number; z: number; r: number; h: number }

/** Where the trees with blossoms and birches stand: x, z, size. */
const EAST = PLOT[2] + 0.6;
const WEST = PLOT[0] - 0.6;
const BLOSSOM: [number, number, number][] = [[EAST - 2.6, 0.6, 1.05], [EAST - 2.6, 13.4, 0.95], [WEST + 2.8, -0.8, 1.1], [WEST + 3.4, 11.4, 0.95], [4.2, HOME.z1 - 5, 1]];
const BIRCH: [number, number, number][] = [[EAST - 2.4, -9.6, 0.95], [WEST + 2.6, -10.4, 1]];
const TALL: TallPlant[] = [...BLOSSOM.map((q) => [q, 2.8] as const), ...BIRCH.map((q) => [q, 3.4] as const)].map(([[x, z, s], h], i) => ({ id: `tree-${i}`, x, z, r: 1.25 * s, h: h * s }));

/** The finer things: blossom trees, a pond with a bench, drifts of flowers. They move in the wind. They are made after the
    home has appeared, one kind at a time. */
function* growExtras(y: number, group: THREE.Group, moving: ((t: number) => void)[]): Generator<void, void> {
  const add = (g: PlantGroup) => {
    g.position.y = y;
    group.add(g);
    if (moving.length === 0) moving.push(g.userData.update); // one clock for all plants
  };
  const wood = (kind: TreeKind, at: [number, number, number][]) => add(partTrees(at.map(([x, z, s], i): Spot => ({ x, z, s, ry: rnd(i * 7 + x) * 6 })), kind));
  wood("blossom", BLOSSOM);
  yield;
  wood("birch", BIRCH);
  yield;
  /** Flowers strewn along a line, thicker in the middle. */
  const drift = (_kind: FlowerKind, x: number, z: number, lx: number, lz: number, n: number, seed: number): Spot[] =>
    Array.from({ length: n }, (_, i) => {
      const a = rnd(seed + i) - 0.5;
      const b = rnd(seed + i + 50) - 0.5;
      return { x: x + a * lx, z: z + b * lz, s: 0.85 + rnd(seed + i + 90) * 0.4, ry: rnd(i + seed) * 6, c: Math.floor(rnd(seed + i * 3) * 3) };
    });
  const e = HOME.x2;
  const w = HOME.x1;
  add(flowers([...drift("daisy", e + 5, 8.6, 1.6, 3, 9, 1), ...drift("daisy", w - 4.4, -4.2, 1.6, 3.4, 9, 2), ...drift("daisy", -3, HOME.z2 + 3.4, 3.4, 1, 8, 3)], "daisy"));
  yield;
  add(flowers([...drift("lavender", e + 1, 7.4, 0.5, 2.6, 7, 4), ...drift("lavender", e + 1, 2.2, 0.5, 3, 8, 5), ...drift("lavender", w - 1, 6.6, 0.5, 4, 9, 6)], "lavender"));
  yield;
  add(flowers([...drift("tulip", e + 4.6, -6.6, 1.4, 3, 9, 7), ...drift("tulip", w - 4.4, 7, 1.5, 3, 9, 8)], "tulip"));
  yield;
  add(grassTufts(Array.from({ length: 70 }, (_, i): Spot => {
    const side = i % 3;
    const u = rnd(i + 300);
    const v = rnd(i + 400);
    return { x: side === 0 ? e + 1.2 + u * 4.6 : side === 1 ? w - 1.2 - u * 4.6 : w + u * (e - w - 12), z: side === 2 ? HOME.z2 + 2.2 + v * 2.2 : HOME.z1 - 1 + v * 26, s: 0.9 + u * 0.5, ry: v * 6 };
  })));
  yield;
  const pond = buildPond();
  pond.position.set(e + 4.5, y, 4.2);
  pond.rotation.y = 1.3;
  yield;
  const bench = buildBench();
  bench.position.set(e + 4.6, y, -2.3);
  bench.rotation.y = -Math.PI / 2 + 0.25;
  group.add(pond, bench);
  moving.push((t) => pond.userData.animate?.(0, t));
  group.traverse((q) => { q.raycast = () => undefined; });
}

export function buildGarden(parts: Parts, o: { ground: number; porch: { x: number; z: number; w: number; d: number } }): {
  group: THREE.Group;
  /** Drawn with materials of their own; they are not part of `group`. */
  extras: THREE.Group;
  /** Makes them, a little with every call. */
  grow: Generator<void, void>;
  tall: TallPlant[];
  update(dt: number, t: number, camera: THREE.Vector3, target: THREE.Vector3): void;
} {
  const { ground: Y, porch } = o;
  const s = new Soup();
  const shade: ContactPatch[] = [];
  /** Round soft shadow; `long` = the hedge's half length along x or z. */
  const blob = (x: number, z: number, r: number, lx = 0, lz = 0) => {
    shade.push({ x, z, halfW: r * 0.3 + lx, halfD: r * 0.3 + lz, soft: r, strength: 0.3 });
  };
  const trees: { part: number; x: number; z: number; h: number; k: number }[] = [];
  /* The plot. */
  const [X1, Z1, X2, Z2] = PLOT;

  /* ---- trees ---- */
  const tree = (x: number, z: number, size: number, kind: 0 | 1 | 2, seed: number) => {
    const part = parts.add(x, Y, z);
    trees.push({ part, x, z, h: size, k: 1 });
    const top = GREENS[seed % GREENS.length]!;
    const m = M(x, Y, z, rnd(seed) * 6);
    const put = (g: THREE.BufferGeometry, dx: number, y: number, dz: number, r: number, ry = 1, colour = top) => {
      s.mesh(g, new THREE.Matrix4().multiplyMatrices(m, M(dx * size, y * size, dz * size, seed, r * size, r * ry * size, r * size)), part, colour, { rough: 0.95 }, { shade: leafy(DEEP) });
    };
    s.mesh(lathe([[0.075, 0], [0.05, 0.08], [0.04, 0.3], [0.05, 0.5]], 8), new THREE.Matrix4().multiplyMatrices(m, M(0, 0, 0, 0, size)), part, "#a67c56", { rough: 0.95 });
    if (kind === 0) {
      put(lump(1, 2), 0, 0.66, 0, 0.3, 0.95);
      put(lump(2, 2), 0.19, 0.53, 0.06, 0.2);
      put(lump(3, 2), -0.17, 0.56, -0.08, 0.21);
      put(lump(4, 1), -0.02, 0.5, 0.18, 0.18);
    } else if (kind === 1) {
      put(lump(5, 3), 0, 0.62, 0, 0.23, 1.65);
    } else {
      put(lump(6, 2), 0, 0.42, 0, 0.3, 0.62);
      put(lump(7, 2), 0.01, 0.62, 0, 0.235, 0.68);
      put(lump(8, 2), 0, 0.8, 0, 0.16, 0.85);
    }
    blob(x - size * 0.17, z - size * 0.13, size * 0.3);
  };
  tree(X1 + 3.6, Z1 + 3.4, 3.5, 0, 1);
  tree(X1 + 9, Z1 + 2.2, 2.9, 1, 2);
  tree(-7.6, Z1 + 2.6, 3.2, 0, 3);
  tree(11.4, Z1 + 3.4, 3.5, 0, 6);
  tree(X2 - 1.9, Z1 + 2.8, 3, 1, 7);
  tree(X1 + 2.6, -5.6, 2.8, 2, 8);
  tree(X2 - 2.4, 5.6, 2.8, 2, 11);

  /* ---- bushes ---- */
  const bush = (x: number, z: number, r: number, seed: number, bloom?: string) => {
    const colour = GREENS[(seed * 3) % GREENS.length]!;
    s.mesh(lump(1 + (seed % 4), 2), M(x, Y + r * 0.62, z, seed, r, r * 0.82, r), 0, colour, { rough: 0.95 }, { shade: leafy(DEEP) });
    s.mesh(lump(3 + (seed % 3), 1), M(x + r * 0.8, Y + r * 0.42, z + r * 0.25, seed * 2, r * 0.66, r * 0.6, r * 0.66), 0, colour, { rough: 0.95 }, { shade: leafy(DEEP) });
    if (bloom) {
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4;
        const e = 0.35 + rnd(seed * 9 + i) * 0.8;
        const q = r * 1.02;
        s.mesh(blossom(), M(x + Math.cos(a) * Math.cos(e) * q, Y + r * 0.62 + Math.sin(e) * q * 0.84, z + Math.sin(a) * Math.cos(e) * q, a, 0.062), 0, bloom, { rough: 0.8 });
      }
    }
    blob(x + r * 0.25, z, r * 1.05);
  };
  bush(HOME.x2 + 0.9, HOME.north + 1.4, 0.62, 1, C.blush);
  bush(HOME.x2 + 0.9, -0.9, 0.7, 2);
  bush(HOME.x2 + 0.9, 4.9, 0.58, 3, C.cream);
  bush(HOME.x2 + 0.9, HOME.z2 - 1, 0.66, 4, C.blush);
  bush(HOME.x1 - 1.4, -1.6, 0.68, 5, C.cream);
  bush(HOME.x1 - 1.3, 3.2, 0.6, 6);
  bush(HOME.x1 - 1.5, HOME.z2 - 1.2, 0.7, 7, C.blush);
  bush(8.4, HOME.north - 1.3, 0.62, 8, C.cream);
  bush(14.6, HOME.north - 1.4, 0.7, 9, C.blush);
  bush(X2 - 1.9, Z2 - 2, 0.6, 10, C.cream);
  bush(X1 + 1.8, Z2 - 2.1, 0.62, 11);

  /* ---- hedge on three sides, low picket fence at the front ---- */
  const hedge = (x1: number, z1: number, x2: number, z2: number) => {
    const along = x2 - x1 > z2 - z1;
    const len = along ? x2 - x1 : z2 - z1;
    const n = Math.round(len / 3.4);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = along ? x1 + len * u : x1;
      const z = along ? z1 : z1 + len * u;
      const h = 0.74 + rnd(i * 3 + x1 + z1) * 0.08;
      const g = softBox(along ? len / n - 0.05 : 0.72, h, along ? 0.72 : len / n - 0.05, 0.24);
      s.mesh(g, M(x, Y + h / 2 - 0.02, z), 0, GREENS[(i * 7 + 1) % GREENS.length]!, { rough: 0.96 }, { shade: leafy(DEEP) });
      blob(x - 0.12, z - 0.1, 0.62, along ? len / n / 2 - 0.2 : 0, along ? 0 : len / n / 2 - 0.2);
    }
  };
  // open where the way to the garden behind goes through
  const backGate = BACK_WAY[4]![0];
  hedge(X1, Z1, backGate - 1.2, Z1);
  hedge(backGate + 1.2, Z1, X2, Z1);
  hedge(X1, Z1 + 0.6, X1, Z2 - 0.4);
  hedge(X2, Z1 + 0.6, X2, Z2 - 0.4);
  const gate = 1.25;
  const fence = (x1: number, x2: number) => {
    const n = Math.round((x2 - x1) / 0.42);
    const f = { rough: 0.7 };
    const picket = new THREE.BoxGeometry(0.13, 0.54, 0.04);
    for (const y of [0.17, 0.38]) s.mesh(softBox(x2 - x1, 0.05, 0.035, 0.012), M((x1 + x2) / 2, Y + y, Z2 - 0.03), 0, C.porcelain, f);
    for (let i = 0; i <= n; i++) s.mesh(picket, M(x1 + ((x2 - x1) * i) / n, Y + 0.27, Z2), 0, C.porcelain, f);
  };
  fence(X1 + 0.5, porch.x - gate);
  fence(porch.x + gate, X2 - 0.5);
  for (const q of [-1, 1]) {
    s.mesh(softBox(0.2, 0.74, 0.2, 0.04), M(porch.x + q * gate, Y + 0.37, Z2), 0, C.porcelain, { rough: 0.7 });
    s.mesh(sph(0.12, 12, 8), M(porch.x + q * gate, Y + 0.82, Z2), 0, C.oak, { rough: 0.6 });
  }

  /* ---- path: round-cornered stones ---- */
  /** `up`: raised to the height people walk on. */
  const stone = (x: number, z: number, w: number, d: number, seed: number, up = 0) => {
    const c = new THREE.Color("#e6dccb").lerp(new THREE.Color("#cfc4b2"), rnd(seed) * 0.8);
    s.mesh(softBox(w, 0.08 + up, d, 0.035), M(x, Y + 0.005 + up / 2, z, (rnd(seed + 3) - 0.5) * 0.05), 0, c, { rough: 0.9 });
  };
  for (let z = porch.z + porch.d + 0.9, i = 0; z < Z2; z += 0.86, i++) {
    const split = (rnd(i + 5) - 0.5) * 0.4;
    stone(porch.x - 0.42 + split / 2, z, 0.8 + split, 0.76, i, 0.09);
    stone(porch.x + 0.42 + split / 2, z, 0.8 - split, 0.76, i + 40, 0.09);
  }
  /* Stepping stones round the west side to the balcony. */
  for (let i = 0; i < 21; i++) stone(porch.x - 1.9 - i * 1.05, porch.z + 2.3 + Math.sin(i * 0.55) * 0.35, 0.62, 0.52, i + 90);

  /* And round the east side to the garden behind the home, at the height people walk on. */
  for (let i = 0, n = 0; i < 4; i++) {
    const [[ax, az], [bx, bz]] = [BACK_WAY[i]!, BACK_WAY[i + 1]!];
    const steps = Math.round(Math.hypot(bx - ax, bz - az) / 0.95);
    for (let k = i ? 0 : 2; k < steps; k++, n++) {
      const off = (n % 2 ? 0.3 : -0.3) * (i % 2 ? 1 : 0), up = (n % 2 ? 0.3 : -0.3) * (i % 2 ? 0 : 1);
      stone(ax + ((bx - ax) * k) / steps + off, az + ((bz - az) * k) / steps + up, 0.7, 0.62, n + 130, 0.09);
    }
  }

  /* ---- flower beds along the front ---- */
  const petals = [C.blush, C.butter, "#ffffff", C.apricot, C.lilac, C.rose];
  const bed = (x1: number, x2: number, z1: number, z2: number, seed: number) => {
    s.mesh(softBox(x2 - x1, 0.16, z2 - z1, 0.07), M((x1 + x2) / 2, Y + 0.03, (z1 + z2) / 2), 0, "#e3d6c0", { rough: 0.95 });
    s.mesh(softBox(x2 - x1 - 0.16, 0.16, z2 - z1 - 0.16, 0.06), M((x1 + x2) / 2, Y + 0.05, (z1 + z2) / 2), 0, "#8b6a50", { rough: 1 });
    const n = Math.round((x2 - x1) / 0.52);
    for (let i = 0; i < n; i++) {
      const x = x1 + 0.24 + ((x2 - x1 - 0.48) * i) / Math.max(1, n - 1);
      const back = i % 2 === 0;
      const z = back ? z1 + 0.27 : z2 - 0.27;
      const r = 0.15 + rnd(seed + i) * 0.05;
      s.mesh(lump(2 + (i % 3), 1), M(x, Y + 0.2, z, i, r, r * 0.9, r), 0, GREENS[(i + seed) % 4]!, { rough: 0.95 }, { shade: leafy(DEEP) });
      const colour = petals[(Math.floor(i / 5) + seed) % petals.length]!;
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + i;
        s.mesh(blossom(), M(x + Math.cos(a) * r * 0.62, Y + 0.24 + r * 0.62 + rnd(i * 5 + k) * 0.05, z + Math.sin(a) * r * 0.62, a, 0.06, 0.05, 0.06), 0, colour, { rough: 0.75 });
      }
    }
  };
  bed(HOME.x1 + 0.4, -5.4, HOME.z2 + 0.45, HOME.z2 + 1.35, 0);
  bed(-4.4, porch.x - porch.w / 2 - 0.55, HOME.z2 + 0.45, HOME.z2 + 1.35, 2);
  bed(porch.x + porch.w / 2 + 0.55, HOME.x2 - 0.4, HOME.z2 + 0.45, HOME.z2 + 1.35, 4);

  /* ---- two round beds on the front lawn, with a clipped ball in the middle ---- */
  const island = (x: number, z: number, r: number, seed: number) => {
    s.mesh(cyl(r, r + 0.05, 0.14, 28), M(x, Y + 0.02, z), 0, "#e3d6c0", { rough: 0.95 });
    s.mesh(cyl(r - 0.1, r - 0.1, 0.05, 28), M(x, Y + 0.085, z), 0, "#8b6a50", { rough: 1 });
    s.mesh(lump(1, 2), M(x, Y + 0.52, z, 0, r * 0.46), 0, GREENS[seed % 4]!, { rough: 0.95 }, { shade: leafy(DEEP) });
    const n = Math.round(r * 9);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [fx, fz] = [x + Math.cos(a) * (r - 0.27), z + Math.sin(a) * (r - 0.27)];
      s.mesh(lump(2 + (i % 3), 1), M(fx, Y + 0.17, fz, i, 0.16, 0.14, 0.16), 0, GREENS[(i + seed) % 4]!, { rough: 0.95 }, { shade: leafy(DEEP) });
      for (let k = 0; k < 2; k++) s.mesh(blossom(), M(fx + (k - 0.5) * 0.14, Y + 0.31, fz + (rnd(i + k) - 0.5) * 0.14, a, 0.06, 0.05, 0.06), 0, petals[(seed + i % 2) % petals.length]!, { rough: 0.75 });
    }
    blob(x - 0.1, z - 0.08, r * 0.9, r * 0.45, r * 0.45);
  };
  island(-10.8, HOME.z2 + 3.05, 1.1, 0);
  island(13.4, HOME.z2 + 3.4, 0.78, 2);

  /* ---- letterbox and lamps ---- */
  const box = M(porch.x + gate + 0.75, Y, Z2 - 0.75);
  const on = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().multiplyMatrices(m, M(x, y, z, ry));
  s.mesh(cyl(0.035, 0.045, 0.62, 10), on(box, 0, 0.31, 0), 0, C.porcelain, { rough: 0.7 });
  s.mesh(softBox(0.26, 0.24, 0.4, 0.09), on(box, 0, 0.72, 0), 0, C.terracotta, { rough: 0.5 });
  s.mesh(softBox(0.16, 0.03, 0.02, 0.008), on(box, 0, 0.76, 0.2), 0, C.cream, { rough: 0.5 });
  s.mesh(softBox(0.02, 0.14, 0.04, 0.008), on(box, 0.14, 0.8, -0.05), 0, C.butter, { rough: 0.5 });
  blob(porch.x + gate + 0.7, Z2 - 0.78, 0.16);
  const lamps: THREE.Vector2[] = [];
  for (const [dx, z] of [[-1.25, porch.z + 1.95], [1.25, porch.z + 2.9], [-1.25, porch.z + 4.05]] as const) {
    lamps.push(new THREE.Vector2(porch.x + dx, z));
    const m = M(porch.x + dx, Y, z);
    s.mesh(cyl(0.028, 0.05, 0.7, 10), on(m, 0, 0.35, 0), 0, C.charcoal, { rough: 0.5 });
    s.mesh(sph(0.115, 14, 10), on(m, 0, 0.8, 0), 0, C.glowWarm, { rough: 0.6, glow: 1 });
    s.mesh(cyl(0.05, 0.13, 0.05, 14), on(m, 0, 0.925, 0), 0, C.charcoal, { rough: 0.5 });
    blob(porch.x + dx, z, 0.12);
  }

  /* ---- small tufts and daisies on the lawn ---- */
  for (let i = 0; i < 66; i++) {
    const x = X1 + 1 + rnd(i) * (X2 - X1 - 2);
    const z = Z1 + 1.2 + rnd(i + 200) * (Z2 - Z1 - 2.4);
    if (x > HOME.x1 - 0.9 && x < HOME.x2 + 0.9 && z > HOME.z1 - 0.9 && z < HOME.z2 + 2.2) continue;
    if (Math.abs(x - porch.x) < 1.3 && z > HOME.z2) continue;
    if (i % 3 === 0) {
      for (let k = 0; k < 2; k++) s.mesh(blossom(), M(x + rnd(i * 7 + k) * 0.5, Y + 0.04, z + rnd(i * 11 + k) * 0.5, i, 0.055, 0.04, 0.055), 0, k ? "#ffffff" : C.butter, { rough: 0.8 });
    } else for (let k = 0; k < 2; k++) s.mesh(blossom(), M(x + (k - 1) * 0.1, Y + 0.03, z + (k % 2) * 0.09, i + k, 0.075, 0.13, 0.075), 0, "#86bb68", { rough: 1 }, { shade: leafy(DEEP) });
  }

  /* ---- lawn ---- */
  const lawnGeo = new THREE.CircleGeometry(125, 72).rotateX(-Math.PI / 2).translate(1, 0, 21);
  const lawnMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, fog: false });
  lawnMat.onBeforeCompile = (sh) => {
    sh.uniforms.uSky = SKY.colour;
    sh.uniforms.uNight = SKY.night;
    sh.uniforms.uHouse = { value: new THREE.Vector4(HOME.x1, HOME.z1, HOME.x2, HOME.z2) };
    sh.uniforms.uLamps = { value: lamps };
    sh.uniforms.uHole = HOLE;
    sh.uniforms.uPlot = { value: new THREE.Vector4(X1, Z1, X2, Z2) };
    sh.vertexShader = `varying vec2 vG;\n${sh.vertexShader}`
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xz;");
    sh.fragmentShader = `varying vec2 vG; uniform float uNight; uniform vec4 uHouse; uniform vec2 uLamps[3]; uniform vec3 uSky; uniform vec4 uPlot; uniform vec4 uHole;
      ${COAST}
      float gh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
      float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), f.x), f.y); }
      ${sh.fragmentShader}`
      .replace("#include <color_fragment>", `
        float px = fwidth(vG.x) + fwidth(vG.y);
        float wet = seaAt(vG), slab = beachAt(vG);
        if (wet > 0.35 || slab > 0.4 || (vG.x > uHole.x && vG.x < uHole.z && vG.y > uHole.y && vG.y < uHole.w)) discard;
        float big = gn(vG * 0.11 + 3.0) * 0.65 + gn(vG * 0.31) * 0.35;
        mat2 tilt = mat2(0.8, 0.6, -0.6, 0.8);
        float fine = (gn(tilt * vG * 3.7) + gn(tilt * tilt * vG * 7.9) - 1.0) * (1.0 - smoothstep(0.04, 0.2, px));
        vec2 e = max(uPlot.xy - vG, vG - uPlot.zw); float off = max(e.x, e.y); float outside = smoothstep(-0.2, 7.0, off);
        /* Faint mown bands inside the plot. */
        float band = smoothstep(-0.25, 0.25, sin(vG.x * 1.31)) - 0.5;
        vec3 g = mix(vec3(0.3, 0.47, 0.205), vec3(0.415, 0.565, 0.275), big) * (1.0 + fine * 0.05 + band * 0.035 * (1.0 - outside));
        diffuseColor.rgb = mix(g, vec3(0.44, 0.58, 0.31), outside * 0.45);
        /* A strip of sand along the sea. */
        float dune = smoothstep(-3.4, -1.9, max(wet + 0.5 * gn(vG * 0.7), slab - 0.6) + 0.35 * gn(vG * 2.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.84, 0.68, 0.45), vec3(0.62, 0.48, 0.32), smoothstep(-0.7, 0.2, wet)) * (0.96 + 0.08 * big), dune);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.66, 0.92), uNight);`)
      .replace("#include <emissivemap_fragment>", `
        /* Evening light from the windows and the lamps along the path falls on the grass. */
        vec2 h = max(uHouse.xy - vG, vG - uHouse.zw);
        float spill = 0.5 * exp(-max(max(h.x, h.y), 0.0) * 0.75);
        for (int i = 0; i < 3; i++) { vec2 q = vG - uLamps[i]; spill += 0.85 * exp(-dot(q, q) * 0.55); }
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.36) * spill * uNight;`)
      .replace("#include <colorspace_fragment>", `#include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, ${EDGE.replace("AT", "vG")});`);
  };
  const lawn = new THREE.Mesh(lawnGeo, lawnMat);
  lawn.name = "lawn";
  lawn.position.y = Y;
  lawn.receiveShadow = true;
  lawn.raycast = () => undefined;

  const plants = new THREE.Mesh(s.build(), parts.solid(false));
  plants.name = "garden";
  plants.receiveShadow = true;
  plants.raycast = () => undefined;
  const dark = contactShadows(shade, Y + 0.012);
  dark.raycast = () => undefined;
  const group = new THREE.Group();
  group.name = "garden";
  group.add(lawn, dark, plants);
  const extras = new THREE.Group();
  extras.name = "garden-extras";
  const moving: ((t: number) => void)[] = [];

  return {
    group, extras, tall: TALL, grow: growExtras(Y, extras, moving),
    update(dt, t, cam, target) {
      for (const f of moving) f(t);
      const dx = target.x - cam.x;
      const dz = target.z - cam.z;
      const len2 = dx * dx + dz * dz || 1;
      for (const t of trees) {
        /* Hidden while it stands near the line of sight, or right in front of the lens. */
        const u = ((t.x - cam.x) * dx + (t.z - cam.z) * dz) / len2;
        const off = Math.hypot(t.x - cam.x - dx * u, t.z - cam.z - dz * u);
        const sight = cam.y + (target.y - cam.y) * u;
        const wide = t.h * 0.45 + (t.k < 0.5 ? 0.9 : 0.4);
        const inWay = (u > -0.1 && u < 1 && off < wide && sight < t.h + 1.2) || (Math.hypot(t.x - cam.x, t.z - cam.z) < t.h * 0.6 + 1 && cam.y < t.h + 1.5);
        t.k += ((inWay ? 0 : 1) - t.k) * (1 - Math.exp(-dt * 9));
        parts.pivot[t.part]!.w = Math.max(0.001, t.k);
      }
    },
  };
}
