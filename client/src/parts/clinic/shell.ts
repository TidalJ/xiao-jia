/* The clinic building without furniture: walls, floors, inner doors, street. Everything is built from the numbers in plan.ts.
   Heart of the file: rectangles are united to one outline with rounded corners (`outline`), and a profile is swept around it (`sweep`).
   So walls that meet share one clean corner, one skirting and one oak rail, and no two faces lie in the same plane. */
import * as THREE from "three";
import { C, mat, mergeStatic, put, type ColorName } from "../shared/kit";
import { caps } from "./fit";
import { DOORS, ENTRANCE, ROOMS, WALL, WALLS, X, Z, type DoorSpec, type WallSeg } from "./plan";

export interface Shell {
  group: THREE.Group;
  /** solid wall pieces as [centre x, centre z, width x, depth z] */ obstacles: [number, number, number, number][];
  /** sliding inner doors, by DoorSpec.id: k 0 shut .. 1 open */ doors: Record<string, (k: number) => void>;
  /** k 0..1 for window and cove glow */ setNight(k: number): void;
}

const H = WALL / 2, PI = Math.PI;
const CUT = 1.05, RAIL = 0.05, FULL = 2.2, SILL = 0.36, WAINSCOT = 0.9, SKIRT = 0.09;
/** underside of everything that stands on the base board */ const UNDER = -0.05;
const ROAD = -0.02, JAMB = 0.05, JAMB_OVER = 0.075, DOOR_H = 1.85, DOOR_IN = 1.6;
/** how far the board is wider than the plan's 24 x 21.6 on each side */ const RIM = 0.12;
const OUT = { x: 12, z: 10.8 };

/* ---------- 1. outlines and sweeps ---------- */
type Rect = [x0: number, z0: number, x1: number, z1: number];
/** position, shading normal, and the way the point moves when the outline grows (the mitre at a sharp corner) */
interface Pt { x: number; z: number; nx: number; nz: number; ox: number; oz: number }
type Radius = number | ((x: number, z: number, convex: boolean) => number);
interface Round { r?: Radius; /** inner corners */ rc?: number; seg?: number; segC?: number }

/** Union of axis-parallel rectangles as loops of points with outward normals; solid on the left of the walking direction. */
function outline(rects: Rect[], o: Round = {}): Pt[][] {
  const uniq = (v: number[]) => [...v].sort((a, b) => a - b).filter((n, i, a) => i === 0 || n - a[i - 1]! > 1e-6);
  const xs = uniq(rects.flatMap((r) => [r[0], r[2]])), zs = uniq(rects.flatMap((r) => [r[1], r[3]]));
  const full = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= zs.length - 1) return false;
    const x = (xs[i]! + xs[i + 1]!) / 2, z = (zs[j]! + zs[j + 1]!) / 2; return rects.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
  };
  const next = new Map<string, [number, number]>(), key = (i: number, j: number) => `${i},${j}`;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) if (full(i, j)) {
    if (!full(i, j - 1)) next.set(key(i, j), [i + 1, j]);
    if (!full(i + 1, j)) next.set(key(i + 1, j), [i + 1, j + 1]);
    if (!full(i, j + 1)) next.set(key(i + 1, j + 1), [i, j + 1]);
    if (!full(i - 1, j)) next.set(key(i, j + 1), [i, j]);
  }
  const loops: Pt[][] = [];
  while (next.size) {
    const start = next.keys().next().value as string; let at = start; const raw: [number, number][] = [];
    do { const [i, j] = at.split(",").map(Number) as [number, number]; raw.push([xs[i]!, zs[j]!]); const n = next.get(at)!; next.delete(at); at = key(...n); } while (at !== start && next.has(at));
    const v = raw.filter((p, i) => { const a = raw[(i + raw.length - 1) % raw.length]!, b = raw[(i + 1) % raw.length]!; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9; });
    const loop: Pt[] = [];
    v.forEach((p, i) => {
      const a = v[(i + v.length - 1) % v.length]!, b = v[(i + 1) % v.length]!, l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const n1 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1] as const, n2 = [(b[1] - p[1]) / l2, -(b[0] - p[0]) / l2] as const;
      const convex = n1[0] * n2[1] - n1[1] * n2[0] > 0, want = convex ? (typeof o.r === "function" ? o.r(p[0], p[1], true) : o.r ?? 0) : o.rc ?? 0.012;
      const r = Math.min(want, l1 * 0.49, l2 * 0.49), s = convex ? 1 : -1, n = r < 1e-6 ? 1 : convex ? o.seg ?? 3 : o.segC ?? 1;
      const cx = p[0] - s * r * (n1[0] + n2[0]), cz = p[1] - s * r * (n1[1] + n2[1]);
      for (let k = 0; k <= n; k++) { const t = (k / n) * PI / 2, c = Math.cos(t), q = Math.sin(t), nx = n1[0] * c + n2[0] * q, nz = n1[1] * c + n2[1] * q; const sharp = r < 1e-6; loop.push({ x: cx + s * r * nx, z: cz + s * r * nz, nx, nz, ox: sharp ? n1[0] + n2[0] : nx, oz: sharp ? n1[1] + n2[1] : nz }); }
    });
    loops.push(loop);
  }
  return loops;
}

