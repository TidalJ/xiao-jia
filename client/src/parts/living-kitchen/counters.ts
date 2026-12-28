/* Kitchen cabinetry: base cabinets, stove, sink, dishwasher, island, wall pieces, and a run that joins them under one worktop.
   Every module: origin at its floor centre, back at z = -0.31, front at z = +0.31, worktop top at 0.78.
   Pieces with switches expose userData.acts[gameLabel](k, t). */
import * as THREE from "three";
import { C, SIZE, cyl, lathe, cornerSteps, mat, piece, put, rbox, sph, torus, type Anchor, type ColorName, type Piece, type PieceInfo } from "./lite";
import { mergeStatic } from "./bake";
import { cushion, ease, leg, profile, tube } from "./soft";
import { foam, steam, stream, type Fx } from "./fx";

type P3 = [number, number, number];
export type Acts = Record<string, Fx>;
export interface Slot { name: string; at: P3; ry: number; /** free width, depth */ size: [number, number] }

const D = 0.62, H = SIZE.counterH, TOP = 0.056, UNDER = H - TOP, KICK = 0.085, FRONT = 0.283; // FRONT: outer face of doors
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const part = (k: number, a: number, b: number) => ease(cl((k - a) / (b - a)));

/* ---------- small geometry ---------- */
const store = new Map<string, THREE.BufferGeometry>();
const keep = (k: string, f: () => THREE.BufferGeometry) => { let g = store.get(k); if (!g) store.set(k, (g = f())); return g; };
/** Plain box for faces nobody sees the edges of. */
const plain = (w: number, h: number, d: number) => keep(`b${[w, h, d]}`, () => new THREE.BoxGeometry(w, h, d));
const rb = (w: number, h: number, d: number, r = 0.01) => rbox(w, h, d, r, 1);
/** Thin rod or wire without end caps: its ends sit in something or are a few millimetres wide. */
const bar = (len: number, r = 0.006, seg = 6) => cyl(r, r, len, Math.min(seg, 5), true);

