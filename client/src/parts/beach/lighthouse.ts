// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* The landmark of the beach: a toy lighthouse on its rock, and sea rocks to go around the headland.
   All shapes are built here; nothing comes from outside models. */
import * as THREE from "three";
import { C, cyl, mat, mergeStatic, piece, put, sph, type ColorName, type Finish, type Piece } from "../shared/kit";

type P2 = [number, number];
type P3 = [number, number, number];

/* ---------- tones: two palette colours mixed, for the second tone of a hue ---------- */
const tones = new Map<string, THREE.MeshStandardMaterial>();
function tone(a: ColorName, b: ColorName, t: number, finish: Finish = "matte"): THREE.MeshStandardMaterial {
  const key = `${a}+${b}*${t}|${finish}`;
  let m = tones.get(key);
  if (!m) {
    m = mat(a, finish).clone();
    m.color.lerp(new THREE.Color(C[b]), t);
    m.name = key; m.userData.still = true; // never animated, may be baked
    tones.set(key, m);
  }
  return m;
}
const rockLight = () => tone("stone", "sand", 0.45);
const rockDark = () => tone("sand", "charcoal", 0.62);
const rockWet = () => tone("ink", "sand", 0.12, "satin");
const algae = () => tone("leafDark", "walnut", 0.38);