/** one step of a profile: offset outwards, height, normal outwards, normal upwards */
type Step = [o: number, y: number, no: number, ny: number];
class Build {
  p: number[] = []; n: number[] = []; uv: number[] = [];
  tri(a: number[], b: number[], c: number[], na: number[], nb: number[], nc: number[]) {
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-9) return;
    for (const v of [a, b, c]) { this.p.push(v[0]!, v[1]!, v[2]!); this.uv.push(v[0]!, v[2]!); } for (const v of [na, nb, nc]) this.n.push(v[0]!, v[1]!, v[2]!);
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); return g;
  }
}
function lid(b: Build, loops: Pt[][], off: number, y: number, up: 1 | -1) {
  const area = (l: Pt[]) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p.x * q.z - q.x * p.z; }, 0);
  const flat = loops.map((l) => ({ v: l.map((p) => new THREE.Vector2(p.x + p.ox * off, p.z + p.oz * off)), solid: area(l) > 0 }));
  const inside = (p: THREE.Vector2, l: THREE.Vector2[]) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i]!, q = l[j]!; if (a.y > p.y !== q.y > p.y && p.x < ((q.x - a.x) * (p.y - a.y)) / (q.y - a.y) + a.x) c = !c; } return c; };
  for (const o of flat.filter((f) => f.solid)) {
    const holes = flat.filter((f) => !f.solid && inside(f.v[0]!, o.v)).map((f) => f.v), all = [o.v, ...holes].flat(), N = [0, up, 0];
    for (const t of THREE.ShapeUtils.triangulateShape(o.v, holes)) {
      let [i, j, k] = t as [number, number, number]; const a = all[i]!, q = all[j]!, c = all[k]!, ny = (q.y - a.y) * (c.x - a.x) - (q.x - a.x) * (c.y - a.y); if (ny * up < 0) [j, k] = [k, j];
      const P = (m: number) => [all[m]!.x, y, all[m]!.y]; b.tri(P(i), P(j), P(k), N, N, N);
    }
  }
}
/** Run a profile (from the bottom up) around loops; `top` and `bottom` close it. */
function sweep(loops: Pt[][], prof: Step[], top = true, bottom = false): THREE.BufferGeometry {
  const b = new Build();
  for (const l of loops) for (let i = 0; i < l.length; i++) {
    const s = l[i]!, e = l[(i + 1) % l.length]!;
    for (let k = 0; k + 1 < prof.length; k++) {
      const lo = prof[k]!, hi = prof[k + 1]!, P = (q: Pt, f: Step) => [q.x + q.ox * f[0], f[1], q.z + q.oz * f[0]], N = (q: Pt, f: Step) => [q.nx * f[2], f[3], q.nz * f[2]];
      const A = P(s, lo), B = P(e, lo), D = P(e, hi), E = P(s, hi), nA = N(s, lo), nB = N(e, lo), nD = N(e, hi), nE = N(s, hi); b.tri(A, E, D, nA, nE, nD); b.tri(A, D, B, nA, nD, nB);
    }
  }
  const f = prof[0]!, t = prof[prof.length - 1]!; if (top) lid(b, loops, t[0], t[1], 1); if (bottom) lid(b, loops, f[0], f[1], -1);
  return b.geo();
}
/** quarter round at the top (or bottom) of a profile: outer offset o, height y, radius r */
const roundTop = (o: number, y: number, r: number, n = 2): Step[] => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * PI / 2; return [o - r + r * Math.cos(t), y - r + r * Math.sin(t), Math.cos(t), Math.sin(t)]; });
const roundBottom = (o: number, y: number, r: number, n = 2): Step[] => Array.from({ length: n + 1 }, (_, i) => { const t = (1 - i / n) * PI / 2; return [o - r + r * Math.cos(t), y + r - r * Math.sin(t), Math.cos(t), -Math.sin(t)]; });
/** a block that stands on something: no underside, soft upper edge */
const block = (loops: Pt[][], y0: number, y1: number, r: number, n = 2) => sweep(loops, [[0, y0, 1, 0], ...roundTop(0, y1, r, n)]);
/** a loose bar or frame with soft edges on both sides */
const bar = (loops: Pt[][], y0: number, y1: number, r: number, n = 2) => sweep(loops, [...roundBottom(0, y0, r, n), ...roundTop(0, y1, r, n)], true, true);
const flat = (rects: Rect[], y: number, o: Round = {}) => sweep(outline(rects, o), [[0, y, 0, 1]]);
/** flat line of width w along the inside of an outline; its tiny side faces are shaded like the top, or they flicker as dark dots from afar */
const line = (rects: Rect[], w: number, y: number, o: Round) => sweep(outline(rects, o), [[0, y - 0.004, 0, 1], [0, y, 0, 1], [-w, y, 0, 1], [-w, y - 0.004, 0, 1]], false);
const grow = (r: Rect, d: number): Rect => [r[0] - d, r[1] - d, r[2] + d, r[3] + d];
/** shapes drawn standing (x, height) are swept lying down and then raised; the front is +Z, x is mirrored */
const raise = (g: THREE.BufferGeometry) => g.rotateX(-PI / 2).rotateY(PI);