/** Shaker front, centred, facing +Z: raised frame with rolled edges, sunk middle, flat back. 60 triangles. */
const shaker = (w: number, h: number, band = 0.05, t = 0.028, sink = 0.012) => keep(`sh${[w, h, band, t, sink]}`, () => {
  const b = 0.009, f = t / 2, q = Math.SQRT1_2;
  const flat = band <= 0;
  const P: [number, number, number, number][] = flat // inset, z, normal out, normal z
    ? [[0, -f, 1, 0], [0, f - b, 1, 0], [b * 0.3, f - b * 0.3, q, q], [b, f, 0, 1]]
    : [[0, -f, 1, 0], [0, f - b, 1, 0], [b * 0.3, f - b * 0.3, q, q], [b, f, 0, 1], [band - b, f, 0, 1], [band - b * 0.3, f - b * 0.3, -q, q], [band, f - b, -q, q], [band + 0.004, f - sink, 0, 1]];
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, out = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
  const v = (s: number, c: number, i: number) => {
    const [u, z, no, nz] = P[i]!, [cx, cy] = cs[c % 4]!, [ox, oy] = out[s]!;
    pos.push(cx * (w / 2 - u), cy * (h / 2 - u), z); nor.push(ox * no, oy * no, nz); uv.push(0, 0);
  };
  for (let s = 0; s < 4; s++) for (let i = 0; i < P.length - 1; i++) { v(s, s, i); v(s, s + 1, i); v(s, s + 1, i + 1); v(s, s, i); v(s, s + 1, i + 1); v(s, s, i + 1); }
  const face = (u: number, z: number, n: number) => {
    const a = w / 2 - u, c = h / 2 - u, q4: [number, number][] = n > 0 ? [[-a, -c], [a, -c], [a, c], [-a, -c], [a, c], [-a, c]] : [[-a, -c], [a, c], [a, -c], [-a, -c], [-a, c], [a, c]];
    for (const [x, y] of q4) { pos.push(x, y, z); nor.push(0, 0, n); uv.push(0, 0); }
  };
  const last = P[P.length - 1]!; face(last[0], last[1], 1); face(0, -f, -1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
});

/** Closed skin over rounded-rectangle sections [y, width, depth, z centre, corner radius]. */
const loft = (secs: [number, number, number, number, number][], c = 3) => keep(`lo${secs}|${c}`, () => {
  const ring = (w: number, d: number, zc: number, r: number) => {
    const o: [number, number][] = [];
    for (let q = 0; q < 4; q++) for (let i = 0; i <= c; i++) {
      const a = (q + i / c) * Math.PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1;
      o.push([sx * (w / 2 - r) + Math.cos(a) * r, zc + sz * (d / 2 - r) + Math.sin(a) * r]);
    }
    return o;
  };
  const n = 4 * (c + 1), pos: number[] = [], idx: number[] = [], uv: number[] = [];
  secs.forEach(([y, w, d, zc, r]) => ring(w, d, zc, r).forEach(([x, z]) => { pos.push(x, y, z); uv.push(0, 0); }));
  for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < n; i++) { const a = s * n + i, b = s * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  for (const s of [0, secs.length - 1]) { // caps
    const base = pos.length / 3; ring(secs[s]![1], secs[s]![2], secs[s]![3], secs[s]![4]).forEach(([x, z]) => { pos.push(x, secs[s]![0], z); uv.push(0, 0); });
    for (let i = 1; i < n - 1; i++) s === 0 ? idx.push(base, base + i, base + i + 1) : idx.push(base, base + i + 1, base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
});

/** Outline with rounded corners. Points are [x, z, corner radius], walked so that the inside is on the left when seen from above with +Z down. */
function outline(s: THREE.Shape | THREE.Path, pts: [number, number, number][], max = 3) {
  const n = pts.length, V = pts.map(([x, z]) => new THREE.Vector2(x, -z));
  for (let i = 0; i < n; i++) {
    const p = V[i]!, a = V[(i + n - 1) % n]!, b = V[(i + 1) % n]!, r = Math.max(pts[i]![2], 1e-4);
    const e = p.clone().add(a.clone().sub(p).setLength(r)), f = p.clone().add(b.clone().sub(p).setLength(r));
    if (i === 0) s.moveTo(e.x, e.y); else s.lineTo(e.x, e.y);
    const m = cornerSteps(r, max); for (let j = 1; j <= m; j++) { const t = j / m, u = 1 - t; s.lineTo(u * u * e.x + 2 * u * t * p.x + t * t * f.x, u * u * e.y + 2 * u * t * p.y + t * t * f.y); }
  }
  s.closePath();
}
/** Round shading for the rolled edge of an extruded plate, while its flat faces stay flat. */
function soften(g: THREE.BufferGeometry) {
  if (g.userData.soft) return g;
  g.userData.soft = true;
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, m = new Map<string, { cap: THREE.Vector3; side: THREE.Vector3; mix: THREE.Vector3 }>(), v = new THREE.Vector3();
  const key = (i: number) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), e = m.get(k) ?? { cap: new THREE.Vector3(), side: new THREE.Vector3(), mix: new THREE.Vector3() };
    v.fromBufferAttribute(n, i); (Math.abs(v.z) > 0.995 ? e.cap : Math.abs(v.z) < 0.02 ? e.side : e.mix).add(v); m.set(k, e);
  }
  for (let i = 0; i < p.count; i++) { const e = m.get(key(i))!, q = e.cap.lengthSq() > 0.5 ? e.cap : e.side.lengthSq() > 0.5 ? e.side : e.mix; v.copy(q).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
const rectPts = (x0: number, z0: number, x1: number, z1: number, r: number): [number, number, number][] => [[x0, z1, r], [x1, z1, r], [x1, z0, r], [x0, z0, r]];
/** Horizontal plate from an outline; put it with rot FLAT, its thickness is centred on y. */
const plate2 = (key: string, pts: [number, number, number][], t: number, bevel: number, holes: [number, number, number][][] = [], cs = 3) =>
  soften(profile(`pl${key}|${pts}|${holes}`, (s) => { outline(s, pts, cs); for (const h of holes) { const p = new THREE.Path(); outline(p, h, cs); s.holes.push(p); } }, t, bevel, cs));
const FLAT: P3 = [-Math.PI / 2, 0, 0];

/* ---------- crockery ---------- */
const bowlG = (r = 0.07, h = 0.055, s = 12) => lathe([[0, 0], [r * 0.5, 0], [r * 0.86, h * 0.5], [r, h], [r * 0.93, h], [r * 0.6, h * 0.3], [0, h * 0.2]], s);
const plateG = (r = 0.09, s = 14) => lathe([[0, 0], [r * 0.6, 0], [r, r * 0.175], [r * 0.62, r * 0.09], [0, r * 0.07]], s);
/** What shows of a plate or bowl that carries another one: foot, wall and rim. */
const plateLow = (r = 0.09, s = 12) => lathe([[r * 0.6, 0], [r, r * 0.16], [r * 0.9, r * 0.185]], s);
const bowlLow = (r = 0.07, h = 0.055, s = 12) => lathe([[r * 0.5, 0], [r * 0.86, h * 0.5], [r, h], [r * 0.8, h * 0.9]], s);
const cupG = (r = 0.036, h = 0.07, s = 12, foot = true) => lathe([...(foot ? [[0, 0]] : []) as [number, number][], [r * 0.72, 0], [r * 0.95, h * 0.25], [r, h], [r * 0.88, h], [r * 0.8, h * 0.3], [0, h * 0.2]], s);
function cup(g: THREE.Object3D, m: THREE.Material, at: P3, rot: P3 = [0, 0, 0], r = 0.036, h = 0.07, foot = true) {
  const c = new THREE.Group(); c.position.set(...at); c.rotation.set(...rot); g.add(c);
  put(c, cupG(r, h, foot ? 10 : 9, foot), m); put(c, torus(h * 0.27, r * 0.19, 4, 7, Math.PI), m, { at: [r * 0.9, h * 0.52, 0], rot: [0, 0, -Math.PI / 2] });
  return c;
}
const jarG = (r: number, h: number, s = 12) => lathe([[0, 0], [r * 0.9, 0], [r, h * 0.08], [r, h * 0.82], [r * 0.82, h * 0.95], [r * 0.8, h], [0, h]], s);
const cap = (r: number, h: number) => lathe([[0, 0], [r, 0], [r, h * 0.7], [r * 0.86, h], [0, h]], 11);

/* ---------- fittings ---------- */
const brass = () => mat("brass", "metal");
const knob = (g: THREE.Object3D, x: number, y: number, z: number) => put(g, lathe([[0, 0], [0.006, 0], [0.006, 0.012], [0.015, 0.018], [0.014, 0.027], [0, 0.031]].slice(1) as [number, number][], 9), brass(), { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });
/** Bar pull, along X or upright. */
function pull(g: THREE.Object3D, x: number, y: number, z: number, len = 0.14, up = false, r = 0.0075, m: THREE.Material = brass()) {
  const p = new THREE.Group(); p.position.set(x, y, z); if (up) p.rotation.z = Math.PI / 2; g.add(p);
  const a = len / 2, d = 0.03;
  put(p, tube([[-a, 0, 0], [-a, 0, d * 0.7], [-a + 0.012, 0, d], [0, 0, d], [a - 0.012, 0, d], [a, 0, d * 0.7], [a, 0, 0]], r, 16, 6), m);
}
const mv = (g: THREE.Object3D, name: string, at: P3 = [0, 0, 0]) => { const o = new THREE.Group(); o.name = `mv-${name}`; o.position.set(...at); g.add(o); return o; };
/** Cloth folded over a rail: front fall `a`, back fall `b`, width along X. */
const cloth = (w: number, a = 0.2, b = 0.13, rr = 0.013) => keep(`cl${[w, a, b, rr]}`, () => {
  const t = 0.009, o = rr + t, s = new THREE.Shape(); // x = depth, y = height, rail centre at 0,0
  s.moveTo(rr, 0); s.lineTo(rr + 0.004, -a * 0.5); s.lineTo(rr - 0.001, -a); s.lineTo(o + 0.002, -a - 0.002); s.lineTo(o + 0.007, -a * 0.5); s.lineTo(o, 0);
  s.absarc(0, 0, o, 0, Math.PI, false); s.lineTo(-o - 0.002, -b); s.lineTo(-rr, -b); s.lineTo(-rr, 0); s.absarc(0, 0, rr, Math.PI, 0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 1, curveSegments: 5 });
  g.translate(0, 0, -(w - 0.008) / 2); g.rotateY(-Math.PI / 2); // depth +x -> +z
  return g;
});

/* ---------- shared carcass ---------- */
export interface UnitOpts { color?: ColorName; /** false inside a run, where one worktop covers all */ top?: boolean }
const lowers = (o: UnitOpts) => mat(o.color ?? "pine", "satin");
const topM = () => mat("cream", "satin");
function carcass(g: THREE.Group, w: number, body: THREE.Material, o: UnitOpts, y1 = UNDER) {
  const t = 0.02, d = FRONT - 0.03 + D / 2, zc = -D / 2 + d / 2, h = y1 - KICK;
  put(g, plain(w - 0.02, KICK, D - 0.12), mat("charcoal"), { at: [0, KICK / 2, -0.055], shadow: false });
  for (const s of [-1, 1]) put(g, rb(t, h, d, 0.004), body, { at: [s * (w / 2 - t / 2), KICK + h / 2, zc] });
  put(g, plain(w - 2 * t, h, 0.012), mat("oak"), { at: [0, KICK + h / 2, -D / 2 + 0.012] });
  put(g, plain(w - 2 * t, 0.02, d), mat("oak"), { at: [0, KICK + 0.01, zc] });
  put(g, plain(w - 2 * t, 0.024, 0.03), body, { at: [0, y1 - 0.012, FRONT - 0.047] });
  if (o.top !== false) put(g, plate2(`top${w}`, rectPts(-w / 2, -D / 2, w / 2, D / 2, 0.028), TOP, 0.018), topM(), { at: [0, H - TOP / 2, 0], rot: FLAT });
}
const stand = (name: string, x = 0, z = D / 2): Anchor => ({ name, at: [x, 0, z + 0.25], facing: Math.PI, pose: "stand", approach: [x, z + 0.36] });
function done(name: string, g: THREE.Group, info: PieceInfo, acts: Acts, def?: string): Piece {
  mergeStatic(g);
  const p = piece(name, g, info, def ? acts[def] : undefined);
  p.userData.acts = acts;
  for (const f of Object.values(acts)) f(0, 0); // everything at rest: doors shut, water off
  return p;
}
/** A pair (or one) of doors on hinges. Returns the opener. */
function doors(g: THREE.Object3D, w: number, y0: number, y1: number, m: THREE.Material, z = FRONT - 0.014, handle: "bar" | "knob" = "knob", handleAt: "top" | "bottom" = "top", band = 0.05): Fx {
  const n = w > 0.42 ? 2 : 1, gap = 0.006, dw = (w - gap * (n + 1)) / n, h = y1 - y0 - gap, hs: THREE.Group[] = [];
  for (let i = 0; i < n; i++) {
    const s = n === 1 || i === 0 ? 1 : -1; // 1: hinge on the left
    const p = mv(g, `door-${i}`, [i === 0 ? -w / 2 + gap : w / 2 - gap, (y0 + y1) / 2, z]);
    put(p, shaker(dw, h, band), m, { at: [s * dw / 2, 0, 0] });
    const hx = s * (dw - 0.026), hy = handleAt === "top" ? h / 2 - 0.075 : -h / 2 + 0.075;
    if (handle === "knob") knob(p, hx, hy, 0.013); else pull(p, hx, hy - (handleAt === "top" ? 0.03 : -0.03), 0.013, 0.12, true);
    mergeStatic(p); p.userData.dir = -s; hs.push(p);
  }
  return (k) => hs.forEach((p, i) => { p.rotation.y = (p.userData.dir as number) * 1.5 * part(k, i * 0.12, 0.88 + i * 0.12); });
}
function crockery(g: THREE.Object3D, w: number, y: number, z: number, set = 0) {
  const po = mat("porcelain", "gloss"), a = mat(set % 2 ? "butter" : "sky", "satin"), x = w / 2 - 0.13;
  if (set % 2 === 0) {
    for (let i = 0; i < 4; i++) put(g, i < 3 ? plateLow(0.09, 12) : plateG(0.09, 12), i % 2 ? a : po, { at: [-x, y + i * 0.014, z], shadow: false });
    for (let i = 0; i < 2; i++) put(g, i < 1 ? bowlLow(0.068, 0.05, 11) : bowlG(0.068, 0.05, 11), i ? po : a, { at: [x, y + i * 0.024, z], shadow: false });
  } else {
    for (let i = 0; i < 3; i++) cup(g, i % 2 ? po : a, [-x + i * (x * 0.95), y, z + (i % 2) * 0.03], [0, 0.6, 0], 0.036, 0.07, false);
  }
}

/* ================= base units ================= */
/** 廚房櫃子. Two doors (or one when narrow) over shelves with crockery, or three drawers. */
export function buildBaseCabinet(w = 0.6, kind: "doors" | "drawers" = "doors", o: UnitOpts = {}): Piece {
  const g = new THREE.Group(), body = lowers(o), acts: Acts = {};
  carcass(g, w, body, o);
  if (kind === "doors") {
    const inside = mv(g, "inside"); inside.visible = false;
    put(inside, plain(w - 0.042, 0.018, 0.44), mat("oak"), { at: [0, 0.4, -0.06], shadow: false });
    crockery(inside, w, KICK + 0.02, 0.02, 0); crockery(inside, w, 0.409, 0.02, 1);
    mergeStatic(inside);
    const open = doors(g, w, KICK, UNDER - 0.006, body);
    acts["廚房櫃子"] = (k, t) => { inside.visible = k > 0.01; open(k, t); };
  } else {
    const hs = [0.15, 0.225, 0.252], gap = 0.006, fr: THREE.Group[] = [], trays: THREE.Object3D[] = [];
    let y = UNDER - 0.006;
    hs.forEach((h, i) => {
      const d = mv(g, `drawer-${i}`, [0, y - h / 2, FRONT - 0.014]);
      put(d, shaker(w - 2 * gap, h - gap, i === 0 ? 0 : 0.042), body); pull(d, 0, i === 0 ? 0 : h * 0.5 - 0.022, 0.013, Math.min(0.17, w * 0.32));
      const tray = new THREE.Group(); d.add(tray);
      const tw = w - 0.07, th = h * 0.55, td = 0.44, oak = mat("oak");
      put(tray, plain(tw, 0.012, td), oak, { at: [0, -h * 0.28, -td / 2 - 0.014], shadow: false });
      for (const s of [-1, 1]) put(tray, plain(0.012, th, td), oak, { at: [s * tw / 2, -h * 0.28 + th / 2, -td / 2 - 0.014], shadow: false });
      put(tray, plain(tw, th, 0.012), oak, { at: [0, -h * 0.28 + th / 2, -td - 0.014], shadow: false });
      if (i === 0) for (let j = 0; j < 6; j++) { // cutlery
        const x = -tw * 0.36 + j * tw * 0.145;
        put(tray, bar(0.15, 0.006, 5), mat("steel", "metal"), { at: [x, -h * 0.2, -0.17], rot: [Math.PI / 2, 0, 0], shadow: false });
        put(tray, sph(0.013, 6, 4), mat("steel", "metal"), { at: [x, -h * 0.2, -0.25], scale: [1, 0.4, 1.7], shadow: false });
      } else crockery(tray, tw, -h * 0.26, -0.18, i + 1);
      d.updateMatrixWorld(true); mergeStatic(tray); tray.name = "mv-tray"; mergeStatic(d); tray.visible = false;
      fr.push(d); trays.push(tray); y -= h;
    });
    acts["廚房櫃子"] = (k) => fr.forEach((d, i) => { const e = part(k, i * 0.1, 0.8 + i * 0.1); d.position.z = FRONT - 0.014 + e * (0.14 + i * 0.085); trays[i]!.visible = e > 0.01; });
  }
  return done(`cabinet-${kind}`, g, { label: "廚房櫃子", footprint: [w, D], height: H, anchors: [stand("use")] }, acts, "廚房櫃子");
}

/** Corner of an L. The 0.62 square sits in the room corner (walls at -X and -Z); 0.06 fillers lead to the next modules at +X and +Z. */
export function buildCornerCabinet(o: UnitOpts = {}): Piece {
  const g = new THREE.Group(), body = lowers(o), f = 0.06, h = UNDER - KICK, F = FRONT - 0.014, e = D / 2 + f;
  put(g, plain(D + f - 0.05, KICK, D - 0.12), mat("charcoal"), { at: [0.03, KICK / 2, -0.055], shadow: false });
  put(g, plain(D - 0.12, KICK, D + f - 0.05), mat("charcoal"), { at: [-0.055, KICK / 2, 0.03], shadow: false });
  // two filler posts meeting in a soft inner corner
  put(g, rb(e - F + 0.028 + 0.0, h - 0.006, 0.028, 0.006), body, { at: [(e + F - 0.028) / 2, KICK + h / 2, F] });
  put(g, rb(0.028, h - 0.006, e - F + 0.028, 0.006), body, { at: [F, KICK + h / 2, (e + F - 0.028) / 2] });
  put(g, plain(D + f, h, 0.01), body, { at: [f / 2, KICK + h / 2, -D / 2 + 0.006] }); put(g, plain(0.01, h, D + f), body, { at: [-D / 2 + 0.006, KICK + h / 2, f / 2] });
  if (o.top !== false) put(g, plate2("corner", [[-D / 2, e, 0.028], [D / 2, e, 0.028], [D / 2, D / 2, 0.03], [e, D / 2, 0.028], [e, -D / 2, 0.028], [-D / 2, -D / 2, 0.028]], TOP, 0.018), topM(), { at: [0, H - TOP / 2, 0], rot: FLAT });
  return done("cabinet-corner", g, { footprint: [D, D], height: H, anchors: [] }, {});
}

/** 煮飯區. Enamel range: glass top, two big burners in front, two small behind, oven with window and towel.
    userData.burners: tops of the grates [front-left, front-right, back-left, back-right]; userData.flames: one Fx for each big burner. */
export function buildStoveUnit(w = 0.76, o: UnitOpts = {}): Piece {
  const g = new THREE.Group(), en = mat("porcelain", "gloss"), dark = mat("charcoal", "gloss"), iron = mat("ink", "satin"), acts: Acts = {};
  const W = w - 0.012, F = FRONT + 0.004, d = F - 0.02 + D / 2;
  put(g, plain(w - 0.02, KICK, D - 0.12), mat("charcoal"), { at: [0, KICK / 2, -0.055], shadow: false });
  put(g, rb(W, UNDER - KICK, d, 0.012), en, { at: [0, (UNDER + KICK) / 2, -D / 2 + d / 2] });
  // drawer strip, oven door, control panel
  put(g, shaker(W - 0.01, 0.075, 0, 0.026), en, { at: [0, KICK + 0.042, F - 0.012] });
  put(g, shaker(W - 0.01, 0.435, 0, 0.034), en, { at: [0, 0.387, F - 0.01] });
  put(g, rbox(W - 0.17, 0.235, 0.02, 0.045, 2), mat("steel", "metal"), { at: [0, 0.35, F + 0.003] });
  put(g, rbox(W - 0.2, 0.205, 0.02, 0.036, 2), dark, { at: [0, 0.35, F + 0.007] });
  pull(g, 0, 0.545, F + 0.005, W - 0.12, false, 0.011);
  put(g, shaker(W - 0.01, 0.092, 0, 0.034), en, { at: [0, 0.662, F - 0.008] });
  put(g, cloth(0.17, 0.2, 0.12, 0.0125), mat("blush", "fabric"), { at: [W * 0.2, 0.545, F + 0.035] });
  // knobs: the two outer ones turn with the flames
  const kg = lathe([[0.024, 0], [0.024, 0.006], [0.019, 0.01], [0.0175, 0.027], [0, 0.03]], 10);
  const turn: THREE.Group[] = [];
  [-0.27, -0.16, 0.16, 0.27].forEach((x, i) => {
    const p = mv(g, `knob-${i}`, [x * (w / 0.76), 0.664, F + 0.009]);
    put(p, kg, brass(), { rot: [Math.PI / 2, 0, 0] }); put(p, plain(0.006, 0.028, 0.006), mat("cream", "satin"), { at: [0, 0.002, 0.0305], shadow: false });
    mergeStatic(p); if (i === 0 || i === 3) turn.push(p);
  });
  put(g, rb(0.09, 0.034, 0.006, 0.006), dark, { at: [0, 0.664, F + 0.011], shadow: false });
  if (o.top !== false) put(g, plate2(`top${w}`, rectPts(-w / 2, -D / 2, w / 2, D / 2, 0.028), TOP, 0.018), topM(), { at: [0, H - TOP / 2, 0], rot: FLAT });
  // glass
  const gy = H + 0.012;
  put(g, plate2(`glass${w}`, rectPts(-W / 2 + 0.03, -0.255, W / 2 - 0.03, 0.235, 0.035), 0.014, 0.005), dark, { at: [0, H + 0.005, 0], rot: FLAT });
  const bs: [number, number, number][] = [[-0.185, 0.055, 0.118], [0.185, 0.055, 0.118], [-0.185, -0.185, 0.062], [0.185, -0.185, 0.062]], burners: P3[] = [], flames: Fx[] = [];
  const gh = 0.034;
  bs.forEach(([x, z, r], i) => {
    const big = i < 2;
    put(g, lathe([[r * 0.5, 0], [r * 0.5, 0.01], [r * 0.38, 0.013], [r * 0.36, 0.019], [0, 0.021]], big ? 16 : 12), mat("steel", "metal"), { at: [x, gy, z], shadow: false });
    put(g, torus(r, 0.0065, 4, big ? 18 : 11), iron, { at: [x, gy + gh - 0.0065, z], rot: [Math.PI / 2, 0, 0] });
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a), l = r * 0.62;
      put(g, bar(l, 0.0058, 4), iron, { at: [x + c * (r - l / 2), gy + gh - 0.006, z + s * (r - l / 2)], rot: [0, -a, Math.PI / 2] });
      put(g, bar(gh - 0.004, 0.0065, 4), iron, { at: [x + c * r, gy + (gh - 0.004) / 2, z + s * r], shadow: false });
    }
    burners.push([x, gy + gh, z]);
    if (big) flames.push(flameRing(g, [x, gy + 0.014, z], r * 0.56));
  });
  const puff = steam(g, [bs[0]![0], gy + 0.2, bs[0]![1]], 4, 0.06, 0.4);
  acts["煮飯區"] = (k, t) => { flames.forEach((f, i) => f(k, t + i * 0.7)); turn.forEach((p, i) => { p.rotation.z = (i ? -1 : 1) * 1.5 * part(k, 0, 0.35); }); puff(part(k, 0.45, 1), t); };
  const p = done("stove", g, { label: "煮飯區", footprint: [w, D], height: gy + gh, anchors: [stand("use")] }, acts, "煮飯區");
  p.userData.burners = burners; p.userData.flames = flames;
  return p;
}
let flameMats: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] | null = null;
/** Ring of small flames that lean outwards, blue outside and amber inside. */
function flameRing(g: THREE.Object3D, at: P3, r: number): Fx {
  flameMats ??= (["denim", "apricot"] as const).map((c, i) => { const m = mat(c, "glow").clone(); m.emissive.set(i ? C.apricot : C.denim); m.color.set(i ? C.butter : C.denim); m.emissiveIntensity = i ? 1.3 : 1; m.transparent = true; m.opacity = i ? 0.95 : 0.85; m.name = `flame-${c}`; return m; }) as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  const root = mv(g, "flame", at); root.visible = false;
  const drop = lathe([[0, 0], [0.0115, 0.017], [0.007, 0.038], [0, 0.056]], 5);
  const sets = [[0, flameMats[0], 1], [1, flameMats[0], 1], [0.5, flameMats[1], 0.62]] as const, ms: THREE.Group[] = [];
  for (const [off, m, sc] of sets) {
    const s = new THREE.Group(); root.add(s); const n = 7;
    for (let i = 0; i < n; i++) { const a = (i + off / 2) / n * Math.PI * 2, q = r * (sc < 1 ? 0.72 : 1); put(s, drop, m, { at: [Math.cos(a) * q, 0, Math.sin(a) * q], rot: [Math.sin(a) * 1.02, 0, -Math.cos(a) * 1.02], scale: sc, shadow: false }); }
    mergeStatic(s); s.children.forEach((c) => { c.castShadow = false; }); ms.push(s);
  }
  return (k, t) => {
    root.visible = k > 0.02;
    ms.forEach((s, i) => { const f = 1 + 0.16 * Math.sin(t * 13 + i * 2.1) + 0.08 * Math.sin(t * 23 + i * 4); s.scale.set(0.86 + 0.14 * k, Math.max(k * f, 0.01), 0.86 + 0.14 * k); s.rotation.y = Math.sin(t * 3 + i) * 0.06; });
  };
}