/* ---------- geometry helpers ---------- */
/** Triangles from shared points, with normals weighted by face area: big planes stay flat, the bevels between them turn softly. */
function skin(pts: P3[], tris: number[], power = 1.6): THREE.BufferGeometry {
  const pos = new Float32Array(pts.length * 3), nor = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => pos.set(p, i * 3));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < tris.length; i += 3) {
    a.fromArray(pos, tris[i] * 3); b.fromArray(pos, tris[i + 1] * 3); c.fromArray(pos, tris[i + 2] * 3);
    b.sub(a); c.sub(a); b.cross(c);
    const len = b.length();
    if (len < 1e-10) continue;
    b.multiplyScalar(Math.pow(len, power - 1));
    for (let j = 0; j < 3; j++) { const o = tris[i + j] * 3; nor[o] += b.x; nor[o + 1] += b.y; nor[o + 2] += b.z; }
  }
  for (let i = 0; i < pts.length; i++) { a.fromArray(nor, i * 3).normalize().toArray(nor, i * 3); }
  const same = (i: number, j: number) => pts[i].every((v, k) => Math.abs(v - pts[j][k]) < 1e-7), idx: number[] = [];
  for (let i = 0; i < tris.length; i += 3) { const [u, v, w] = tris.slice(i, i + 3); if (!same(u, v) && !same(v, w) && !same(w, u)) idx.push(u, v, w); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pts.length * 2), 2));
  g.setIndex(idx);
  return g;
}
/** Skin over rows of points. Rows run counter-clockwise seen from the end the rows move towards. */
function rowsTris(rows: number, n: number, closed: boolean, cap: boolean): number[] {
  const t: number[] = [];
  const m = closed ? n : n - 1;
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < m; i++) {
    const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n;
    t.push(a, b, d, a, d, c);
  }
  if (cap) { const o = (rows - 1) * n; for (let i = 1; i < n - 1; i++) t.push(o, o + i, o + i + 1); }
  return t;
}
const loft = (rows: P3[][], closed = true, cap = false, power?: number) => skin(rows.flat(), rowsTris(rows.length, rows[0].length, closed, cap), power);
/** Turned shape from [radius, y] pairs, bottom to top, outside on the right. gap: half angle left open around the front. */
function turn(prof: P2[], seg: number, power = 1.2, gap = 0): THREE.BufferGeometry {
  const n = gap ? seg + 1 : seg, sweep = Math.PI * 2 - gap * 2;
  return loft(prof.map(([r, y]) => Array.from({ length: n }, (_, i): P3 => { const a = gap + (i / seg) * sweep; return [r * Math.sin(a), y, r * Math.cos(a)]; })), !gap, false, power);
}
/** Move the sides of a counter-clockwise outline inwards by d. */
function inset(poly: P2[], d: number): P2[] {
  const n = poly.length;
  return poly.map((p, i) => {
    const q = poly[(i + n - 1) % n], s = poly[(i + 1) % n];
    const e = (u: P2, v: P2): P2 => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; };
    const n1 = e(q, p), n2 = e(p, s);
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const k = Math.max(0.5, (bx * bx + by * by) / 2); bx /= k; by /= k;
    return [p[0] + bx * d, p[1] + by * d];
  });
}
/** A flat-lying plate or a standing panel: outline (counter-clockwise), thickness h along +Z, soft front edge r. */
function plate(outline: P2[], h: number, r: number, soft = 2): THREE.BufferGeometry {
  const rows: P3[][] = [outline.map(([x, y]): P3 => [x, y, 0])];
  for (let i = 0; i <= soft; i++) {
    const a = (i / soft) * Math.PI / 2;
    rows.push(inset(outline, r * (1 - Math.cos(a))).map(([x, y]): P3 => [x, y, h - r + r * Math.sin(a)]));
  }
  return loft(rows, true, true);
}
/** Outline of a rectangle with cut corners. */
const cut = (w: number, h: number, c: number): P2[] => { const x = w / 2, y = h / 2; return [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]]; };
/** Round-topped outline, feet at y = 0, counter-clockwise from the lower left. */
function arch(w: number, h: number, seg = 10): P2[] {
  const r = w / 2, out: P2[] = [[-r, 0], [r, 0]];
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI; out.push([r * Math.cos(a), h - r + r * Math.sin(a)]); }
  return out;
}
/** Surround of a round-topped opening: a rounded profile swept up one side, over the top and down the other. */
function surround(w: number, h: number, t: number, z0: number, z1: number, back: number, seg = 10): THREE.BufferGeometry {
  const path = arch(w, h, seg).slice(1);              // right foot, over the top, …
  path.push([-w / 2, 0]);                              // … left foot
  const b = Math.min(t, 0.045) * 0.7;
  const prof: P2[] = [[0, back], [0, z1 - b * 0.7], [b * 0.7, z1], [t - b * 0.8, z1], [t, z1 - b * 0.9], [t, z0]];
  const n = path.length;
  const dirs = path.map((_, i): P2 => { if (i === 0) return [1, 0]; if (i === n - 1) return [-1, 0]; const a = ((i - 1) / seg) * Math.PI; return [Math.cos(a), Math.sin(a)]; });
  const rows = prof.map(([o, z]) => path.map(([x, y], i): P3 => [x + dirs[i][0] * o, y + dirs[i][1] * o, z]));
  const pts = rows.flat(), tris = rowsTris(prof.length, n, false, false);
  for (let i = 0; i < tris.length; i += 3) { const q = tris[i + 1]; tris[i + 1] = tris[i + 2]; tris[i + 2] = q; }
  return skin(pts, tris);
}

