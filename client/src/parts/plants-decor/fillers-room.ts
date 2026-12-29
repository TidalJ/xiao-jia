// @ts-nocheck -- a few names are left unused; runs as is
/* Larger pieces for the guest room, hall and other rooms: oak, cream, sage, denim, blush. Decoration, no game action behind them.
   buildDresser        six pillow-front drawers; "mv-drawer-1" (top left) opens with k, the others are fixed to save draw calls.
                       On top: photo of the two (a bun, mouse ears), a vase with dried grass, two books.
   buildVanityTable    round mirror with mouse ears ("mv-mirror", own material on userData.mirrorMaterial), stool, bottles.
                       Anchor "sit" looks at the mirror (-Z).
   buildWindowSeat(width = 1.8)  cushioned bench, any width from 1.2 up. Anchors "seat-left", "seat-right", "cat".
   buildReadingChair(color = "cream")  tall-backed bouclé armchair with footstool. Anchor "seat" suits the characters' "lounge" pose.
   buildRoomDivider    three arched panels, cane above, linen-wrapped board below. Looks the same from behind.
   buildLuggageRack    folding rack, open suitcase, straw hat.
   buildConsoleTable   animate(k) = lamp glow; p.userData.lampMaterial, p.userData.lampAt.
   buildRunnerRug(length = 2.6, color = "denim")  0.8 wide, its length runs along Z.
   buildRoundRug(radius = 1.2, color = "cream") */
import * as THREE from "three";
import { C, cyl, mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { archPts, board, cbox, coils, dot, drape, face, FLAT, folded, form, geom, loft, PI, pillow, post, rnd, TAU, turned, V } from "./fillers-kit";
import { clamp01, lerp, rprofile, rrect, slab, tube, warp, type P2, type P3 } from "./soft";

const oak = () => mat("oak", "satin"), cream = () => mat("cream", "satin");
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Something flat propped up against what is behind it: tilt from lying (0) to upright (PI / 2), then turned by yaw. */
const prop = (g: THREE.Object3D, q: THREE.BufferGeometry, m: THREE.Material, at: P3, tilt: number, yaw = 0, roll = 0) => { const o = put(g, q, m, { at }); o.rotation.set(tilt, yaw, roll, "YXZ"); return o; };
/** Flat outline standing in the XY plane. */
const flat = (parent: THREE.Object3D, s: THREE.Shape, m: THREE.Material, at: P3, seg = 8, rot: P3 = [0, 0, 0]) => put(parent, new THREE.ShapeGeometry(s, seg), m, { at, rot, shadow: false });
const round = (r: number, x = 0, y = 0) => { const s = new THREE.Shape(); s.absarc(x, y, r, 0, TAU, false); return s; };
/** Round knob for many drawers: 40 triangles. */
const stud = (r: number) => turned([[r * 0.5, 0], [r, r * 0.9], [r * 0.62, r * 1.65]], 8, [false, true], 80).clone().rotateX(PI / 2);

/* ------------------------------------------------------------------ dresser */
export function buildDresser(): Piece {
  const g = new THREE.Group(), W = 1.4, D = 0.45, H = 0.8, y0 = 0.17, h = H - y0, brass = mat("brass", "metal"), denim = mat("denim", "fabric"), blush = mat("blush", "fabric");
  put(g, slab(rrect(W, h, 0.075), D - 0.035, 0.014, 4, 1), oak(), { at: [0, y0 + h / 2, -0.0175] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, post(y0 + 0.02, 0.033, 0.019, sx * 0.035, sz * 0.025), oak(), { at: [sx * (W / 2 - 0.13), 0, sz * (D / 2 - 0.085) - 0.01] });
  put(g, cbox(W - 0.3, 0.03, 0.03, 0.008), oak(), { at: [0, y0 - 0.008, D / 2 - 0.09] });
  const m = 0.042, gap = 0.014, fw = (W - 2 * m - gap) / 2, fh = (h - 2 * m - 2 * gap) / 3, zf = D / 2 - 0.036;
  const front = face(fw, fh, 0.036, [[0, 0], [0, 0.01], [0.012, 0.025], [0.045, 0.033]], 2, 75);
  let open: THREE.Group | null = null;
  for (let j = 0; j < 3; j++) for (const i of [0, 1]) {
    const cx = (i ? 1 : -1) * (fw + gap) / 2, cy = H - m - fh / 2 - j * (fh + gap), first = i === 0 && j === 0, d = first ? new THREE.Group() : g;
    if (first) { open = d as THREE.Group; d.name = "mv-drawer-1"; g.add(d); }
    put(d, front, cream(), { at: [cx, cy, zf] });
    for (const s of [-1, 1]) put(d, stud(0.0165), brass, { at: [cx + s * fw * 0.27, cy, zf + 0.031] });
    if (!first) continue;
    // box and what is folded away in it
    put(d, box(fw - 0.03, 0.01, 0.34), oak(), { at: [cx, cy - fh / 2 + 0.02, zf - 0.17], shadow: false });
    for (const s of [-1, 1]) put(d, box(0.012, fh - 0.05, 0.34), oak(), { at: [cx + s * (fw / 2 - 0.021), cy - 0.008, zf - 0.17], shadow: false });
    [denim, blush, cream()].forEach((c, n) => put(d, folded(0.17, 0.09, 0.19, 1, 3), c, { at: [cx - 0.19 + n * 0.19, cy - fh / 2 + 0.026, zf - 0.12], shadow: false }));
  }
  // photo of the two, leaning back on its stand
  const f = new THREE.Group(); f.position.set(0.4, H + 0.001, -0.06); f.rotation.set(-0.2, -0.2, 0, "YXZ"); g.add(f);
  const fr = rrect(0.25, 0.21, 0.022); fr.holes.push(new THREE.Path(rrect(0.206, 0.166, 0.01).getPoints(1).reverse()));
  put(f, slab(fr, 0.02, 0.006, 2, 1), oak(), { at: [0, 0.105, 0] });
  put(f, box(0.215, 0.175, 0.006), cream(), { at: [0, 0.105, -0.004] });
  const bust = (x: number, w: number) => { const s = new THREE.Shape(); s.moveTo(x - w, -0.083); s.lineTo(x + w, -0.083); s.bezierCurveTo(x + w, -0.035, x - w, -0.035, x - w, -0.083); return s; };
  flat(f, bust(-0.043, 0.047), denim, [0, 0.105, 0.0005]); flat(f, round(0.033, -0.043, -0.008), denim, [0, 0.105, 0.0012]); flat(f, round(0.015, -0.043, 0.035), denim, [0, 0.105, 0.0008]);
  flat(f, bust(0.043, 0.045), blush, [0, 0.105, 0.0008]); flat(f, round(0.033, 0.043, -0.014), blush, [0, 0.105, 0.0014]); for (const s of [-1, 1]) flat(f, round(0.0145, 0.043 + s * 0.026, 0.018), blush, [0, 0.105, 0.001]);
  put(f, cbox(0.05, 0.15, 0.008, 0.003), oak(), { at: [0, 0.07, -0.042], rot: [0.4, 0, 0] });
  // vase with plumes of dried grass
  const vx = -0.5, vz = -0.04;
  put(g, turned([[0.036, 0], [0.056, 0.02], [0.062, 0.055], [0.05, 0.095], [0.024, 0.125], [0.021, 0.15], [0.03, 0.168], [0.02, 0.16]], 14, [false, true], 70), denim, { at: [vx, H, vz] });
  [[0, 0.02, 0.33], [1.2, 0.16, 0.29], [2.6, 0.2, 0.25], [3.9, 0.17, 0.3], [5.2, 0.22, 0.24]].forEach(([a, tilt, l], i) => {
    const s = new THREE.Group(); s.position.set(vx, H + 0.14, vz); s.rotation.set(tilt! * Math.cos(a!), 0, -tilt! * Math.sin(a!)); g.add(s);
    put(s, cyl(0.0028, 0.0035, l! - 0.08, 4, true), oak(), { at: [0, (l! - 0.08) / 2, 0], shadow: false });
    put(s, plume(0.17 - i * 0.008, 0.021), cream(), { at: [0, l! - 0.1, 0] });
  });
  // books lying beside it
  put(g, cbox(0.2, 0.03, 0.14, 0.006), blush, { at: [-0.24, H + 0.015, -0.01], rot: [0, 0.12, 0] }); put(g, cbox(0.17, 0.026, 0.125, 0.006), denim, { at: [-0.245, H + 0.043, -0.01], rot: [0, -0.1, 0] });
  mergeStatic(open!); mergeStatic(g);
  return piece("dresser", g, { footprint: [W, D], height: H + 0.54, anchors: [{ name: "use", at: [-0.34, 0, 0.62], facing: PI, pose: "stand", approach: [-0.34, 0.66] }] }, (k) => { open!.position.z = clamp01(k) * 0.23; });
}
/** Feathery head of a dried grass, growing up from y = 0. */
const plume = (l: number, r: number) => loft([[0.15, 0], [0.8, 0.2], [1, 0.45], [0.6, 0.78], [0.05, 1]].map(([q, u]) => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU; return [Math.sin(a) * r * q! + u! * u! * 0.02, u! * l, Math.cos(a) * r * q!] as P3; })), [false, false], 90);