/* ---------- 2. colours that are made from the palette ---------- */
const own = new Map<string, THREE.MeshStandardMaterial>();
/** palette colour, thinned with a lighter one */
function tint(name: ColorName, into: ColorName, k: number): THREE.MeshStandardMaterial {
  const id = `${name}>${into}${k}`; let m = own.get(id);
  if (!m) { m = mat(name, "matte").clone(); m.color.lerp(new THREE.Color(C[into]), k); m.name = `shell-${id}`; own.set(id, m); }
  return m;
}
const accent = (c: ColorName) => (c === "butter" ? tint("butter", "linen", 0.4) : mat(c, "matte"));

const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const e = document.createElement("canvas"); e.width = w; e.height = h; const c = e.getContext("2d"); if (c) draw(c);
  const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
/* one picture for all lettering: the ambulance bay above, the door labels below */
const LABELS = [...new Set(DOORS.map((d) => d.label))];
const PIC = { w: 1024, h: 1024, bay: [0, 0, 1024, 392] as Rect, label: (i: number): Rect => [(i % 2) * 512, 400 + Math.floor(i / 2) * 136, (i % 2) * 512 + 512, 528 + Math.floor(i / 2) * 136] };
let letterMat: THREE.MeshStandardMaterial | undefined;
function letters() {
  return (letterMat ??= new THREE.MeshStandardMaterial({
    name: "shell-letters", roughness: 0.8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    map: canvas(PIC.w, PIC.h, (c) => {
      const [, , w, h] = PIC.bay; c.textAlign = "center"; c.textBaseline = "middle";
      // rounded cross, then the word
      const x = 176, y = h / 2, L = 118, a = 43; c.fillStyle = C.rose; c.beginPath(); c.roundRect(x - L, y - a, L * 2, a * 2, 24); c.roundRect(x - a, y - L, a * 2, L * 2, 24); c.fill();
      c.fillStyle = C.cream; c.font = `800 196px ${FONT}`; [..."救護車"].forEach((s, i) => c.fillText(s, w * 0.44 + i * 222, y + 8));
      c.fillStyle = C.pine; c.font = `800 108px ${FONT}`;
      LABELS.forEach((t, i) => { const r = PIC.label(i), ch = [...t], step = ch.length > 2 ? 124 : 150; ch.forEach((s, k) => c.fillText(s, (r[0] + r[2]) / 2 + (k - (ch.length - 1) / 2) * step, (r[1] + r[3]) / 2 + 5)); });
    }),
  }));
}
/** flat plane that shows one part of that picture */
function lettering(w: number, h: number, r: Rect) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (r[0] + uv.getX(i) * (r[2] - r[0])) / PIC.w, 1 - (r[1] + (1 - uv.getY(i)) * (r[3] - r[1])) / PIC.h);
  return g;
}

/* ---------- 3. walls ---------- */
const alongX = (w: WallSeg) => w.a[1] === w.b[1];
const touches = (p: [number, number], self: WallSeg) => WALLS.some((w) => w !== self && alongX(w) !== alongX(self) && (alongX(w)
  ? Math.abs(w.a[1] - p[1]) < 1e-6 && p[0] >= w.a[0] - 1e-6 && p[0] <= w.b[0] + 1e-6 : Math.abs(w.a[0] - p[0]) < 1e-6 && p[1] >= w.a[1] - 1e-6 && p[1] <= w.b[1] + 1e-6));
/** floor rectangle of a wall piece, h to each side; ends that meet another low wall go on to its far face */
function wallRect(w: WallSeg, h: number, join = true): Rect {
  const a = join && touches(w.a, w) && w.a[1] !== Z.back ? h : 0, b = join && touches(w.b, w) ? h : 0;
  return alongX(w) ? [w.a[0] - a, w.a[1] - h, w.b[0] + b, w.b[1] + h] : [w.a[0] - h, w.a[1] - a, w.b[0] + h, w.b[1] + b];
}