/* ---------- rocks ---------- */
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Boulder {
  seed: number; rx: number; rz: number; /** top above y = 0 */ h: number; /** foot below y = 0 */ sink?: number;
  n?: number; /** width of the soft edge */ edge?: number; /** how far the sides lean in */ lean?: number; /** slope of the top */ tilt?: P2;
  /** height of the dark wet line; leaves it out when missing */ wet?: number; moss?: boolean; outline?: P2[];
}
/** A boulder made of broad planes with softened edges. Returns one geometry per tone. */
function boulder(o: Boulder): { dry: THREE.BufferGeometry; wet?: THREE.BufferGeometry; moss?: THREE.BufferGeometry } {
  const rnd = rng(o.seed * 7919 + 13), n = o.n ?? 7, edge = o.edge ?? 0.09, lean = o.lean ?? 0.12, sink = o.sink ?? 0.1, [ta, tb] = o.tilt ?? [0, 0];
  // plan: an uneven convex outline whose corners are cut, so the upright edges are soft too
  let plan: P2[] = o.outline ?? [];
  if (!plan.length) {
    const start = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) { const a = start + ((i + (rnd() - 0.5) * 0.62) / n) * Math.PI * 2, r = 0.93 + rnd() * 0.14; plan.push([Math.cos(a) * o.rx * r, Math.sin(a) * o.rz * r]); }
  }
  const outline: P2[] = [];
  plan.forEach((p, i) => {
    const m = plan.length, q = plan[(i + m - 1) % m], s = plan[(i + 1) % m];
    for (const w of [q, s]) { const l = Math.hypot(w[0] - p[0], w[1] - p[1]), k = Math.min(0.26, (edge * 0.8) / l); outline.push([p[0] + (w[0] - p[0]) * k, p[1] + (w[1] - p[1]) * k]); }
  });
  // each side plane leans in by its own amount
  const m = outline.length, leans = plan.map(() => lean * (0.15 + rnd() * 1.7));
  const at = (i: number, up: number, extra: number): P2 => {
    const c = Math.floor(i / 2), l = (leans[c] + leans[(c + (i % 2 ? 0 : plan.length - 1)) % plan.length]) / 2;
    const p = outline[i], k = 1 - (l * up + extra) / Math.hypot(p[0], p[1]);
    return [p[0] * k, p[1] * k];
  };
  const H = o.h + sink, wobble = outline.map(() => (rnd() - 0.5) * 0.08);
  const row = (y: number, extra: number, top: boolean): P3[] => outline.map((_, i) => { const [x, z] = at(i, (y + sink) / H, extra); return [x, y + (top ? ta * x + tb * z : 0), z]; });
  const rows: P3[][] = [row(-sink, 0, false)];
  const from = Math.floor(rnd() * m), span = Math.round(m * 0.6);
  // tide marks: a dark wet band with an uneven top line, and a patch of algae above it that runs out at both ends
  const free = o.h - edge - 0.02, wetY = (i: number) => Math.min((o.wet ?? 0) + wobble[i], free * 0.6);
  const mossY = (i: number) => { const j = (i - from + m) % m; return j < span ? Math.min(free, wetY(i) + Math.sin((j / span) * Math.PI) * o.h * 0.3) : wetY(i); };
  const line = (y: (i: number) => number): P3[] => outline.map((_, i) => { const h = y(i), [x, z] = at(i, (h + sink) / H, 0); return [x, h, z]; });
  const wetRow = o.wet !== undefined ? rows.push(line(wetY)) - 1 : 0;
  const mossRow = o.moss && o.wet !== undefined ? rows.push(line(mossY)) - 1 : 0;
  rows.push(row(o.h - edge, 0, true), row(o.h - edge * 0.3, edge * 0.32, true), row(o.h, edge * 1.1, true));
  // outline runs from +X to +Z, which is clockwise from above: flip it for outward faces
  const pts = rows.map((r) => r.slice().reverse()).flat(), all = rowsTris(rows.length, m, true, true);
  const full = skin(pts, all, 2);
  const part = (keep: (tri: number) => boolean): THREE.BufferGeometry => {
    const g = full.clone(), idx: number[] = [];
    for (let t = 0; t < all.length / 3; t++) if (keep(t)) idx.push(all[t * 3], all[t * 3 + 1], all[t * 3 + 2]);
    g.setIndex(idx);
    return g;
  };
  const rowOf = (t: number) => Math.floor(t / (m * 2)), colOf = (t: number) => Math.floor((t % (m * 2)) / 2);
  const isWet = (t: number) => wetRow > 0 && rowOf(t) < wetRow;
  // the rows were flipped, so a face in column c joins the points m-1-c and m-2-c; outside the patch the band has no height
  const inPatch = (c: number) => { const j = (((m - 2 - c) % m) + m - from + m) % m; return j < span; };
  const isFlat = (t: number) => mossRow > 0 && rowOf(t) === mossRow - 1 && !inPatch(colOf(t)), isMoss = (t: number) => mossRow > 0 && rowOf(t) === mossRow - 1 && inPatch(colOf(t));
  return {
    dry: part((t) => !isWet(t) && !isMoss(t) && !isFlat(t)),
    wet: wetRow ? part(isWet) : undefined,
    moss: mossRow ? part(isMoss) : undefined,
  };
}

