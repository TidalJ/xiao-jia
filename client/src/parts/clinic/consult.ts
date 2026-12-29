/* Consultation room 問診房: sky + oak + porcelain.
   buildDoctorDesk, buildDoctorChair, buildPatientChair, buildBpMonitor, buildBpCuff, buildExamCouch, buildStepStool,
   buildConsultSink, buildEyeChart, buildLightbox, buildHeightScale. three.js only, no CC0 models. */
import * as THREE from "three";
import { C, mat, put, mergeStatic, piece, type Anchor, type Piece } from "../shared/kit";
import { fit, cyl, sph, caps, lathe } from "./fit";

/* ------------------------------------------------------------------ shapes */
type V3 = [number, number, number];
const memos = new Map<string, THREE.BufferGeometry>();
const memo = <T extends THREE.BufferGeometry>(k: string, f: () => T): T => {
  let g = memos.get(k) as T | undefined;
  if (!g) memos.set(k, (g = f()));
  return g;
};
/** One step of a side profile, bottom to top: [inset from the outline, y, normal out, normal up]. */
type Ring = [number, number, number?, number?];

/** Rounded-rectangle outline (seen from above, corner radius R) pulled along a side profile. Smooth normals, flat caps. */
function loft(w: number, d: number, R: number, rings: Ring[], cs = 5, capBottom = true, capTop = true): THREE.BufferGeometry {
  cs = fit(R, cs, Math.PI / 2);
  const n = 4 * (cs + 1), pos: number[] = [], nor: number[] = [], uv: number[] = [], ix: number[] = [];
  const outline = (inset: number) => {
    const r = Math.max(R - inset, 0.0005), cx = Math.max(w / 2 - inset - r, 0), cz = Math.max(d / 2 - inset - r, 0), out: [number, number, number, number][] = [];
    for (let q = 0; q < 4; q++) for (let i = 0; i <= cs; i++) {
      const a = ((q + i / cs) * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
      out.push([(q === 0 || q === 3 ? cx : -cx) + r * c, (q < 2 ? cz : -cz) + r * s, c, s]);
    }
    return out;
  };
  const norm = rings.map((p, i): [number, number] => {
    if (p[2] !== undefined) return [p[2], p[3]!];
    let x = 0, y = 0;
    for (const [a, b] of [[i - 1, i], [i, i + 1]] as const) {
      const A = rings[a], B = rings[b]; if (!A || !B) continue;
      const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (l < 1e-6) continue;
      x += dy / l; y += dx / l;
    }
    const l = Math.hypot(x, y) || 1; return [x / l, y / l];
  });
  const vert = (x: number, y: number, z: number, a: number, b: number, c: number) => { pos.push(x, y, z); nor.push(a, b, c); uv.push(x / w + 0.5, 0.5 - z / d); };
  rings.forEach((p, i) => { for (const [x, z, c, s] of outline(p[0])) vert(x, p[1], z, c * norm[i]![0], norm[i]![1], s * norm[i]![0]); });
  for (let i = 0; i < rings.length - 1; i++) {
    if (Math.abs(rings[i]![0] - rings[i + 1]![0]) + Math.abs(rings[i]![1] - rings[i + 1]![1]) < 1e-6) continue;
    for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), e = a + n, f = b + n; ix.push(a, e, b, b, e, f); }
  }
  const cap = (p: Ring, up: boolean) => {
    const at = pos.length / 3; for (const [x, z] of outline(p[0])) vert(x, p[1], z, 0, up ? 1 : -1, 0);
    for (let j = 1; j < n - 1; j++) up ? ix.push(at, at + j + 1, at + j) : ix.push(at, at + j, at + j + 1);
  };
  if (capBottom) cap(rings[0]!, false);
  if (capTop) cap(rings[rings.length - 1]!, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return g;
}
/** Quarter-round steps between two directions of the profile normal (radians: -90° down, 0 out, 90° up, 180° in). */
const arc = (cx: number, cy: number, r: number, from: number, to: number, most: number, seg = fit(r, most, to - from)): Ring[] =>
  Array.from({ length: seg + 1 }, (_, i) => { const a = from + ((to - from) * i) / seg; return [cx - r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)] as Ring; });
const Q = Math.PI / 2;

