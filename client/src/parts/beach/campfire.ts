// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* Beach place: campfire with two log seats. Built from code only; sculpting helpers come from photo.ts. */
import * as THREE from "three";
import { C, SIZE, mat, mergeStatic, piece, type Anchor, type Piece } from "../shared/kit";
import { aim, cane, geom, seeded, setGlow, softGlow, turned, type Dot } from "./photo";

type P2 = [number, number];
type P3 = [number, number, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/* ------------------------------------------------------------------ log seat */

const SEAT = { len: 1.15, h: SIZE.seatH, deep: 0.48 };
/** fat: which end is thicker; stump: [x, angle] of the sawn-off branch, angle 0 = front, PI = back. */
interface LogLook { seed: number; fat: 1 | -1; stump: P2 }
const LOG_A: LogLook = { seed: 1.3, fat: 1, stump: [-0.458, 0.7] }, LOG_B: LogLook = { seed: 4.1, fat: 1, stump: [-0.4, Math.PI - 0.68] };
/** Shape of a short trunk lying along x: it tapers, bends a little and lies a finger deep in the sand. Angles run round it from the front (0) over the top (PI / 2) to the back. */
function trunk({ seed, fat }: LogLook) {
  const L = SEAT.len / 2, wide = 0.76;
  /** surface at x, angle a, d outside the bark */
  const skin = (x: number, a: number, d = 0): P3 => {
    const u = x / L, r = 0.223 + 0.0105 * fat * u + 0.003 * Math.sin(u * 2.6 + seed) + d;
    return [x, 0.2065 - 0.0065 * fat * u + Math.sin(a) * r, 0.016 * (0.45 - u * u) + Math.cos(a) * r * 1.035];
  };
  /** half angle of the patch where the bark is worn off, 0 at its two tips */
  const worn = (x: number, side: number) => { const q = Math.abs(x) / 0.487; return q >= 1 ? 0 : wide * Math.sqrt(1 - q ** 2.8) * (1 + 0.06 * Math.sin(x * 11 * side + seed)); };
  /** height of the worn seat along its middle: level where people sit, rising to the bark at both tips */
  const seat = (x: number) => { const q = Math.max(0, (Math.abs(x) - 0.37) / 0.117); return SEAT.h + q ** 3 * (skin(x, Math.PI / 2)[1] - SEAT.h - 0.002); };
  return { L, skin, worn, seat };
}
/** Collects triangles; points of one part at the same place are shared, so the shading runs smoothly over them. */
function weld() {
  const pos: number[] = [], idx: number[] = [], seen = new Map<string, number>();
  const at = (p: P3, part = ""): number => { const k = part + p.map((v) => Math.round(v * 2e4)); let i = seen.get(k); if (i === undefined) { seen.set(k, (i = pos.length / 3)); pos.push(...p); } return i; };
  const tri = (a: number, b: number, c: number) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); };
  return { at, tri, quad: (a: number, b: number, c: number, d: number) => { tri(a, b, c); tri(a, c, d); }, done: () => geom(pos, null, idx) };
}
/** Log along x, 1.15 long, seat at 0.40; front +z. */
function logSeat(g: THREE.Object3D, look: LogLook): void {
  const T = trunk(look), { L, skin, worn, seat } = T, sd = look.seed, bark = mat("walnut"), cut = mat("oak"), line = mat("honey"), top = Math.PI / 2, O = V(0, 0, 0);
  const X = [-L + 0.034, -0.487, -0.46, -0.37, -0.17, 0.17, 0.37, 0.46, 0.487, L - 0.034], rows = [-L + 0.004, ...X, L - 0.004], end = rows.length - 1;
  // bark: on each side from the worn patch down to the sand, broad ridges between grooves that wander and fade
  const B = weld(), lip = weld(), rim: P3[][] = [[], []];
  for (const side of [1, -1]) {
    const grid = rows.map((x, i) => {
      const roll = i === 0 || i === end, u = x / L, e = top - worn(x, side), f = side * 1.7 + sd, k = roll ? 0 : 1;
      const g1 = 0.3 + 0.09 * Math.sin(u * 2.4 + f), g2 = -0.42 + 0.08 * Math.sin(u * 2 + f * 2), d1 = 0.027 + 0.008 * Math.sin(u * 4 + f), d2 = 0.024 + 0.009 * Math.sin(u * 3.4 + f * 3), g0 = e + (g1 + 0.15 - e) * 0.64, d0 = roll ? 0 : 0.016 * Math.min(1, Math.max(0, (e - 0.95) / 0.3));
      const ps = ([[e, 0.002], [e + (g0 - e) * 0.55, 0.003], [g0, -d0], [g1 + 0.15, 0.005], [g1, -d1], [g1 - 0.15, 0.006], [g2 + 0.14, 0.005], [g2, -d2], [g2 - 0.16, 0.004], [-1.12, 0]] as P2[]).map(([a, d]) => skin(x, side > 0 ? a : Math.PI - a, d * k - (roll ? 0.03 : 0)));
      if (roll) rim[i ? 1 : 0].push(...(side > 0 ? ps.slice().reverse() : ps.slice(1)));
      return ps;
    });
    // each ridge is shaded on its own, so the grooves between them stay crisp
    for (let i = 0; i < end; i++) for (let j = 0; j < 9; j++) { const part = j < 2 ? "0" : `${side}${j < 4 ? 1 : j < 7 ? 2 : 3}`, [a, b, c, d] = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]].map((p) => B.at(p, part)); if (side > 0) B.quad(a, b, c, d); else B.quad(a, d, c, b); }
  }
  // a face inside the trunk that looks down: closes its shadow at the sand
  B.quad(...([[-0.55, 0.15], [0.55, 0.15], [0.55, -0.15], [-0.55, -0.15]].map(([x, z]) => B.at([x, 0.09, z], "in")) as [number, number, number, number]));
  aim(g, B.done(), bark, O, UP);
  // worn seat: bare wood a little lower than the bark around it, hollow along, rounded over to the front and the back
  const W = weld(), wood = X.slice(1, -1).map((x) => [-1, -0.52, 0, 0.52, 1].map((t): P3 => {
    const a = top - Math.abs(t) * worn(x, t < 0 ? -1 : 1), p = skin(x, t < 0 ? Math.PI - a : a, -0.012), m = seat(x);
    return Math.abs(t) === 1 ? (worn(x, 1) ? p : skin(x, top, 0.002)) : [x, t ? m - 0.007 : m, p[2]];
  }));
  for (let i = 0; i + 1 < wood.length; i++) for (let j = 0; j < 4; j++) W.quad(W.at(wood[i][j]), W.at(wood[i][j + 1]), W.at(wood[i + 1][j + 1]), W.at(wood[i + 1][j]));
  aim(g, W.done(), line, O, UP);
  for (const s of [1, -1]) for (let i = 0; i + 1 < wood.length; i++) { // broken edge of the bark
    const [x, y] = [X[i + 1], X[i + 2]], q = (v: number) => { const a = top - worn(v, s); return skin(v, s > 0 ? a : Math.PI - a, 0.002); }, w = (n: number) => wood[n][s > 0 ? 4 : 0], v = [q(x), w(i), w(i + 1), q(y)].map((p) => lip.at(p));
    if (s > 0) lip.quad(v[0], v[3], v[2], v[1]); else lip.quad(v[0], v[1], v[2], v[3]);
  }
  aim(g, lip.done(), bark, O, UP);
  // sawn ends: a softly domed pale face inside the bark rim, raised growth rings and a heart
  for (const s of [-1, 1]) {
    const ring = rim[s < 0 ? 0 : 1], bow = 0.004, heart: P3 = [s * L, 0.222, 0.012 * s], p: number[] = [...heart], n: number[] = [s, 0, 0], ix: number[] = [];
    ring.forEach(([, y, z], i) => { p.push(s * (L - bow), y, z); const dy = y - heart[1], dz = z - heart[2], l = Math.hypot(dy, dz); n.push(s * 0.8, (dy / l) * 0.6, (dz / l) * 0.6); const a = i + 1, b = ((i + 1) % ring.length) + 1; if (s > 0) ix.push(0, b, a); else ix.push(0, a, b); });
    aim(g, geom(p, n, ix), cut, O, UP);
    const rp: number[] = [], rn: number[] = [], ri: number[] = [];
    for (const [f, m, w] of [[0.78, 15, 0.032], [0.52, 10, 0.032], [0.27, 8, 0.03]]) for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + 0.3, o = skin(s * L, a, -0.03 + 0.007 * Math.sin(a * 2 + sd)), q = rp.length / 3, j = i + 1 < m ? 2 : 2 - m * 2;
      for (const e of [1, -1]) { const k = f + e * w; rp.push(s * (L - bow * k + 0.0025), heart[1] + (o[1] - heart[1]) * k, heart[2] + (o[2] - heart[2]) * k); rn.push(s * 0.62, e * Math.sin(a) * 0.78, e * Math.cos(a) * 0.78); }
      if (s > 0) ri.push(q, q + 1, q + j, q + 1, q + j + 1, q + j); else ri.push(q, q + j, q + 1, q + 1, q + j, q + j + 1);
    }
    aim(g, geom(rp, rn, ri), line, O, UP).castShadow = false;
  }
  // stump of a branch, growing out of the trunk
  const [bx, ba] = look.stump, foot = V(...skin(bx, ba, 0)), dir = V(Math.sign(bx) * 0.45, Math.sin(ba), Math.cos(ba)).normalize();
  aim(g, turned([[0.084, -0.04], [0.061, 0.012], [0.054, 0.056], [0.044, 0.067]], 7), bark, foot, dir);
  aim(g, new THREE.CircleGeometry(0.044, 7).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), cut, foot.addScaledVector(dir, 0.067), dir);
}