/* ------------------------------------------------------------------ vanity table */
export function buildVanityTable(): Piece {
  const g = new THREE.Group(), H = 0.66, W = 0.98, D = 0.42, zt = -0.25, brass = mat("brass", "metal"), blush = mat("blush", "fabric");
  put(g, board(W, D, 0.19, 0.032, 0.012, 6), oak(), { at: [0, H - 0.032, zt] });
  for (const s of [-1, 1]) {
    put(g, cbox(0.25, 0.115, 0.32, 0.014), oak(), { at: [s * 0.315, H - 0.088, zt] });
    put(g, face(0.225, 0.092, 0.022, [[0, 0], [0, 0.007], [0.005, 0.014], [0.02, 0.019]], 2, 70), cream(), { at: [s * 0.315, H - 0.088, zt + 0.158] });
    put(g, stud(0.013), brass, { at: [s * 0.315, H - 0.088, zt + 0.176] });
    for (const z of [-1, 1]) put(g, post(H - 0.135, 0.023, 0.014, s * 0.045, z * 0.03), oak(), { at: [s * 0.375, 0, zt + z * 0.115] });
  }
  // mirror: brass stem, oak ring, two round ears
  const R = 0.235, my = H + 0.075 + R, mz = zt - 0.06, mir = new THREE.Group(); mir.position.set(0, my, mz); mir.rotation.x = -0.07; g.add(mir);
  put(g, turned([[0.105, 0], [0.105, 0.012], [0.095, 0.018], [0.02, 0.022]], 16, [false, true], 50), oak(), { at: [0, H, mz + 0.005] });
  put(g, cyl(0.011, 0.011, 0.09, 8, true), brass, { at: [0, H + 0.055, mz] });
  put(mir, turned([[R + 0.004, -0.014], [R + 0.018, -0.004], [R + 0.018, 0.008], [R + 0.008, 0.016], [R - 0.006, 0.014], [R - 0.01, 0.004]], 32, [true, false], 60).clone().rotateX(PI / 2), oak());
  for (const s of [-1, 1]) {
    const a = s * 0.72, d = R + 0.052, x = Math.sin(a) * d, y = Math.cos(a) * d;
    put(mir, turned([[0.062, -0.012], [0.07, -0.004], [0.07, 0.004], [0.062, 0.011]], 16, [true, true], 60).clone().rotateX(PI / 2), oak(), { at: [x, y, -0.001] });
    flat(mir, round(0.045), blush, [x, y, 0.0115], 5);
  }
  const mm = mat("glass", "satin").clone(); mm.name = "vanity-mirror"; mm.roughness = 0.08; mm.metalness = 0.3;
  put(mir, new THREE.CircleGeometry(R - 0.004, 32), mm, { at: [0, 0, 0.007], name: "mv-mirror", shadow: false });
  for (const [x, w] of [[-0.06, 0.036], [-0.015, 0.012]] as P2[]) { const l = Math.sqrt((R - 0.05) ** 2 - x * x) * 1.5; flat(mir, rrect(w, l, w / 2), cream(), [x * 0.8, 0.02, 0.0085], 3, [0, 0, -0.6]); }
  // bottles, jar, brush, tray
  const at = (x: number, z: number): P3 => [x, H, zt + z];
  put(g, form(0.2, 0.12, 0.055, [[0.008, 0], [0, 0.006], [0.002, 0.011], [0.01, 0.007]], 3, [false, true], 40), brass, { at: at(0.3, -0.03), rot: [0, -0.2, 0] });
  put(g, form(0.05, 0.034, 0.014, [[0, 0], [0, 0.05], [0.008, 0.06]], 2, [false, true], 50), blush, { at: [0.265, H + 0.007, zt - 0.035], rot: [0, 0.1, 0] }); put(g, dot(0.0115, 0.024, 0.004, 8), brass, { at: [0.265, H + 0.066, zt - 0.035] });
  put(g, turned([[0.019, 0], [0.021, 0.06], [0.01, 0.075], [0.01, 0.096]], 9, [false, true], 50), cream(), { at: [0.325, H + 0.007, zt - 0.045] });
  put(g, turned([[0.022, 0], [0.024, 0.024], [0.02, 0.031], [0.006, 0.034]], 10, [false, true], 50), blush, { at: [0.345, H + 0.007, zt + 0.005] });
  put(g, turned([[0.034, 0], [0.037, 0.055], [0.033, 0.055], [0.031, 0.045]], 10, [false, true], 50), cream(), { at: at(-0.33, -0.05) });
  [[0.02, 0.1], [-0.18, 0.09], [0.2, 0.105]].forEach(([t, l], i) => { const b = new THREE.Group(); b.position.set(-0.33 + (i - 1) * 0.008, H + 0.04, zt - 0.05); b.rotation.z = t!; g.add(b); put(b, cyl(0.004, 0.004, l!, 5, true), oak(), { at: [0, l! / 2, 0], shadow: false }); put(b, turned([[0.004, 0], [0.012, 0.018], [0.002, 0.036]], 6, [false, false], 90), i ? blush : cream(), { at: [0, l! - 0.004, 0], shadow: false }); });
  put(g, turned([[0.032, 0], [0.033, 0.012], [0.026, 0.018]], 12, [false, true], 50).clone().scale(1, 1, 0.8), blush, { at: at(-0.2, 0.1) }); put(g, cbox(0.1, 0.012, 0.018, 0.005), oak(), { at: [-0.135, H + 0.007, zt + 0.115], rot: [0, -0.2, 0] });
  // stool
  const sz = 0.225;
  put(g, turned([[0.17, 0.285], [0.195, 0.3], [0.205, 0.335], [0.198, 0.37], [0.17, 0.392], [0.09, 0.402]], 22, [true, true], 80), blush, { at: [0, 0, sz] });
  put(g, turned([[0.165, 0.262], [0.175, 0.27], [0.175, 0.288]], 20, [true, false], 50), oak(), { at: [0, 0, sz] });
  for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; put(g, post(0.27, 0.021, 0.014, 0.035, 0), oak(), { at: [Math.sin(a) * 0.12, 0, sz + Math.cos(a) * 0.12], rot: [0, a - PI / 2, 0] }); }
  mergeStatic(g);
  const p = piece("vanityTable", g, { footprint: [1, 0.92], height: my + R + 0.09, anchors: [{ name: "sit", at: [0, 0.4, 0.2], facing: PI, pose: "sit", approach: [0.0, 0.82] }] });
  p.userData.mirrorMaterial = mm;
  return p;
}

