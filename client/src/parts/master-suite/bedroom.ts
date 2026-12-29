/* Master bedroom: bed, nightstand, bedside lamp, cupping tray, round swivel chair, rug, plant. */
import * as THREE from "three";
import { C, mat, put, rbox, cyl, sph, lathe, piece, mergeStatic, type Anchor, type Piece } from "../shared/kit";
import { roundRect, squircle, circle, loft, slab, cushion } from "./shapes";

type P2 = [number, number];
type P3 = [number, number, number];
type Chan = (k: number, t: number) => void;
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, PI = Math.PI;
const store = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = store.get(k);
  if (!g) store.set(k, (g = make()));
  return g;
};
const mesh3 = (pos: number[], idx: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
};
/** group whose name keeps it out of the parent's merge */
const mv = (name: string, parent: THREE.Object3D, at: P3 = [0, 0, 0]): THREE.Group => {
  const g = new THREE.Group(); g.name = `mv-${name}`; g.position.set(...at); parent.add(g); return g;
};

/* ---------- padded panel: one stuffed cushion with vertical seams, straight (headboard) or bent (round chair) ---------- */
interface PaddedOpts {
  /** seams divide it into n channels */ n: number; /** length along the row */ len: number; y0: number;
  /** height of the top edge at s (-len/2 .. len/2) */ top: (s: number) => number;
  /** stuffing in front, thickness behind, height of the rounded top */ bulge: number; back: number; dome: number;
  /** how far the top edge dips at a seam, and how deep the seam cuts (0 = to the middle, 1 = no seam) */ dip: number; seam: number;
  /** rounding of both ends */ end: number; /** rows below the dome, 0..1 */ mid?: number[]; /** points per channel */ sub?: number; /** seams on the back too */ both?: boolean;
  /** (s, y, b) to a point; b = distance in front of the middle layer */ map: (s: number, y: number, b: number) => P3; key: string;
}
function padded(o: PaddedOpts): THREE.BufferGeometry {
  return memo(`pa${o.key}`, () => {
    const pos: number[] = [], idx: number[] = [], w = o.len / o.n, L = o.len / 2, sub = o.sub ?? 4;
    const cols: number[] = [-L, -L + o.end * 0.08, -L + o.end * 0.35];
    for (let i = 0; i <= o.n * sub; i++) { const s = -L + (i * w) / sub; if (Math.abs(s) < L - o.end * 0.6) cols.push(s); }
    cols.push(L - o.end * 0.35, L - o.end * 0.08, L);
    const mid = o.mid ?? [0, 1], m = mid.length + 9;
    for (const s of cols) {
      const f = Math.abs(((((s + L) / w) % 1) + 1) % 1 - 0.5) * 2, puff = Math.pow(Math.max(0, 1 - Math.pow(f, 2.6)), 0.7);
      const q = clamp((Math.abs(s) - (L - o.end)) / o.end, 0, 1), e = Math.sqrt(Math.max(0, 1 - q * q)), lone = q > 0.3 ? 1 : puff;
      const H = o.top(s) - o.dip * (1 - lone) - o.end * 0.7 * (1 - e), F = o.bulge * (o.seam + (1 - o.seam) * lone) * (0.12 + 0.88 * e), B = o.back * (0.12 + 0.88 * e) * (o.both ? 0.8 + 0.2 * lone : 1);
      for (const v of mid) pos.push(...o.map(s, o.y0 + (H - o.dome - o.y0) * v, F));
      for (const d of [22, 45, 68, 90]) { const a = (d * PI) / 180; pos.push(...o.map(s, H - o.dome + o.dome * Math.sin(a), F * Math.pow(Math.cos(a), 0.8))); }
      for (const d of [120, 150, 180]) { const a = (d * PI) / 180; pos.push(...o.map(s, H - o.dome + o.dome * Math.sin(a), B * -Math.pow(-Math.cos(a), 0.8))); }
      pos.push(...o.map(s, o.y0, -B), ...o.map(s, o.y0, 0));
    }
    for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m; idx.push(a, c, b, b, c, c + 1); }
    return mesh3(pos, idx);
  });
}