/** One log to sit on, seat towards +Z. */
export function buildLogSeat(): Piece {
  const g = new THREE.Group(); logSeat(g, LOG_A); mergeStatic(g);
  const at = (name: string, x: number): Anchor => ({ name, at: [x, SEAT.h, 0], facing: 0, pose: "sit", approach: [x, SEAT.deep / 2 + 0.33] });
  return piece("log-seat", g, { label: "木頭椅", footprint: [SEAT.len, SEAT.deep + 0.02], height: SEAT.h, anchors: [at("seat-left", -0.275), at("seat-right", 0.275)] });
}

/* ------------------------------------------------------------------ fire */

/** Round toy flame: a few nested drops that sway and lick, drawn by one small shader. Order inside the mesh is outside to core. */
function flames(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  // x, z, y, radius, height, phase, layer (0 outer, 1 middle, 2 core)
  const tongues = [[0, -0.01, 0.05, 0.185, 0.7, 0.0, 0], [-0.135, 0.05, 0.05, 0.105, 0.38, 2.4, 0], [0.135, 0.03, 0.05, 0.11, 0.47, 4.2, 0], [0.004, 0.012, 0.06, 0.128, 0.49, 0.25, 1], [0.004, 0.02, 0.07, 0.076, 0.28, 0.5, 2]];
  const pos: number[] = [], nor: number[] = [], inf: number[] = [], idx: number[] = [], seg = 9, prof: P2[] = [[0.62, 0.0], [0.95, 0.11], [1, 0.25], [0.88, 0.41], [0.65, 0.57], [0.44, 0.72], [0.29, 0.85], [0.17, 0.945]];
  for (const [x, z, y, r, h, ph, layer] of tongues) {
    const base = pos.length / 3;
    prof.forEach(([q, v], j) => {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)], slope = -((b[0] - a[0]) * r) / ((b[1] - a[1]) * h), l = Math.hypot(1, slope);
      for (let i = 0; i < seg; i++) { const an = (i / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an); pos.push(x + c * q * r, y + v * h, z + s * q * r); nor.push(c / l, slope / l, s / l); inf.push(v, ph, layer, h); }
    });
    for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, a = base + j * seg + i, b = base + j * seg + k; idx.push(a, a + seg, b, b, a + seg, b + seg); }
    const tip = pos.length / 3; pos.push(x, y + h, z); nor.push(0, 1, 0); inf.push(1, ph, layer, h);
    for (let i = 0; i < seg; i++) idx.push(base + (prof.length - 1) * seg + i, tip, base + (prof.length - 1) * seg + ((i + 1) % seg));
  }
  const g = geom(pos, nor, idx); g.setAttribute("info", new THREE.Float32BufferAttribute(inf, 4)); g.boundingSphere = new THREE.Sphere(V(0, 0.4, 0), 0.7);
  const col = (n: keyof typeof C) => ({ value: new THREE.Color(C[n]) });
  const m = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, t: { value: 0 }, cEdge: col("terracotta"), cBody: col("apricot"), cMid: col("butter"), cCore: col("cream") }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 info; uniform float k, t; varying vec3 vN, vE; varying vec2 vI;
      void main() {
        float v = info.x, ph = info.y, w = v * v; vec3 p = position;
        float grow = k * (1.0 + 0.07 * sin(t * 4.6 + ph) + 0.05 * sin(t * 7.9 + ph * 2.0));
        p.y = 0.05 + (p.y - 0.05) * grow; p.xz *= mix(0.35, 1.0, k);
        // the drop leans, and a slow S runs up through it
        p.x += info.w * (w * 0.07 * sin(t * 2.3 + ph) + v * 0.1 * sin(v * 4.6 - t * 5.2 + ph)) * k;
        p.z += info.w * (w * 0.08 * cos(t * 1.9 + ph * 1.7) + v * 0.08 * cos(v * 4.2 - t * 4.7 + ph)) * k;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vE = -mv.xyz; vI = vec2(v, info.z); gl_Position = projectionMatrix * mv;
        // the glowing heart shows in front of the logs inside it
        vec4 q = projectionMatrix * vec4(mv.xyz - normalize(mv.xyz) * (info.z < 0.5 ? 0.02 : 0.16), 1.0); gl_Position.z = q.z / q.w * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 cEdge, cBody, cMid, cCore; varying vec3 vN, vE; varying vec2 vI;
      void main() {
        float f = clamp(dot(normalize(vN), normalize(vE)), 0.0, 1.0), v = vI.x, heat = f * (1.0 - 0.55 * v);
        vec3 a = mix(mix(cEdge, cBody, smoothstep(0.05, 0.6, f)), cMid, 0.35 * smoothstep(0.55, 1.0, heat));
        vec3 b = mix(cBody, cMid, smoothstep(0.1, 0.65, f)), c = mix(cMid, cCore, smoothstep(0.15, 0.8, f));
        vec3 q = vI.y < 0.5 ? a : vI.y < 1.5 ? b : c;
        float soft = smoothstep(0.0, vI.y < 0.5 ? 0.22 : 0.55, f) * smoothstep(-0.02, 0.1, v);
        gl_FragColor = vec4(q * 1.12, soft * (vI.y < 0.5 ? 0.94 : 0.96));
        #include <colorspace_fragment>
      }`,
  });
  m.name = "flame";
  const mesh = new THREE.Mesh(g, m); mesh.name = "mv-flame"; mesh.visible = false; mesh.renderOrder = 4;
  return mesh;
}

const stones = new Map<string, THREE.BufferGeometry>();
/** Flat river stone lying in the sand, 1 in x and z, top at y = 1: a broad top that leans a little, a soft shoulder, a full side.
    `wedge` makes it wider towards +z, so that stones close up to a ring. */
export function riverStone(seed: number, wedge = 0, n = 12): THREE.BufferGeometry {
  const key = [seed, wedge, n].join(); let g = stones.get(key); if (g) return g;
  const rnd = seeded(seed * 7919 + 13); for (let i = 0; i < 4; i++) rnd();
  const f = rnd() * 6, h = rnd() * 6, tx = (rnd() - 0.5) * 0.24, tz = (rnd() - 0.5) * 0.24, pos: number[] = [], idx: number[] = [], box = V(0, 0, 0), pw = (v: number) => Math.sign(v) * Math.abs(v) ** 0.74;
  const add = (x: number, y: number, z: number) => { pos.push(x, y, z); box.max(V(Math.abs(x), y, Math.abs(z))); };
  add(0, 1, 0);
  for (const [r, y] of [[0.62, 0.97], [0.93, 0.62], [1, -0.05]]) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, q = r * (1 + 0.055 * Math.sin(a * 2 + f) + 0.05 * Math.sin(a * 3 + h)), z = pw(Math.sin(a)) * q, x = pw(Math.cos(a)) * q * (1 + wedge * z);
    add(x, y * (1 + (y > 0 ? tx * x + tz * z : 0)), z);
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i); for (let k = 0; k < 2; k++) { const c = 1 + k * n + i, d = 1 + k * n + j; idx.push(c, d, c + n, d, d + n, c + n); } }
  const b = pos.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pos.push(x * 0.5, 0.5, z * 0.5); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); // looks down inside, closes the shadow at the sand
  g = geom(pos, null, idx).scale(1 / box.x, 1 / box.y, 1 / box.z); stones.set(key, g); return g;
}
/** Low round heap of ash. */
function ash(n: number): THREE.BufferGeometry {
  const pos: number[] = [0, 1, 0], nor: number[] = [0, 1, 0], idx: number[] = [];
  for (const [r, y, u] of [[0.55, 0.88, 0.8], [1, 0.1, 0.3]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, h = Math.sqrt(1 - u * u), q = r * (1 + 0.05 * Math.sin(a * 2 + 1)); pos.push(Math.cos(a) * q, y, Math.sin(a) * q); nor.push(Math.cos(a) * h, u, Math.sin(a) * h); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + n + i, 1 + j, 1 + n + j, 1 + n + i); }
  return geom(pos, nor, idx);
}

/** Where the two logs stand: [x, z, turn]. The side towards -X+Z stays open to walk in. */
const LOGS: P3[] = [[-0.11, -1.33, 0.08], [1.33, 0.11, -Math.PI / 2 - 0.08]];
const spanX = SEAT.len * Math.cos(0.08) + SEAT.deep * Math.sin(0.08), spanZ = SEAT.deep * Math.cos(0.08) + SEAT.len * Math.sin(0.08);
/** Solid floor areas in the piece's own space (x, z, w, d): the ring of stones and the two logs. The piece's footprint is the stone ring alone. */
export const CAMPFIRE_OBSTACLES: [number, number, number, number][] = [[0, 0, 0.92, 0.92], [LOGS[0][0], LOGS[0][1], spanX, spanZ], [LOGS[1][0], LOGS[1][1], spanZ, spanX]];

/** Campfire with two log seats; origin = middle of the fire. k = 0: only charred logs, k = 1: burning. */
export function buildCampfire(): Piece {
  const g = new THREE.Group(), char = mat("charcoal"), bark = mat("walnut"), cut = mat("oak");
  // ring of flat river stones side by side, 0.92 across; [size, height, tone]
  const tones = [mat("stone"), mat("linen"), mat("steel")], ring: P3[] = [[1.12, 0.066, 0], [0.92, 0.078, 1], [1.05, 0.06, 0], [1.2, 0.07, 0], [0.88, 0.076, 2], [1.1, 0.062, 1], [0.95, 0.074, 0], [1.16, 0.064, 0], [0.94, 0.076, 1]], sum = ring.reduce((q, r) => q + r[0], 0);
  ring.reduce((a, [size, h, tone], i) => {
    const half = (size / sum) * Math.PI, m = aim(g, riverStone((i % 5) + 1, 0.17), tones[tone], V(Math.sin(a + half) * 0.355, -0.004, Math.cos(a + half) * 0.355), UP, a + half, [0.355 * Math.tan(half) * 1.07, h, 0.104]);
    m.scale.z *= i % 2 ? 1 : 0.95; return a + half * 2;
  }, 0.2);
  // charred logs leaning together over a bed of ash
  aim(g, ash(12), char, V(0, -0.01, 0), UP, 0, [0.24, 0.05, 0.24]);
  for (const [a, tilt, len] of [[0.55, 0.34, 0.36], [2.3, 0.42, 0.38], [3.9, 0.3, 0.36], [5.45, 0.5, 0.34]]) {
    const out = V(Math.sin(a), 0, Math.cos(a)), foot = out.clone().multiplyScalar(0.235).setY(0.055), dir = out.clone().multiplyScalar(-Math.cos(tilt)).setY(Math.sin(tilt)), end = foot.clone().addScaledVector(dir, len), mid = foot.clone().addScaledVector(dir, len * 0.36);
    aim(g, cane([foot, mid], () => 0.05, 8, [false, false]), bark, V(0, 0, 0), UP);
    aim(g, cane([mid, end], (u) => 0.049 - 0.01 * u, 8, [false, true]), char, V(0, 0, 0), UP);
    aim(g, new THREE.CircleGeometry(0.05, 8).rotateX(-Math.PI / 2), cut, foot, dir.clone().negate(), 0);
  }
  // log seats
  const anchors: Anchor[] = [];
  LOGS.forEach(([x, z, turn], i) => {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = turn; g.add(s); logSeat(s, i ? LOG_B : LOG_A);
    if (i) blanket(s, trunk(LOG_B), 0.315);
    s.updateMatrix();
    const at = (name: string, lx: number) => { const p = V(lx, SEAT.h, 0.0).applyMatrix4(s.matrix), q = V(lx, 0, SEAT.deep / 2 + 0.325).applyMatrix4(s.matrix); anchors.push({ name, at: [p.x, p.y, p.z], facing: turn, pose: "sit", approach: [q.x, q.z] }); };
    if (i) at("guest", -0.2); else { at("fire-tuan", -0.275); at("fire-shu", 0.275); }
  });
  const fire = flames(); g.add(fire);
  const dots: Dot[] = [{ at: [0, 0.005, 0], r: 1.75, color: "apricot", power: 0.5, kind: 1 }, { at: [0, 0.34, 0], r: 0.95, color: "apricot", power: 0.34, push: 0.25 }];
  for (let i = 0; i < 6; i++) dots.push({ at: [Math.sin(i * 2.4) * 0.09, 0.42, Math.cos(i * 2.4) * 0.09], r: 0.028, color: "butter", power: 2.2, kind: 2 });
  const glow = softGlow(dots); g.add(glow);
  mergeStatic(g);
  return piece("campfire", g, { label: "營火", footprint: [0.92, 0.92], height: 0.85, anchors }, (k, t) => {
    fire.visible = k > 0.02; fire.material.uniforms.k.value = k; fire.material.uniforms.t.value = t; setGlow(glow, k * (1 + 0.06 * Math.sin(t * 6.1) + 0.04 * Math.sin(t * 9.7)), t);
  });
}

/** Folded blanket thrown over a log around `x`: it follows the round trunk, then hangs down in soft waves to a fringe. */
function blanket(g: THREE.Object3D, T: ReturnType<typeof trunk>, x: number): void {
  const W = 0.33, thick = 0.03, top = Math.PI / 2, U: P2[] = [[-0.5, -0.5], [-0.505, 0.6], [-0.46, 0.97], [-0.33, 1], [-0.2, 1], [-0.07, 1], [0.07, 1], [0.2, 1], [0.33, 1], [0.46, 0.97], [0.505, 0.6], [0.5, -0.5]], n = U.length;
  // rows from the front hem over the top to the back hem: height (while it hangs) or angle round the trunk, thickness, 1 = the pale stripe begins here
  type Row = { side: 1 | -1; y?: number; a?: number; h: number; pale?: 1 };
  const rows: Row[] = [{ side: 1, y: 0.082, h: 0.4 }, { side: 1, y: 0.094, h: 1 }, { side: 1, y: 0.116, h: 1, pale: 1 }, { side: 1, y: 0.158, h: 1 }, ...[0.05, 0.45, 0.85, 1.2, top].map((a): Row => ({ side: 1, a, h: 1 })), ...[1.2, 0.85, 0.45, 0.05].map((a): Row => ({ side: -1, a, h: 1 })), { side: -1, y: 0.176, h: 1, pale: 1 }, { side: -1, y: 0.138, h: 1 }, { side: -1, y: 0.118, h: 0.4 }];
  const at = (r: Row, u: number, h: number): P3 => {
    const px = x + u * W, a = r.a ?? 0, fall = r.y === undefined ? Math.max(0, 1 - a) * 0.5 : 0.5 + (0.2 - r.y) * 4.5, d = 0.008 + thick * h * r.h + 0.02 * fall * (1 + Math.sin(u * 11.5 + r.side + 0.6)), p = T.skin(px, r.side > 0 ? a : Math.PI - a, d);
    if (r.y !== undefined) return [px + 0.02 * u * fall, r.y + 0.007 * Math.sin(u * 5 + r.side), p[2]];
    return top - a < T.worn(px, r.side) ? [px, Math.min(p[1], T.seat(px) + d - (top - a) * 0.012), p[2]] : p;
  };
  const pos = rows.map((r) => U.map(([u, h]) => at(r, u, h))).flat(2), idx: number[][] = [[], []], cream = mat("cream", "fabric");
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, d = a + n; idx[rows[i].pale ?? 0].push(a, a + 1, d + 1, a, d + 1, d); }
  // one skin for the shading, two colours
  const nor = Array.from(geom(pos, null, idx.flat()).getAttribute("normal").array);
  idx.forEach((ix, i) => aim(g, geom(pos, nor, ix), i ? cream : mat("blush", "fabric"), V(0, 0, 0), UP));
  const tuft = turned([[0.008, 0.008], [0.016, -0.034]].reverse() as P2[], 3);
  for (const r of [rows[0], rows[rows.length - 1]]) for (let i = 0; i < 9; i++) { const p = at(r, -0.45 + i * 0.1125, 0.5); aim(g, tuft, cream, V(...p), V((((i * 7) % 5) - 2) * 0.04, 1, -r.side * 0.12), i); }
}