/** Board or body: outline corner R, soft edge e, underside at y = 0. */
const slab = (w: number, h: number, d: number, R = 0.05, e = 0.015, cs = 5, bs = 2) => memo(`s${[w, h, d, R, e, cs, bs]}`, () => {
  const r = Math.min(e, h / 2.01); return loft(w, d, Math.max(R, r), [...arc(r, r, r, -Q, 0, bs), ...arc(r, h - r, r, 0, Q, bs)], cs);
});
/** Like slab, for something that lies on or against a surface: no underside. */
const lid = (w: number, h: number, d: number, R = 0.05, e = 0.01, cs = 4, bs = 1) => memo(`l${[w, h, d, R, e, cs, bs]}`, () => {
  const r = Math.min(e, h * 0.95); return loft(w, d, Math.max(R, r), [[0, 0, 1, 0], ...arc(r, h - r, r, 0, Q, bs)], cs, false);
});
/** Flat little mark: a line, a tick. */
const bit = (w: number, h: number, d: number) => memo(`b${[w, h, d]}`, () => new THREE.BoxGeometry(w, h, d));
/** Cushion: bulging sides, a seam line round the middle and a crowned top. Underside at y = 0. */
const puff = (w: number, h: number, d: number, R = 0.1, crown = 0.25, cs = 5) => memo(`p${[w, h, d, R, crown, cs]}`, () => {
  const b = h * 0.42, t = h * (1 - crown), r = t - b, m = Math.min(w, d) * 0.5;
  return loft(w, d, R, [[b * 0.6, 0, 0, -1], [0, b * 0.75], [0.007, b], [0, b * 1.25], [r * 0.22, b + r * 0.68], [r * 0.85, t], [m * 0.6, h, 0, 1]], cs);
});
/** Open tray, picture frame, basket: wall thickness, inner floor height. */
const tray = (w: number, h: number, d: number, R: number, wall: number, floor: number, cs = 5) => memo(`t${[w, h, d, R, wall, floor, cs]}`, () => {
  const e = Math.min(0.012, h / 3), t = wall / 2;
  return loft(w, d, R, [...arc(e, e, e, -Q, 0, 1), ...arc(t, h - t, t, 0, Math.PI, 4), [wall, floor + 0.006, -1, 0], [wall + 0.006, floor, 0, 1]], cs);
});
/** Flat rounded picture facing +Z, uv 0..1. */
const sheet = (w: number, h: number, R: number) => memo(`f${[w, h, R]}`, () => loft(w, h, R, [[0, 0, 0, 1]], 5, false, true).rotateX(Q));
/** Horizontal board with a round hole (worktop round a basin). */
const holed = (w: number, h: number, d: number, R: number, e: number, hx: number, hz: number, hr: number) => memo(`h${[w, h, d, R, e, hx, hz, hr]}`, () => {
  const side = loft(w, d, R, [...arc(e, e, e, -Q, 0, 2), ...arc(e, h - e, e, 0, Q, 2)], 6, false, false);
  const p = side.getAttribute("position"), n = 4 * (fit(R, 6, Q) + 1), pts: THREE.Vector2[] = [], hole: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(p.getX(i), p.getZ(i)));
  for (let i = 0; i < 24; i++) hole.push(new THREE.Vector2(hx + hr * Math.cos((i / 24) * Math.PI * 2), hz + hr * Math.sin((i / 24) * Math.PI * 2)));
  const tri = THREE.ShapeUtils.triangulateShape(pts, [hole]), all = [...pts, ...hole];
  const pos = [...(p.array as Float32Array)], nor = [...(side.getAttribute("normal").array as Float32Array)], uv = [...(side.getAttribute("uv").array as Float32Array)], ix = [...side.getIndex()!.array];
  for (const up of [true, false]) {
    const at = pos.length / 3; for (const v of all) { pos.push(v.x, up ? h : 0, v.y); nor.push(0, up ? 1 : -1, 0); uv.push(0, 0); }
    for (const [a, b, c] of tri as [number, number, number][]) {
      const A = all[a]!, B = all[b]!, D = all[c]!, ccw = (B.y - A.y) * (D.x - A.x) - (B.x - A.x) * (D.y - A.y) > 0;
      ccw === up ? ix.push(at + a, at + b, at + c) : ix.push(at + a, at + c, at + b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return g;
});
/** Path point: x, y, z, half height, half thickness. */
type Pt = [number, number, number, number, number];
interface Sweep { steps: number; corner: number; sec?: number; pow?: number; ends?: number; up?: V3; bend?: (p: THREE.Vector3) => void }
/** Upholstered strip along a curve: chair backs, star-base arms, paper. `corner` rounds the two ends, `bend` moves every point afterwards. */
function sweep(key: string, pts: Pt[], o: Sweep) {
  return memo(`w${key}`, () => {
    const { steps, corner, sec = 12, pow = 3, ends = 3, up: ref = [0, 1, 0] } = o;
    const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, "centripetal"), L = path.getLength();
    const size = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[3], p[4], 0)), false, "catmullrom", 0.5);
    const rows: [number, number, number][] = [], t0 = corner / L; // place 0..1, height lost, thickness factor
    for (let i = 0; i < ends; i++) { const a = (i / ends) * Q; rows.push([t0 * (1 - Math.cos(a)), corner * (1 - Math.sin(a)), Math.sqrt(Math.sin(a))]); }
    const tail = rows.map(([u, x, y]): [number, number, number] => [1 - u, x, y]).reverse();
    for (let i = 0; i <= steps; i++) rows.push([t0 + ((1 - 2 * t0) * i) / steps, 0, 1]);
    rows.push(...tail);
    const pos: number[] = [], uv: number[] = [], ix: number[] = [], up = new THREE.Vector3(...ref), v = new THREE.Vector3();
    for (const [u, lost, thin] of rows) {
      const p = path.getPointAt(u), T = path.getTangentAt(u), S = T.clone().cross(up).normalize(), U = S.clone().cross(T).normalize(), z = size.getPoint(path.getUtoTmapping(u, 0));
      const a = Math.max(z.x - lost, 0.002), b = Math.max(z.y * thin, 0.0004);
      for (let j = 0; j < sec; j++) {
        const q = ((j + 0.5) / sec) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
        v.copy(p).addScaledVector(S, b * Math.sign(c) * Math.abs(c) ** (2 / pow)).addScaledVector(U, a * Math.sign(s) * Math.abs(s) ** (2 / pow));
        o.bend?.(v); pos.push(v.x, v.y, v.z); uv.push(u, j / sec);
      }
    }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < sec; j++) { const a = i * sec + j, b = i * sec + ((j + 1) % sec); ix.push(a, a + sec, b, b, a + sec, b + sec); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    return g;
  });
}
/** Bent tube through points. */
const tube = (pts: V3[], r: number, seg = 16, rs = 7) => memo(`u${pts}|${[r, seg, rs]}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), seg, r, rs, false));
/** Turned, tapered leg with a soft foot, from floor point a up to b. */
function leg(g: THREE.Object3D, a: V3, b: V3, foot: number, top: number, m: THREE.Material, seg = 12) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), h = +d.length().toFixed(4);
  const o = put(g, lathe([[0, 0], [foot * 0.7, 0], [foot, 0.014], [top, h]], seg), m, { at: a });
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}
/** Front (door, drawer, panel) standing upright; its face looks along +Z, or -Z with back = true. `at` = centre of its rear face, which stays open. */
const front = (g: THREE.Object3D, w: number, h: number, t: number, R: number, m: THREE.Material, at: V3, back = false, cs = 4, bs = 1) =>
  put(g, lid(w, t, h, R, Math.min(0.012, t * 0.8), cs, bs), m, { at, rot: [back ? -Q : Q, 0, 0], shadow: t > 0.015 });
/** Bar handle with two short feet, long axis along X (or Y). `at` on the face it is fixed to; faces +Z. */
function bar(g: THREE.Object3D, len: number, m: THREE.Material, at: V3, upright = false, yaw = 0) {
  const h = new THREE.Group(); h.position.set(...at); h.rotation.y = yaw; g.add(h);
  put(h, caps(0.0135, len, 2, 7), m, { at: [0, 0, 0.026], rot: [0, 0, upright ? 0 : Q] });
  for (const s of [-1, 1]) put(h, cyl(0.009, 0.011, 0.026, 6, true), m, { at: [upright ? 0 : (s * len) / 2.6, upright ? (s * len) / 2.6 : 0, 0.012], rot: [Q, 0, 0], shadow: false });
}
/** Castor: twin wheel under a round hood, on the floor at x, z. */
function castor(g: THREE.Object3D, x: number, z: number, yaw: number, r: number, m: THREE.Material, top: number, twin = true) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = yaw; g.add(c);
  for (const s of twin ? [-1, 1] : [0]) put(c, cyl(r, r, r * (twin ? 0.6 : 1.3), 10), m, { at: [s * r * 0.42, r, 0], rot: [0, 0, Q] });
  put(c, memo(`hood${r}`, () => new THREE.SphereGeometry(r * 1.14, 8, 3, 0, Math.PI * 2, 0, Q)), m, { at: [0, r * 1.1, 0], shadow: false });
  put(c, cyl(r * 0.34, r * 0.34, +(top - r * 1.8).toFixed(4), 6, true), m, { at: [0, (top + r * 1.8) / 2, 0], shadow: false });
}

/* ---------------------------------------------------------------- pictures */
const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
type Ctx = CanvasRenderingContext2D;
function picture(w: number, h: number, R: number, cw: number, ch: number, draw: (c: Ctx) => void) {
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const c = cv.getContext("2d")!; draw(c);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const g = new THREE.Group(); g.name = "mv-screen";
  put(g, sheet(w, h, R), new THREE.MeshBasicMaterial({ map, toneMapped: false }), { shadow: false }).receiveShadow = false;
  return { g, c, map };
}
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const disc = (c: Ctx, x: number, y: number, r: number, fill: string, ry = r) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2); c.fill(); };
const line = (c: Ctx, p: [number, number][], w: number, s: string) => { c.strokeStyle = s; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
/** Heart, s = width, x / y = centre. */
const heart = (c: Ctx, x: number, y: number, s: number, fill: string) => {
  const u = s / 2; c.fillStyle = fill; c.beginPath(); c.moveTo(x, y + u * 0.9);
  c.bezierCurveTo(x - u * 1.5, y - u * 0.1, x - u * 0.85, y - u * 1.15, x, y - u * 0.35); c.bezierCurveTo(x + u * 0.85, y - u * 1.15, x + u * 1.5, y - u * 0.1, x, y + u * 0.9); c.fill();
};
const text = (c: Ctx, s: string, x: number, y: number, px: number, fill: string, weight = 700, align: CanvasTextAlign = "left") => { c.fillStyle = fill; c.font = `${weight} ${px}px ${FONT}`; c.textAlign = align; c.fillText(s, x, y); };

/* -------------------------------------------------------------------- desk */
export function buildDoctorDesk(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), por = mat("porcelain", "satin"), sky = mat("sky", "satin"), rose = mat("rose", "satin");
  const T = 0.64;
  put(g, slab(2.0, 0.055, 0.85, 0.17, 0.022, 6), oak, { at: [0, T - 0.055, 0] });
  // drawer block, drawers towards the doctor, a cross towards the patient
  put(g, lid(0.44, 0.06, 0.56, 0.05, 0.005, 2), sky, { at: [0.66, 0, 0], shadow: false });
  put(g, slab(0.52, 0.535, 0.66, 0.07, 0.02, 4, 1), por, { at: [0.66, 0.052, 0] });
  front(g, 0.46, 0.49, 0.005, 0.03, sky, [0.66, 0.318, -0.329], true, 2);
  for (const y of [0.478, 0.319, 0.16]) { front(g, 0.448, 0.149, 0.02, 0.03, por, [0.66, y, -0.33], true, 3); bar(g, 0.12, oak, [0.66, y + 0.015, -0.35], false, Math.PI); }
  front(g, 0.21, 0.07, 0.02, 0.02, rose, [0.66, 0.33, 0.328], false, 2); front(g, 0.07, 0.21, 0.02, 0.02, rose, [0.66, 0.33, 0.3285], false, 2);
  // modesty panel between the block and the legs
  put(g, slab(1.08, 0.034, 0.4, 0.1, 0.012, 4, 1), sky, { at: [-0.12, 0.4, 0.2], rot: [Q, 0, 0] });
  // splayed leg pair with its rail
  for (const s of [-1, 1]) leg(g, [-0.89, 0, s * 0.34], [-0.78, 0.6, s * 0.24], 0.026, 0.044, oak, 11);
  put(g, slab(0.09, 0.05, 0.62, 0.04, 0.015, 2, 1), oak, { at: [-0.782, 0.54, 0] });
  // desk pad and keyboard
  put(g, lid(0.8, 0.01, 0.34, 0.06, 0.004), sky, { at: [0, T, -0.2] });
  put(g, lid(0.38, 0.022, 0.135, 0.028, 0.008, 2), por, { at: [-0.06, T + 0.009, -0.22] });
  for (const [x, z, w] of [[-0.123, 0, 0.066], [0, 0, 0.166], [0.123, 0, 0.066], [0, 1, 0.314], [0, 2, 0.314]] as const) put(g, bit(w, 0.008, 0.026), sky, { at: [-0.06 + x, T + 0.031, -0.256 + z * 0.036], shadow: false });
  // monitor, turned to the doctor
  const m = new THREE.Group(); m.position.set(-0.54, T, 0.1); m.rotation.y = 2.35; g.add(m);
  put(m, lid(0.28, 0.018, 0.18, 0.085, 0.008), por, { at: [0, 0, -0.02] });
  put(m, tube([[0, 0.012, -0.06], [0, 0.09, -0.062], [0, 0.17, -0.05], [0, 0.23, -0.02]], 0.019, 6, 9), por);
  const face = new THREE.Group(); face.position.set(0, 0.285, 0); face.rotation.x = -0.09; m.add(face);
  put(face, slab(0.6, 0.034, 0.39, 0.045, 0.012, 4, 1), por, { at: [0, 0, -0.017], rot: [Q, 0, 0] });
  front(face, 0.34, 0.2, 0.026, 0.06, por, [0, 0, -0.016], true);
  front(face, 0.1, 0.1, 0.006, 0.049, sky, [0, 0, -0.041], true, 3);
  const scr = picture(0.55, 0.335, 0.028, 512, 312, (c) => {
    c.fillStyle = C.porcelain; c.fillRect(0, 0, 512, 312); rr(c, 0, 0, 512, 62, 0, C.sky);
    text(c, "看診紀錄", 24, 44, 34, C.ink, 800); rr(c, 392, 16, 96, 30, 15, C.porcelain); disc(c, 412, 31, 8, C.sage); text(c, "OK", 430, 40, 22, C.pine, 800);
    disc(c, 78, 140, 48, C.butter); disc(c, 40, 100, 16, C.butter); disc(c, 116, 100, 16, C.butter); disc(c, 62, 134, 6, C.ink); disc(c, 94, 134, 6, C.ink); disc(c, 50, 154, 8, C.blush); disc(c, 106, 154, 8, C.blush);
    c.strokeStyle = C.ink; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.arc(78, 146, 12, 0.3, Math.PI - 0.3); c.stroke();
    rr(c, 152, 92, 150, 20, 10, C.denim); rr(c, 152, 128, 116, 14, 7, C.linen); rr(c, 152, 154, 134, 14, 7, C.linen);
    rr(c, 330, 84, 158, 108, 18, "#e9f3f6"); heart(c, 366, 138, 40, C.rose); text(c, "72", 400, 154, 46, C.ink, 800);
    rr(c, 24, 212, 464, 80, 18, "#e9f3f6");
    line(c, [[44, 254], [120, 254], [134, 240], [148, 254], [166, 254], [178, 226], [194, 282], [208, 254], [290, 254], [304, 240], [318, 254], [336, 254], [348, 226], [364, 282], [378, 254], [466, 254]], 7, C.rose);
  });
  scr.g.position.z = 0.0185; face.add(scr.g);
  // stethoscope, loosely curled on the oak
  const y = T + 0.013, st = new THREE.Group(); st.position.set(0.14, 0, 0.17); st.rotation.y = 0.15; g.add(st);
  put(st, tube([[-0.055, y, 0.0], [0.03, y, 0.03], [0.12, y, 0.13], [0.23, y, 0.12], [0.26, y, 0.02], [0.2, y, -0.07], [0.12, y + 0.004, -0.06], [0.1, y + 0.006, 0.02]], 0.0135, 24, 6), rose);
  for (const s of [-1, 1]) {
    put(st, tube([[-0.045, y, 0.0], [-0.1, y, s * 0.03], [-0.17, y, s * 0.085], [-0.25, y, s * 0.085], [-0.29, y, s * 0.05]], 0.009, 10, 5), por);
    put(st, sph(0.017, 7, 5), rose, { at: [-0.292, y + 0.004, s * 0.047], shadow: false });
  }
  put(st, lathe([[0.046, 0], [0.047, 0.01], [0.038, 0.014]], 16), rose, { at: [0.1, T, 0.03] });
  put(st, lathe([[0.041, 0.012], [0.036, 0.022], [0.018, 0.028], [0.013, 0.038], [0, 0.04]], 16), por, { at: [0.1, T, 0.03] });
  // clipboard
  const cb = new THREE.Group(); cb.position.set(0.68, T, -0.12); cb.rotation.y = -0.28; g.add(cb);
  put(cb, lid(0.25, 0.013, 0.33, 0.03, 0.005, 3), rose); put(cb, lid(0.215, 0.005, 0.27, 0.012, 0.002, 1), por, { at: [0, 0.012, 0.012], shadow: false });
  put(cb, lid(0.11, 0.022, 0.036, 0.014, 0.008, 2), oak, { at: [0, 0.012, 0.148] });
  for (const [z, w] of [[-0.075, 0.15], [-0.035, 0.12], [0.005, 0.15], [0.045, 0.09]] as const) put(cb, bit(w, 0.003, 0.012), sky, { at: [(w - 0.15) / -2, 0.0175, z], shadow: false });
  // pen cup, pills, water
  put(g, lathe([[0.043, 0], [0.047, 0.008], [0.05, 0.1], [0.044, 0.103], [0.04, 0.03], [0, 0.028]], 16), sky, { at: [0.86, T, 0.19] });
  for (const [dx, dz, rz, rx, m2] of [[0.012, 0.0, -0.22, 0.12, rose], [-0.014, 0.01, 0.2, 0.1, oak], [0.0, -0.014, 0.05, -0.2, por]] as const) put(g, caps(0.009, 0.135, 1, 6), m2, { at: [0.86 + dx - rz * 0.08, T + 0.1, 0.19 + dz + rx * 0.08], rot: [rx, 0, rz] });
  put(g, lathe([[0.037, 0], [0.041, 0.006], [0.041, 0.078], [0.03, 0.092], [0.028, 0.097]], 16), por, { at: [0.73, T, 0.24] });
  put(g, lathe([[0.034, 0], [0.036, 0.005], [0.036, 0.024], [0.031, 0.03], [0, 0.03]], 16), rose, { at: [0.73, T + 0.093, 0.24] });
  put(g, cyl(0.0418, 0.0418, 0.036, 16, true), sky, { at: [0.73, T + 0.044, 0.24], shadow: false });
  const cup = new THREE.Group(); cup.name = "mv-cup"; cup.position.set(0.56, T + 0.002, 0.22); g.add(cup);
  put(cup, lathe([[0, 0], [0.033, 0], [0.037, 0.006], [0.044, 0.112], [0.04, 0.113], [0.034, 0.018]], 16), mat("water", "glass"));
  put(cup, lathe([[0, 0.019], [0.0335, 0.019], [0.038, 0.08], [0, 0.08]], 16), mat("water", "glass"), { shadow: false });
  mergeStatic(cup);
  return piece("doctor-desk", mergeStatic(g), {
    label: "問診", footprint: [2.0, 0.85], height: 0.64,
    anchors: [{ name: "doctor", at: [0, 0.44, -0.78], facing: 0, pose: "sit", approach: [0.75, -0.95] }],
  });
}

/* ------------------------------------------------------------------ chairs */
const seatAnchor = (y: number, z: number, az: number): Anchor => ({ name: "seat", at: [0, y, z], facing: 0, pose: "sit", approach: [0, az] });

export function buildDoctorChair(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), sky = mat("sky", "fabric"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal");
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2, arm = new THREE.Group(); arm.rotation.y = -a; g.add(arm);
    put(arm, sweep("star", [[0.02, 0.122, 0, 0.026, 0.034], [0.15, 0.106, 0, 0.02, 0.028], [0.285, 0.088, 0, 0.015, 0.025]], { steps: 1, corner: 0.022, sec: 8, ends: 2 }), por);
    castor(g, Math.cos(a) * 0.257, Math.sin(a) * 0.257, i * 1.3, 0.032, dark, 0.084, false);
  }
  put(g, lathe([[0.05, 0.088], [0.062, 0.1], [0.06, 0.142], [0.046, 0.158]], 16), por);
  put(g, lathe([[0.046, 0.156], [0.036, 0.166], [0.034, 0.25], [0.02, 0.254]], 12), dark);
  put(g, cyl(0.021, 0.021, 0.12, 10, true), steel, { at: [0, 0.29, 0] });
  put(g, slab(0.2, 0.03, 0.24, 0.05, 0.01, 2, 1), dark, { at: [0, 0.306, 0] });
  put(g, slab(0.47, 0.03, 0.45, 0.16, 0.014, 4, 1), por, { at: [0, 0.332, 0.01] });
  put(g, puff(0.51, 0.092, 0.49, 0.18, 0.2, 5), sky, { at: [0, 0.348, 0.01] });
  // spine: a bent flat bar from under the seat up to the back shell
  put(g, sweep("spine", [[0, 0.33, -0.08, 0.036, 0.012], [0, 0.33, -0.24, 0.036, 0.012], [0, 0.4, -0.297, 0.036, 0.013], [0, 0.56, -0.302, 0.036, 0.013], [0, 0.72, -0.295, 0.036, 0.013]], { steps: 7, corner: 0.02, sec: 8, ends: 2, pow: 4, up: [1, 0, 0] }), por);
  const back = new THREE.Group(); back.position.set(0, 0.745, -0.25); back.rotation.x = -0.08; g.add(back);
  const path = (z: number, w: number, a: number, b: number): Pt[] => [[-w, 0, z + 0.09, a * 0.86, b * 0.8], [-w * 0.55, 0, z + 0.024, a * 0.98, b], [0, 0, z, a, b], [w * 0.55, 0, z + 0.024, a * 0.98, b], [w, 0, z + 0.09, a * 0.86, b * 0.8]];
  put(back, sweep("shell", path(-0.02, 0.25, 0.2, 0.018), { steps: 6, corner: 0.09, sec: 10 }), por);
  put(back, sweep("pad", path(0.022, 0.225, 0.182, 0.038), { steps: 6, corner: 0.09, pow: 2.7, sec: 10 }), sky);
  return piece("doctor-chair", mergeStatic(g), { footprint: [0.62, 0.62], height: 0.95, anchors: [seatAnchor(0.42, 0.02, 0.72)] });
}

export function buildPatientChair(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), shell = mat("sage", "satin"), pad = mat("butter", "fabric");
  for (const x of [-1, 1]) { leg(g, [x * 0.235, 0, 0.225], [x * 0.175, 0.32, 0.165], 0.019, 0.032, oak); leg(g, [x * 0.225, 0, -0.245], [x * 0.165, 0.32, -0.15], 0.019, 0.032, oak); }
  put(g, slab(0.52, 0.06, 0.5, 0.19, 0.028, 6, 1), shell, { at: [0, 0.3, 0] });
  // tub back: high behind, sweeping down to low arms; the lining sits inside it like upholstery
  const flare = (p: THREE.Vector3) => { const k = 1 + (p.y - 0.34) * 0.17; p.x *= k; p.z = (p.z + 0.02) * k - 0.02; };
  const tub = (r: number, top: number, bottom: number, b: number, end: number): Pt[] =>
    ([[-1.18, end], [-0.98, 0.555], [-0.7, 0.665], [-0.36, 0.775], [0, 0.815], [0.36, 0.775], [0.7, 0.665], [0.98, 0.555], [1.18, end]] as const)
      .map(([f, y]) => { const a = f * Q, t = y - top; return [r * Math.sin(a), (t + bottom) / 2, -r * 0.98 * Math.cos(a) + 0.005, (t - bottom) / 2, b]; });
  put(g, sweep("tub", tub(0.246, 0, 0.32, 0.021, 0.48), { steps: 16, corner: 0.05, bend: flare }), shell);
  put(g, sweep("lining", tub(0.216, 0.022, 0.34, 0.022, 0.485), { steps: 14, corner: 0.05, sec: 10, bend: flare }), pad);
  put(g, puff(0.45, 0.085, 0.47, 0.19, 0.24, 5), pad, { at: [0, 0.326, 0.012] });
  return piece("patient-chair", mergeStatic(g), { footprint: [0.58, 0.58], height: 0.82, anchors: [seatAnchor(0.4, 0.04, 0.72)] });
}

/* ---------------------------------------------------------- blood pressure */
export function buildBpMonitor(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), sky = mat("sky", "satin"), denim = mat("denim", "fabric"), dark = mat("charcoal", "satin");
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) castor(g, x * 0.15, z * 0.15, x * 0.7 + z, 0.033, dark, 0.09);
  put(g, lathe([[0, 0.07], [0.205, 0.07], [0.234, 0.085], [0.232, 0.106], [0.17, 0.126], [0.08, 0.138], [0.042, 0.156], [0.03, 0.186], [0.018, 0.188]], 26), por);
  put(g, cyl(0.02, 0.02, 0.58, 12, true), denim, { at: [0, 0.46, 0] });
  // basket on a clamp, with a rolled spare cuff
  put(g, slab(0.07, 0.07, 0.09, 0.02, 0.01, 2, 1), dark, { at: [0, 0.385, 0.012], shadow: false });
  put(g, tray(0.36, 0.13, 0.215, 0.07, 0.016, 0.014, 4), sky, { at: [0, 0.35, 0.145] });
  const roll = new THREE.Group(); roll.position.set(-0.05, 0.443, 0.15); roll.rotation.set(0, 0.25, Q); g.add(roll);
  put(roll, lathe([[0.02, 0.06], [0.02, -0.06], [0.03, -0.075], [0.06, -0.072], [0.07, -0.05], [0.07, 0.05], [0.06, 0.072], [0.03, 0.075], [0.02, 0.06]], 16), denim);
  // head, leaning back
  const h = new THREE.Group(); h.position.set(0, 0.79, 0); h.rotation.x = -0.34; g.add(h);
  put(h, slab(0.49, 0.075, 0.4, 0.075, 0.026, 6), por, { at: [0, 0, -0.03], rot: [Q, 0, 0] });
  front(h, 0.34, 0.26, 0.04, 0.07, por, [0, -0.02, -0.028], true);
  front(h, 0.446, 0.312, 0.01, 0.046, dark, [0, 0.026, 0.0435]);
  for (const x of [0, -0.078, 0.078]) { const r = x ? 0.015 : 0.024; put(h, lathe([[r, 0], [r, 0.009], [r * 0.75, 0.014], [0, 0.015]], 12), x ? sky : denim, { at: [x, -0.161, 0.044], rot: [Q, 0, 0], shadow: false }); }
  put(h, tube([[-0.13, 0.15, -0.025], [-0.128, 0.165, -0.09], [-0.09, 0.17, -0.112], [0.09, 0.17, -0.112], [0.128, 0.165, -0.09], [0.13, 0.15, -0.025]], 0.014, 14, 7), sky);
  put(g, tube([[0, 0.66, 0], [0, 0.71, 0], [0, 0.755, -0.006]], 0.027, 4, 10), dark);
  // socket for the cuff tube, on the patient's side
  put(h, cyl(0.02, 0.026, 0.034, 10), dark, { at: [-0.256, -0.12, 0.005], rot: [0, 0, Q] });
  const s = picture(0.4, 0.275, 0.028, 256, 176, () => {}); s.g.position.set(0, 0.026, 0.0575); h.add(s.g);
  const c = s.c; let shown = "";
  const setBp = (sys: number, dia: number, pulse: number, status: string, color: string) => {
    const key = `${sys}/${dia}/${pulse}/${status}/${color}`; if (key === shown) return; shown = key;
    c.fillStyle = "#141c26"; c.fillRect(0, 0, 256, 176);
    text(c, "SYS/DIA mmHg", 16, 33, 19, C.sky);
    text(c, `${sys}/${dia}`, 14, 99, 62, color, 800);
    rr(c, 14, 116, 228, 3, 1.5, "#2c3b4a");
    heart(c, 30, 145, 27, C.rose); text(c, `${pulse}`, 50, 156, 31, C.blush, 800);
    c.font = `800 27px ${FONT}`; const px = Math.min(27, (27 * 130) / Math.max(c.measureText(status).width, 1));
    text(c, status, 242, 155, px, color, 800, "right"); s.map.needsUpdate = true;
  };
  setBp(118, 76, 70, "正常", "#7ee08a");
  // lamp on top
  const lampMat = mat("rose", "satin").clone(); lampMat.emissive = new THREE.Color("#ff3b45"); lampMat.emissiveIntensity = 0;
  put(h, cyl(0.036, 0.042, 0.016, 14), dark, { at: [0, 0.204, 0.008], shadow: false });
  const lamp = new THREE.Group(); lamp.name = "mv-lamp"; lamp.position.set(0, 0.21, 0.008); h.add(lamp);
  put(lamp, lathe([[0.031, 0], [0.031, 0.013], [0.0255, 0.026], [0.014, 0.034], [0, 0.0365]], 14), lampMat);
  mergeStatic(g); g.updateMatrixWorld(true);
  const p = piece("bp-monitor", g, { label: "量血壓", footprint: [0.5, 0.5], height: 1.02, anchors: [{ name: "use", at: [0, 0, 0.62], facing: Math.PI, pose: "stand", approach: [0, 0.75] }] });
  const port = new THREE.Vector3(-0.272, -0.12, 0.005).applyEuler(h.rotation).add(h.position);
  Object.assign(p.userData, { setBp, setAlarm: (v: number) => { lampMat.emissiveIntensity = Math.max(0, Math.min(1, v)) * 2.6; }, port: port.toArray().map((v) => +v.toFixed(3)) });
  return p;
}

/** Arm cuff, open along Y, origin in its middle. userData.setInflate(0..1), userData.port = where the tube goes in. */
export function buildBpCuff(): Piece {
  const g = new THREE.Group(), m = new THREE.Group(), denim = mat("denim", "fabric"), sky = mat("sky", "fabric"); m.name = "mv-cuff"; g.add(m);
  put(m, lathe([[0.075, 0.07], [0.075, -0.07], [0.0825, -0.08], [0.094, -0.074], [0.0995, -0.04], [0.0995, 0.04], [0.094, 0.074], [0.0825, 0.08], [0.075, 0.07]], 20), denim);
  put(m, lathe([[0.0985, -0.032], [0.104, -0.024], [0.104, 0.024], [0.0985, 0.032]], 20), sky, { shadow: false });
  front(m, 0.055, 0.078, 0.014, 0.016, denim, [0, 0, 0.097], false, 2);
  put(m, cyl(0.011, 0.015, 0.032, 8), denim, { at: [0.03, -0.056, 0.106], rot: [Q, 0, 0], shadow: false });
  mergeStatic(m);
  const p = piece("bp-cuff", g, { footprint: [0, 0], height: 0.16, mount: "surface", anchors: [] });
  Object.assign(p.userData, { setInflate: (k: number) => { const s = 1 + Math.max(0, Math.min(1, k)) * 0.24; m.scale.set(s, 1, s); }, port: [0.03, -0.056, 0.12] });
  return p;
}

/* ------------------------------------------------------------- exam couch */
export function buildExamCouch(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), oak = mat("oak", "satin"), sky = mat("sky", "fabric"), paper = mat("cream", "matte"), steel = mat("steel", "metal");
  const M = 0.5, hy = 0.354, hz = -0.4;
  put(g, lid(0.58, 0.08, 1.7, 0.06, 0.006, 2), sky, { shadow: false });
  put(g, slab(0.72, 0.28, 1.86, 0.1, 0.022, 5, 1), por, { at: [0, 0.062, 0.01] });
  // drawers on the -X side with a sky joint round them, matching panels on +X, a pull-out foot rest at the foot end
  for (const s of [-1, 1]) {
    const f = new THREE.Group(); f.position.x = s * 0.359; f.rotation.y = s * Q; g.add(f);
    front(f, 1.63, 0.212, 0.005, 0.035, sky, [0, 0.2, 0], false, 2);
    for (const x of [-1, 1]) { front(f, 0.802, 0.196, 0.02, 0.032, por, [x * 0.407, 0.2, 0], false, 3); if (s < 0) bar(f, 0.2, oak, [x * 0.407, 0.24, 0.02]); }
  }
  front(g, 0.51, 0.212, 0.005, 0.035, sky, [0, 0.2, 0.939], false, 2); front(g, 0.494, 0.196, 0.02, 0.032, por, [0, 0.2, 0.939], false, 3); bar(g, 0.2, oak, [0, 0.24, 0.959]);
  // oak deck and mattress, flat part
  put(g, slab(0.78, 0.028, 1.92, 0.1, 0.012, 5, 1), oak, { at: [0, 0.334, 0] });
  put(g, puff(0.83, 0.148, 1.4, 0.1, 0.12, 5), sky, { at: [0, hy, 0.29] });
  put(g, lid(0.5, 0.006, 1.32, 0.006, 0.002, 1), paper, { at: [0, M - 0.002, 0.27], shadow: false });
  put(g, sweep("fold", [[0, 0.5005, 0.9, 0.25, 0.003], [0, 0.492, 0.962, 0.25, 0.003], [0, 0.455, 0.9945, 0.25, 0.003], [0, 0.39, 0.9955, 0.25, 0.003]], { steps: 5, corner: 0.004, sec: 6, ends: 1, pow: 8, up: [1, 0, 0] }), paper, { shadow: false });
  // raised head section on its own hinge
  const head = new THREE.Group(); head.name = "mv-head"; head.position.set(0, hy, hz); g.add(head);
  put(head, puff(0.83, 0.148, 0.5, 0.1, 0.12, 5), sky, { at: [0, 0, -0.25] });
  put(head, lid(0.5, 0.006, 0.45, 0.006, 0.002, 1), paper, { at: [0, 0.144, -0.265], shadow: false });
  put(head, puff(0.44, 0.09, 0.25, 0.1, 0.35, 5), sky, { at: [0, 0.143, -0.325] });
  // paper roll in its bracket
  put(head, cyl(0.045, 0.045, 0.5, 14, true), paper, { at: [0, 0.092, -0.545], rot: [0, 0, Q] });
  for (const s of [-1, 1]) put(head, lathe([[0.046, 0], [0.047, 0.008], [0.036, 0.018], [0, 0.02]], 14), oak, { at: [s * 0.25, 0.092, -0.545], rot: [0, 0, s * -Q] });
  mergeStatic(head);
  const strut = new THREE.Group(); strut.name = "mv-strut"; g.add(strut);
  for (const s of [-1, 1]) put(strut, cyl(0.014, 0.014, 1, 8, true), steel, { at: [s * 0.3, 0.5, 0] });
  mergeStatic(strut);
  /** 0 = head end raised (as it stands in the room), 1 = laid flat for lying down */
  const set = (k: number) => {
    const a = (1 - Math.max(0, Math.min(1, k))) * 0.436, y = hy + 0.36 * Math.sin(a) + 0.01, z = hz - 0.36 * Math.cos(a), y0 = 0.35, z0 = -0.86;
    head.rotation.x = a; strut.position.set(0, y0, z0); strut.rotation.x = Math.atan2(z - z0, y - y0); strut.scale.set(1, Math.max(Math.hypot(y - y0, z - z0), 0.01), 1); strut.visible = a > 0.05;
  };
  set(0);
  return piece("exam-couch", mergeStatic(g), {
    label: "診療床", footprint: [0.85, 2.0], height: 0.75,
    anchors: [
      { name: "lie", at: [0, M, 0.42], facing: 0, pose: "sleep", approach: [-0.78, 0.4] },
      { name: "lie-flat", at: [0, M, 0.12], facing: 0, pose: "sleep", approach: [-0.78, 0.4] },
      { name: "sit", at: [-0.27, M, 0.3], facing: -Math.PI / 2, pose: "sit", approach: [-0.78, 0.3] },
    ],
  }, (k) => set(k));
}

export function buildStepStool(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), oak = mat("oak", "satin"), dark = mat("charcoal", "matte");
  const side = memo("stoolside", () => {
    const s = new THREE.Shape(), r = 0.045; // z to the left, y up; stepped outline with rounded corners
    s.moveTo(-0.17, 0); s.lineTo(-0.185, 0.215); s.quadraticCurveTo(-0.185, 0.25, -0.15, 0.25); s.lineTo(-r, 0.25); s.quadraticCurveTo(0, 0.25, 0, 0.25 - r); s.lineTo(0, 0.112); s.lineTo(0.15, 0.112); s.quadraticCurveTo(0.185, 0.112, 0.184, 0.08); s.lineTo(0.175, 0);
    s.lineTo(0.12, 0); s.quadraticCurveTo(0.1, 0.055, 0, 0.055); s.quadraticCurveTo(-0.1, 0.055, -0.12, 0); s.closePath();
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 5 });
    return e.translate(0, 0.006, -0.011).rotateY(-Q);
  });
  for (const x of [-0.165, 0.165]) put(g, side, por, { at: [x, 0, 0] });
  for (const [y, z] of [[0.249, -0.094], [0.111, 0.1]] as const) {
    put(g, slab(0.42, 0.03, 0.2, 0.045, 0.012, 4, 1), oak, { at: [0, y, z] });
    put(g, lid(0.33, 0.007, 0.12, 0.03, 0.003, 3), dark, { at: [0, y + 0.0275, z], shadow: false });
  }
  put(g, cyl(0.014, 0.014, 0.32, 8, true), oak, { at: [0, 0.085, -0.1], rot: [0, 0, Q] });
  return piece("step-stool", mergeStatic(g), { footprint: [0.42, 0.4], height: 0.28, anchors: [{ name: "stand", at: [0, 0.28, -0.09], facing: 0, pose: "stand", approach: [0, 0.55] }] });
}

/* ------------------------------------------------------------------- sink */
export function buildConsultSink(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), oak = mat("oak", "satin"), sky = mat("sky", "satin"), steel = mat("steel", "metal");
  const W = 0.78, bx = -0.26, bz = 0.03;
  put(g, lid(1.12, 0.08, 0.38, 0.03, 0.005, 1), sky, { at: [0, 0, -0.02], shadow: false });
  put(g, memo("sinkbody", () => loft(1.24, 0.48, 0.06, [...arc(0.02, 0.02, 0.02, -Q, 0, 1), [0, 0.665, 1, 0]], 5, true, false)), por, { at: [0, 0.066, -0.015] });
  front(g, 1.15, 0.6, 0.006, 0.05, sky, [0, 0.4, 0.224], false, 3);
  for (const s of [-1, 1]) { front(g, 0.562, 0.584, 0.024, 0.045, por, [s * 0.287, 0.4, 0.228], false, 4, 2); bar(g, 0.13, oak, [s * 0.058, 0.54, 0.252], true); }
  put(g, holed(1.3, 0.05, 0.55, 0.075, 0.018, bx, bz, 0.19), oak, { at: [0, W - 0.05, 0] });
  put(g, lathe([[0.2, 0], [0.207, 0.01], [0.2, 0.021], [0.187, 0.019], [0.176, 0], [0.168, -0.04], [0.142, -0.1], [0.09, -0.13], [0, -0.135]], 26), por, { at: [bx, W, bz] });
  put(g, lathe([[0.03, 0], [0.026, 0.006], [0, 0.003]], 12), steel, { at: [bx, W - 0.134, bz], shadow: false });
  // splashback: rises out of the worktop, round shoulders
  put(g, slab(1.25, 0.026, 0.26, 0.06, 0.01, 5, 1), sky, { at: [0, W + 0.085, -0.264], rot: [Q, 0, 0] });
  // swan-neck tap with a side lever
  const tz = -0.195, sy = 1.02, sz = bz - 0.02;
  put(g, lathe([[0.038, 0], [0.037, 0.01], [0.026, 0.018], [0.025, 0.062], [0.017, 0.07]], 14), steel, { at: [bx, W, tz] });
  put(g, tube([[bx, W + 0.05, tz], [bx, 0.98, tz], [bx, 1.1, tz + 0.012], [bx, 1.17, tz + 0.07], [bx, 1.167, sz - 0.05], [bx, 1.11, sz], [bx, sy + 0.02, sz]], 0.0175, 18, 8), steel);
  put(g, lathe([[0, 0], [0.013, 0], [0.022, 0.004], [0.022, 0.034], [0.0175, 0.042]], 12), steel, { at: [bx, sy - 0.008, sz] });
  put(g, tube([[bx + 0.02, W + 0.042, tz], [bx + 0.05, W + 0.045, tz], [bx + 0.085, W + 0.072, tz + 0.01]], 0.0095, 6, 6), steel); put(g, sph(0.016, 8, 6), oak, { at: [bx + 0.088, W + 0.076, tz + 0.011] });
  // soap, paper towels
  put(g, lathe([[0.044, 0], [0.05, 0.008], [0.05, 0.085], [0.04, 0.112], [0.017, 0.122], [0.016, 0.134], [0, 0.135]], 16), sky, { at: [0.09, W, -0.12] });
  put(g, cyl(0.007, 0.007, 0.04, 6, true), steel, { at: [0.09, W + 0.15, -0.12] }); put(g, caps(0.0095, 0.05, 2, 6), steel, { at: [0.09, W + 0.171, -0.1], rot: [Q, 0, 0] });
  const tx = 0.43, tzz = -0.08;
  put(g, lathe([[0.09, 0], [0.094, 0.008], [0.088, 0.02], [0, 0.021]], 20), oak, { at: [tx, W, tzz] });
  put(g, lathe([[0.076, 0], [0.08, 0.006], [0.08, 0.274], [0.075, 0.28], [0.026, 0.28], [0.024, 0.25]], 22), por, { at: [tx, W + 0.022, tzz] });
  put(g, cyl(0.012, 0.012, 0.14, 8, true), oak, { at: [tx, W + 0.31, tzz] }); put(g, sph(0.027, 10, 7), oak, { at: [tx, W + 0.392, tzz] });
  put(g, sweep("towel", [[tx + 0.03, W + 0.162, tzz + 0.076, 0.134, 0.003], [tx + 0.078, W + 0.162, tzz + 0.066, 0.134, 0.003], [tx + 0.108, W + 0.162, tzz + 0.09, 0.134, 0.003], [tx + 0.13, W + 0.162, tzz + 0.13, 0.134, 0.003]], { steps: 5, corner: 0.004, sec: 6, ends: 1, pow: 8 }), por);
  // water
  const st = new THREE.Group(); st.name = "mv-stream"; st.position.set(bx, sy - 0.006, sz); st.visible = false; g.add(st);
  const wm = mat("water", "gloss").clone(); wm.transparent = true; wm.opacity = 0.8; wm.depthWrite = false;
  const fall = sy - W + 0.126;
  const thread = put(st, memo("thread", () => new THREE.CylinderGeometry(0.0125, 0.01, 1, 10, 1, true).translate(0, -0.5, 0)), wm, { scale: [1, fall, 1], shadow: false });
  const ring = put(st, lathe([[0.066, 0], [0.052, 0.008], [0.03, 0.004], [0.012, 0.012]], 16), wm, { at: [0, -fall, 0.01], shadow: false });
  return piece("consult-sink", mergeStatic(g), {
    footprint: [1.3, 0.55], height: 1.2, anchors: [{ name: "use", at: [bx, 0, 0.5], facing: Math.PI, pose: "stand", approach: [bx, 0.66] }],
  }, (k, t) => {
    st.visible = k > 0.02; const q = Math.min(1, Math.max(0, k));
    thread.scale.set(0.6 + 0.4 * q + Math.sin(t * 23) * 0.05, fall * Math.min(1, q * 1.6), 0.6 + 0.4 * q + Math.cos(t * 19) * 0.05);
    ring.visible = q > 0.6; const s = 0.85 + ((t * 2.2) % 1) * 0.3; ring.scale.set(s, 1, s);
  });
}

/* ------------------------------------------------------------------- wall */
export function buildEyeChart(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), por = mat("porcelain", "satin");
  put(g, tray(0.6, 0.038, 0.95, 0.06, 0.03, 0.012, 5), oak, { at: [0, 0.475, 0], rot: [Q, 0, 0] });
  const p = picture(0.548, 0.898, 0.034, 320, 524, (c) => {
    c.fillStyle = C.porcelain; c.fillRect(0, 0, 320, 524);
    const E = (x: number, y: number, s: number, dir: number, col: string) => {
      c.save(); c.translate(x, y); c.rotate((dir * Math.PI) / 2); c.fillStyle = col; const u = s / 5;
      c.beginPath(); c.roundRect(-s / 2, -s / 2, u, s, u * 0.25); for (const i of [0, 2, 4]) c.roundRect(-s / 2, -s / 2 + i * u, s, u, u * 0.25); c.fill(); c.restore();
    };
    const rows: [number, number, number, number[]][] = [[96, 88, 0, [0]], [190, 62, 92, [1, 0]], [266, 46, 72, [2, 3, 0]], [330, 35, 56, [0, 1, 2, 3]], [389, 27, 45, [3, 0, 2, 1, 0]], [438, 20, 36, [1, 2, 0, 3, 0, 2]], [476, 15, 29, [0, 3, 1, 2, 0, 1, 3]]];
    rows.forEach(([y, s, gap, dirs], i) => {
      dirs.forEach((d, j) => E(160 + (j - (dirs.length - 1) / 2) * gap, y, s, d, C.charcoal));
      if (i === 4) rr(c, 36, y + 21, 232, 7, 3.5, C.rose);
      text(c, ["0.1", "0.2", "0.3", "0.4", "0.6", "0.8", "1.0"][i]!, 304, y + 5, 15, C.stone, 700, "right");
    });
    rr(c, 110, 500, 100, 6, 3, C.sky);
  });
  p.g.position.set(0, 0.475, 0.0165); g.add(p.g);
  // little picture lamp over the top edge
  put(g, caps(0.021, 0.3, 3, 10), por, { at: [0, 0.957, 0.09], rot: [0, 0, Q] });
  put(g, tube([[0, 0.925, 0.03], [0, 0.955, 0.045], [0, 0.96, 0.08]], 0.011, 5, 7), por, { shadow: false });
  return piece("eye-chart", mergeStatic(g), { footprint: [0, 0], height: 0.95, mount: "wall", anchors: [] });
}

export function buildLightbox(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), sky = mat("sky", "satin"), steel = mat("steel", "metal");
  put(g, tray(1.1, 0.08, 0.8, 0.09, 0.05, 0.05, 5), por, { at: [0, 0.4, 0], rot: [Q, 0, 0] });
  const p = picture(1.006, 0.706, 0.05, 512, 360, (c) => {
    const bg = c.createLinearGradient(0, 0, 0, 360); bg.addColorStop(0, "#ffffff"); bg.addColorStop(1, "#dcf0f8"); c.fillStyle = bg; c.fillRect(0, 0, 512, 360);
    const film = (x: number, y: number, w: number, h: number) => { const f = c.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, "#2d4a63"); f.addColorStop(1, "#1f3347"); c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill(); };
    film(34, 40, 262, 290); film(322, 40, 160, 236);
    // teddy: soft body shadow first, then the bones
    c.save(); c.shadowColor = "#8fc3dd"; c.shadowBlur = 14; const soft = "#527d9b";
    disc(c, 118, 82, 24, soft); disc(c, 212, 82, 24, soft); disc(c, 165, 118, 60, soft, 52); disc(c, 165, 232, 56, soft, 66);
    line(c, [[122, 206], [82, 236]], 36, soft); line(c, [[208, 206], [248, 236]], 36, soft); line(c, [[140, 284], [124, 304]], 40, soft); line(c, [[190, 284], [206, 304]], 40, soft); c.restore();
    const b = "#eaf7fc", gl = () => { c.shadowColor = "#bfe4ff"; c.shadowBlur = 8; };
    c.save(); gl();
    disc(c, 118, 82, 10, b); disc(c, 212, 82, 10, b); disc(c, 165, 116, 45, b, 39);
    for (const y of [176, 192, 208, 224, 240, 256]) rr(c, 158, y, 14, 11, 4, b);
    c.lineWidth = 7; c.strokeStyle = b; c.lineCap = "round";
    for (const [y, w] of [[186, 26], [204, 32], [222, 28]] as const) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(165 + s * 12, y); c.quadraticCurveTo(165 + s * (w + 10), y + 2, 165 + s * w, y + 18); c.stroke(); }
    c.beginPath(); c.ellipse(165, 272, 24, 11, 0, 0, Math.PI * 2); c.fillStyle = b; c.fill();
    for (const s of [-1, 1]) { line(c, [[165 + s * 48, 206], [165 + s * 80, 232]], 9, b); disc(c, 165 + s * 48, 206, 7, b); disc(c, 165 + s * 81, 233, 8, b); line(c, [[165 + s * 27, 284], [165 + s * 39, 302]], 11, b); disc(c, 165 + s * 41, 305, 9, b); }
    c.restore();
    const k = "#2d4a63"; disc(c, 146, 108, 6.5, k); disc(c, 184, 108, 6.5, k); disc(c, 165, 130, 19, "#c4e2ef", 14); disc(c, 165, 124, 6.5, k, 4.5); c.strokeStyle = k; c.lineWidth = 3.5; c.beginPath(); c.arc(159, 131, 6, 0.2, 2.6); c.stroke(); c.beginPath(); c.arc(171, 131, 6, 0.54, 2.94); c.stroke(); heart(c, 184, 216, 22, C.rose);
    // little hand
    const hx = 404, hy = 196; c.save(); c.shadowColor = "#8fc3dd"; c.shadowBlur = 12;
    disc(c, hx, hy - 12, 40, soft, 42); rr(c, hx - 26, hy + 8, 52, 60, 14, soft);
    const F: [number, number, number, number][] = [[-30, -34, -44, -86], [-10, -44, -15, -120], [11, -44, 15, -118], [30, -34, 42, -88]];
    for (const [a, b2, d, e] of F) line(c, [[hx + a, hy + b2], [hx + d, hy + e]], 23, soft); line(c, [[hx - 32, hy + 8], [hx - 62, hy - 32]], 23, soft); c.restore();
    c.save(); gl(); const bone = (x0: number, y0: number, x1: number, y1: number, w: number) => { line(c, [[x0, y0], [x1, y1]], w, b); disc(c, x0, y0, w * 0.72, b); disc(c, x1, y1, w * 0.62, b); };
    for (const [a, b2, d, e] of F) { const L = (t: number): [number, number] => [hx + a + (d - a) * t, hy + b2 + (e - b2) * t]; bone(hx + a * 0.5, hy + 4, ...L(-0.12), 7); bone(...L(0.14), ...L(0.45), 6); bone(...L(0.66), ...L(0.95), 5); }
    bone(hx - 18, hy + 12, hx - 38, hy, 7); bone(hx - 46, hy - 11, hx - 60, hy - 30, 6);
    for (const [x, y] of [[-12, 22], [2, 20], [15, 21], [-5, 33], [9, 33]] as const) disc(c, hx + x, hy + y, 6, b);
    bone(hx - 10, hy + 46, hx - 10, hy + 58, 8); bone(hx + 11, hy + 46, hx + 11, hy + 58, 8); c.restore();
  });
  p.g.position.set(0, 0.4, 0.056); g.add(p.g);
  // clip rail with two clips, switch
  put(g, caps(0.014, 0.9, 2, 8), steel, { at: [0, 0.722, 0.078], rot: [0, 0, Q] });
  for (const x of [-0.35, -0.01, 0.18, 0.4]) front(g, 0.08, 0.07, 0.024, 0.02, sky, [x, 0.708, 0.076], false, 2);
  put(g, lathe([[0.019, 0], [0.019, 0.014], [0.014, 0.02], [0, 0.021]], 14), sky, { at: [0.42, 0.0255, 0.077], rot: [Q, 0, 0], shadow: false });
  return piece("lightbox", mergeStatic(g), { footprint: [0, 0], height: 0.8, mount: "wall", anchors: [] });
}

/* ---------------------------------------------------- height + weight scale */
export function buildHeightScale(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "satin"), sky = mat("sky", "satin"), dark = mat("charcoal", "matte"), rose = mat("rose", "satin");
  const Y = 0.09, pz = -0.2;
  put(g, lid(0.38, 0.03, 0.4, 0.06, 0.006, 2), dark, { at: [0, 0, 0.01], shadow: false });
  put(g, slab(0.45, 0.07, 0.5, 0.11, 0.028, 6), por, { at: [0, 0.014, 0] });
  put(g, lid(0.36, 0.012, 0.34, 0.08, 0.005, 5), dark, { at: [0, Y - 0.012, 0.05], shadow: false });
  for (const s of [-1, 1]) put(g, lid(0.1, 0.006, 0.2, 0.049, 0.002, 4), sky, { at: [s * 0.075, Y - 0.002, 0.05], rot: [0, s * 0.12, 0], shadow: false });
  // main post with ruler, on the right; height rod on the left, so the arm never meets the dial
  const px = 0.06, rx = -0.14;
  put(g, lid(0.32, 0.055, 0.1, 0.045, 0.02), sky, { at: [-0.035, 0.078, pz] });
  put(g, slab(0.1, 1.37, 0.058, 0.028, 0.02, 4, 1), por, { at: [px, 0.08, pz] });
  put(g, bit(0.062, 1.06, 0.006), sky, { at: [px, 0.7, pz + 0.0295], shadow: false });
  for (let i = 0; i < 11; i++) put(g, bit(i % 5 ? 0.026 : 0.044, 0.009, 0.005), dark, { at: [px + (i % 5 ? -0.016 : -0.007), 0.21 + i * 0.098, pz + 0.032], shadow: false });
  put(g, cyl(0.015, 0.015, 1.46, 10, true), por, { at: [rx, 0.82, pz] }); put(g, sph(0.024, 10, 7), sky, { at: [rx, 1.556, pz] });
  put(g, slab(0.2, 0.04, 0.04, 0.018, 0.01, 3, 1), sky, { at: [-0.04, 0.86, pz] });
  // dial head
  const d = new THREE.Group(); d.position.set(px, 1.452, pz + 0.06); d.rotation.x = -0.14; g.add(d);
  put(d, lathe([[0, -0.036], [0.118, -0.034], [0.148, -0.006], [0.144, 0.026], [0.13, 0.034], [0.122, 0.024]], 26), sky, { rot: [Q, 0, 0] });
  put(d, memo("dialface", () => new THREE.CircleGeometry(0.125, 26)), por, { at: [0, 0, 0.026], shadow: false });
  for (let i = 0; i <= 8; i++) { const a = (-120 + i * 30) * (Math.PI / 180), r = i % 4 ? 0.09 : 0.085; put(d, bit(i % 4 ? 0.01 : 0.014, i % 4 ? 0.018 : 0.028, 0.004), i > 5 ? rose : dark, { at: [Math.sin(a) * r, Math.cos(a) * r, 0.0285], rot: [0, 0, -a], shadow: false }); }
  const nd = new THREE.Group(); nd.name = "mv-needle"; nd.position.set(0, 0, 0.034); d.add(nd);
  put(nd, memo("needle", () => new THREE.CylinderGeometry(0.003, 0.01, 0.1, 5).translate(0, 0.036, 0)), rose, { shadow: false }); put(nd, lathe([[0.019, 0], [0.018, 0.008], [0, 0.013]], 12), rose, { rot: [Q, 0, 0], shadow: false });
  mergeStatic(nd);
  // slider with the arm that swings down onto the head; folded up along the rod when not in use
  const sl = new THREE.Group(); sl.name = "mv-slider"; g.add(sl); sl.position.set(rx, 1.2, pz);
  put(sl, slab(0.064, 0.06, 0.07, 0.024, 0.012, 4, 1), rose, { at: [0, -0.03, 0] });
  const arm = new THREE.Group(); arm.name = "mv-arm"; arm.position.set(0, 0.0, 0.036); arm.rotation.order = "YXZ"; sl.add(arm);
  put(arm, slab(0.07, 0.022, 0.31, 0.032, 0.01, 4, 1), rose, { at: [0, -0.011, 0.14] });
  mergeStatic(arm); mergeStatic(sl);
  const turn = (kg: number) => { nd.rotation.z = -(-120 + Math.max(0, Math.min(120, kg)) * 2) * (Math.PI / 180); };
  /** y = top of the head above the floor; open 0 = arm folded up, 1 = resting on the head */
  const setHeight = (y: number, open = 1) => { sl.position.y = y + 0.013; arm.rotation.set(-(1 - open) * 1.53, open * 0.46, 0); };
  turn(0); setHeight(1.15, 0);
  const p = piece("height-scale", mergeStatic(g), {
    label: "身高體重", footprint: [0.45, 0.5], height: 1.6, anchors: [{ name: "use", at: [0, Y, 0.05], facing: 0, pose: "stand", approach: [0, 0.62] }],
  }, (k, t) => {
    const q = Math.max(0, Math.min(1, k)); setHeight(1.15 + (Y + 1.42 - 1.15) * Math.min(1, q * 2), Math.max(0, q * 2 - 1)); turn(52 * q + (q > 0.05 && q < 0.999 ? Math.sin(t * 9) * 5 * (1 - q) : 0));
  });
  Object.assign(p.userData, { setWeight: turn, setHeight });
  return p;
}