/** Two to four sea rocks. y = 0 is the water line: put the piece at the height of the water. */
export function buildRocks(o: { seed?: number; count?: number; r?: number } = {}): Piece {
  const { seed = 1, count = 3, r = 0.62 } = o, rnd = rng(seed * 104729 + 7), g = new THREE.Group();
  const n = Math.max(1, Math.min(4, Math.round(count)));
  const kinds = [ // size, height, place around the big one, corners
    { s: 1, h: 0.72, a: 0, d: 0, n: 6 }, { s: 0.74, h: 0.36, a: 0.35, d: 1.18, n: 5 }, { s: 0.52, h: 0.24, a: 2.5, d: 1.2, n: 5 }, { s: 0.4, h: 0.17, a: 4.2, d: 1.3, n: 5 },
  ];
  const turnBy = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const q = kinds[i], a = turnBy + q.a + (rnd() - 0.5) * 0.5, s = r * q.s, x = Math.cos(a) * q.d * r, z = Math.sin(a) * q.d * r;
    const b = boulder({
      seed: seed * 31 + i, rx: s * (1.05 + rnd() * 0.15), rz: s * (0.82 + rnd() * 0.12), h: r * q.h * (0.9 + rnd() * 0.25), sink: r * 0.35, n: q.n,
      edge: Math.min(s * 0.16, r * q.h * 0.4), lean: s * 0.22, tilt: [(rnd() - 0.5) * 0.36, (rnd() - 0.25) * 0.26], wet: r * 0.12, moss: i < 2,
    });
    put(g, b.dry, i % 2 ? rockLight() : rockDark(), { at: [x, 0, z] });
    if (b.wet) put(g, b.wet, rockWet(), { at: [x, 0, z] });
    if (b.moss) put(g, b.moss, algae(), { at: [x, 0, z] });
  }
  mergeStatic(g);
  const box = new THREE.Box3().setFromObject(g), w = 2 * Math.max(-box.min.x, box.max.x), d = 2 * Math.max(-box.min.z, box.max.z);
  return piece("rocks", g, { footprint: [+w.toFixed(2), +d.toFixed(2)], height: +box.max.y.toFixed(2), anchors: [] });
}

/* ---------- the lighthouse ---------- */
const beamMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(C.glowWarm) }, uPower: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, toneMapped: false,
  vertexShader: `varying float vU; varying float vBall; varying vec3 vN; varying vec3 vP; varying vec3 vA;
    void main() { vU = uv.x; vBall = uv.y; vN = normalMatrix * normal; vA = normalMatrix * vec3(1.0, 0.0, 0.0); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uPower; varying float vU; varying float vBall; varying vec3 vN; varying vec3 vP; varying vec3 vA;
    void main() {
      vec3 v = normalize(-vP);
      float across = max(length(cross(normalize(vA), v)), 0.3); // keeps a beam alive when it swings towards the camera
      float edge = pow(clamp((dot(normalize(vN), v) / mix(across, 1.0, vBall) - 0.16) / 0.84, 0.0, 1.0), 2.2);
      float far = 1.0 - vU; far = far * far * (0.35 + 0.65 * far);
      float near = smoothstep(0.0, 0.05, vU);
      gl_FragColor = vec4(uColor * (edge * far * near * uPower), 1.0); // added on screen as is, so the edge melts away
    }`,
});
/** Soft ball of light around the lens, drawn with the beam material. */
function haloGeometry(r: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 8, 5), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25, 1);
  return g;
}
/** One beam along +X, from the lens outwards. */
function beamGeometry(from: number, len: number, r0: number, r1: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, len, 20, 1, true);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getY(i) / len + 0.5, 0);
  g.rotateZ(-Math.PI / 2).translate(from + len / 2, 0, 0);
  // the light is not a solid: keep it out of framing boxes (culling uses the sphere)
  g.computeBoundingSphere();
  g.boundingBox = new THREE.Box3(new THREE.Vector3(0, -0.01, -0.01), new THREE.Vector3(0.1, 0.01, 0.01));
  return g;
}