function walls(g: THREE.Group) {
  const body = mat("cream", "matte"), white = mat("porcelain", "satin"), oak = mat("oak", "satin"), glass = mat("sky", "glass");
  const cut = WALLS.filter((w) => w.kind === "cut"), glazed = WALLS.filter((w) => w.kind === "glass"), back = WALLS.find((w) => w.kind === "full")!;
  const skirt = (loops: Pt[][]) => sweep(loops, [[0.016, UNDER, 1, 0], [0.016, SKIRT - 0.01, 1, 0.1], [0.008, SKIRT, 0.4, 0.9], [-0.002, SKIRT, 0, 1]], false);
  /* round only the corners that can be seen, not the wall ends inside the door frames */
  const hidden = (x: number, z: number) => DOORS.some((d) => [d.p, d.q].some((e) => Math.hypot(x - e[0], z - e[1]) < 0.12)), soft = (r: number) => (x: number, z: number) => (hidden(x, z) ? 0 : r);
  const rail = (loops: Pt[][], y1: number) => sweep(loops, [[0, y1 - RAIL, 1, 0], ...roundTop(0, y1, 0.018, 2)], true, true);

  /* partitions: one body, one skirting, one oak rail that also runs on over the glass */
  const plan = outline(cut.map((w) => wallRect(w, H)), { r: soft(0.055), seg: 3 });
  put(g, sweep(plan, [[0, UNDER, 1, 0], [0, CUT - RAIL + 0.005, 1, 0]], false), body); put(g, skirt(plan), white);
  put(g, rail(outline([...cut.map((w) => wallRect(w, H + 0.02)), ...glazed.map((w) => wallRect(w, 0.05, false))], { r: soft(0.07), seg: 4 }), CUT), oak);

  /* back wall with a pilaster at each end, so that the side walls and their rails end in something */
  const pil = (x: number): Rect => [x - 0.115, Z.back - 0.105, x + 0.115, Z.back + 0.115], full: Rect[] = [[back.a[0], Z.back - H, back.b[0], Z.back + H], pil(X.west), pil(X.east)];
  const bp = outline(full, { r: 0.045, seg: 3 }); put(g, sweep(bp, [[0, UNDER, 1, 0], [0, FULL - RAIL + 0.005, 1, 0]], false), body); put(g, skirt(bp), white);
  put(g, rail(outline(full.map((r) => grow(r, 0.024)), { r: 0.06, seg: 3 }), FULL), oak);

  /* street front: low sill, slim posts, glass */
  const sill = outline(glazed.map((w) => wallRect(w, H, false)), { r: 0.012, seg: 1 }); put(g, block(sill, UNDER, SILL, 0.03), body); put(g, skirt(sill), white);
  for (const w of glazed) {
    const x0 = w.a[0], x1 = w.b[0], n = Math.max(2, Math.round((x1 - x0) / 1.85)), z = w.a[1];
    put(g, new THREE.BoxGeometry(x1 - x0, CUT - RAIL - SILL, 0.008), glass, { at: [(x0 + x1) / 2, (CUT - RAIL + SILL) / 2, z], shadow: false });
    for (let i = 0; i <= n; i++) {
      let x = x0 + ((x1 - x0) * i) / n; if (touches([x, z], w)) continue; if (i === 0) x += 0.032; if (i === n) x -= 0.032;
      put(g, sweep(outline([[x - 0.028, z - 0.036, x + 0.028, z + 0.036]], { r: 0.014, seg: 1 }), [[0, SILL - 0.01, 1, 0], [0, CUT - RAIL + 0.005, 1, 0]], false), oak);
    }
  }
}

/** thin accent plate in front of a wall face */
const plate = (g: THREE.Group, r: Rect, y0: number, y1: number, m: THREE.Material) => put(g, sweep(outline([r]), [[0, y0, 1, 0], [0, y1 - 0.006, 1, 0], [-0.006, y1, 0.5, 0.85]]), m, { shadow: false });

/** Accent band on the inside of each room: thin plates in front of the wall faces, from corner to corner or up to a door frame. */
function wainscot(g: THREE.Group) {
  const T = 0.008;
  for (const r of ROOMS) for (const s of ["x0", "x1", "z0", "z1"] as const) {
    const vert = s[0] === "x", hi = s[1] === "1", at = (vert ? r.x : r.z)[hi ? 1 : 0], [lo, up] = vert ? r.z : r.x, inward = hi ? -1 : 1;
    for (const w of WALLS) {
      if (w.kind === "glass" || alongX(w) === vert || Math.abs((vert ? w.a[0] : w.a[1]) - at) > 1e-6) continue;
      const q0 = vert ? w.a[1] : w.a[0], q1 = vert ? w.b[1] : w.b[0]; let a = Math.max(lo, q0), b = Math.min(up, q1); if (b - a < 0.1) continue;
      /* an end lies in an inner corner (start at the face of the other wall), at a rounded outer corner (stop before it) or under a door frame */
      const open = (v: number) => !WALLS.some((o) => o.kind !== "glass" && alongX(o) === vert && Math.abs((vert ? o.a[1] : o.a[0]) - v) < 1e-6 && (() => { const p = at + inward * 0.3, o0 = vert ? o.a[0] : o.a[1], o1 = vert ? o.b[0] : o.b[1]; return p > o0 && p < o1; })());
      const corner = (v: number) => WALLS.some((o) => o !== w && alongX(o) === vert && Math.abs((vert ? o.a[1] : o.a[0]) - v) < 1e-6 && Math.min(Math.abs((vert ? o.a[0] : o.a[1]) - at), Math.abs((vert ? o.b[0] : o.b[1]) - at)) < 1e-6);
      if (!open(a)) a += H; else if (corner(a)) a += 0.055 - H;
      if (!open(b)) b -= H; else if (corner(b)) b -= 0.055 - H;
      if (w.kind === "full" && a < X.west + 0.2) a = X.west + 0.115; if (w.kind === "full" && b > X.east - 0.2) b = X.east - 0.115;
      const f0 = at + inward * (H - 0.01), f1 = at + inward * (H + T), n0 = Math.min(f0, f1), n1 = Math.max(f0, f1), box: Rect = vert ? [n0, a, n1, b] : [a, n0, b, n1];
      plate(g, box, SKIRT - 0.02, WAINSCOT, accent(r.accent));
      if (w.kind === "full") put(g, bar(outline([[a, n0, b, at + H + 0.018]], {}), WAINSCOT - 0.004, WAINSCOT + 0.034, 0.008, 1), mat("oak", "satin"));
    }
  }
  /* outside, and both sides of the low sill of the street front */
  const sage = accent("sage"), z0 = Z.back + 0.115, z1 = Z.front + H - 0.055, I = 0.01; for (const s of [-1, 1]) { const x = s * (X.east + H); plate(g, [Math.min(x - s * I, x + s * T), z0, Math.max(x - s * I, x + s * T), z1], SKIRT - 0.02, WAINSCOT, sage); }
  plate(g, [X.west + 0.115, Z.back - H - T, X.east - 0.115, Z.back - H + I], SKIRT - 0.02, WAINSCOT, sage);
  const f = Z.front, low = SKIRT - 0.02, high = SILL - 0.055;
  for (const w of WALLS) if (w.kind === "glass") {
    const a = w.a[0], b = w.b[0]; plate(g, [Math.max(a, X.west - H + 0.055), f + H - I, Math.min(b, X.east + H - 0.055), f + H + T], low, high, sage);
    for (const r of ROOMS) if (r.z[1] === f) { const q0 = Math.max(a, r.x[0] + (r.x[0] === X.west ? H : 0)), q1 = Math.min(b, r.x[1] - (r.x[1] === X.east ? H : 0)); if (q1 > q0) plate(g, [q0, f - H - T, q1, f - H + I], low, high, accent(r.accent)); }
  }
}