/* ---------- sink ---------- */
const SINK = { w: 0.68, z0: -0.2, z1: 0.327, wall: 0.05, h: 0.25 };
const leafG = keep("leaf", () => {
  const g = new THREE.SphereGeometry(1, 7, 6), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = (z + 1) / 2, wd = 0.22 + 0.62 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62); p.setXYZ(i, x * wd * 0.046, y * 0.007 + x * x * 0.026 + 0.004 * Math.sin(x * 7 + z * 5) + u * u * 0.03, u * 0.13); }
  g.computeVertexNormals(); return g;
});
function pakChoi(g: THREE.Object3D, at: P3, ry: number, s = 1) {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.y = ry; o.scale.setScalar(s); g.add(o);
  put(o, sph(0.026, 8, 5), mat("porcelain", "satin"), { scale: [1, 0.75, 1.5], shadow: false });
  [-0.62, -0.2, 0.22, 0.6].forEach((a, i) => put(o, leafG, mat(i % 2 ? "leaf" : "leafDark", "satin"), { at: [Math.sin(a) * 0.02, i % 2 ? 0.012 : 0, 0.015], rot: [-0.12 - (i % 2) * 0.16, a, a * 0.4], shadow: false }));
}
/** 水槽水龍頭 / 洗菜 / 洗碗. Farmhouse sink with a real basin and a bridge tap. The three acts are independent. */
export function buildSinkUnit(w = 0.9, o: UnitOpts = {}): Piece {
  const g = new THREE.Group(), body = lowers(o), en = mat("porcelain", "gloss"), acts: Acts = {}, S = SINK, rim = H + 0.008, zc = (S.z0 + S.z1) / 2, sd = S.z1 - S.z0, floor = rim - S.h + 0.034;
  const low = rim - S.h - 0.012;
  carcass(g, w, body, { ...o, top: false }, low);
  for (const s of [-1, 1]) { // cabinet cheeks beside the apron
    const cw = (w - S.w) / 2; put(g, rb(cw, UNDER - low + 0.004, FRONT + D / 2, 0.006), body, { at: [s * (w / 2 - cw / 2), (UNDER + low) / 2, (FRONT - D / 2) / 2] });
  }
  put(g, plain(S.w, UNDER - low, 0.05), body, { at: [0, (UNDER + low) / 2, -D / 2 + 0.03] });
  if (o.top !== false) put(g, plate2(`tops${w}`, topWithSink(-w / 2, w / 2, [0]), TOP, 0.018), topM(), { at: [0, H - TOP / 2, 0], rot: FLAT });
  // basin: a ring wall and a floor
  put(g, plate2("sink", rectPts(-S.w / 2, S.z0, S.w / 2, S.z1, 0.045), S.h, 0.014, [rectPts(-S.w / 2 + S.wall, S.z0 + S.wall, S.w / 2 - S.wall, S.z1 - S.wall, 0.07).reverse()], 4), en, { at: [0, rim - S.h / 2, 0], rot: FLAT });
  put(g, plain(S.w - 0.06, 0.02, sd - 0.06), en, { at: [0, floor - 0.01, zc], shadow: false });
  put(g, lathe([[0.034, 0], [0.034, 0.004], [0.026, 0.005], [0.022, 0.001], [0, 0.001]], 12), mat("steel", "metal"), { at: [0, floor, zc], shadow: false });
  // bridge tap
  const m = brass(), fz = -0.255, fy = H;
  put(g, lathe([[0.026, 0], [0.026, 0.008], [0.015, 0.016], [0.013, 0.06]], 12), m, { at: [0, fy, fz] });
  const top = 0.27, reach = 0.235;
  put(g, tube([[0, fy + 0.04, fz], [0, fy + top * 0.62, fz], [0, fy + top * 0.9, fz + reach * 0.16], [0, fy + top, fz + reach * 0.5], [0, fy + top * 0.9, fz + reach * 0.86], [0, fy + top * 0.7, fz + reach]], 0.0115, 26, 8), m);
  put(g, cyl(0.0135, 0.0155, 0.03, 10), m, { at: [0, fy + top * 0.7 - 0.012, fz + reach] });
  for (const s of [-1, 1]) {
    put(g, lathe([[0.019, 0], [0.019, 0.006], [0.011, 0.012], [0.01, 0.038], [0, 0.04]], 10), m, { at: [s * 0.095, fy, fz] });
    put(g, bar(0.095, 0.007), m, { at: [s * 0.05, fy + 0.026, fz], rot: [0, 0, Math.PI / 2] });
    const l = mv(g, `lever-${s}`, [s * 0.095, fy + 0.042, fz]);
    put(l, sph(0.012, 8, 6), m); put(l, tube([[0, 0, 0], [s * 0.022, 0.008, 0.006], [s * 0.05, 0.013, 0.014]], 0.006, 6, 6), en); mergeStatic(l);
  }
  const levers = g.children.filter((c) => c.name.startsWith("mv-lever"));
  const water = stream(g, [0, fy + top * 0.7 - 0.026, fz + reach], fy + top * 0.7 - 0.026 - floor, 0.012);
  acts["水槽水龍頭"] = (k, t) => { water(k, t); levers.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * -0.9 * part(k, 0, 0.5); }); };
  // risen water, shared by both washing acts (the higher one wins)
  const wm = mat("water", "glass").clone(); wm.opacity = 0.62; wm.name = "sink-water";
  const pool = mv(g, "pool", [0, floor, zc]); pool.visible = false;
  put(pool, plate2("pool", rectPts(-S.w / 2 + S.wall - 0.004, -sd / 2 + S.wall - 0.004, S.w / 2 - S.wall + 0.004, sd / 2 - S.wall + 0.004, 0.07), 0.006, 0), wm, { rot: FLAT, shadow: false });
  const lvl = [0, 0], level = () => { const k = Math.max(lvl[0]!, lvl[1]!); pool.visible = k > 0.02; pool.position.y = floor + 0.006 + 0.125 * k; return pool.position.y; };
  // vegetables
  const veg = mv(g, "veg", [0, 0, zc]); veg.visible = false;
  const items: THREE.Object3D[] = [];
  const add = (x: number, z: number, f: (p: THREE.Group) => void) => { const q = new THREE.Group(); q.position.set(x, 0, z); f(q); mergeStatic(q); q.traverse((c) => { c.castShadow = false; }); veg.add(q); items.push(q); };
  add(-0.2, -0.06, (q) => pakChoi(q, [0, 0, 0], 1.25, 1.1)); add(-0.06, 0.1, (q) => pakChoi(q, [0, 0, 0], 4.5, 1));
  add(0.17, 0.07, (q) => { put(q, sph(0.045, 11, 7), mat("terracotta", "gloss"), { scale: [1, 0.85, 1] }); for (let i = 0; i < 5; i++) put(q, plain(0.024, 0.003, 0.007), mat("leafDark"), { at: [Math.cos(i * 1.257) * 0.012, 0.039, Math.sin(i * 1.257) * 0.012], rot: [0, -i * 1.257, -0.25] }); });
  add(0.12, -0.08, (q) => { put(q, lathe([[0, 0], [0.007, 0.01], [0.019, 0.1], [0.021, 0.125], [0.012, 0.135], [0, 0.136]], 10), mat("apricot", "satin"), { at: [-0.06, 0, 0], rot: [0, 0.5, -Math.PI / 2] }); for (let i = 0; i < 3; i++) put(q, leafG, mat("leaf", "satin"), { at: [0.05, 0.002, -0.06], rot: [-0.2, Math.PI / 2 + i * 0.5, 0], scale: [0.35, 0.8, 0.5] }); });
  acts["洗菜"] = (k, t) => {
    lvl[0] = part(k, 0, 0.7); const y = level(), s = part(k, 0.1, 0.8); veg.visible = s > 0.01; veg.position.y = Math.max(y, floor + 0.04);
    items.forEach((q, i) => { q.scale.setScalar(Math.max(s, 1e-3)); q.position.y = 0.004 + Math.sin(t * 2.6 + i * 1.9) * 0.007; q.rotation.y = Math.sin(t * 0.8 + i * 2.2) * 0.35; q.rotation.z = Math.sin(t * 2.1 + i) * 0.08; });
  };
  // dishes
  const dish = mv(g, "dish", [0, 0, zc]); dish.visible = false;
  put(dish, plateG(0.1, 14), en, { at: [-0.12, 0.02, 0.02], rot: [0.12, 0, -0.5], shadow: false }); put(dish, plateG(0.1, 14), mat("denim", "satin"), { at: [-0.075, 0.014, -0.01], rot: [-0.1, 0, -0.62], shadow: false });
  put(dish, bowlG(0.066, 0.055), mat("butter", "satin"), { at: [0.13, 0.03, 0.03], rot: [0.3, 0, 0.25], shadow: false }); cup(dish, mat("blush", "satin"), [0.05, 0.03, -0.1], [0.5, 0.5, 0.3]);
  mergeStatic(dish);
  const suds = foam(g, [0, floor + 0.13, zc], 0.46, 0.3, 14, 0.042);
  acts["洗碗"] = (k, t) => { lvl[1] = part(k, 0, 0.7); level(); const s = part(k, 0.15, 0.8); dish.visible = s > 0.01; dish.scale.setScalar(Math.max(s, 1e-3)); dish.position.y = floor + 0.02 + 0.05 * s + Math.sin(t * 2) * 0.004; suds(part(k, 0.4, 1), t); };
  const open = doors(g, w, KICK, low - 0.004, body);
  acts["廚房櫃子"] = open;
  return done("sink", g, { label: "水槽水龍頭", footprint: [w, D], height: H + top, anchors: [stand("use"), stand("use-left", -0.23), stand("use-right", 0.23)] }, acts, "水槽水龍頭");
}
/** Outer corner radii are 0.028, well above the 0.018 edge roll: a smaller one folds the rolled outline over itself and breaks the top face. */
/** Worktop outline from x0 to x1 with open-front notches for sinks centred at `sinks`. */
function topWithSink(x0: number, x1: number, sinks: number[], side = 0): [number, number, number][] {
  const p: [number, number, number][] = [], f = D / 2, n = SINK.w / 2 + 0.002;
  if (side > 0) p.push([x0, -D / 2 + side, 0.028], [x0 + D, -D / 2 + side, 0.028], [x0 + D, f, 0.03]); else p.push([x0, f, 0.028]);
  for (const s of [...sinks].sort((a, b) => a - b)) p.push([s - n, f, 0.028], [s - n, SINK.z0 - 0.002, 0.055], [s + n, SINK.z0 - 0.002, 0.055], [s + n, f, 0.028]);
  p.push([x1, f, 0.028], [x1, -f, 0.028], [x0, -f, 0.028]);
  return p;
}