/* ------------------------------------------------------------------ window seat */
export function buildWindowSeat(width = 1.8): Piece {
  const g = new THREE.Group(), D = 0.58, T = 0.04, W = width - 2 * T, y1 = 0.275, sage = mat("sage", "fabric");
  put(g, box(W - 0.02, 0.06, D - 0.12), oak(), { at: [0, 0.03, -0.02] });
  put(g, cbox(W + 0.02, y1 - 0.05, D - 0.04, 0.008), cream(), { at: [0, (0.05 + y1) / 2, -0.01] });
  // ends: low rounded cheeks
  const cheek = () => { const s = new THREE.Shape(), a = D / 2, h = 0.53; s.moveTo(-a + 0.02, 0); s.lineTo(a - 0.03, 0); s.lineTo(a - 0.01, 0.02); s.lineTo(a, 0.36); s.bezierCurveTo(a, h - 0.03, a - 0.07, h, a - 0.16, h); s.lineTo(-a + 0.05, h); s.quadraticCurveTo(-a, h, -a, h - 0.05); s.lineTo(-a, 0.02); s.lineTo(-a + 0.02, 0); return s; };
  for (const s of [-1, 1]) put(g, slab(cheek(), T, 0.013, 4, 2), oak(), { at: [s * (width / 2 - T / 2), 0, 0], rot: [0, -PI / 2, 0] });
  const n = Math.max(2, Math.round(W / 0.6)), fw = W / n;
  for (let i = 0; i < n; i++) { const x = -W / 2 + fw * (i + 0.5); put(g, face(fw - 0.022, 0.172, 0.03, [[0, 0], [0, 0.009], [0.006, 0.019], [0.02, 0.025], [0.046, 0.028]], 2, 70), cream(), { at: [x, 0.158, D / 2 - 0.032] }); put(g, stud(0.017), oak(), { at: [x, 0.158, D / 2 - 0.006] }); }
  // two thick seat cushions with piping
  const cw = W / 2 - 0.018, cd = D - 0.03, rows: P2[] = [[0.02, 0], [0.002, 0.018], [0, 0.03], [0, 0.088], [0.012, 0.11], [0.04, 0.122], [0.12, 0.127]];
  for (const s of [-1, 1]) {
    put(g, form(cw, cd, 0.06, rows, 3, [false, true], 80), sage, { at: [s * W / 4, y1, 0.006] });
    const line = rprofile(cw + 0.004, cd + 0.004, 0.062, 3).map(([x, z]) => [x, 0, z] as P3);
    put(g, tube(line, 0.0075, { seg: 34, radial: 4, closed: true, tension: 0 }), cream(), { at: [s * W / 4, y1 + 0.099, 0.006], shadow: false });
  }
  // one pillow for each of them, propped in the corners
  prop(g, pillow(0.42, 0.2, 0.42, 0.045), mat("denim", "fabric"), [-W / 2 + 0.215, 0.583, -0.15], 1.22, 0.3, 0.05);
  prop(g, pillow(0.42, 0.2, 0.42, 0.045), mat("blush", "fabric"), [W / 2 - 0.215, 0.583, -0.15], 1.22, -0.3, -0.05);
  mergeStatic(g);
  const q = Math.min(0.42, W / 4);
  return piece("windowSeat", g, {
    footprint: [width, D], height: 0.76,
    anchors: [
      { name: "seat-left", at: [-q, 0.4, 0.07], facing: 0, pose: "sit", approach: [-q, 0.66] },
      { name: "seat-right", at: [q, 0.4, 0.07], facing: 0, pose: "sit", approach: [q, 0.66] },
      { name: "cat", at: [0, 0.4, -0.02], facing: 0, pose: "sleep", approach: [0, 0.66] },
    ],
  });
}