/* ---------- bed clothes: every layer (duvet, turned-down band, throw) follows the same moves ---------- */
const BED = { w: 2.3, foot: 1.04, top: 0.45, r: 0.09, drop: 0.13, head: -0.36, X: 0.52, hips: -0.03 };
const Xc = BED.w / 2 - BED.r, Zc = BED.foot - BED.r, ARC = (PI / 2) * BED.r;
/** rise over a sleeper at x = X, as a function of the place on the made bed */
const mound = (X: number, x: number, z: number): number => {
  const s = Math.abs(x - X) / 0.31, legs = 1 - 0.4 * smooth(z, BED.hips + 0.02, BED.hips + 0.32) + 0.34 * Math.exp(-Math.pow((z - BED.hips - 0.55) / 0.13, 2)), end = 1 - smooth(z, BED.hips + 0.66, BED.hips + 0.88);
  return 0.31 * (0.76 * Math.exp(-Math.pow(s, 2.7)) + 0.24 * Math.exp(-s * s * 0.32)) * legs * end * (1 - 0.14 * (1 - smooth(z, BED.head, BED.head + 0.14)));
};
interface ClothOpts {
  /** rows from head to foot: [z on the flat cloth, height above the mattress, take part in quilting 0..1] */ rows: [number, number, number?][];
  drop: number; /** hangs over the foot end */ foot?: number; /** quilt puffiness */ puff?: number; fold?: number; key: string; nx: number; /** fewer points round the bend */ lite?: boolean;
}
const CELL_X = Xc / 3, CELL_0 = -0.23, CELL_Z = (Zc - CELL_0) / 3;
function cloth(o: ClothOpts): THREE.BufferGeometry {
  return memo(`cl${o.key}`, () => {
    const tail = (drop: number): [number, number][] => o.lite
      ? [[ARC * 0.5, 1], [ARC, 1], [ARC + drop, 1], [ARC + drop + 0.028, 0.6], [ARC + drop + 0.012, 0.02]]
      : [[ARC * 0.4, 1], [ARC * 0.8, 1], [ARC + drop * 0.4, 1], [ARC + drop, 1], [ARC + drop + 0.03, 0.68], [ARC + drop + 0.012, 0.02]];
    const cols: [number, number, number][] = []; // u on the flat part, distance past the edge, thickness factor
    const td = tail(o.drop);
    for (const [d, m] of [...td].reverse()) cols.push([-Xc, d, m]);
    for (let i = 0; i <= o.nx; i++) cols.push([-Xc + (2 * Xc * i) / o.nx, 0, 1]);
    for (const [d, m] of td) cols.push([Xc, d, m]);
    const rows: [number, number, number, number, number][] = o.rows.map(([z, h, q]) => [z, 0, 1, h, q ?? 0]);
    if (o.foot) { const l = o.rows[o.rows.length - 1]!; for (const [d, m] of tail(o.foot)) rows.push([Zc, d, m, l[1], l[2] ?? 0]); }
    const pos: number[] = [], idx: number[] = [], bump: number[][] = [[], [], []], puff = o.puff ?? 0, fold = o.fold ?? 0.02, n = cols.length;
    const cell = (v: number, c: number, o0 = 0) => Math.pow(Math.abs(Math.sin((PI * (v - o0)) / c)), 0.85);
    for (const [vz, dv, mv0, h0, q] of rows) for (const [ux, du, mu] of cols) {
      const D = Math.max(du, dv), hm = du >= dv ? mu : mv0, sg = Math.sign(ux) || 1;
      const phi = D < 1e-6 ? 0 : du >= dv ? (PI / 4) * (dv / du) : PI / 2 - (PI / 4) * (du / dv);
      const f = clamp((D - ARC * 0.5) / (ARC * 0.5 + o.drop), 0, 1);
      const sx = du > 0 ? Math.min(1, D / 0.05) : dv > 0 ? cell(ux, CELL_X) : cell(ux, CELL_X), sz = dv > 0 ? Math.min(1, D / 0.05) : cell(vz, CELL_Z, CELL_0);
      const h = (h0 + puff * q * Math.sqrt((du > 0 && dv === 0 ? 1 : sx) * (dv > 0 && du === 0 ? 1 : sz)) * (1 - 0.35 * f)) * hm, R = BED.r + h;
      let out: number, y: number;
      if (D <= ARC) { const a = D / BED.r; out = Math.sin(a) * R; y = BED.top - BED.r + Math.cos(a) * R; } else { out = R; y = BED.top - BED.r - (D - ARC); }
      // soft folds along the hem, one continuous run round the bed
      const run = sg > 0 ? (dv > 0 && du < dv ? 1.6 + (Xc - ux) + phi * 0.2 : vz + phi * 0.2) : dv > 0 && du < dv ? 1.6 + (Xc - ux) + phi * 0.2 : 6.1 - vz - phi * 0.2;
      const wave = Math.sin(run * 9.4) * 0.66 + Math.sin(run * 5.3 + 1.3) * 0.34;
      if (D > 0) out += (wave * fold + Math.sin(2 * phi) * 0.02) * Math.pow(f, 1.3) * Math.min(1, hm * 1.4);
      if (D > ARC) y += wave * 0.007 * f;
      const c = Math.cos(phi), s = Math.sin(phi), x = ux + sg * out * (D > 0 ? c : 0), z = vz + out * (D > 0 ? s : 0);
      pos.push(x, y, z);
      // moves: 0 = sleeper on the left, 1 = sleeper on the right, 2 = pushed open towards the foot
      const flat = 1 - smooth(D, 0, ARC);
      bump[0]!.push(0, mound(-BED.X, ux, vz) * flat, 0); bump[1]!.push(0, mound(BED.X, ux, vz) * flat, 0);
      const u = clamp((Zc - vz) / (Zc - BED.head), 0, 1), roll = Math.pow(Math.sin(PI * 2.5 * u + 0.25 * Math.sin(ux * 2.7)), 2), hang = 1 - flat;
      bump[2]!.push(sg * hang * roll * 0.025, (roll * 0.1 + 0.02) * u ** 0.4 * (1 - hang * 0.85), (Zc - vz) * 0.56 + 0.05 * Math.sin(ux * 2.2 + 0.6) * u);
    }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n; idx.push(a, c, b, b, c, c + 1); }
    const g = mesh3(pos, idx), base = g.getAttribute("normal"), mp: THREE.BufferAttribute[] = [], mn: THREE.BufferAttribute[] = [];
    for (const b of bump) {
      const t = mesh3(pos.map((v, k) => v + b[k]!), idx).getAttribute("normal"), rel = new Float32Array(t.array.length);
      for (let k = 0; k < rel.length; k++) rel[k] = t.array[k]! - base.array[k]!;
      mp.push(new THREE.Float32BufferAttribute(b, 3)); mn.push(new THREE.BufferAttribute(rel, 3));
    }
    g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = true;
    return g;
  });
}
const span = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export function buildBed(): Piece {
  const g = new THREE.Group(), B = BED;
  const oak = mat("oak", "satin"), blush = mat("blush", "fabric"), cream = mat("cream", "fabric"), sky = mat("sky", "fabric"), rose = mat("rose", "fabric"), denim = mat("denim", "fabric"), sheet = mat("linen", "fabric");
  // oak platform on short legs, with a gap of shadow under it
  put(g, slab(roundRect(2.55, 2.35, 0.17, 5), 0.135, 0.05, 0.03, 3), oak, { at: [0, 0.1, 0] });
  for (const x of [-1, 1]) for (const z of [-0.86, 0.86]) put(g, cyl(0.07, 0.048, 0.12, 10), oak, { at: [x, 0.06, z] });
  // padded headboard standing on the platform
  put(g, padded({
    key: "bed", n: 9, len: 2.52, y0: 0.2, dome: 0.085, bulge: 0.135, back: 0.075, dip: 0.03, seam: 0.1, end: 0.09, sub: 6,
    top: (s) => 0.8 + 0.34 * Math.pow(Math.max(0, Math.cos((s / 1.27) * PI * 0.5)), 0.72), map: (s, y, b) => [s, y, -1.1 + b],
  }), blush);
  // mattress with a soft bulge and a seam
  put(g, loft(roundRect(B.w, 2.05, 0.15, 5), [[-0.03, 0.215], [0, 0.26], [0, 0.31], [-0.014, 0.33], [0, 0.35], [-0.006, 0.4], [-0.035, 0.435], [-0.1, 0.45]], { capB: true }), sheet, { at: [0, 0, 0.015] });
  // pillows
  for (const s of [-1, 1]) put(g, cushion(1.02, 0.26, 0.6, 0.06, 2.6, 8), cream, { at: [s * 0.555, 0.575, -0.7], rot: [0.2, s * -0.03, 0] });

  const bed = mv("duvet", g);
  const quilt = [[CELL_0 - 0.01, 0], ...span(CELL_0, Zc, 21).map((z): [number, number, number] => [z, 0.048, z > 0.5 && z < 0.88 ? 0.45 : 1])] as [number, number, number?][];
  const top = B.head, band: [number, number][] = [[top + 0.03, 0.005], [top - 0.012, 0.055], [top + 0.012, 0.095], [top + 0.07, 0.118], [top + 0.17, 0.124], [top + 0.262, 0.114], [top + 0.292, 0.09], [top + 0.288, 0.06]];
  const run: [number, number][] = [[0.52, 0.06], [0.505, 0.092], [0.535, 0.116], [0.64, 0.12], [0.75, 0.12], [0.845, 0.116], [0.875, 0.092], [0.86, 0.06]];
  const layers = [
    put(bed, cloth({ key: "duvet", rows: quilt, drop: B.drop, foot: B.drop, puff: 0.04, fold: 0.022, nx: 36 }), sky),
    put(bed, cloth({ key: "band", rows: band, drop: B.drop - 0.01, fold: 0.02, nx: 30 }), cream),
    put(bed, cloth({ key: "throw", rows: run, drop: B.drop - 0.035, fold: 0.014, nx: 30 }), blush),
  ];
  for (const m of layers) m.morphTargetInfluences = [0, 0, 0];

  // two accent cushions; they vanish when somebody goes to sleep
  const cu = mv("cushions", g, [0, 0.48, 0]);
  put(cu, cushion(0.46, 0.25, 0.42, 0.1, 2.2, 7), denim, { at: [-0.52, 0.21, -0.42], rot: [1.12, 0.06, 0.05] });
  put(cu, cushion(0.46, 0.25, 0.42, 0.1, 2.2, 7), rose, { at: [0.52, 0.21, -0.42], rot: [1.12, -0.06, -0.05] });
  mergeStatic(cu); mergeStatic(g);

  const topY = B.top + 0.075;
  const A = (name: string, at: P3, facing: number, pose: Anchor["pose"], approach: P2): Anchor => ({ name, at, facing, pose, approach });
  const anchors: Anchor[] = [
    A("lie-tuan", [-B.X, B.top, B.hips], 0, "sleep", [-1.62, 0.1]), A("lie-shu", [B.X, B.top, B.hips], 0, "sleep", [1.62, 0.1]),
    A("sit-foot-left", [-0.5, topY + 0.03, 0.9], 0, "sit", [-0.5, 1.56]), A("sit-foot-right", [0.5, topY + 0.03, 0.9], 0, "sit", [0.5, 1.56]),
    A("prone", [0.82, topY, B.hips], 0, "prone", [1.62, 0.35]), A("stand-side", [1.54, 0, -0.27], -PI / 2, "stand", [1.62, -0.27]),
  ];
  const sl = [0, 0, 0]; let open = 0;
  const cushions = () => { const s = Math.max(sl[0]!, sl[1]!, sl[2]!); cu.visible = s < 0.5; if (cu.visible) cu.scale.y = 1 - s * 1.6; };
  const sleep = (i: 0 | 1): Chan => (k, t) => {
    sl[i] = k; const v = k * (1 + 0.05 * Math.sin(t * 1.55 + i * 2.1));
    for (const m of layers) m.morphTargetInfluences![i] = v;
    cushions();
  };
  const p = piece("bed", g, { label: "特大雙人床", footprint: [2.55, 2.35], height: 1.14, anchors }, (k, t) => {
    open = k;
    const v = open + (open > 0.95 ? Math.sin(t * 2) * 0.03 : 0);
    for (const m of layers) m.morphTargetInfluences![2] = v;
    bed.position.y = Math.sin(clamp(open, 0, 1) * PI) * 0.09;
  });
  const a = sleep(0), b = sleep(1);
  p.userData.extras = { sleep: (k: number, t: number) => { a(k, t); b(k, t); }, sleepTuan: a, sleepShu: b, cushionsAway: (k: number) => { sl[2] = k; cushions(); } };
  return p;
}