/** Upper part of the back wall: trims at the room borders, light cove, two windows. */
function backWall(g: THREE.Group): (k: number) => void {
  const oak = mat("oak", "satin"), white = mat("porcelain", "satin"), face = Z.back + H, top = FULL - RAIL;
  for (const x of [X.lobby, X.ward]) put(g, block(outline([[x - 0.04, face - 0.02, x + 0.04, face + 0.022]], { r: 0.014, seg: 2 }), CUT - 0.02, top + 0.01, 0.004, 1), oak);
  const x0 = X.west + 0.115, x1 = X.east - 0.115; put(g, bar(outline([[x0 - 0.01, face - 0.02, x1 + 0.01, face + 0.07]], { r: 0 }), top - 0.085, top + 0.004, 0.022), white);
  /* light that falls from the cove down the wall */
  const wash = new THREE.MeshBasicMaterial({ name: "shell-cove", color: C.glowWarm, transparent: true, depthWrite: false, toneMapped: false, map: canvas(4, 128, (c) => { const q = c.createLinearGradient(0, 0, 0, 128); for (let i = 0; i <= 16; i++) q.addColorStop(i / 16, `rgba(255,255,255,${(Math.pow(1 - i / 16, 2.6)).toFixed(4)})`); c.fillStyle = q; c.fillRect(0, 0, 4, 128); }) });
  const wh = top - 0.085 - 1.0; put(g, new THREE.PlaneGeometry(x1 - x0, wh), wash, { at: [(x0 + x1) / 2, 1.0 + wh / 2, face + 0.004], shadow: false });

  /* windows: a calm view that turns blue at night */
  const view = new THREE.MeshBasicMaterial({ name: "shell-window", toneMapped: false, map: canvas(256, 208, (c) => {
    const q = c.createLinearGradient(0, 0, 0, 208); q.addColorStop(0, "#bcdcea"); q.addColorStop(0.75, "#f6f1e4"); c.fillStyle = q; c.fillRect(0, 0, 256, 208);
    c.fillStyle = "rgba(255,255,255,0.9)"; for (const [x, y, r] of [[172, 62, 17], [194, 54, 23], [217, 64, 15]] as const) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } c.beginPath(); c.roundRect(156, 60, 76, 19, 9); c.fill();
    c.fillStyle = "#c3d3b6"; c.beginPath(); c.ellipse(196, 214, 118, 62, 0, 0, 7); c.fill(); c.fillStyle = "#aac3a3"; c.beginPath(); c.ellipse(56, 222, 128, 58, 0, 0, 7); c.fill();
  }) });
  for (const [cx, w] of [[3.6, 1.1], [-4.9, 1.2]] as const) for (const s of [1, -1]) { // both faces of the wall
    const y0 = 1.07, y1 = 1.95, b = 0.06, q = w / 2, z = Z.back + s * H, win = new THREE.Group(); win.position.set(cx, 0, z); win.rotation.y = s > 0 ? 0 : PI; g.add(win);
    const fr = outline([[-q, y0, -q + b, y1], [q - b, y0, q, y1], [-q, y1 - b, q, y1], [-q, y0, q, y0 + b], [-0.015, y0, 0.015, y1]], { r: (_x, v) => (v > 1.9 ? 0.07 : 0), rc: 0.035, segC: 2, seg: 3 });
    put(win, raise(block(fr, -0.01, 0.05, 0.014, 1)), oak);
    put(win, new THREE.PlaneGeometry(w - 0.06, y1 - y0 - 0.06), view, { at: [0, (y0 + y1) / 2, 0.012], shadow: false });
    put(win, bar(outline([[-q - 0.07, -0.02, q + 0.07, 0.115]], { r: 0.03, seg: 2 }), y0 - 0.045, y0 + 0.004, 0.012, 1), oak);
  }
  const day = new THREE.Color("#ffffff"), dusk = new THREE.Color("#5c6fa3");
  return (k) => { const q = Math.min(1, Math.max(0, k)); wash.opacity = 0.16 + 0.64 * q; view.color.lerpColors(day, dusk, q); };
}