/* ------------------------------------------------------------------ reading chair */
export function buildReadingChair(color: ColorName = "cream"): Piece {
  const g = new THREE.Group(), wool = mat(color, "fabric"), acc = mat(color === "sage" ? "cream" : "sage", "fabric"), zc = -0.285, ch = new THREE.Group(); ch.position.z = zc; g.add(ch);
  // the back wraps round into the arms: centre line = a U, open to the front
  const r = 0.27, hw = 0.375, arm = 0.34, back = -0.36, path: { x: number; z: number; nx: number; nz: number }[] = [];
  const zA = back + r, arc = 7, st = 5;
  for (let i = 0; i < st; i++) path.push({ x: -hw, z: lerp(arm, zA, [0, 0.03, 0.12, 0.35, 0.68][i]!), nx: -1, nz: 0 });
  for (let i = 0; i <= arc; i++) { const a = (i / arc) * PI / 2; path.push({ x: -hw + r - Math.cos(a) * r, z: zA - Math.sin(a) * r, nx: -Math.cos(a), nz: -Math.sin(a) }); }
  const full = [...path, { x: 0, z: back, nx: 0, nz: -1 }, ...path.slice().reverse().map((p) => ({ ...p, x: -p.x, nx: -p.nx }))], N = full.length;
  let len = 0; const S = full.map((p, i) => (len += i ? Math.hypot(p.x - full[i - 1]!.x, p.z - full[i - 1]!.z) : 0));
  const rings = full.map((p, i) => {
    const u = S[i]! / len, e = Math.min(u, 1 - u) * len, cap = e >= 0.09 ? 1 : Math.sqrt(Math.max(0.02, 1 - (1 - e / 0.09) ** 2)), b = Math.pow(0.5 - 0.5 * Math.cos(clamp01((Math.min(u, 1 - u) * 2 - 0.3) / 0.52) * PI), 1);
    const y0 = 0.13, y1 = lerp(0.565, 0.97, b), th = lerp(0.18, 0.165, b) * (0.35 + 0.65 * cap), hh = (y1 - y0) * (0.86 + 0.14 * cap);
    return rprofile(th, hh, th * 0.49, 3).map(([x, y]) => { const yy = y0 + hh / 2 + y, lean = Math.max(0, yy - 0.36) * 0.2 * b; return [p.x + p.nx * (x + lean), yy, p.z + p.nz * (x + lean)] as P3; });
  });
  put(ch, loft(rings, [true, true], 90), wool);
  put(ch, form(0.62, 0.7, 0.08, [[0.03, 0.13], [0, 0.155], [0, 0.27]], 2, [true, false], 70), wool, { at: [0, 0, 0.005] });
  // seat cushion comes out a little over the front, back cushion fills the hollow
  put(ch, form(0.585, 0.7, 0.13, [[0.04, 0.24], [0.006, 0.262], [0, 0.3], [0.004, 0.345], [0.026, 0.383], [0.07, 0.403], [0.17, 0.412]], 4, [false, true], 90, ([x, y, z]) => [x * (z > 0.2 ? 1 + (z - 0.2) * 0.16 : 1), y, z]), wool, { at: [0, 0, 0.055] });
  put(ch, form(0.545, 0.54, 0.2, [[0.03, -0.08], [0, -0.02], [0, 0.03], [0.018, 0.074], [0.055, 0.102], [0.13, 0.122]], 5, [false, true], 90), wool, { at: [0, 0.67, -0.225], rot: [1.29, 0, 0] });
  prop(ch, pillow(0.42, 0.17, 0.27), acc, [0.02, 0.515, -0.07], 1.14, 0, 0.05);
  for (const sx of [-1, 1]) for (const z of [-0.3, 0.29]) put(ch, post(0.16, 0.034, 0.022, sx * 0.02, Math.sign(z) * 0.02), oak(), { at: [sx * 0.31, 0, z] });
  // throw over the arm with a fringe
  const th = new THREE.Group(); th.position.set(0.377, 0.47, 0.175); th.rotation.y = PI / 2; ch.add(th);
  const dr = { r: 0.094, wave: 0.008, waves: 3, nx: 6, nz: 11, th: 0.016 };
  put(th, drape(0.25, 0.34, 0.235, dr), acc);
  for (let i = 0; i < 9; i++) put(th, box(0.011, 0.042, 0.005), acc, { at: [-0.111 + i * 0.0278, -0.34 + 0.137, 0.1015 + 0.005 * Math.sin(i * 1.05 + 0.7)], shadow: false });
  // footstool
  const fz = 0.595, fx = 0.03;
  put(g, turned([[0.17, 0.1], [0.215, 0.115], [0.24, 0.16], [0.245, 0.22], [0.232, 0.275], [0.195, 0.31], [0.1, 0.324]], 22, [true, true], 90), wool, { at: [fx, 0, fz] });
  put(g, tube(Array.from({ length: 14 }, (_, i) => [Math.sin((i / 14) * TAU) * 0.228, 0.282, Math.cos((i / 14) * TAU) * 0.228] as P3), 0.008, { seg: 26, radial: 4, closed: true }), acc, { at: [fx, 0, fz], shadow: false });
  for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; put(g, post(0.12, 0.026, 0.018, 0.02, 0), oak(), { at: [fx + Math.sin(a) * 0.15, 0, fz + Math.cos(a) * 0.15], rot: [0, a - PI / 2, 0] }); }
  mergeStatic(g);
  return piece("readingChair", g, { footprint: [0.98, 1.68], height: 0.98, anchors: [{ name: "seat", at: [0, 0.4, zc + 0.08], facing: 0, pose: "sit", approach: [-0.84, 0.28] }] });
}