/* ---------- nightstand ---------- */
export function buildNightstand(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal"), W = 0.62, D = 0.5;
  const box = (w: number, h: number, d: number) => memo(`bx${[w, h, d]}`, () => new THREE.BoxGeometry(w, h, d));
  put(g, slab(roundRect(W, D, 0.09, 4), 0.06, 0.026, 0.02, 2), oak, { at: [0, 0.46, 0] });
  put(g, slab(roundRect(W - 0.03, D - 0.03, 0.08, 4), 0.05, 0.016, 0.02, 1), oak, { at: [0, 0.1, 0] });
  for (const s of [-1, 1]) put(g, rbox(0.052, 0.34, D - 0.07, 0.022, 1), oak, { at: [s * (W / 2 - 0.052), 0.305, 0] });
  put(g, box(W - 0.1, 0.34, 0.03), oak, { at: [0, 0.305, -D / 2 + 0.055] });
  put(g, box(W - 0.1, 0.03, D - 0.12), oak, { at: [0, 0.326, -0.01] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, cyl(0.04, 0.026, 0.13, 8), oak, { at: [x * 0.225, 0.069, z * 0.165], rot: [z * 0.13, 0, -x * 0.13] });
  // behind the door: a folded towel with a book on it
  put(g, cushion(0.32, 0.09, 0.27, 0.02, 4, 6), mat("sky", "fabric"), { at: [0, 0.19, 0.02] });
  put(g, rbox(0.21, 0.04, 0.24, 0.014, 1), mat("rose", "satin"), { at: [0, 0.25, 0.02], rot: [0, 0.2, 0] });
  // drawer
  const dr = mv("drawer", g, [0, 0.4, D / 2 - 0.035]);
  put(dr, rbox(0.492, 0.116, 0.052, 0.024, 1), cream);
  put(dr, loft(roundRect(0.44, 0.33, 0.02, 1), [[0, -0.045], [0, 0.03], [-0.02, 0.03], [-0.02, -0.03]], { capA: true, capB: true }), cream, { at: [0, 0, -0.18] });
  put(dr, sph(0.027, 10, 7), brass, { at: [0, 0, 0.044] });
  // door, hinge on the left
  const door = mv("door", g, [-0.246, 0.243, D / 2 - 0.035]);
  put(door, rbox(0.492, 0.178, 0.052, 0.024, 1), cream, { at: [0.246, 0, 0] });
  put(door, sph(0.027, 10, 7), brass, { at: [0.42, 0, 0.044] });
  mergeStatic(dr); mergeStatic(door); mergeStatic(g);
  const p = piece("nightstand", g, {
    label: "床頭櫃", footprint: [W, D], height: 0.52,
    anchors: [{ name: "use", at: [0, 0, 0.72], facing: PI, pose: "stand", approach: [0, 0.72] }],
  }, (k) => { dr.position.z = D / 2 - 0.035 + k * 0.2; door.rotation.y = -k * 1.75; });
  p.userData.topY = 0.52;
  return p;
}

/* ---------- bedside lamp ---------- */
export function buildBedLamp(): Piece {
  const g = new THREE.Group();
  put(g, lathe([[0, 0], [0.066, 0], [0.074, 0.01], [0.092, 0.045], [0.097, 0.085], [0.085, 0.125], [0.055, 0.155], [0.032, 0.172], [0.03, 0.19], [0, 0.19]], 20), mat("blush", "gloss"));
  put(g, cyl(0.016, 0.016, 0.09, 10), mat("brass", "metal"), { at: [0, 0.225, 0] });
  const shadeM = mat("cream", "fabric").clone(), bulbM = mat("glowWarm", "glow").clone();
  shadeM.emissive = new THREE.Color(C.glowWarm).lerp(new THREE.Color(C.apricot), 0.75); shadeM.side = THREE.DoubleSide;
  const top = 0.42;
  put(g, lathe([[0.15, 0.232], [0.168, 0.222], [0.178, 0.232], [0.18, 0.262], [0.166, 0.315], [0.135, 0.365], [0.09, 0.4], [0.045, 0.416], [0, top]], 22), shadeM);
  put(g, lathe([[0, 0.4], [0.08, 0.385], [0.125, 0.35], [0.156, 0.29], [0.15, 0.232]], 16), shadeM, { shadow: false });
  put(g, sph(0.045, 14, 10), bulbM, { at: [0, 0.29, 0], shadow: false });
  mergeStatic(g);
  const cold = new THREE.Color(C.cream), warm = new THREE.Color(C.butter).lerp(new THREE.Color(C.apricot), 0.25);
  const set = (k: number) => { shadeM.color.copy(cold).lerp(warm, k); shadeM.emissiveIntensity = 0.05 + 0.6 * k; bulbM.emissiveIntensity = 0.12 + 1.6 * k; };
  set(0);
  const p = piece("bed-lamp", g, { label: "床頭燈", footprint: [0.36, 0.36], height: top, anchors: [], mount: "surface" }, set);
  p.userData.lightAt = [0, 0.29, 0];
  return p;
}

/* ---------- cupping set on a tray ---------- */
export function buildCuppingTray(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), rim = mat("brass", "metal"), cream = mat("cream", "fabric");
  put(g, loft(roundRect(0.42, 0.34, 0.09, 4), [[-0.035, 0], [-0.008, 0.006], [0, 0.03], [-0.004, 0.048], [-0.018, 0.053], [-0.03, 0.044], [-0.034, 0.022]], { capA: true, capB: true }), oak);
  // four fat cups, solid pale glass so that they read from far away
  const cup = mat("glass", "gloss");
  for (const [x, z] of [[-0.122, -0.07], [0.016, -0.07], [-0.122, 0.07], [0.016, 0.07]] as const) {
    put(g, lathe([[0.056, 0], [0.066, 0.006], [0.067, 0.018], [0.06, 0.028], [0.062, 0.06], [0.054, 0.088], [0.034, 0.107], [0.016, 0.112], [0, 0.113]], 14), cup, { at: [x, 0.03, z] });
    put(g, sph(0.023, 10, 8), rim, { at: [x, 0.158, z] });
  }
  // rolled towel with a blush band
  put(g, lathe([[0, -0.108], [0.022, -0.118], [0.03, -0.11], [0.044, -0.116], [0.05, -0.1], [0.05, 0.1], [0.044, 0.116], [0.03, 0.11], [0.022, 0.118], [0, 0.108]], 12), cream, { at: [0.132, 0.072, 0], rot: [PI / 2, 0, 0] });
  put(g, cyl(0.053, 0.053, 0.05, 12), mat("blush", "fabric"), { at: [0.132, 0.072, 0], rot: [PI / 2, 0, 0] });
  mergeStatic(g);
  return piece("cupping-tray", g, { label: "拔罐", footprint: [0.42, 0.34], height: 0.178, anchors: [], mount: "surface" });
}