/** Drying rack for the worktop: wire frame on an oak tray, four plates, a bowl, two cups. */
export function buildDishRack(): Piece {
  const g = new THREE.Group(), wire = brass(), W = 0.4, Z = 0.26, po = mat("porcelain", "gloss"), sky = mat("sky", "satin");
  put(g, plate2("rack", rectPts(-W / 2, -Z / 2, W / 2, Z / 2, 0.03), 0.018, 0.006), mat("oak", "satin"), { at: [0, 0.009, 0], rot: FLAT });
  for (const [y, a] of [[0.045, 0.02], [0.115, 0.012]] as const) for (const s of [-1, 1]) {
    put(g, bar(W - 2 * a, 0.0045, 5), wire, { at: [0, y, s * (Z / 2 - a)], rot: [0, 0, Math.PI / 2], shadow: false }); put(g, bar(Z - 2 * a, 0.0045, 5), wire, { at: [s * (W / 2 - a), y, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, bar(0.1, 0.0055, 5), wire, { at: [x * (W / 2 - 0.016), 0.067, z * (Z / 2 - 0.016)], shadow: false });
  for (let i = 0; i < 4; i++) put(g, plateG(0.092, 14), i === 1 ? sky : po, { at: [-0.145 + i * 0.05, 0.118, 0], rot: [0, 0, 1.36] });
  put(g, bowlG(0.062, 0.05), sky, { at: [0.115, 0.1, -0.045], rot: [Math.PI - 0.2, 0, 0.1] });
  cup(g, po, [0.09, 0.098, 0.068], [Math.PI, 0.5, 0]);
  return done("dish-rack", g, { footprint: [0, 0], height: 0.22, anchors: [], mount: "surface" }, {});
}

/** 洗碗機. Panel-ready front; the door folds down on its foot, the lower rack rolls out over it. */
export function buildDishwasherUnit(w = 0.6, o: UnitOpts = {}): Piece {
  const g = new THREE.Group(), body = lowers(o), st = mat("steel", "metal"), acts: Acts = {}, t = 0.02, zf = FRONT - 0.03, d = zf + D / 2, zc = -D / 2 + d / 2, h = UNDER - KICK;
  put(g, plain(w - 0.02, KICK, D - 0.12), mat("charcoal"), { at: [0, KICK / 2, -0.055], shadow: false });
  for (const s of [-1, 1]) put(g, rb(t, h, d, 0.004), body, { at: [s * (w / 2 - t / 2), KICK + h / 2, zc] });
  if (o.top !== false) put(g, plate2(`top${w}`, rectPts(-w / 2, -D / 2, w / 2, D / 2, 0.028), TOP, 0.018), topM(), { at: [0, H - TOP / 2, 0], rot: FLAT });
  // steel tub
  const inW = w - 2 * t; const lin = mat("stone", "satin");
  put(g, plain(inW, 0.012, d - 0.02), lin, { at: [0, KICK + 0.016, zc], shadow: false }); put(g, plain(inW, 0.02, d - 0.02), lin, { at: [0, UNDER - 0.012, zc], shadow: false });
  put(g, plain(inW, h, 0.012), lin, { at: [0, KICK + h / 2, -D / 2 + 0.014], shadow: false }); for (const s of [-1, 1]) put(g, plain(0.006, h - 0.03, d - 0.02), lin, { at: [s * (inW / 2 - 0.003), KICK + h / 2, zc], shadow: false });
  // door, hinged at its foot
  const door = mv(g, "door", [0, KICK + 0.014, FRONT - 0.014]), dh = h - 0.022, ph = dh - 0.075;
  put(door, shaker(w - 0.012, ph, 0.05), body, { at: [0, ph / 2 - 0.006, 0] });
  put(door, shaker(w - 0.012, 0.075, 0, 0.028), st, { at: [0, ph + 0.036, 0] });
  put(door, rb(inW - 0.04, dh - 0.06, 0.022, 0.01), lin, { at: [0, dh / 2, -0.022], shadow: false });
  pull(door, 0, ph - 0.03, 0.013, w * 0.5, false, 0.009); mergeStatic(door);
  const glow = mat("glowCool", "glow").clone(); glow.emissiveIntensity = 0.15; glow.name = "dishwasher-display";
  const dg = new THREE.Group(); dg.name = "mv-display"; door.add(dg); put(dg, rb(0.085, 0.026, 0.006, 0.006), glow, { at: [w * 0.27, ph + 0.036, 0.0145], shadow: false }); for (let i = 0; i < 3; i++) put(dg, cyl(0.007, 0.007, 0.006, 8), i ? mat("charcoal") : glow, { at: [-w * 0.33 + i * 0.03, ph + 0.036, 0.0145], rot: [Math.PI / 2, 0, 0], shadow: false });
  // racks
  const rack = (y: number, name: string) => {
    const r = mv(g, name, [0, y, zc + 0.01]), a = inW / 2 - 0.022, b = 0.215, wm = mat("steel", "metal"); r.visible = false;
    for (const [yy, i] of [[0, 0], [0.085, 1]] as const) for (const s of [-1, 1]) { put(r, bar(a * 2, 0.004 + i * 0.001, 5), wm, { at: [0, yy, s * b], rot: [0, 0, Math.PI / 2], shadow: false }); put(r, bar(b * 2, 0.004 + i * 0.001, 5), wm, { at: [s * a, yy, 0], rot: [Math.PI / 2, 0, 0], shadow: false }); }
    for (const x of [-1, 0, 1]) for (const s of [-1, 1]) put(r, bar(0.085, 0.004, 5), wm, { at: [x * a, 0.042, s * b], shadow: false });
    for (const x of [-0.5, 0, 0.5]) put(r, bar(b * 2, 0.0035, 5), wm, { at: [x * a, 0, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
    return r;
  };
  const lo = rack(0.145, "rack-low"), up = rack(0.46, "rack-up"), po = mat("porcelain", "gloss"), sky = mat("sky", "satin");
  for (let i = 0; i < 6; i++) put(lo, plateG(0.1, 11), i % 3 === 1 ? sky : po, { at: [-0.2 + i * 0.054, 0.1, -0.05], rot: [0, 0, 1.4], shadow: false });
  for (let i = 0; i < 2; i++) put(lo, bowlG(0.062, 0.05, 11), i ? po : mat("butter", "satin"), { at: [0.165, 0.075, -0.11 + i * 0.15], rot: [Math.PI - 0.35, 0, 0], shadow: false });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) put(up, lathe([[0, 0], [0.0245, 0], [0.0323, 0.016], [0.034, 0.065]], 9), (i + j) % 2 ? sky : po, { at: [-0.15 + i * 0.15, 0.072, -0.1 + j * 0.16], rot: [Math.PI, 0, 0], shadow: false });
  mergeStatic(lo); mergeStatic(up);
  const puff = steam(g, [0, 0.5, FRONT + 0.02], 4, 0.06, 0.4);
  acts["洗碗機"] = (k, time) => {
    door.rotation.x = part(k, 0, 0.6) * Math.PI / 2; const e = part(k, 0.5, 1); lo.position.z = zc + 0.01 + e * 0.34; up.position.z = zc + 0.01 + e * 0.14; lo.visible = up.visible = k > 0.01;
    glow.emissiveIntensity = 0.15 + 1.2 * k * (0.85 + 0.15 * Math.sin(time * 4)); puff(part(k, 0.3, 0.7) * (0.9 - 0.3 * part(k, 0.8, 1)), time);
  };
  return done("dishwasher", g, { label: "洗碗機", footprint: [w, D], height: H, anchors: [{ ...stand("use", -0.0), at: [-(w / 2 + 0.2), 0, D / 2 + 0.22], facing: Math.PI * 0.8, approach: [-(w / 2 + 0.2), D / 2 + 0.36] }] }, acts, "洗碗機");
}

/* ================= wall pieces (back at z = 0, origin at the bottom centre) ================= */
/** Plaster hood with an oak band. Hang its bottom at y = 1.30 over the stove (top at 1.90). */
export function buildRangeHood(w = 0.8): Piece {
  const g = new THREE.Group(), d = 0.44;
  put(g, loft([[0.05, w - 0.02, d - 0.01, d / 2 - 0.005, 0.03], [0.12, w - 0.03, d - 0.02, d / 2 - 0.01, 0.035], [0.18, w * 0.84, d * 0.86, d * 0.43, 0.045], [0.25, w * 0.66, d * 0.73, d * 0.365, 0.05], [0.33, w * 0.53, d * 0.64, d * 0.32, 0.05], [0.44, w * 0.46, d * 0.59, d * 0.295, 0.05], [0.6, w * 0.44, d * 0.57, d * 0.285, 0.05]], 3), mat("cream", "matte"));
  put(g, rbox(w, 0.075, d, 0.018, 2), mat("oak", "satin"), { at: [0, 0.0375, d / 2] });
  put(g, plain(w - 0.12, 0.006, d - 0.12), mat("charcoal"), { at: [0, -0.001, d / 2], shadow: false });
  for (const x of [-0.17, 0.17]) put(g, cyl(0.035, 0.035, 0.006, 14), mat("glowWarm", "glow"), { at: [x, -0.004, d / 2 + 0.05], shadow: false });
  put(g, tube([[-w / 2 + 0.06, 0.036, d - 0.003], [-w / 2 + 0.06, 0.036, d + 0.028], [0, 0.036, d + 0.03], [w / 2 - 0.06, 0.036, d + 0.028], [w / 2 - 0.06, 0.036, d - 0.003]], 0.0065, 28, 6), brass());
  return done("range-hood", g, { footprint: [0, 0], height: 0.6, anchors: [], mount: "wall" }, {});
}
/** 廚房櫃子 (upper). Hang its bottom at y = 1.30; 0.52 high, 0.3 deep. */
export function buildWallCabinet(w = 0.6, o: { color?: ColorName } = {}): Piece {
  const g = new THREE.Group(), m = mat(o.color ?? "cream", "satin"), h = 0.52, d = 0.3, t = 0.018, oak = mat("oak"), acts: Acts = {};
  for (const s of [-1, 1]) put(g, rb(t, h, d - 0.028, 0.004), m, { at: [s * (w / 2 - t / 2), h / 2, (d - 0.028) / 2] });
  put(g, plain(w - 2 * t, h, 0.01), oak, { at: [0, h / 2, 0.006] });
  put(g, rb(w, 0.02, d - 0.004, 0.006), m, { at: [0, 0.01, d / 2] }); put(g, rbox(w + 0.02, 0.026, d + 0.012, 0.01, 1), m, { at: [0, h + 0.003, d / 2 + 0.004] });
  const inside = mv(g, "inside"); inside.visible = false;
  put(inside, plain(w - 2 * t, 0.016, d - 0.06), oak, { at: [0, 0.27, d / 2 - 0.015], shadow: false }); crockery(inside, w, 0.02, d / 2, 1); crockery(inside, w, 0.278, d / 2, 0); mergeStatic(inside);
  const open = doors(g, w, 0.02, h - 0.008, m, d - 0.014, "knob", "bottom", 0.045);
  acts["廚房櫃子"] = (k, t2) => { inside.visible = k > 0.01; open(k, t2); };
  return done("wall-cabinet", g, { label: "廚房櫃子", footprint: [0, 0], height: h + 0.02, anchors: [], mount: "wall" }, acts, "廚房櫃子");
}
/** Oak shelf on brass brackets: jars and bowls above, cups on hooks below. Put its bottom at y = 1.18 (board at 1.30). */
export function buildWallShelf(w = 0.9): Piece {
  const g = new THREE.Group(), y = 0.12, d = 0.2, oak = mat("oak", "satin"), po = mat("porcelain", "gloss"), br = brass(), sg = mat("sage", "satin"), ho = mat("honey", "satin"), bl = mat("blush", "satin");
  put(g, rbox(w, 0.034, d, 0.012, 2), oak, { at: [0, y + 0.017, d / 2] });
  for (const s of [-1, 1]) put(g, tube([[s * (w / 2 - 0.1), y - 0.075, 0.006], [s * (w / 2 - 0.1), y - 0.012, 0.012], [s * (w / 2 - 0.1), y - 0.005, 0.03], [s * (w / 2 - 0.1), y - 0.005, d - 0.03]], 0.0065, 12, 6), br);
  const top = y + 0.034, jar = (x: number, r: number, h: number, m: THREE.Material) => { put(g, jarG(r, h), m, { at: [x, top, 0.1] }); put(g, cap(r * 0.86, 0.02), ho, { at: [x, top + h, 0.1] }); put(g, sph(0.009, 6, 4), ho, { at: [x, top + h + 0.024, 0.1], shadow: false }); };
  const u = w / 0.9; jar(-0.36 * u, 0.047, 0.13, po); jar(-0.25 * u, 0.042, 0.1, sg); jar(-0.155 * u, 0.036, 0.072, bl);
  for (let i = 0; i < 3; i++) put(g, bowlG(0.07 - i * 0.002, 0.052), i === 1 ? sg : po, { at: [0.02 * u, top + i * 0.026, 0.1] });
  // small potted herb
  put(g, lathe([[0, 0], [0.034, 0], [0.047, 0.07], [0.052, 0.072], [0.052, 0.086], [0.042, 0.086], [0, 0.078]], 14), bl, { at: [0.33 * u, top, 0.1] });
  for (let i = 0; i < 7; i++) { const a = i * 2.4, q = i ? 0.024 : 0; put(g, sph(0.027, 8, 6), mat("leaf"), { at: [0.33 * u + Math.cos(a) * q, top + 0.105 + (i % 3) * 0.016 + (i ? 0 : 0.024), 0.1 + Math.sin(a) * q], scale: [1, 0.9, 1] }); }
  put(g, jarG(0.03, 0.15), po, { at: [0.18 * u, top, 0.1] }); put(g, lathe([[0, 0], [0.01, 0], [0.01, 0.03], [0, 0.034]], 8), ho, { at: [0.18 * u, top + 0.148, 0.1] });
  [-0.24, -0.08, 0.08, 0.24].forEach((x, i) => {
    put(g, tube([[x * u, y + 0.002, 0.11], [x * u, y - 0.012, 0.11], [x * u, y - 0.022, 0.118], [x * u, y - 0.016, 0.128]], 0.003, 8, 5), br, { shadow: false });
    // hangs by its handle: the handle's top rests in the hook
    const c = cup(g, i % 2 ? po : sg, [x * u, y - 0.052, 0.112], [0, Math.PI / 2, 0]); c.rotation.set(0, 0, 0); c.rotation.order = "YXZ"; c.rotation.y = Math.PI / 2 + 0.25; c.rotation.z = 1.15; c.position.set(x * u - 0.0, y - 0.078, 0.124);
  });
  return done("wall-shelf", g, { footprint: [0, 0], height: 0.33, anchors: [], mount: "wall" }, {});
}
/** Zellige-like tiles with a real pillow edge (10 triangles each). Bottom edge at y = 0, back at z = 0, 0.016 thick. */
export function buildBacksplash(w = 3.9, h = 0.27): Piece {
  const g = new THREE.Group();
  const nx = Math.max(1, Math.round(w / 0.135)), ny = Math.max(1, Math.round(h / 0.135)), tw = w / nx, th = h / ny, gap = 0.0035, b = 0.009, z0 = 0.007, z1 = 0.0155;
  const mk = (which: number) => keep(`ti${[w, h, which]}`, () => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [];
    const quad = (a: P3, c: P3, d: P3, e: P3, n: P3) => { for (const p of [a, c, d, a, d, e]) { pos.push(...p); nor.push(...n); uv.push(0, 0); } };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const hsh = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1; if ((hsh > 0.72 ? 1 : 0) !== which) continue;
      const x0 = -w / 2 + i * tw + gap / 2, x1 = x0 + tw - gap, y0 = j * th + gap / 2, y1 = y0 + th - gap, tx = (hsh * 7 % 1 - 0.5) * 0.05, ty = (hsh * 13 % 1 - 0.5) * 0.05, n = 0.7;
      const A: P3 = [x0, y0, z0], B: P3 = [x1, y0, z0], Cc: P3 = [x1, y1, z0], E: P3 = [x0, y1, z0], a: P3 = [x0 + b, y0 + b, z1], c: P3 = [x1 - b, y0 + b, z1], d: P3 = [x1 - b, y1 - b, z1], e: P3 = [x0 + b, y1 - b, z1];
      quad(a, c, d, e, [tx, ty, 1]); quad(A, B, c, a, [0, -n, n]); quad(B, Cc, d, c, [n, 0, n]); quad(Cc, E, e, d, [0, n, n]); quad(E, A, a, e, [-n, 0, n]);
    }
    const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); return q;
  });
  put(g, plain(w, h, 0.0085), mat("linen"), { at: [0, h / 2, 0.00425], shadow: false });
  put(g, mk(0), mat("porcelain", "gloss"), { shadow: false }); put(g, mk(1), mat("cream", "gloss"), { shadow: false });
  return done("backsplash", g, { footprint: [0, 0], height: h, anchors: [], mount: "wall" }, {});
}

/* ================= island and stools ================= */
/** 切菜區. Oak block on a cabinet with open shelves at one end; the far side overhangs for two stools.
    userData.board: free spot for the chopping board. Stools go at userData.stools. */
export function buildIsland(o: UnitOpts = {}): Piece {
  const g = new THREE.Group(), body = lowers(o), W = 1.3, Z = 0.72, HT = 0.8, T = 0.07, u = HT - T, oak = mat("oak", "satin"), acts: Acts = {};
  put(g, rbox(W, T, Z, 0.022, 3), oak, { at: [0, HT - T / 2, 0] });
  for (let i = 1; i < 6; i++) put(g, plain(0.004, 0.0015, Z - 0.05), mat("honey"), { at: [-W / 2 + i * W / 6, HT + 0.0002, 0], shadow: false }); // block seams
  const bz0 = -0.15, bz1 = 0.315, bd = bz1 - bz0, zc = (bz0 + bz1) / 2, bw = 1.16, sh = 0.36, x0 = -bw / 2, xs = bw / 2 - sh, h = u - KICK; // cabinet from x0 to xs, shelves from xs to bw/2
  put(g, plain(bw - 0.06, KICK, bd - 0.08), mat("charcoal"), { at: [0, KICK / 2, zc - 0.01], shadow: false });
  const t = 0.022, dz = bd - 0.03;
  for (const x of [x0 + t / 2, xs - t / 2, bw / 2 - t / 2]) put(g, rb(t, h, dz, 0.005), body, { at: [x, KICK + h / 2, bz0 + dz / 2] });
  put(g, plain(bw - 0.01, 0.022, dz - 0.01), body, { at: [0, KICK + 0.011, bz0 + dz / 2] });
  // back towards the stools: two sunk panels
  for (const s of [-1, 1]) put(g, shaker(bw / 2 - 0.004, h - 0.006, 0.065), body, { at: [s * bw / 4, KICK + h / 2, bz0 - 0.004], rot: [0, Math.PI, 0] });
  put(g, plain(xs - x0 - 0.04, h, 0.01), oak, { at: [(x0 + xs) / 2, KICK + h / 2, bz0 + 0.02], shadow: false });
  // front: a drawer over doors
  const cw = xs - x0, cx = (x0 + xs) / 2, dr = new THREE.Group(); dr.position.x = cx; g.add(dr);
  const top = mv(dr, "drawer", [0, u - 0.006 - 0.075, bz1 - 0.014]); put(top, shaker(cw - 0.012, 0.144, 0), body); pull(top, -cw * 0.24, 0, 0.013, 0.14); pull(top, cw * 0.24, 0, 0.013, 0.14); mergeStatic(top);
  const inside = mv(dr, "inside"); inside.visible = false; crockery(inside, cw, KICK + 0.024, zc + 0.05, 0); mergeStatic(inside);
  const open = doors(dr, cw, KICK, u - 0.158, body, bz1 - 0.014);
  acts["廚房櫃子"] = (k, tt) => { inside.visible = k > 0.01; open(k, tt); };
  // open shelves
  const sx = (xs + bw / 2) / 2, sw = sh - 2 * t; put(g, rb(sw, 0.022, dz - 0.02, 0.005), oak, { at: [sx, 0.41, bz0 + dz / 2] }); put(g, plain(sw, 0.006, dz - 0.02), oak, { at: [sx, KICK + 0.025, bz0 + dz / 2] });
  const po = mat("porcelain", "gloss"), ho = mat("honey", "satin");
  for (let i = 0; i < 3; i++) put(g, i < 2 ? bowlLow(0.1 - i * 0.004, 0.07, 14) : bowlG(0.1 - i * 0.004, 0.07, 14), i === 1 ? mat("butter", "satin") : po, { at: [sx, 0.421 + i * 0.03, zc + 0.05] });
  put(g, loft([[0, 0.24, 0.24, 0, 0.05], [0.01, 0.25, 0.25, 0, 0.05], [0.15, 0.28, 0.27, 0, 0.055], [0.165, 0.29, 0.28, 0, 0.055], [0.18, 0.28, 0.27, 0, 0.055]], 3), ho, { at: [sx, KICK + 0.03, zc + 0.05] }); // basket
  for (const s of [-1, 1]) put(g, tube([[sx + s * 0.142, KICK + 0.17, zc], [sx + s * 0.15, KICK + 0.215, zc + 0.025], [sx + s * 0.15, KICK + 0.215, zc + 0.075], [sx + s * 0.142, KICK + 0.17, zc + 0.1]], 0.008, 10, 6), ho);
  put(g, cushion(0.2, 0.06, 0.2, 0.028, 0.02, 1), mat("blush", "fabric"), { at: [sx, KICK + 0.215, zc + 0.05] });
  // towel bar on the closed end
  const tx = x0 - 0.036; put(g, tube([[x0, 0.6, zc - 0.15], [tx + 0.006, 0.6, zc - 0.15], [tx, 0.6, zc - 0.14], [tx, 0.6, zc], [tx, 0.6, zc + 0.14], [tx + 0.006, 0.6, zc + 0.15], [x0, 0.6, zc + 0.15]], 0.0085, 26, 6), brass());
  put(g, cloth(0.17, 0.24, 0.15, 0.01), mat("cream", "fabric"), { at: [tx, 0.6, zc + 0.02], rot: [0, -Math.PI / 2, 0] });
  const A = (name: string, x: number): Anchor => stand(name, x, Z / 2);
  const p = done("island", g, { label: "切菜區", footprint: [W, Z], height: HT, anchors: [A("use-tuan", -0.29), A("use-shu", 0.29)] }, acts, "廚房櫃子");
  p.userData.board = [-0.2, HT, 0.1] as P3; p.userData.stools = [{ at: [-0.3, 0, -0.57], ry: 0 }, { at: [0.3, 0, -0.57], ry: 0 }];
  return p;
}
/** Bar stool, seat at 0.50, faces +Z (towards the counter). */
export function buildStool(color: ColorName = "blush"): Piece {
  const g = new THREE.Group(), wood = mat("honey", "satin"), h = 0.5, sp = 0.085;
  put(g, lathe([[0, 0], [0.15, 0], [0.164, 0.012], [0.164, 0.026], [0.15, 0.034], [0, 0.034]], 24), wood, { at: [0, h - 0.078, 0] });
  put(g, lathe([[0, 0], [0.142, 0], [0.162, 0.014], [0.164, 0.026], [0.146, 0.042], [0.08, 0.05], [0, 0.052]], 24), mat(color, "fabric"), { at: [0, h - 0.05, 0] });
  const L = h - 0.07;
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const a = Math.atan(sp / L); put(g, leg(L / Math.cos(a) / Math.cos(a) - 0.003, 0.022, 0.014, 10), wood, { at: [x * 0.092, h - 0.07, z * 0.092], rot: [-z * a, 0, x * a] }); }
  const y = 0.2, r = (0.092 + sp * (1 - y / L)) * Math.SQRT2; put(g, torus(r - 0.004, 0.0085, 6, 28), brass(), { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  return done("stool", g, { footprint: [0.36, 0.36], height: h, anchors: [{ name: "seat", at: [0, h, 0.05], facing: 0, pose: "sit", approach: [0, -0.46] }] }, {});
}

/* ================= the run ================= */
export type RunUnit = { type: "doors" | "drawers" | "stove" | "sink" | "dishwasher"; w: number; /** name for the free worktop above it */ slot?: string };
export interface RunOpts {
  color?: ColorName;
  /** left to right, seen from the front. A sink only works in this row, not in `side`. */ units?: RunUnit[];
  /** turns the run into an L: these follow from the corner at the left end towards the viewer, fronts facing +X */ side?: RunUnit[];
  /** height of the tiles above the worktop; 0.27 ends at the 1.05 cut of the walls, 0 for none */ splash?: number;
  /** hood, wall cabinets and shelf above (from y = 1.18 up) */ uppers?: boolean;
  /** drying rack beside the sink */ rack?: boolean;
}
export const RUN_STRAIGHT: RunUnit[] = [{ type: "doors", w: 0.6, slot: "rice-cooker" }, { type: "stove", w: 0.76 }, { type: "drawers", w: 0.5, slot: "seasoning" }, { type: "sink", w: 0.9 }, { type: "dishwasher", w: 0.6, slot: "rack" }, { type: "doors", w: 0.54, slot: "microwave" }];
export const RUN_SIDE: RunUnit[] = [{ type: "drawers", w: 0.6, slot: "drinks-a" }, { type: "doors", w: 0.6, slot: "drinks-b" }, { type: "doors", w: 0.6, slot: "drinks-c" }];
/** Whole counter under one worktop. Origin: floor centre of the back row (its corner square included when L-shaped), back at z = -0.31.
    userData: acts (all units together), cabinets (one by one, by the anchor in front), slots, burners, flames, rects (solid floor rectangles [x, z, w, d]). */
export function buildKitchenRun(o: RunOpts = {}): Piece {
  const g = new THREE.Group(), units = o.units ?? RUN_STRAIGHT, side = o.side ?? [], L = side.length > 0, cw = D + 0.06, uo = { color: o.color, top: false } as UnitOpts;
  const W = units.reduce((a, u) => a + u.w, L ? cw : 0), x0 = -W / 2, sideLen = L ? side.reduce((a, u) => a + u.w, cw) : 0;
  const acts: Acts = {}, lists: Record<string, Fx[]> = {}, anchors: Anchor[] = [], slots: Slot[] = [], burners: P3[] = [], flames: Fx[] = [], cabinets: Acts = {}, sinks: number[] = [], seen: Record<string, number> = {};
  const place = (u: RunUnit, x: number, z: number, ry: number) => {
    const p = u.type === "stove" ? buildStoveUnit(u.w, uo) : u.type === "sink" ? buildSinkUnit(u.w, uo) : u.type === "dishwasher" ? buildDishwasherUnit(u.w, uo) : buildBaseCabinet(u.w, u.type, uo);
    p.position.set(x, 0, z); p.rotation.y = ry; g.add(p); p.updateMatrixWorld(true);
    const T = (v: P3): P3 => { const q = new THREE.Vector3(...v).applyMatrix4(p.matrix); return [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4)]; };
    p.updateMatrix();
    for (const [k, f] of Object.entries(p.userData.acts as Acts)) (lists[k] ??= []).push(f);
    const n = (seen[u.type] = (seen[u.type] ?? 0) + 1), id = n > 1 ? `${u.type}${n}` : u.type;
    if (u.type === "doors" || u.type === "drawers") cabinets[`${id}-use`] = (p.userData.acts as Acts)["廚房櫃子"]!;
    for (const a of p.userData.piece.anchors) { const at = T(a.at), ap = T([a.approach[0], 0, a.approach[1]]); anchors.push({ ...a, name: `${id}-${a.name}`, at, facing: a.facing + ry, approach: [ap[0], ap[2]] }); }
    if (u.type === "stove") { (p.userData.burners as P3[]).forEach((b) => burners.push(T(b))); flames.push(...(p.userData.flames as Fx[])); }
    else if (u.type === "sink") sinks.push(x);
    else slots.push({ name: u.slot ?? `${id}-top`, at: T([0, H, 0]), ry, size: [u.w - 0.04, D - 0.06] });
  };
  let x = x0;
  if (L) { const c = buildCornerCabinet(uo); c.position.set(x0 + D / 2, 0, 0); g.add(c); slots.push({ name: "corner", at: [x0 + D / 2, H, 0], ry: Math.PI / 4, size: [0.4, 0.4] }); x += cw; }
  for (const u of units) { place(u, x + u.w / 2, 0, 0); x += u.w; }
  let z = -D / 2 + cw;
  for (const u of side) { place(u, x0 + D / 2, z + u.w / 2, Math.PI / 2); z += u.w; }
  put(g, plate2("run", topWithSink(x0, -x0, sinks, sideLen), TOP, 0.018, [], 4), topM(), { at: [0, H - TOP / 2, 0], rot: FLAT });
  put(g, plain(W - 0.02, KICK - 0.002, D - 0.118), mat("charcoal"), { at: [0, KICK / 2, -0.055], shadow: false });
  const sp = o.splash ?? 0.27;
  if (sp > 0) {
    const b = buildBacksplash(W, sp); b.position.set(0, H, -D / 2); g.add(b);
    if (L) { const c = buildBacksplash(sideLen - 0.016, sp); c.position.set(x0, H, -D / 2 + 0.016 + (sideLen - 0.016) / 2); c.rotation.y = Math.PI / 2; g.add(c); }
  }
  if (o.rack ?? units.some((u) => u.type === "sink")) { const s = slots.find((q) => q.name === "rack"); if (s) { const r = buildDishRack(); r.position.set(s.at[0], H, -0.09); g.add(r); slots.splice(slots.indexOf(s), 1); } }
  if (o.uppers) {
    let ux = x0 + (L ? cw : 0);
    for (const u of units) {
      const c = ux + u.w / 2; ux += u.w; let p: Piece, y = 1.3;
      if (u.type === "stove") p = buildRangeHood(u.w + 0.02); else if (u.type === "sink") { p = buildWallShelf(u.w - 0.06); y = 1.18; } else { p = buildWallCabinet(u.w - 0.012); (lists["廚房櫃子"] ??= []).push((p.userData.acts as Acts)["廚房櫃子"]!); }
      p.position.set(c, y, -D / 2); g.add(p);
    }
  }
  for (const [k, fs] of Object.entries(lists)) acts[k] = (a, t) => fs.forEach((f) => f(a, t));
  const p = done("kitchen-run", g, { label: "廚房櫃子", footprint: [W, D], height: o.uppers ? 1.9 : H + sp, anchors }, acts, "廚房櫃子");
  Object.assign(p.userData, { slots, burners, flames, cabinets, rects: L ? [[0, 0, W, D], [x0 + D / 2, -D / 2 + sideLen / 2, D, sideLen]] : [[0, 0, W, D]] });
  return p;
}