/* ------------------------------------------------------------------ room divider */
export function buildRoomDivider(): Piece {
  const g = new THREE.Group(), w = 0.6, a = 0.36, sage = mat("sage", "fabric"), cane = mat("sand", "matte"), sx = Math.cos(a) * w, dz = Math.sin(a) * w;
  [[-sx, 1.4, -1], [0, 1.52, 1], [sx, 1.4, -1]].forEach(([x, h, s]) => {
    const p = new THREE.Group(); p.position.set(x!, 0, 0); p.rotation.y = -s! * a; g.add(p);
    const t = 0.036, b = 0.09, mid = 0.52, W = w - 0.012, iw = W - 2 * t, o = new THREE.Shape(archPts(W, h! - 0.05, W / 2, 12).map((v) => new THREE.Vector2(v.x, v.y + 0.05)));
    const top = archPts(iw, h! - mid - t - t, iw / 2, 10).map((v) => new THREE.Vector2(v.x, v.y + mid + t)); // opening above the middle rail
    o.holes.push(new THREE.Path(top.slice().reverse())); o.holes.push(new THREE.Path(rrect(iw, mid - b, 0.01).getPoints(1).reverse().map((v) => new THREE.Vector2(v.x, v.y + (mid + b) / 2))));
    put(p, slab(o, 0.034, 0.01, 1, 1), oak());
    put(p, cbox(iw + 0.02, mid - b + 0.02, 0.016, 0.004), sage, { at: [0, (mid + b) / 2, 0] });
    put(p, lattice(top, 0.052, 0.0115), cane);
    for (const q of [-1, 1]) put(p, cbox(0.05, 0.055, 0.034, 0.008), oak(), { at: [q * (W / 2 - 0.05), 0.027, 0] });
  });
  const brass = mat("brass", "metal");
  for (const [x, z] of [[-sx / 2, -dz / 2], [sx / 2, dz / 2]] as P2[]) for (const y of [0.3, 0.98]) put(g, cyl(0.011, 0.011, 0.07, 8), brass, { at: [x, y, z] });
  mergeStatic(g);
  return piece("roomDivider", g, { footprint: [sx * 3 + 0.02, dz + 0.06], height: 1.52, anchors: [] });
}
/** Open cane weave filling a convex outline: flat strips both ways, seen from both sides, 4 triangles each. */
function lattice(poly: THREE.Vector2[], step: number, w: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (const [k, dir] of [new THREE.Vector2(0.62, 1).normalize(), new THREE.Vector2(-0.62, 1).normalize(), new THREE.Vector2(1, 0)].entries()) {
    const n = new THREE.Vector2(-dir.y, dir.x), cs = poly.map((p) => p.dot(n)), lo = Math.min(...cs), hi = Math.max(...cs), st = k === 2 ? step * 1.62 : step * 1.0;
    for (let c = lo + st / 2; c < hi; c += st) {
      const hit: number[] = [];
      poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]!, a = p.dot(n) - c, b = q.dot(n) - c; if (a * b < 0) hit.push(p.clone().lerp(q, a / (a - b)).dot(dir)); });
      if (hit.length < 2) continue;
      const [s0, s1] = [Math.min(...hit) - 0.002, Math.max(...hit) + 0.002], at = (s: number, o: number, z: number): P3 => [n.x * (c + o) + dir.x * s, n.y * (c + o) + dir.y * s, z], z = (k - 1) * 0.0022;
      for (const f of [1, -1]) { const q = [at(s0, -w / 2, z + f * 0.0008), at(s1, -w / 2, z + f * 0.0008), at(s1, w / 2, z + f * 0.0008), at(s0, w / 2, z + f * 0.0008)], up = (q[1]![0] - q[0]![0]) * (q[2]![1] - q[0]![1]) - (q[1]![1] - q[0]![1]) * (q[2]![0] - q[0]![0]) > 0; for (const i of up === f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(...q[i]!); nor.push(0, 0, f); } }
    }
  }
  return geom(pos, nor);
}