/* ---------- 4. floors ---------- */
/** loose slab with rounded corners and a soft edge */
const slab = (r: Rect, y0: number, y1: number, corner: number, edge: number, seg = 1) => sweep(outline([r], { r: corner, seg }), [[0, y0, 0.4, 0.92], [-edge, y1, 0.05, 1]]);
const GAP = 0.25;
function floors(g: THREE.Group) {
  const by = Object.fromEntries(ROOMS.map((r) => [r.id, r])) as Record<string, (typeof ROOMS)[number]>;
  const box = (id: string): Rect => [by[id]!.x[0], by[id]!.z[0], by[id]!.x[1], by[id]!.z[1]], sage = accent("sage"), LINE = 0.05, Y = 0.004;
  const ring = (rects: Rect[], m: THREE.Material) => put(g, line(rects, LINE, Y, { r: 0.22, rc: 0.22, seg: 5, segC: 5 }), m, { shadow: false });

  /* consultation room and ward */
  const seam = (c: ColorName, k = 0.87) => { const m = mat(c).clone(); m.name = `seam-${c}`; m.color.multiplyScalar(k); return m; };
  const linenSeam = seam("linen", 0.9);
  for (const id of ["consult", "ward"]) {
    const B = box(id), nx = 7, nz = 5, w = (B[2] - B[0]) / nx, d = (B[3] - B[1]) / nz; put(g, flat([B], -0.008), linenSeam, { shadow: false });
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) put(g, flat([grow([B[0] + i * w, B[1] + j * d, B[0] + (i + 1) * w, B[1] + (j + 1) * d], -0.008)], 0), mat(by[id]!.floor), { shadow: false });
    ring([grow(box(id), -H - GAP)], accent(by[id]!.accent)); }

  /* lobby and corridor are one space: big tiles inside the inlaid line, joints a little lower */
  const L = box("lobby"), K = box("corridor"), e = H + GAP, linen = mat(by.lobby!.floor), f = 0.24;
  L[3] = K[3] = Z.front + H - 0.01; // up to the entrance and under the sill
  const inL: Rect = [L[0] + e, L[1] + e, L[2] - e, Z.front - e], inK: Rect = [L[2] - e - 1, K[1] + e, K[2] - 0.14, Z.front - e]; ring([inL, inK], sage);
  const fl = grow(inL, -LINE - f), fk: Rect = [fl[2], 0, inK[2] - LINE - f, fl[3]], nx = 5, nz = 10, tx = (fl[2] - fl[0]) / nx, tz = (fl[3] - fl[1]) / nz, nk = Math.round((fk[2] - fk[0]) / tx); fk[1] = fk[3] - tz;
  const J = 0.011, cells: Rect[] = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cells.push([fl[0] + i * tx, fl[1] + j * tz, fl[0] + (i + 1) * tx, fl[1] + (j + 1) * tz]);
  const kx = (fk[2] - fk[0]) / nk; for (let i = 0; i < nk; i++) cells.push([fk[0] + i * kx, fk[1], fk[0] + (i + 1) * kx, fk[3]]);
  put(g, flat([L, K], -0.008), seam("sand", 0.86), { shadow: false });
  for (const c of cells) put(g, flat([grow(c, -J)], 0), linen, { shadow: false });
  const rim: Rect[] = [[L[0], L[1], L[2], fl[1] - J], [L[0], L[1], fl[0] - J, L[3]], [L[0], fl[3] + J, K[2], L[3]], [fl[2] + J, L[1], L[2], fk[1] - J], [fl[2] + J, K[1], K[2], fk[1] - J], [fk[2] + J, K[1], K[2], K[3]]];
  put(g, flat(rim, 0, { rc: 0 }), linen, { shadow: false });

  /* rest corner */
  const R = box("rest"); R[3] = L[3];
  /* wide boards, three tones that hardly differ, staggered joints */
  const wood = [0.58, 0.64, 0.52].map((k, i) => { const m = mat("oak", "satin").clone(); m.name = `board-${i}`; m.color.lerp(new THREE.Color(C.linen), k); return m; }), rows = 20, bw = (R[3] - R[1]) / rows, rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const gapM = wood[0]!.clone(); gapM.name = "board-gap"; gapM.color.multiplyScalar(0.8); put(g, flat([R], -0.008), gapM, { shadow: false });
  for (let j = 0; j < rows; j++) for (let x = R[0] - rnd(j) * 2, k = 0; x < R[2]; k++) { const w = 2.2 + rnd(j * 17 + k * 5) * 1.4, a = Math.max(x, R[0]), b = Math.min(x + w, R[2]); x += w; if (b - a > 0.05) put(g, flat([[a + 0.007, R[1] + j * bw + 0.007, b - 0.007, R[1] + (j + 1) * bw - 0.007]], 0), wood[Math.floor(rnd(j * 31 + k * 7) * 3)]!, { shadow: false }); } ring([[R[0] + 0.14, R[1] + e, R[2] - e, Z.front - e]], accent("butter"));

  /* toilets: rounded porcelain tiles with a border row in sky */
  const W = box("wc"), iw = grow(W, -H), wx = 11, wz = 8, ax = (iw[2] - iw[0]) / wx, az = (iw[3] - iw[1]) / wz;
  put(g, flat([W], -0.012), mat("linen"), { shadow: false });
  for (let i = 0; i < wx; i++) for (let j = 0; j < wz; j++) {
    const edge = i === 1 || i === wx - 2 || j === 1 || j === wz - 2, inner = i > 0 && j > 0 && i < wx - 1 && j < wz - 1;
    put(g, slab(grow([iw[0] + i * ax, iw[1] + j * az, iw[0] + (i + 1) * ax, iw[1] + (j + 1) * az], -0.011), -0.014, 0, 0.05, 0.008), edge && inner ? accent("sky") : mat("porcelain", "satin"), { shadow: false });
  }
}

