/* Glass-walled meeting room: the big table (label 會議室開會) and its upholstered chairs. */
import * as THREE from "three";
import { C, mat, put, cyl, sph, lathe, piece, type Anchor, type ColorName, type Piece } from "./lod";
import { anchor, ease, finish, FONT, leg, mover, own, pad, sheet, tube, upright } from "./util";

type P3 = [number, number, number];
const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** Bucket shell of the conference chair: one closed skin that is high behind the back, sinks to a low arm at the sides and to a lip at the front.
    Returned as two geometries that share their normals, so outside and inside can have their own colour. */
function bucket(N = 26): { outer: THREE.BufferGeometry; inner: THREE.BufferGeometry; line: P3[] } {
  const pos: number[] = [0, 0.283, 0], idxO: number[] = [], idxI: number[] = [], line: P3[] = [], th = 0.042, A = 0.262, B = 0.235, e = 2.5;
  let M = 0;
  for (let i = 0; i < N; i++) {
    const u = (i / N) * Math.PI * 2, a = u - 0.12 * Math.sin(u), d = Math.min(a, Math.PI * 2 - a), sx = Math.sin(a), cz = -Math.cos(a); // d = 0 behind the back
    const r = 1 / Math.pow(Math.pow(Math.abs(sx) / A, e) + Math.pow(Math.abs(cz) / B, e), 1 / e);
    const H = mix(mix(0.8 - 0.045 * Math.min(d, 1) ** 2, 0.54, smooth(0.48, 1.5, d)), 0.345, smooth(1.42, 2.5, d));
    const row: [number, number][] = [[0.5, 0.283], [0.8, 0.292], [0.95, 0.318]], q = 0.352, up = Math.max(0, H - th / 2 - q);
    for (const f of [0, 0.34, 0.68, 1]) row.push([1 - 0.012 * f + 0.03 * Math.sin(f * Math.PI), Math.min(q, H - th / 2) + up * f]);
    const t = th / r;
    row.push([1.0 - t * 0.2, H - th * 0.13], [1.0 - t * 0.62, H]);
    const nOut = row.length;
    row.push([1.0 - t * 0.95, H - th * 0.2]);
    for (const f of [0.86, 0.5, 0.1]) row.push([1 - t * (1 + 0.12 * Math.sin(f * Math.PI)), Math.min(0.34, H - 0.02) + Math.max(0, H - th * 0.55 - 0.34) * f]);
    row.push([0.62, 0.325]); // floor of the bucket under the cushion
    M = row.length;
    row.forEach(([s, y], j) => {
      const lean = Math.max(0, y - 0.36) * 0.16 * smooth(1.7, 0.6, d), x = sx * r * s, z = cz * r * s - lean + 0.0;
      pos.push(x, y, z); if (j === nOut - 1) line.push([x, y, z]);
    });
    const i2 = (i + 1) % N, at = (c: number, j: number) => 1 + c * M + j;
    idxO.push(0, at(i, 0), at(i2, 0));
    for (let j = 0; j < M - 1; j++) (j < nOut - 1 ? idxO : idxI).push(at(i, j), at(i, j + 1), at(i2, j), at(i, j + 1), at(i2, j + 1), at(i2, j));
  }
  const all = new THREE.BufferGeometry(); all.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); all.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  all.setIndex([...idxO, ...idxI]); all.computeVertexNormals();
  const cut = (idx: number[]) => { const g = new THREE.BufferGeometry(); for (const k of ["position", "normal", "uv"]) g.setAttribute(k, all.attributes[k]!); g.setIndex(idx); return g; };
  return { outer: cut(idxO), inner: cut(idxI), line };
}