/* ------------------------------------------------------------------ luggage rack */
export function buildLuggageRack(): Piece {
  const g = new THREE.Group(), denim = mat("denim", "satin"), blush = mat("blush", "fabric"), straw = mat("sand", "matte"), H = 0.43, xs = 0.27, zs = 0.2;
  const bar = (a: P3, b: P3, r = 0.0135) => { const p = V(...a), q = V(...b), m = put(g, cyl(r, r, p.distanceTo(q), 8, true), oak(), { at: p.clone().add(q).multiplyScalar(0.5).toArray() as P3 }); m.quaternion.setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize()); };
  for (const s of [-1, 1]) { bar([s * xs, 0, zs + 0.01], [s * xs, H, -zs], 0.0145); bar([s * (xs - 0.03), 0, -zs - 0.01], [s * (xs - 0.03), H, zs], 0.0145); bar([-xs - 0.055, H, s * zs], [xs + 0.055, H, s * zs], 0.017); bar([-xs, 0.09, s * 0.125], [xs, 0.09, s * 0.125], 0.011); }
  for (const s of [-1, 1]) for (const e of [-1, 1]) put(g, dot(0.017, 0.012, 0.006, 8), oak(), { at: [e * (xs + 0.055), H, s * zs], rot: [0, 0, -e * PI / 2] });
  for (const x of [-0.19, 0, 0.19]) put(g, cbox(0.07, 0.01, zs * 2 + 0.03, 0.004), denim, { at: [x, H + 0.014, 0] });
  // suitcase: open shell, lid leaning back on its hinge
  const w = 0.7, d = 0.45, y = H + 0.02, r = 0.075, h = 0.15;
  put(g, form(w, d, r, [[0.022, 0], [0.004, 0.012], [0, 0.03], [0, h - 0.004], [0.006, h], [0.014, h]], 3, [true, false], 60), denim, { at: [0, y, 0] });
  put(g, loft([[0.014, h], [0.016, 0.05]].map(([i, yy]) => rprofile(w - 2 * i!, d - 2 * i!, r - i!, 3).map(([x, z]) => [x, yy!, z] as P3)), [false, true], 40, true), cream(), { at: [0, y, 0], shadow: false });
  const lid = new THREE.Group(); lid.position.set(0, y + h + 0.004, -d / 2 + 0.004); lid.rotation.x = -1.87; g.add(lid); // rotated: its opening faces the room
  const lh = 0.085, lz = d / 2;
  put(lid, form(w, d, r, [[0.014, 0], [0.006, 0], [0, 0.004], [0, lh - 0.03], [0.006, lh - 0.012], [0.024, lh]], 3, [false, true], 60), denim, { at: [0, 0, lz] });
  put(lid, loft([[0.014, 0], [0.016, lh - 0.02]].map(([i, yy]) => rprofile(w - 2 * i!, d - 2 * i!, r - i!, 3).map(([x, z]) => [x, yy!, z] as P3)), [false, true], 40, true), cream(), { at: [0, 0, lz], shadow: false });
  put(lid, cbox(w - 0.09, 0.012, d * 0.42, 0.005), blush, { at: [0, lh - 0.024, lz + 0.09 - d * 0.3 + 0.01], shadow: false }); // pocket
  put(lid, cbox(w - 0.085, 0.014, 0.018, 0.005), oak(), { at: [0, lh - 0.027, lz + 0.105 - d * 0.1], shadow: false });
  // leather trim: handle in front, corner patches, two straps
  put(g, tube([[-0.075, 0.075, 0], [-0.066, 0.05, 0.026], [0, 0.044, 0.034], [0.066, 0.05, 0.026], [0.075, 0.075, 0]], 0.0095, { seg: 10, radial: 6 }), oak(), { at: [0, y + 0.03, d / 2] });
  for (const s of [-1, 1]) { put(g, cbox(0.036, h - 0.02, 0.01, 0.004), oak(), { at: [s * 0.2, y + h / 2, d / 2 + 0.001] }); put(lid, cbox(0.036, 0.01, d - 0.03, 0.004), oak(), { at: [s * 0.2, lh, lz] }); put(g, cbox(0.024, 0.024, 0.016, 0.005), straw, { at: [s * 0.2, y + h - 0.03, d / 2 + 0.006] }); }
  // clothes in two neat rows
  const f = y + 0.072;
  const pile = (x: number, z: number, pw: number, pd: number, cs: [THREE.Material, number][], ry = 0) => { let q = f; cs.forEach(([m, n]) => { put(g, folded(pw, n * 0.036, pd, n, 2), m, { at: [x, q, z], rot: [0, ry, 0] }); q += n * 0.036; }); };
  pile(-0.21, 0.02, 0.2, 0.33, [[denim, 1], [cream(), 2]]); pile(0.02, 0.09, 0.21, 0.19, [[cream(), 1], [blush, 2]]); pile(0.02, -0.11, 0.21, 0.17, [[cream(), 2], [denim, 1]]); pile(0.235, 0.03, 0.17, 0.33, [[blush, 1], [denim, 1]]);
  // straw hat with a ribbon, set down on the right-hand pile
  const hat = new THREE.Group(); hat.position.set(0.205, f + 0.089, 0.03); hat.rotation.set(0.05, 0.3, -0.03); g.add(hat);
  put(hat, warp(turned([[0.165, 0], [0.17, 0.004], [0.165, 0.009], [0.092, 0.012], [0.084, 0.05], [0.074, 0.076], [0.05, 0.088], [0.015, 0.084]], 20, [true, true], 60), (v) => { const q = Math.hypot(v.x, v.z); if (q > 0.12) v.y += 0.012 * Math.sin(Math.atan2(v.x, v.z) * 2 + 0.6); }, 60), straw);
  put(hat, turned([[0.0945, 0.0125], [0.0905, 0.034]], 20, [false, false], 90), blush, { shadow: false });
  mergeStatic(g);
  for (const c of g.children) c.position.z += 0.08; // the open lid reaches back: centre rack and lid together
  return piece("luggageRack", g, { footprint: [0.76, 0.7], height: 1.04, anchors: [] });
}