/* ---------- big round leather swivel chair ---------- */
/** averages the normals of points that share a place, so closed ends and rings show no seam */
function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), by = new Map<string, number[]>(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`; const l = by.get(k); if (l) l.push(i); else by.set(k, [i]); }
  for (const l of by.values()) if (l.length > 1) {
    v.set(0, 0, 0); for (const i of l) v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)));
    if (v.lengthSq() > 1e-6) { v.normalize(); for (const i of l) n.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}
/** The shell follows a horseshoe: half a circle round the back, then arms that run forward. s = way along it from the middle of the back. */
const NEST = { R: 0.8, R2: 1.5, arm: 0.36, z: 0.1, floor: 0.13, seams: 9 };
const NEST_S = (PI / 2) * NEST.R + NEST.arm;
function nestAt(s: number, out: number, y: number): P3 {
  const q = Math.abs(s), sg = s < 0 ? -1 : 1, Q = (PI / 2) * NEST.R;
  if (q <= Q) { const a = q / NEST.R, r = NEST.R + out; return [sg * Math.sin(a) * r, y, NEST.z - Math.cos(a) * r]; }
  const a = (q - Q) / NEST.R2, r = NEST.R2 + out;
  return [sg * (NEST.R - NEST.R2 + Math.cos(a) * r), y, NEST.z + Math.sin(a) * r];
}
const nestTop = (s: number): number => 0.64 + 0.332 * Math.pow(0.5 + 0.5 * Math.cos(PI * Math.pow(clamp(Math.abs(s) / NEST_S, 0, 1), 1.12)), 0.92);
/** Cut through the shell at s, from the seat up the inside, over the fat roll and down the bulging outside: [distance outwards, y]. */
function nestCut(s: number, puff: number): P2[] {
  const H = nestTop(s), f = clamp(Math.abs(s) / NEST_S, 0, 1), arm = smooth(f, 0.5, 0.92), rho = 0.136 - 0.01 * f, cy = H - rho, o: P2[] = [];
  const crease = cy - rho * 0.78, wall = (v: number) => -0.074 - 0.022 * arm - 0.05 * (1 - arm * 0.6) * puff * Math.sin(PI * (0.16 + 0.74 * v));
  o.push([-0.07 - 0.02 * arm, 0.2]); for (const v of [0.35, 0.68, 0.9]) o.push([wall(v), 0.2 + (crease - 0.2) * v]);
  o.push([-0.076 - 0.02 * arm, crease]);
  for (const d of [214, 194, 174, 154, 134, 114, 94, 74, 54, 34, 14, -6, -22]) { const a = (d * PI) / 180; o.push([rho * Math.cos(a), cy + rho * Math.sin(a)]); }
  const y1 = cy - rho * 0.66, tuck = 0.185 - 0.155 * arm, fl = NEST.floor + 0.02 * arm;
  for (const w of [0, 0.22, 0.46, 0.68, 0.86, 1]) o.push([rho * (0.88 + 0.03 * arm) + (0.05 - 0.02 * arm) * Math.sin(PI * Math.pow(w, 0.8)) - tuck * Math.pow(w, 3.2), y1 + (fl - y1) * w]);
  // round lower edge: full on the arms, a thin lip at the back
  for (const [k, d] of [[0.72, 0.022], [0.4, 0.03], [0.1, 0.022]] as const) o.push([-0.09 + (0.09 + rho * 0.91 - tuck) * k, fl - d * arm]);
  o.push([-0.09, fl + 0.02]);
  return o;
}
function nestShell(): THREE.BufferGeometry {
  return memo("nest", () => {
    const pos: number[] = [], idx: number[] = [], cols: [number, number, number][] = [], w = (2 * NEST_S) / NEST.seams, tip = 0.14;
    const ends = [90, 78, 64, 48, 32, 16].map((d) => (d * PI) / 180);
    for (const a of ends) cols.push([-NEST_S - tip * Math.sin(a), 1, Math.cos(a)]);
    for (let i = 0; i < NEST.seams; i++) for (const [f, q] of [[0, 0], [0.09, 0.62], [0.28, 0.93], [0.5, 1], [0.72, 0.93], [0.91, 0.62]] as const) cols.push([-NEST_S + (i + f) * w, i === 0 && f < 0.5 ? 1 : i === NEST.seams - 1 && f > 0.5 ? 1 : q, 1]);
    cols.push([NEST_S, 1, 1]); for (const a of [...ends].reverse()) cols.push([NEST_S + tip * Math.sin(a), 1, Math.cos(a)]);
    let m = 0;
    for (const [s, puff, e] of cols) {
      const c = nestCut(s, puff), H = nestTop(s), cy = H - 0.12; m = c.length;
      for (const [o, y] of c) pos.push(...nestAt(s, 0.02 + (o - 0.02) * e, y > cy ? cy + (y - cy) * (0.25 + 0.75 * e) : y + (1 - e) * 0.05 * (1 - smooth(y, NEST.floor, 0.34))));
    }
    for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m), c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
    return weld(mesh3(pos, idx));
  });
}
/** folded blanket over the shell: follows the cut, a little outside of it, with a thick rounded hem on both sides */
function throwOver(s0: number, w: number): THREE.BufferGeometry {
  return memo("throwover", () => {
    const pos: number[] = [], idx: number[] = [], xs: [number, number][] = [[-0.5, 0.002], [-0.498, 0.022], [-0.47, 0.034], [-0.25, 0.036], [0, 0.036], [0.25, 0.036], [0.47, 0.034], [0.498, 0.022], [0.5, 0.002]]; let m = 0;
    for (const [f, th] of xs) {
      const s = s0 + f * w, full = nestCut(s, 0.9), cut = full.slice(2, full.length - 7), line: P2[] = cut.map(([o, y], i) => {
        const p = cut[Math.max(0, i - 1)]!, q = cut[Math.min(cut.length - 1, i + 1)]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const t = i === 0 || i === cut.length - 1 ? 0.3 : 1; return [o - ((q[1] - p[1]) / l) * th * t, y + ((q[0] - p[0]) / l) * th * t];
      });
      m = line.length; for (const [o, y] of line) pos.push(...nestAt(s, o, y));
    }
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m; idx.push(a, c, b, b, c, c + 1); }
    return mesh3(pos, idx);
  });
}
/** The big round seat pillow: fat edge, domed top gathered into one button by soft pleats. */
const SEAT = { ax: 0.7, az: 0.585, n: 2.6, z: -0.045, pleats: 8 };
const seatEdge = (a: number): P2 => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), SEAT.n) + Math.pow(Math.abs(s), SEAT.n), -1 / SEAT.n); return [c * k * SEAT.ax, SEAT.z + s * k * SEAT.az]; };
function seatPillow(): THREE.BufferGeometry {
  return memo("seatpillow", () => {
    const pos: number[] = [], idx: number[] = [], th: [number, number][] = [];
    for (let i = 0; i < SEAT.pleats; i++) for (const [f, v] of [[0, 1], [0.1, 0.45], [0.32, 0.04], [0.5, 0], [0.68, 0.04], [0.9, 0.45]] as const) th.push([((i + f) / SEAT.pleats) * PI * 2, v]);
    // [scale of the outline, y, how deep the pleats cut]
    const ring: [number, number, number][] = [[0.74, 0.2, 0], [0.9, 0.205, 0], [0.97, 0.232, 0], [1, 0.285, 0], [1, 0.33, 0], [0.975, 0.376, 0], [0.92, 0.415, 0.002], [0.83, 0.444, 0.006], [0.69, 0.464, 0.012], [0.52, 0.474, 0.018], [0.35, 0.472, 0.022], [0.2, 0.458, 0.022], [0.1, 0.438, 0.014], [0.03, 0.42, 0]];
    for (const [sc, y, d] of ring) for (const [a, v] of th) { const [x, z] = seatEdge(a); pos.push(x * sc, y - d * v, SEAT.z + (z - SEAT.z) * sc); }
    const n = th.length;
    for (let r = 0; r < ring.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
    return mesh3(pos, idx);
  });
}
export function buildRoundChair(): Piece {
  const g = new THREE.Group(), leather = mat("honey", "satin"), pale = mat("cream", "satin"), brass = mat("brass", "metal"), oak = mat("oak", "satin");
  // oak foot and brass swivel ring stay put
  put(g, slab(circle(0.47, 32), 0.062, 0.03, 0.02, 3), oak);
  put(g, lathe([[0.33, 0.055], [0.345, 0.066], [0.345, 0.084], [0.33, 0.095], [0.29, 0.1], [0.29, 0.13]], 28), brass);

  const turn = mv("turn", g);
  put(turn, nestShell(), leather);
  // round drum under the seat, set back from the pillow
  const drum = squircle(1.36, 1.04, 2.7, 36);
  put(turn, loft(drum, [[-0.12, 0.112], [-0.045, 0.114], [-0.012, 0.128], [0, 0.155], [0, 0.23], [-0.02, 0.25]], { capA: true, capB: true }), leather, { at: [0, 0, -0.07] });
  put(turn, seatPillow(), pale);
  const N = 48, pts: P2[] = [], nor: P2[] = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2, p1 = seatEdge(a - 0.02), p2 = seatEdge(a + 0.02), l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); pts.push(seatEdge(a)); nor.push([(p2[1] - p1[1]) / l, -(p2[0] - p1[0]) / l]); }
  put(turn, loft({ pts, nor, key: "seatpipe" }, [[-0.004, 0.292], [0.014, 0.294], [0.021, 0.308], [0.014, 0.322], [-0.004, 0.324]]), leather);
  put(turn, sph(0.04, 12, 8), leather, { at: [0, 0.428, SEAT.z], scale: [1, 0.5, 1] });
  // plump cushions behind the two sitters
  put(turn, cushion(0.5, 0.28, 0.46, 0.09, 2.1, 11), mat("sky", "fabric"), { at: [-0.33, 0.645, -0.3], rot: [1.2, 0, 0.42] });
  put(turn, cushion(0.5, 0.28, 0.46, 0.09, 2.1, 11), mat("blush", "fabric"), { at: [0.33, 0.645, -0.3], rot: [1.2, 0, -0.42] });
  // folded throw over the left arm
  put(turn, throwOver(-NEST_S * 0.72, 0.36), mat("cream", "fabric"));
  mergeStatic(turn); mergeStatic(g);

  let spin = 0; const sway = (k: number, t: number) => { turn.rotation.y = spin + k * Math.sin(t * 0.9) * 0.0044; };
  const zh = 0.22, anchors: Anchor[] = [
    { name: "seat-tuan", at: [-0.36, 0.42, zh], facing: 0, pose: "sit", approach: [-0.36, 1.35] },
    { name: "seat-shu", at: [0.36, 0.42, zh], facing: 0, pose: "sit", approach: [0.36, 1.35] },
    { name: "seat-cat", at: [0, 0.972, NEST.z - NEST.R], facing: 0, pose: "sit", approach: [1.35, 0.2] },
  ];
  const p = piece("round-chair", g, { label: "大圓真皮轉椅", footprint: [1.9, 1.9], height: 0.98, anchors }, sway);
  p.userData.extras = { spin: (a: number) => { spin = a; turn.rotation.y = a; } };
  return p;
}

/* ---------- rug ---------- */
export function buildBedroomRug(): Piece {
  const g = new THREE.Group(), o = squircle(3.4, 2.4, 2.6, 76);
  put(g, loft(o, [[-0.02, 0.0], [0, 0.012], [-0.016, 0.028], [-0.1, 0.036], [-0.185, 0.03], [-0.2, 0.016]]), mat("blush", "fabric"), { shadow: false });
  put(g, loft(o, [[-0.19, 0.016], [-0.205, 0.03], [-0.29, 0.036]], { capB: true }), mat("cream", "fabric"), { shadow: false });
  mergeStatic(g);
  return piece("bedroom-rug", g, { footprint: [0, 0], height: 0.035, anchors: [] });
}

/* ---------- plant ---------- */
/** Big leaf along +Z from the origin: heart to oval outline, fold along the middle, bends down with `droop`. */
function leaf(len: number, wid: number, droop: number, fold: number): THREE.BufferGeometry {
  return memo(`leaf${[len, wid, droop, fold]}`, () => {
    const pos: number[] = [], idx: number[] = [], nz = 6, cols = [-1, -0.62, 0, 0.62, 1], n = cols.length;
    for (const side of [1, -1]) for (let i = 0; i <= nz; i++) {
      const t = i / nz, a = -droop * t * t * 0.9, hw = (wid / 2) * Math.pow(Math.sin(PI * Math.pow(0.04 + 0.955 * t, 0.72)), 0.72);
      for (const c of cols) {
        const up = Math.abs(c) * fold * hw * 1.6 - Math.pow(Math.abs(c), 3) * hw * 0.5, th = side * 0.007 * (Math.abs(c) === 1 || i === nz || i === 0 ? 0 : 1);
        pos.push(c * hw, Math.sin(a) * len * t * 0.8 + up + th, Math.cos(a * 0.8) * len * t);
      }
    }
    const m = (nz + 1) * n;
    for (let i = 0; i < nz; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d, m + a, m + b, m + c, m + b, m + d, m + c); }
    return mesh3(pos, idx);
  });
}
/** thin four-sided stalk that bends outwards */
function stem(h: number, r: number): THREE.BufferGeometry {
  return memo(`stem${[h, r]}`, () => {
    const pos: number[] = [], idx: number[] = [];
    [[-0.03, 0, 0.016], [h * 0.35, r * 0.12, 0.014], [h * 0.72, r * 0.5, 0.012], [h, r, 0.009]].forEach(([y, z, q]) => { for (let j = 0; j < 4; j++) { const a = (j * PI) / 2; pos.push(Math.cos(a) * q!, y!, z! + Math.sin(a) * q!); } });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + ((j + 1) % 4); idx.push(a, a + 4, b, b, a + 4, b + 4); }
    return mesh3(pos, idx);
  });
}
export function buildSuitePlant(): Piece {
  const g = new THREE.Group(), lv = mv("leaves", g, [0, 0.3, 0]);
  put(g, lathe([[0, 0], [0.115, 0], [0.14, 0.014], [0.178, 0.12], [0.186, 0.235], [0.208, 0.244], [0.214, 0.275], [0.2, 0.3], [0.178, 0.3], [0.17, 0.27]], 20), mat("cream", "satin"));
  put(g, cyl(0.176, 0.176, 0.02, 14), mat("soil"), { at: [0, 0.268, 0], shadow: false });
  // [turn, stem height, stem reach, tilt up, length, width]
  const L: [number, number, number, number, number, number][] = [
    [0.5, 0.56, 0.03, 1.2, 0.34, 0.23], [2.6, 0.5, 0.07, 0.95, 0.38, 0.26], [4.5, 0.43, 0.08, 0.8, 0.39, 0.27], [1.3, 0.37, 0.1, 0.6, 0.38, 0.27],
    [3.6, 0.3, 0.12, 0.45, 0.37, 0.27], [5.5, 0.27, 0.13, 0.4, 0.37, 0.27], [0.25, 0.18, 0.13, 0.28, 0.33, 0.24], [2.55, 0.15, 0.13, 0.2, 0.32, 0.23],
  ];
  L.forEach(([a, h, r, up, len, wid], i) => {
    const h1 = new THREE.Group(); h1.rotation.y = a; lv.add(h1);
    put(h1, stem(h, r), mat("leafDark", "satin"));
    put(h1, leaf(len, wid, 0.75, 0.5), mat(i % 2 ? "leafDark" : "leaf", "satin"), { at: [0, h - 0.005, r - 0.01], rot: [-up, 0, ((i % 3) - 1) * 0.12] });
  });
  mergeStatic(lv); mergeStatic(g);
  return piece("suite-plant", g, { footprint: [0.5, 0.5], height: 1.1, anchors: [] }, (_k, t) => { lv.rotation.x = Math.sin(t * 0.9) * 0.012; lv.rotation.z = Math.sin(t * 0.7 + 1) * 0.014; });
}