/** Upholstered conference chair: bucket shell around the hips, thick loose cushion, four-star foot. */
export function buildMeetingChair(color: ColorName = "denim", shell: ColorName = "oak", seam: ColorName = "linen"): Piece {
  const g = new THREE.Group(), fab = mat(color, "fabric"), dark = mat("charcoal", "satin");
  const b = bucket(); put(g, b.outer, mat(shell, "satin")); put(g, b.inner, fab);
  // cushion with a waterfall front and a piped seam
  const water = (_x: number, z: number) => (z > 0.1 ? -(((z - 0.1) / 0.14) ** 2) * 0.02 : 0);
  put(g, pad(0.42, 0.44, 0.075, 0.16, 0.034, { puff: 0.012, n: 5, side: 1, rings: 2, under: 1, shape: water }), fab, { at: [0, 0.354, 0.028] });
  const pipe: P3[] = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), r = 1 / Math.pow(Math.pow(Math.abs(c) / 0.199, 3) + Math.pow(Math.abs(n) / 0.209, 3), 1 / 3), z = n * r; pipe.push([c * r, 0.0285 + water(0, z), z]); }
  put(g, tube(pipe, 0.005, 26, 3, true), mat(seam, "fabric"), { at: [0, 0.354, 0.028], shadow: false });
  // four-star foot
  put(g, lathe([[0.034, 0.05], [0.036, 0.09], [0.022, 0.125], [0.02, 0.24], [0.05, 0.262], [0.085, 0.29]], 14), dark);
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2), s = Math.sin(a), c = Math.cos(a);
    leg(g, dark, [s * 0.015, 0.082, c * 0.015], [s * 0.27, 0.03, c * 0.27], 0.024, 0.013, 8);
    put(g, cyl(0.017, 0.02, 0.022, 8), dark, { at: [s * 0.262, 0.011, c * 0.262] });
  }
  finish(g);
  return piece("meeting-chair", g, { footprint: [0.54, 0.54], height: 0.8, anchors: [anchor("seat", "sit", [0, 0.4, 0.02], 0, [0, 0.62])] });
}

/* ------------------------------------------------------------------ table */
const HX = 0.65, HZ = 1.35, T = 0.643; // half width, half length, height of the top face
/** Table edge at a given z: the long sides are gently bowed. */
const edgeAt = (z: number) => HX * (1 - 0.13 * (z / HZ) ** 2);
/** Bow the sides of a flat rounded slab like the hull of a boat. */
function boat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setX(i, x * (1 - 0.13 * (z / HZ) ** 2)); p.setZ(i, z * (1 - 0.035 * (x / HX) ** 2)); }
  g.computeVertexNormals(); return g;
}
/** Things that lie on something need no underside: drop every face that looks down. */
export function noBottom(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute, src = g.index!.array, out: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < src.length; i += 3) { a.fromBufferAttribute(p, src[i]!); b.fromBufferAttribute(p, src[i + 1]!).sub(a); c.fromBufferAttribute(p, src[i + 2]!).sub(a); b.cross(c); if (b.y > -0.25 * b.length()) out.push(src[i]!, src[i + 1]!, src[i + 2]!); }
  g.setIndex(out); return g;
}
/** Small flat body: a pad without its underside. */
const flat = (w: number, d: number, h: number, corner: number, edge: number, n = 2, edgeSeg = 1) => noBottom(pad(w, d, h, corner, edge, { n, edgeSeg }));
/** Flat strip lying on something: pen strokes, rules, bands. */
const strip = (parent: THREE.Object3D, m: THREE.Material, w: number, d: number, at: P3) => put(parent, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, { at, shadow: false });