/* ------------------------------------------------------------------ console table */
export function buildConsoleTable(): Piece {
  const g = new THREE.Group(), W = 1.2, D = 0.35, H = 0.8, straw = mat("sand", "matte"), sage = mat("sage", "gloss");
  put(g, board(W, D, D / 2, 0.032, 0.012, 6), oak(), { at: [0, H - 0.032, 0] });
  put(g, board(W - 0.08, D - 0.05, 0.14, 0.024, 0.008, 4), oak(), { at: [0, 0.158, 0] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, post(H - 0.03, 0.021, 0.014, sx * 0.012, sz * 0.006), oak(), { at: [sx * (W / 2 - 0.13), 0, sz * 0.115] });
  put(g, cbox(0.56, 0.085, 0.27, 0.012), oak(), { at: [0, H - 0.072, 0] }); put(g, face(0.53, 0.064, 0.02, [[0, 0], [0, 0.007], [0.005, 0.014], [0.018, 0.019]], 2, 70), cream(), { at: [0, H - 0.073, 0.133] }); put(g, stud(0.013), oak(), { at: [0, H - 0.073, 0.151] });
  // two lined baskets on the shelf
  for (const s of [-1, 1]) {
    const b = new THREE.Group(); b.position.set(s * 0.235, 0.182, 0); g.add(b);
    put(b, coils(0.4, 0.27, 0.08, 0.17, 4, 0.022, 3, 0.016, false), straw);
    put(b, form(0.418, 0.288, 0.088, [[0.006, 0.155], [0, 0.16], [0.0, 0.204], [0.01, 0.217], [0.028, 0.213], [0.036, 0.14]], 3, [false, true], 60), cream());
    for (const e of [-1, 1]) put(b, tube([[e * 0.2, 0.2, -0.045], [e * 0.216, 0.25, -0.036], [e * 0.216, 0.25, 0.036], [e * 0.2, 0.2, 0.045]], 0.0085, { seg: 6, radial: 4 }), straw);
  }
  put(g, folded(0.27, 0.1, 0.17, 2), sage, { at: [-0.235, 0.182 + 0.135, 0] });
  // lamp: ribbed ceramic foot, pleated shade
  const lx = -0.36, lampMaterial = new THREE.MeshStandardMaterial({ color: C.glowWarm, emissive: C.glowWarm, emissiveIntensity: 0, roughness: 0.6 }); lampMaterial.name = "console-lamp";
  put(g, turned([[0.05, 0], [0.056, 0.008], [0.05, 0.02], [0.074, 0.06], [0.08, 0.1], [0.066, 0.14], [0.03, 0.17], [0.02, 0.18], [0.02, 0.2]], 16, [false, true], 70), sage, { at: [lx, H, 0] });
  put(g, cyl(0.007, 0.007, 0.08, 6, true), oak(), { at: [lx, H + 0.23, 0] });
  const pl = 24, shade = [[0.142, 0.19], [0.144, 0.194], [0.082, 0.36], [0.076, 0.36], [0.07, 0.345]].map(([q, y], j) => Array.from({ length: pl }, (_, i) => { const a = (i / pl) * TAU, k = q! * (j < 4 && i % 2 ? 0.945 : 1); return [Math.sin(a) * k, y!, Math.cos(a) * k] as P3; }));
  put(g, loft(shade, [false, true], 20), lampMaterial, { at: [lx, H, 0] });
  // bowl with cat ears for the keys
  const bx = 0.33;
  const ear = (j: number, i: number) => (j > 2 && j < 6 && (i === 2 || i === 22) ? (j === 5 ? 0.03 : 0.042) : 0);
  put(g, loft([[0.05, 0], [0.056, 0.008], [0.102, 0.032], [0.126, 0.064], [0.122, 0.07], [0.115, 0.064], [0.09, 0.034], [0.045, 0.02]].map(([q, y], j) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU, e = ear(j, i); return [Math.sin(a) * (q! + e * 0.25), y! + e, Math.cos(a) * (q! + e * 0.25)] as P3; })), [false, true], 62), cream(), { at: [bx, H, 0] });
  [[0.03, 0.02, 0.026], [-0.03, 0.03, 0.024], [0, -0.032, 0.027]].forEach(([x, z, r], i) => put(g, turned([[r! * 0.6, -r! * 0.8], [r!, 0], [r! * 0.6, r! * 0.8]], 8, [false, true], 100), i ? sage : straw, { at: [bx + x!, H + 0.045, z!] }));
  mergeStatic(g);
  const p = piece("consoleTable", g, { footprint: [W, D], height: H + 0.36, anchors: [{ name: "use", at: [0.2, 0, 0.52], facing: PI, pose: "stand", approach: [0.2, 0.56] }] }, (k) => { lampMaterial.emissiveIntensity = clamp01(k) * 0.8; });
  p.userData.lampMaterial = lampMaterial; p.userData.lampAt = [lx, H + 0.27, 0];
  return p;
}