/* ---------- 5. inner doors ---------- */
/** Portal, sill, sign, and a half-high glass leaf that runs into a pocket in the wall. */
function door(g: THREE.Group, d: DoorSpec): (k: number) => void {
  const oak = mat("oak", "satin"), dx = d.q[0] - d.p[0], dz = d.q[1] - d.p[1], w = Math.hypot(dx, dz), q = w / 2, at = new THREE.Group();
  at.position.set((d.p[0] + d.q[0]) / 2, 0, (d.p[1] + d.q[1]) / 2); at.rotation.y = -Math.atan2(dz, dx); g.add(at); // local +X runs from p to q
  const o = q + JAMB_OVER, i = q - JAMB, D = H + 0.032;
  const frame = outline([[-o, UNDER, -i, DOOR_H], [i, UNDER, o, DOOR_H], [-o, DOOR_IN, o, DOOR_H]], { r: (_x, y) => (y > 1 ? 0.15 : 0), rc: 0.09, seg: 5, segC: 3 });
  put(at, raise(bar(frame, -D, D, 0.026)), oak);
  put(at, block(outline([[-i - 0.02, -H - 0.02, i + 0.02, H + 0.02]], { r: 0.01, seg: 1 }), UNDER, 0.006, 0.005, 1), oak, { shadow: false });
  const row = LABELS.indexOf(d.label), y = (DOOR_H + DOOR_IN) / 2, sw = 0.72, sh = 0.18;
  for (const s of [0, PI]) {
    const sign = new THREE.Group(); sign.rotation.y = s; at.add(sign);
    put(sign, raise(block(outline([[-sw / 2, y - sh / 2, sw / 2, y + sh / 2]], { r: sh / 2, seg: 4 }), D - 0.002, D + 0.016, 0.009, 1)), mat("porcelain", "satin"));
    put(sign, lettering(0.6, 0.15, PIC.label(row)), letters(), { at: [0, y, D + 0.019], shadow: false });
  }
  /* leaf */
  const leaf = new THREE.Group(); leaf.name = `mv-door-${d.id}`; at.add(leaf);
  const lw = q - JAMB + 0.025, y0 = 0.02, y1 = CUT - RAIL - 0.012, b = 0.06, way = d.slide === "q" ? 1 : -1;
  put(leaf, raise(bar(outline([[-lw, y0, -lw + b, y1], [lw - b, y0, lw, y1], [-lw, y1 - b, lw, y1], [-lw, y0, lw, y0 + 0.15]], { r: 0, rc: 0.05, segC: 2 }), -0.02, 0.02, 0.007, 1)), oak);
  put(leaf, new THREE.BoxGeometry(lw * 2 - b, y1 - y0 - 0.12, 0.008), mat("sky", "glass"), { at: [0, (y0 + y1) / 2 + 0.05, 0], shadow: false });
  for (const s of [1, -1]) put(leaf, caps(0.016, 0.26, 2, 6), mat("porcelain", "satin"), { at: [-way * (lw - 0.1), 0.56, s * 0.042] });
  mergeStatic(leaf);
  return (k) => { const t = Math.min(1, Math.max(0, k)); leaf.position.x = way * w * t; leaf.visible = t < 0.999; }; // open = wholly inside the wall
}