/** Sculpted leg: a panel bent like a shell, wide shoulders, a waist, a wide foot. Its hollow side looks inwards. */
function panelLeg(parent: THREE.Object3D, z: number) {
  const s = Math.sign(z), y0 = 0.024, y1 = 0.59, V = 7, H = 7, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= V; j++) {
    const v = j / V, y = y0 + (y1 - y0) * v, w = 0.185 + 0.145 * Math.abs((v - 0.4) / 0.6) ** 2.1 + (v < 0.4 ? 0.06 * ((0.4 - v) / 0.4) ** 2 : 0), th = 0.03, R = 0.52;
    const pt = (u: number, off: number) => { const a = (u * w) / R; pos.push(Math.sin(a) * (R + off), y, s * (Math.cos(a) * (R + off) - R)); };
    for (let i = 0; i <= H; i++) pt(-1 + (2 * i) / H, th); // outside
    pt(1 + 0.022 / w, th * 0.45); pt(1 + 0.022 / w, -th * 0.45);
    for (let i = H; i >= 0; i--) pt(-1 + (2 * i) / H, -th); // inside
    pt(-1 - 0.022 / w, -th * 0.45); pt(-1 - 0.022 / w, th * 0.45);
  }
  const M = pos.length / 3 / (V + 1);
  for (let j = 0; j < V; j++) for (let i = 0; i < M; i++) { const a = j * M + i, b = j * M + ((i + 1) % M), c = a + M, d = b + M; if (s > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  put(parent, g, mat("oak", "satin"), { at: [0, 0, z] });
  put(parent, pad(0.62, 0.2, 0.032, 0.1, 0.012, { n: 4, edgeSeg: 1 }), mat("charcoal", "satin"), { at: [0, 0.016, z - s * 0.025] });
}
function laptop(parent: THREE.Object3D, color: ColorName, x: number, z: number, ry: number, share?: THREE.Mesh): THREE.Mesh {
  const g = new THREE.Group(), m = mat(color, "satin"); g.position.set(x, T, z); g.rotation.y = ry; parent.add(g);
  put(g, noBottom(pad(0.35, 0.235, 0.017, 0.03, 0.007, { n: 3, edgeSeg: 2 })), m, { at: [0, 0.0095, 0] });
  put(g, flat(0.29, 0.1, 0.005, 0.014, 0.002), mat("charcoal", "satin"), { at: [0, 0.0185, -0.038] });
  strip(g, mat("cream", "satin"), 0.09, 0.052, [0, 0.0212, 0.07]);
  const lid = new THREE.Group(); lid.position.set(0, 0.016, -0.12); lid.rotation.x = -0.3; g.add(lid);
  put(lid, upright(pad(0.35, 0.235, 0.012, 0.03, 0.005, { n: 3, edgeSeg: 1 })), m, { at: [0, 0.12, 0] });
  if (share) return put(lid, share.geometry, share.material as THREE.Material, { at: [0, 0.12, 0.0095], shadow: false });
  return sheet(lid, 0.334, 0.218, 334, drawLaptop, true, [0, 0.12, 0.0095], [0, 0, 0], 0.022).mesh;
}
/** Shared picture of the laptops: a small report with a chart. */
function drawLaptop(c: CanvasRenderingContext2D, W: number, H: number) {
  c.fillStyle = C.ink; c.fillRect(0, 0, W, H); c.fillStyle = C.cream; c.beginPath(); c.roundRect(11, 11, W - 22, H - 22, 8); c.fill();
  c.fillStyle = C.pine; c.beginPath(); c.roundRect(11, 11, 58, H - 22, 8); c.fill(); c.fillStyle = C.sage; for (let i = 0; i < 4; i++) c.fillRect(22, 32 + i * 24, 34, 8);
  c.fillStyle = C.ink; c.font = `700 27px ${FONT}`; c.textBaseline = "middle"; c.fillText("進度", 84, 39);
  [0.35, 0.55, 0.45, 0.75, 0.95].forEach((v, i) => { c.fillStyle = [C.sky, C.sky, C.sage, C.butter, C.apricot][i]!; const h = v * 118; c.beginPath(); c.roundRect(88 + i * 45, H - 32 - h, 30, h, 6); c.fill(); });
  c.fillStyle = C.stone; c.fillRect(82, H - 30, 232, 4);
}
function mug(parent: THREE.Object3D, color: ColorName, x: number, z: number, ry: number) {
  const g = new THREE.Group(), m = mat(color, "satin"); g.position.set(x, T, z); g.rotation.y = ry; g.scale.setScalar(1.22); parent.add(g);
  put(g, lathe([[0.03, 0.003], [0.038, 0.014], [0.039, 0.082], [0.0365, 0.086], [0.033, 0.082], [0.033, 0.066]], 15), m);
  put(g, tube([[0.034, 0.068, 0], [0.06, 0.066, 0], [0.066, 0.042, 0], [0.034, 0.022, 0]], 0.0075, 8, 5), m);
  put(g, new THREE.CircleGeometry(0.0335, 15).rotateX(-Math.PI / 2), mat("walnut", "satin"), { at: [0, 0.068, 0], shadow: false });
}
function tumbler(parent: THREE.Object3D, x: number, z: number, y: number, full: boolean) {
  put(parent, lathe([[0, 0.003], [0.03, 0.002], [0.039, 0.092], [0.036, 0.093], [0.027, 0.01], [0, 0.01]], 12), mat("glass", "glass"), { at: [x, y, z] });
  if (full) put(parent, lathe([[0.025, 0.012], [0.031, 0.058], [0, 0.058]], 12), mat("sky", "satin"), { at: [x, y, z], shadow: false });
}
/** Soft light cone from the lens towards -Z. It fades along its length (alpha in the colour attribute) and towards its outline (a small addition to the shader),
    so it never shows an edge. The material sits in an array: merging then leaves this mesh alone. */
function beam(parent: THREE.Object3D, at: P3, tilt: number, len: number): THREE.MeshStandardMaterial {
  const m = own("glowWarm", "glow", { transparent: true, opacity: 0.5, depthWrite: false, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", "diffuseColor.a *= pow(abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.6);\n#include <opaque_fragment>"); };
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], S = 24, L = 8;
  for (let l = 0; l <= L; l++) for (let i = 0; i <= S; i++) {
    const u = l / L, a = (i / S) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), rx = 0.027 + 0.29 * u, ry = 0.027 + 0.18 * u, n = new THREE.Vector3(ca / rx, sa / ry, 0).normalize();
    pos.push(ca * rx, sa * ry, -len * u); nor.push(n.x, n.y, 0.22); col.push(1, 1, 1, (1 - u) ** 1.6);
  }
  for (let l = 0; l < L; l++) for (let i = 0; i < S; i++) { const p = l * (S + 1) + i, n = p + S + 1; idx.push(p, n, p + 1, p + 1, n, n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.addGroup(0, idx.length, 0);
  const o = new THREE.Mesh(g, [m]); o.position.set(...at); o.rotation.x = tilt; o.renderOrder = 3; parent.add(o); return m;
}

/** The long meeting table: people face each other along the sides, the projector looks at the screen on -Z. */
export function buildMeetingTable(field: ColorName = "walnut"): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), wood = mat(field, "satin"), dark = mat("charcoal", "satin"), cream = mat("cream", "satin"), accent = mat("apricot", "satin"), sage = mat("sage", "satin");
  // light hull with a darker field let into it
  put(g, boat(pad(HX * 2, HZ * 2, 0.054, 0.24, 0.025, { n: 5, side: 5, rings: 1, edgeSeg: 2 })), oak, { at: [0, 0.61, 0] });
  put(g, noBottom(boat(pad(HX * 2 - 0.085, HZ * 2 - 0.085, 0.02, 0.205, 0.004, { n: 5, side: 5, rings: 1, edgeSeg: 1 }))), wood, { at: [0, T - 0.01, 0] });
  panelLeg(g, 0.84); panelLeg(g, -0.84);
  // cable channel with its lid
  put(g, flat(0.115, 1.16, 0.007, 0.057, 0.002, 4), dark, { at: [0, T, -0.22] });
  put(g, flat(0.092, 1.137, 0.007, 0.046, 0.002, 4), wood, { at: [0, T + 0.0035, -0.22] });
  // speaker puck with a level ring
  const level = own("glowCool", "glow");
  put(g, lathe([[0.1, 0.004], [0.116, 0.014], [0.114, 0.03], [0.094, 0.043], [0, 0.046]], 22), dark, { at: [0, T, -0.24] });
  put(g, new THREE.TorusGeometry(0.078, 0.0065, 4, 22).rotateX(Math.PI / 2), level, { at: [0, T + 0.0445, -0.24], shadow: false }); put(g, cyl(0.022, 0.026, 0.01, 14), cream, { at: [0, T + 0.049, -0.24] });
  // projector
  const P = new THREE.Group(); P.position.set(-0.065, T, 0.58); P.scale.setScalar(1.18); g.add(P);
  put(P, noBottom(pad(0.27, 0.21, 0.074, 0.06, 0.024, { n: 4, edgeSeg: 3 })), cream, { at: [0, 0.054, 0] }); put(P, flat(0.24, 0.18, 0.02, 0.05, 0.002, 3), dark, { at: [0, 0.011, 0] });
  put(P, lathe([[0.043, 0.0], [0.043, 0.024], [0.037, 0.03], [0.031, 0.03], [0.029, 0.018]], 15).clone().rotateX(-Math.PI / 2), dark, { at: [0.055, 0.056, -0.096] });
  const lens = own("glowWarm", "glow"); put(P, sph(0.029, 12, 6), lens, { at: [0.055, 0.056, -0.104], scale: [1, 1, 0.55], shadow: false });
  put(P, cyl(0.03, 0.032, 0.012, 16), accent, { at: [0.07, 0.096, -0.02] }); for (let i = 0; i < 3; i++) put(P, flat(0.08, 0.012, 0.006, 0.006, 0.002, 2), dark, { at: [-0.055, 0.0915, -0.045 + i * 0.03] });
  for (let i = 0; i < 2; i++) strip(P, dark, 0.036, 0.016, [-0.05 + i * 0.06, 0.05, 0.1085]).rotation.x = Math.PI / 2;
  put(P, tube([[-0.05, 0.05, 0.1], [-0.052, 0.03, 0.135], [-0.11, 0.0065, 0.14], [-0.18, 0.0065, 0.06], [-0.15, 0.0065, -0.08], [-0.02, 0.0065, -0.16], [0.05, 0.008, -0.2]], 0.006, 20, 4), dark);
  const ray = beam(g, [0, T + 0.066, 0.58 - 0.134], 0.2, 1.2);
  // three laptops share one picture
  const s1 = laptop(g, "sage", 0.355, -0.8, Math.PI / 2 - 0.06); laptop(g, "apricot", 0.375, 0.81, Math.PI / 2 + 0.08, s1); laptop(g, "sky", -0.37, 0.0, -Math.PI / 2 - 0.05, s1);
  // open notebook with its pen
  const N = new THREE.Group(); N.position.set(-0.39, T, -0.8); N.rotation.y = -Math.PI / 2 + 0.14; N.scale.setScalar(1.12); g.add(N);
  put(N, flat(0.29, 0.205, 0.006, 0.014, 0.002), accent, { at: [0, 0.0045, 0] });
  for (const s of [-1, 1]) put(N, noBottom(pad(0.134, 0.188, 0.014, 0.01, 0.005, { n: 2, edgeSeg: 2, rings: 2, puff: 0.004 })), cream, { at: [s * 0.0685, 0.0135, 0] });
  for (let i = 0; i < 4; i++) strip(N, sage, 0.085 - (i === 3 ? 0.03 : 0), 0.007, [-0.0685 - (i === 3 ? 0.015 : 0), 0.0275, -0.055 + i * 0.03]);
  leg(N, dark, [0.045, 0.031, 0.07], [0.1, 0.031, -0.05], 0.0075, 0.004, 7);
  // closed notebook with a band and a pen
  const Q = new THREE.Group(); Q.position.set(-0.36, T, 0.8); Q.rotation.y = -Math.PI / 2 - 0.2; Q.scale.setScalar(1.15); g.add(Q);
  put(Q, flat(0.15, 0.205, 0.005, 0.014, 0.002), sage, { at: [0, 0.004, 0] }); put(Q, flat(0.14, 0.195, 0.016, 0.006, 0.002, 1), cream, { at: [0.002, 0.013, 0] });
  put(Q, flat(0.15, 0.205, 0.008, 0.014, 0.0025), sage, { at: [0, 0.0235, 0] }); put(Q, flat(0.012, 0.209, 0.03, 0.002, 0.002, 1), dark, { at: [0.052, 0.0165, 0] });
  leg(Q, accent, [-0.02, 0.0345, 0.075], [-0.045, 0.0345, -0.06], 0.0075, 0.0045, 7);
  mug(g, "cream", -0.33, -0.5, -1.25); mug(mover(g, "mug", [-0.35, 0, 0.49]), "sky", 0, 0, -1.75);
  // tray with carafe and glasses
  put(g, lathe([[0.17, 0.003], [0.185, 0.026], [0.178, 0.028], [0.168, 0.0145], [0, 0.0145]], 24), dark, { at: [-0.04, T, 1.09] });
  const ty = T + 0.0145; put(g, lathe([[0.06, 0.002], [0.072, 0.024], [0.068, 0.085], [0.041, 0.15], [0.035, 0.18], [0.044, 0.214]], 18), mat("glass", "glass"), { at: [-0.11, ty, 1.07] });
  put(g, lathe([[0.056, 0.006], [0.065, 0.026], [0.062, 0.082], [0.05, 0.114], [0, 0.114]], 16), mat("sky", "satin"), { at: [-0.11, ty, 1.07], shadow: false }); put(g, sph(0.037, 12, 7), oak, { at: [-0.11, ty + 0.224, 1.07], scale: [1, 0.85, 1] });
  tumbler(g, 0.025, 1.025, ty, false); tumbler(g, 0.04, 1.135, ty, false); tumbler(g, 0.4, -0.1, T, true);

  const screen = s1.material as THREE.MeshBasicMaterial;
  finish(g);
  const seats: Anchor[] = []; for (const s of [-1, 1]) [-0.8, 0, 0.8].forEach((z, i) => seats.push(anchor(`seat-${s < 0 ? "left" : "right"}-${i + 1}`, "sit", [s * (edgeAt(z) + 0.24), 0.4, z], (-s * Math.PI) / 2, [s * 1.46, z])));
  return piece("meeting-table", g, { label: "會議室開會", footprint: [HX * 2, HZ * 2], height: 0.92, anchors: seats }, (k, t) => {
    const e = ease(k), talk = Math.max(0, Math.sin(t * 5.1) * 0.5 + Math.sin(t * 7.7 + 1) * 0.35 + Math.sin(t * 1.3) * 0.3);
    level.emissiveIntensity = 0.25 + e * (0.45 + talk * 1.1); lens.emissiveIntensity = 0.45 + e * 1.1;
    ray.opacity = 0.32 + e * (0.62 + Math.sin(t * 9) * 0.02); screen.color.setScalar(0.42 + 0.58 * e);
  });
}