/* ------------------------------------------------------------------ rugs */
export function buildRunnerRug(length = 2.6, color: ColorName = "denim"): Piece {
  const g = new THREE.Group(), W = 0.8, L = length - 0.12, field = mat(color, "fabric"), pale = cream();
  put(g, slab(rrect(W, L, 0.02), 0.014, 0.005, 2, 1), pale, { at: [0, 0.007, 0], rot: FLAT, shadow: false });
  put(g, slab(rrect(W - 0.1, L - 0.1, 0.014), 0.008, 0.003, 1, 1), field, { at: [0, 0.0145, 0], rot: FLAT, shadow: false });
  const y = 0.0215, lay = (s: THREE.Shape, m: THREE.Material, x: number, z: number) => put(g, new THREE.ShapeGeometry(s, 2), m, { at: [x, y, z], rot: FLAT, shadow: false });
  const line = rrect(W - 0.2, L - 0.2, 0.01); line.holes.push(new THREE.Path(rrect(W - 0.226, L - 0.226, 0.006).getPoints(1).reverse())); lay(line, pale, 0, 0);
  // a loose row of lozenges down the middle
  const n = Math.max(1, Math.round((L - 0.4) / 0.42)), st = (L - 0.4) / n, loz = (a: number, b: number) => new THREE.Shape([new THREE.Vector2(0, -b), new THREE.Vector2(a, 0), new THREE.Vector2(0, b), new THREE.Vector2(-a, 0)]);
  for (let i = 0; i < n; i++) { const z = -((n - 1) / 2) * st + i * st, o = loz(0.115, 0.15); o.holes.push(new THREE.Path(loz(0.078, 0.102).getPoints().reverse())); lay(o, pale, 0, z); lay(loz(0.03, 0.04), pale, 0, z); }
  // fringe
  const f: number[] = [], m = 27;
  for (const e of [-1, 1]) for (let i = 0; i < m; i++) { const x = -W / 2 + ((i + 0.5) * W) / m, z0 = e * (L / 2 - 0.004), z1 = e * (L / 2 + 0.052 + rnd(i, e) * 0.01), k = (rnd(i, e + 5) - 0.5) * 0.02, a: P3[] = [[x - 0.0085, 0.011, z0], [x + 0.0085, 0.011, z0], [x + 0.006 + k, 0.004, z1], [x - 0.006 + k, 0.004, z1]]; for (const j of e > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) f.push(...a[j]!); }
  put(g, geom(f), pale, { shadow: false });
  mergeStatic(g);
  return piece("runnerRug", g, { footprint: [0, 0], height: 0.022, anchors: [] });
}
export function buildRoundRug(radius = 1.2, color: ColorName = "cream"): Piece {
  const g = new THREE.Group(), waves = 16, seg = waves * 4, pos: number[] = [], idx: number[] = [];
  // rows: [share of the radius, height, how strongly the edge ripples]; a sheared groove sets off the border
  const rows: [number, number, number][] = [[0, 0.03, 0], [0.75, 0.03, 0], [0.775, 0.03, 0.05], [0.795, 0.013, 0.1], [0.815, 0.03, 0.15], [0.95, 0.03, 0.7], [0.99, 0.019, 1], [1, 0, 1]];
  rows.forEach(([r, y, k]) => { for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU, c = Math.cos(a * waves), q = radius * (r * (1 - 0.021 * k) + 0.021 * k * c); pos.push(Math.sin(a) * q, y * (k > 0.5 ? 1 + 0.16 * c * k : 1), Math.cos(a) * q); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; if (j) idx.push(a, c, b); idx.push(b, c, d); }
  put(g, geom(pos, undefined, idx), mat(color, "fabric"), { shadow: false });
  mergeStatic(g);
  return piece("roundRug", g, { footprint: [0, 0], height: 0.03, anchors: [] });
}