/* ---------- 6. street ---------- */
function street(g: THREE.Group) {
  const pave = mat("sand"), joint = mat("linen"), stone = mat("stone"), cream = mat("cream"), z0 = Z.front + H, kz0 = Z.kerb - 0.1, kz1 = Z.kerb + 0.1, gx = 10.6, turf = accent("sage");
  /* board */
  put(g, bar(outline([[-OUT.x - RIM, -OUT.z - RIM, OUT.x + RIM, OUT.z + RIM]], { r: 0.3, seg: 6 }), -0.18, UNDER + 0.004, 0.05, 2), mat("oak", "satin"));
  /* pavement: two rows of big slabs */
  put(g, flat([[-gx, z0 - 0.02, gx, kz0 + 0.02]], -0.014), joint, { shadow: false });
  const n = 15, sw = (gx * 2 - 0.1) / n, sd = (kz0 - z0) / 2;
  for (let j = 0; j < 2; j++) for (let i = 0; i < n + j; i++) {
    const s = j ? -0.5 : 0, a = Math.max(0, i + s), b = Math.min(n, i + 1 + s), x = -gx + 0.05; put(g, slab(grow([x + a * sw, z0 + j * sd, x + b * sw, z0 + (j + 1) * sd], -0.012), -0.016, 0, 0.05, 0.008, 1), pave, { shadow: false });
  }
  /* grass strips behind a small kerb */
  for (const s of [-1, 1]) {
    const x = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]), [g0, g1] = x(gx + 0.05, OUT.x), [k0, k1] = x(gx - 0.055, gx + 0.075);
    put(g, sweep(outline([[g0, z0 + 0.01, g1, kz0 + 0.01]], { r: 0.06, seg: 3 }), [[0, UNDER, 1, 0], ...roundTop(0, 0.012, 0.05, 3)]), turf); put(g, block(outline([[k0, z0 + 0.005, k1, kz0 + 0.03]], { r: 0.01, seg: 1 }), UNDER, 0.022, 0.02), cream);
  }
  /* road, dashes, bay */
  put(g, block(outline([[-OUT.x, kz1 - 0.04, OUT.x, OUT.z]], { r: 0.16, seg: 4 }), UNDER, ROAD, 0.016, 1), stone);
  const Y = ROAD + 0.005, dash = 0.72, step = 1.5, dz = 8.76; // a little below the middle, clear of the bay
  for (let i = -7; i <= 7; i++) put(g, flat([[i * step - dash / 2, dz - 0.05, i * step + dash / 2, dz + 0.05]], Y, { r: 0.05, seg: 4 }), cream, { shadow: false });
  const bx = -3, bw = 4.9, bd = 2.0; put(g, line([[bx - bw / 2, Z.laneA - bd / 2, bx + bw / 2, Z.laneA + bd / 2]], 0.085, Y, { r: 0.3, seg: 6 }), cream, { shadow: false });
  put(g, lettering(4.1, 4.1 * (392 / 1024), PIC.bay), letters(), { at: [bx, Y, Z.laneA], rot: [-PI / 2, 0, 0], shadow: false });
  /* kerb: a rounded bar that dips in front of the entrance and at the second crossing */
  const dips = [[ENTRANCE[0], 1.0], [1.2, 0.8]] as const, HI = 0.042, LO = 0.004, SL = 0.4, height = (x: number) => dips.reduce((h, [c, r]) => { const t = THREE.MathUtils.smoothstep(Math.abs(x - c), r, r + SL); return Math.min(h, LO + (HI - LO) * t); }, HI);
  const xs = [-OUT.x, OUT.x, ...dips.flatMap(([c, r]) => [0, 1, 2, 3, 4, 5, 6].flatMap((i) => [c - r - (SL * i) / 6, c + r + (SL * i) / 6]))].sort((a, b) => a - b), b = new Build(), rr = 0.036;
  const sect = (h: number): [number, number, number, number][] => [ // z, y, normal z, normal y
    [kz1, UNDER, 1, 0], ...[0, 1, 2, 3].map((i): [number, number, number, number] => { const t = (i / 3) * PI / 2; return [kz1 - rr + rr * Math.cos(t), h - rr + rr * Math.sin(t), Math.cos(t), Math.sin(t)]; }), [kz0 + 0.012, h, 0, 1], [kz0, h - 0.012, -0.8, 0.6], [kz0, UNDER, -1, 0]];
  for (let i = 0; i + 1 < xs.length; i++) {
    const A = sect(height(xs[i]!)), B = sect(height(xs[i + 1]!)), P = (x: number, s: number[]) => [x, s[1]!, s[0]!], N = (s: number[]) => [0, s[3]!, s[2]!];
    for (let k = 0; k + 1 < A.length; k++) { const a = P(xs[i]!, A[k]!), c = P(xs[i + 1]!, B[k]!), e = P(xs[i + 1]!, B[k + 1]!), f = P(xs[i]!, A[k + 1]!), n0 = N(A[k]!), n1 = N(A[k + 1]!); b.tri(a, c, e, n0, n0, n1); b.tri(a, e, f, n0, n1, n1); }
  }
  for (const s of [-1, 1]) { const S = sect(HI), x = s * OUT.x; for (let k = 1; k + 1 < S.length; k++) { const a = [x, S[0]![1], S[0]![0]], c = [x, S[k]![1], S[k]![0]], e = [x, S[k + 1]![1], S[k + 1]![0]], nn = [s, 0, 0]; if (s < 0) b.tri(a, c, e, nn, nn, nn); else b.tri(a, e, c, nn, nn, nn); } }
  put(g, b.geo(), cream);
}

/* ---------- 7. all together ---------- */
export function buildShell(): Shell { const g = shellSteps(); for (;;) { const r = g.next(); if (r.done) { mergeStatic(r.value.group); return r.value; } } }
/** the same in short steps, not merged yet */
export function* shellSteps(): Generator<void, Shell, void> {
  const group = new THREE.Group(); group.name = "clinic-shell"; const doors: Shell["doors"] = {};
  street(group); yield; floors(group); yield; walls(group); yield; wainscot(group); yield; const night = backWall(group); yield;
  for (const d of DOORS) doors[d.id] = door(group, d);
  night(0); for (const f of Object.values(doors)) f(0);
  /* wall pieces; at a door the frame narrows the opening by JAMB on each side */
  const ends = new Set(DOORS.flatMap((d) => [d.p.join(), d.q.join()])), obstacles = WALLS.map((w): [number, number, number, number] => {
    const r = wallRect(w, H, w.kind !== "glass"), a = ends.has(w.a.join()) ? JAMB : 0, b = ends.has(w.b.join()) ? JAMB : 0; if (alongX(w)) { r[0] -= a; r[2] += b; } else { r[1] -= a; r[3] += b; }
    return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, r[2] - r[0], r[3] - r[1]];
  });
  return { group, obstacles, doors, setNight: night };
}

/** for pictures only: doors half open, lifted so that the base board stands on the ground */
export function buildShellPreview(): THREE.Group {
  const s = buildShell(), g = new THREE.Group(); for (const f of Object.values(s.doors)) f(0.5); s.group.position.y = 0.182; g.add(s.group); return g;
}