export function buildLighthouse(): Piece { const g = lighthouseSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in small steps. */
export function* lighthouseSteps(): Generator<void, Piece> {
  const g = new THREE.Group();
  const cream = mat("cream"), red = mat("terracotta", "satin"), blue = mat("denim", "satin"), brass = mat("brass", "metal"), light = rockLight(), dark = rockDark();
  // own materials: they light up with k and must not touch the shared ones
  const glowPane = new THREE.MeshStandardMaterial({ color: C.denim, roughness: 0.25, emissive: new THREE.Color(C.glowWarm).lerp(new THREE.Color(C.apricot), 0.5), emissiveIntensity: 0 });
  const glowLamp = new THREE.MeshStandardMaterial({ color: C.butter, roughness: 0.25, emissive: C.glowWarm, emissiveIntensity: 0 });
  const paneDay = new THREE.Color(C.denim).lerp(new THREE.Color(C.ink), 0.55), paneNight = new THREE.Color(C.apricot);

  /* the rock: one broad plateau with flat-topped boulders leaning against it */
  const TOP = 0.46, TX = -0.2, TZ = -0.24;
  put(g, boulder({ seed: 3, rx: 1, rz: 1, h: TOP, edge: 0.1, lean: 0.22, outline: [[1.6, -0.2], [1.4, 0.62], [0.66, 1.0], [-0.3, 1.1], [-1.1, 0.92], [-1.42, 0.35], [-1.32, -0.75], [-0.6, -1.42], [0.45, -1.42], [1.3, -1.0]] }).dry, light);
  const around: [Boulder, number, number, number][] = [
    [{ seed: 11, rx: 0.5, rz: 0.4, h: 0.38, tilt: [-0.08, -0.14], n: 5 }, 1.04, 0.86, 2.2],
    [{ seed: 5, rx: 0.42, rz: 0.4, h: 0.3, tilt: [0.12, -0.12], n: 5 }, -1.24, 0.78, 0],
    [{ seed: 8, rx: 0.42, rz: 0.56, h: 0.56, tilt: [0.18, 0.05], n: 5 }, -1.2, -0.42, 0.1],
    [{ seed: 21, rx: 0.62, rz: 0.4, h: 0.36, tilt: [0.04, 0.16], n: 5 }, 0.8, -1.18, 0],
  ];
  for (const [b, x, z, ry] of around) put(g, boulder({ edge: 0.075, lean: 0.12, ...b }).dry, dark, { at: [x, 0, z], rot: [0, ry, 0] });

  /* curved steps, one centre with the tower */
  const step = (R: number, half: number, y: number, h: number) => {
    const c = 0.05, a0 = c / R, pt = (r: number, a: number): P2 => [r * Math.sin(a), -r * Math.cos(a)];
    const o: P2[] = [pt(0.62, -half * 0.98), pt(R - c, -half), pt(R - c * 0.3, -half + a0 * 0.35)];
    for (let i = 0; i <= 8; i++) o.push(pt(R, -half + a0 + (i / 8) * 2 * (half - a0)));
    o.push(pt(R - c * 0.3, half - a0 * 0.35), pt(R - c, half), pt(0.62, half * 0.98));
    put(g, plate(o, h, 0.03, 1), light, { at: [TX, y, TZ], rot: [-Math.PI / 2, 0, 0] });
  };
  step(1.3, 0.62, 0.3, 0.2);
  step(1.57, 0.6, 0.1, 0.24);
  step(1.84, 0.58, -0.04, 0.21);

  /* tower */
  const tower = new THREE.Group(); tower.position.set(TX, TOP, TZ); g.add(tower);
  const HT = 2.62, r0 = 0.8, r1 = 0.53, SEG = 28;
  const curve = (y: number) => r1 + (r0 - r1) * Math.pow(1 - y / HT, 1.35), prof = [0, 0.55, 1.25, HT].map((y): P2 => [curve(y), y]);
  const rad = (y: number) => { let i = 1; while (i < prof.length - 1 && prof[i][1] < y) i++; const [a, ya] = prof[i - 1], [b, yb] = prof[i]; return a + ((b - a) * (y - ya)) / (yb - ya); };
  put(tower, turn(prof, SEG), cream);
  put(tower, turn([[r0 + 0.09, -0.06], [r0 + 0.085, 0.08], [r0 + 0.05, 0.115], [r0 - 0.03, 0.12]], 24, 1.2, 0.42), light); // plinth, open where the door is
  const B0 = 1.02, B1 = 1.54, t = 0.034;
  put(tower, turn([[rad(B0) - 0.01, B0], [rad(B0) + t, B0 + 0.025], [rad(B1) + t, B1 - 0.03], [rad(B1) + t * 0.65, B1 - 0.004], [rad(B1) - 0.01, B1]], SEG), red); // the band

  yield;
  /* gallery: cove, corbels, deck, railing */
  const GY = HT + 0.3, GR = 0.84;
  put(tower, turn([[r1, HT], [r1 + 0.03, HT + 0.12], [r1 + 0.2, HT + 0.2]], SEG), cream);
  put(tower, turn([[r1 + 0.18, HT + 0.2], [GR - 0.025, HT + 0.205], [GR, HT + 0.255], [GR - 0.035, GY], [0.4, GY]], SEG), light);
  const corbel = new THREE.ExtrudeGeometry(new THREE.Shape(([[0, 0], [0.075, 0.03], [0.15, 0.16], [0.27, 0.22], [0, 0.25]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.07, bevelEnabled: false });
  corbel.translate(0, 0, -0.035);
  const ringOf = (n: number, f: (c: number, s: number, a: number) => void) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; f(Math.cos(a), Math.sin(a), a); } };
  ringOf(8, (c, s, a) => put(tower, corbel, light, { at: [c * (r1 - 0.01), HT - 0.04, s * (r1 - 0.01)], rot: [0, -a, 0] }));
  const post = turn([[0.032, 0], [0.024, 0.32], [0.044, 0.36], [0.038, 0.405], [0, 0.43]], 5, 1);
  ringOf(8, (c, s) => put(tower, post, cream, { at: [c * 0.765, GY - 0.005, s * 0.765] }));
  put(tower, new THREE.TorusGeometry(0.765, 0.03, 4, SEG), cream, { at: [0, GY + 0.33, 0], rot: [Math.PI / 2, 0, 0] });
  put(tower, new THREE.TorusGeometry(0.765, 0.017, 3, SEG), cream, { at: [0, GY + 0.17, 0], rot: [Math.PI / 2, 0, 0] });

  /* lamp room */
  const LR = 0.43, LY = GY + 0.15, LH = 0.5;
  put(tower, turn([[LR + 0.05, GY - 0.01], [LR + 0.055, LY - 0.03], [LR + 0.03, LY], [0.1, LY]], 24), red);
  put(tower, cyl(LR, LR, LH, 24, true), mat("glass", "glass"), { at: [0, LY + LH / 2, 0], shadow: false });
  ringOf(8, (c, s) => put(tower, cyl(0.02, 0.02, LH, 5, true), red, { at: [c * LR, LY + LH / 2, s * LR] }));
  put(tower, cyl(0.1, 0.14, 0.09, 10, true), brass, { at: [0, LY + 0.04, 0] });

  /* roof: a lip, a full dome, a vent ball, a rod with a fish */
  const RY = LY + LH, E = 0.6;
  put(tower, turn([[LR - 0.03, RY - 0.02], [E - 0.03, RY - 0.03], [E, RY + 0.012], [E - 0.035, RY + 0.06], [0.5, RY + 0.12], [0.445, RY + 0.23], [0.345, RY + 0.335], [0.21, RY + 0.41], [0.085, RY + 0.455], [0.07, RY + 0.52]], SEG), red);
  put(tower, sph(0.095, 9, 6), brass, { at: [0, RY + 0.575, 0] });
  put(tower, cyl(0.013, 0.018, 0.4, 5, true), brass, { at: [0, RY + 0.8, 0] });
  const vane = new THREE.Group(); vane.name = "mv-vane"; vane.position.set(0, RY + 0.88, 0); tower.add(vane);
  const fish = new THREE.Shape(); // nose, back, tail, belly
  fish.moveTo(0.24, 0); fish.quadraticCurveTo(0.12, 0.13, -0.02, 0.09); fish.lineTo(-0.14, 0.02); fish.lineTo(-0.24, 0.1); fish.lineTo(-0.205, 0); fish.lineTo(-0.24, -0.1); fish.lineTo(-0.14, -0.02); fish.lineTo(-0.02, -0.09); fish.quadraticCurveTo(0.12, -0.13, 0.24, 0);
  const fishG = new THREE.ExtrudeGeometry(fish, { depth: 0.022, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 3 }); fishG.translate(0, 0, -0.011);
  put(vane, fishG, brass);

  yield;
  /* door: three planks with a porthole in a deep stone arch */
  const DW = 0.68, DH = 1.32, DZ = 0.88, DY = 0.03, PH = 0.98;
  put(tower, surround(DW, DH, 0.1, 0.4, DZ, DZ - 0.14, 10), light, { at: [0, DY, 0] });
  const LW = DW + 0.04, topAt = (x: number) => DH - DW / 2 + Math.sqrt(Math.max(0, (LW * LW) / 4 - x * x)); // the leaf runs a little into the frame
  for (let i = 0; i < 3; i++) {
    const a = i ? -DW / 2 + (DW * i) / 3 : -LW / 2, b = i < 2 ? -DW / 2 + (DW * (i + 1)) / 3 : LW / 2, o: P2[] = [[a, 0], [b, 0]];
    for (let j = 0; j <= 4; j++) { const x = b + ((a - b) * j) / 4; o.push([x, topAt(x)]); }
    put(tower, plate(o, 0.06, 0.016, 1), blue, { at: [0, DY, DZ - 0.13] });
  }
  put(tower, new THREE.TorusGeometry(0.115, 0.026, 4, 12), brass, { at: [0, PH, DZ - 0.066] });
  put(tower, new THREE.CircleGeometry(0.112, 12), glowPane, { at: [0, PH, DZ - 0.058] });
  put(tower, sph(0.036, 6, 4), brass, { at: [0.235, 0.6, DZ - 0.045] });
  /* porch light: a globe sitting on the keystone */
  put(tower, turn([[0.075, 0], [0.07, 0.04], [0.045, 0.06]], 10), brass, { at: [0, DY + DH + 0.09, DZ - 0.09] });
  put(tower, sph(0.092, 10, 7), glowLamp, { at: [0, DY + DH + 0.215, DZ - 0.09], shadow: false });

  /* windows: round top, stone surround, deep sill */
  const windowAt = (parent: THREE.Object3D, w: number, h: number, at: P3, ry: number, depth: number, lean = 0) => {
    const q = new THREE.Group(); q.position.set(...at); q.rotation.set(-lean, ry, 0, "YXZ"); parent.add(q);
    put(q, surround(w, h, 0.055, -depth, 0.066, 0.02, 8), light);
    put(q, new THREE.ShapeGeometry(new THREE.Shape(arch(w, h, 8).map(([x, y]) => new THREE.Vector2(x, y)))), glowPane, { at: [0, 0, 0.028] });
    put(q, new THREE.BoxGeometry(0.024, h, 0.02), cream, { at: [0, h / 2, 0.036] });
    put(q, new THREE.BoxGeometry(w, 0.024, 0.02), cream, { at: [0, h * 0.5, 0.036] });
    put(q, plate(cut(w + 0.18, 0.07, 0.018), depth + 0.115, 0.018, 1), light, { at: [0, -0.03, -depth] });
  };
  const onTower = (a: number, y: number, w: number, h: number) => { const r = rad(y + h / 2) + 0.004; windowAt(tower, w, h, [Math.sin(a) * r, y, Math.cos(a) * r], a, 0.12, 0.08); };
  onTower(0, 1.92, 0.3, 0.48);
  onTower(-1.25, 1.76, 0.3, 0.48);

  yield;
  /* keeper's store, leaning against the tower */
  const hut = new THREE.Group(); hut.position.set(0.86, TOP, -0.3); g.add(hut);
  const HW = 0.42, HD = 0.46, HE = 0.78, HR = 1.16, sl = (HR - HE) / HW, ex = 0.12, th = 0.09;
  const v2 = (p: P2[]) => p.map(([x, y]) => new THREE.Vector2(x, y));
  const walls = new THREE.ExtrudeGeometry(new THREE.Shape(v2([[-HW, -0.05], [HW, -0.05], [HW, HE], [0, HR], [-HW, HE]])), { depth: HD * 2, bevelEnabled: false });
  put(hut, walls, cream, { at: [0, 0, -HD] });
  const roof = new THREE.Shape(v2([[-HW - ex, HE - ex * sl], [0, HR], [HW + ex, HE - ex * sl], [HW + ex + 0.03, HE - ex * sl + 0.05], [HW + ex, HE - ex * sl + th], [0.05, HR + th], [0, HR + th + 0.015], [-0.05, HR + th], [-HW - ex, HE - ex * sl + th], [-HW - ex - 0.03, HE - ex * sl + 0.05]]));
  const roofG = new THREE.ExtrudeGeometry(roof, { depth: HD * 2 + 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 1 });
  put(hut, roofG, red, { at: [0, 0, -HD - 0.08] });
  windowAt(hut, 0.26, 0.4, [0.04, 0.34, HD], 0, 0.03);

  /* life ring on the wall */
  const ring = new THREE.Group(), ra = -0.98, ry = 0.6; ring.position.set(Math.sin(ra) * (rad(ry) + 0.035), ry, Math.cos(ra) * (rad(ry) + 0.035)); ring.rotation.set(-0.14, ra, 0, "YXZ"); tower.add(ring);
  for (let i = 0; i < 4; i++) {
    put(ring, new THREE.TorusGeometry(0.16, 0.048, 5, 3, Math.PI / 3), cream, { rot: [0, 0, (i * Math.PI) / 2 + Math.PI / 12] });
    put(ring, new THREE.TorusGeometry(0.16, 0.053, 5, 2, Math.PI / 6), red, { rot: [0, 0, (i * Math.PI) / 2 - Math.PI / 12] });
  }

  yield;
  mergeStatic(g);

  yield;
  /* the lamp: turns, glows and throws two beams */
  const lamp = new THREE.Group(); lamp.name = "mv-lamp"; lamp.position.set(TX, TOP + LY + 0.27, TZ); g.add(lamp);
  put(lamp, turn([[0.1, -0.2], [0.175, -0.11], [0.15, -0.07], [0.19, 0], [0.15, 0.07], [0.175, 0.11], [0, 0.205]], 12, 1), glowLamp, { shadow: false });
  for (const s of [1, -1]) put(lamp, sph(0.12, 8, 4), glowLamp, { at: [0.14 * s, 0, 0], scale: [0.6, 1, 1], shadow: false });
  const beamMat = beamMaterial(), beams = new THREE.Group(); beams.visible = false; lamp.add(beams);
  const lights = [0, Math.PI].map((a) => put(beams, beamGeometry(0.12, 6, 0.13, 0.95), beamMat, { rot: [0, a, 0], shadow: false }));
  lights.push(put(beams, haloGeometry(0.5), beamMat, { shadow: false }));
  for (const b of lights) { b.receiveShadow = false; b.renderOrder = 5; b.raycast = () => {}; } // light can't be tapped

  return piece("lighthouse", g, {
    label: "lighthouse", footprint: [3.3, 3.3], height: 5.15,
    anchors: [{ name: "visit", at: [TX, 0, 2.1], facing: 0, pose: "stand", approach: [TX, 2.5] }],
  }, (k, t) => {
    lamp.rotation.y = t * 0.45;
    vane.rotation.y = 0.5 + Math.sin(t * 0.37) * 0.35 + Math.sin(t * 0.9) * 0.08;
    glowPane.color.lerpColors(paneDay, paneNight, k);
    glowPane.emissiveIntensity = 1.1 * k;
    glowLamp.emissiveIntensity = 0.12 + 1.6 * k;
    beams.visible = k > 0.01;
    beamMat.uniforms.uPower.value = 0.8 * k;
  });
}
