/* 書桌電腦: one long desk for two, 2.7 wide. 小團 works at x = -0.68 (denim), 小鼠 at x = +0.68 (blush).
   Back to the wall (-Z), people sit on the +Z side and look towards -Z. Chairs are separate (buildDeskChair).
   - Screens: child planes "mv-screen-tuan" and "mv-screen-shu", 0.584 x 0.365 (16:10, UV 0..1, one material each).
     p.userData.screens = [tuan, shu]; give them the game's 320 x 200 CanvasTexture by swapping `material`.
   - animate(k): k = 1 turns the desk lamp on. p.userData.lampMaterial is its shade, p.userData.lampAt the light's place. */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, piece, put, sph, torus, type ColorName, type Piece } from "../shared/kit";
import { clamp01, disc, rprofile, rrect, slab, sweep, tube, type P3 } from "./soft";

const W = 2.7, D = 0.72, TOP = 0.64, TH = 0.042, WS = 0.68;
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Tapered open post (its ends are never seen), splayed by [dx, dz] at the foot. */
const post = (h: number, rTop: number, rBot: number, dx: number, dz: number, seg: number) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) + dx); p.setZ(i, p.getZ(i) + dz); }
  g.translate(0, h / 2, 0); return g;
};
/** Half ball, radius 0.5, flat side open. */
const dome = new THREE.SphereGeometry(0.5, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2);
const FLAT: P3 = [-Math.PI / 2, 0, 0];

/** Bent flat bar (monitor foot): straight runs with rounded elbows. */
function strap(pts: P3[], w: number, th: number, bend: number, ends = 1) {
  const v = pts.map((p) => new THREE.Vector3(...p)), out = [v[0]!];
  for (let i = 1; i < v.length - 1; i++) {
    const p = v[i]!, s = p.clone().add(v[i - 1]!.clone().sub(p).setLength(bend)), e = p.clone().add(v[i + 1]!.clone().sub(p).setLength(bend));
    const q = new THREE.QuadraticBezierCurve3(s, p, e);
    for (let j = 0; j <= 4; j++) out.push(q.getPoint(j / 4));
  }
  out.push(v[v.length - 1]!);
  return sweep(rprofile(w, th, th * 0.45, 1), out, (u) => [u === 0 ? ends : 1, 1], new THREE.Vector3(0, -0.34, -0.94));
}

/** Desk top with a shallow bay for each person, so it doesn't read as a plank. Hand-placed points keep the curves smooth and cheap. */
function topShape() {
  const x = W / 2, y = D / 2, pts: THREE.Vector2[] = [], bay = 0.045, half = 0.5, ramp = 0.24;
  const corner = (cx: number, cy: number, r: number, a0: number, n: number) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); } };
  corner(-x + 0.09, -y + 0.09, 0.09, Math.PI, 4);
  for (const m of [-WS, WS]) for (const s of [-1, 1]) for (let i = 0; i <= 5; i++) {
    const u = s < 0 ? i / 5 : 1 - i / 5; // 0 = edge, 1 = in the bay
    pts.push(new THREE.Vector2(m + s * (half - ramp * u), -y + bay * (0.5 - 0.5 * Math.cos(Math.PI * u))));
  }
  corner(x - 0.09, -y + 0.09, 0.09, -Math.PI / 2, 4); corner(x - 0.03, y - 0.03, 0.03, 0, 2); corner(-x + 0.03, y - 0.03, 0.03, Math.PI / 2, 2);
  return new THREE.Shape(pts);
}

/** Key block with sloping sides, open at the bottom. */
const keyGeo = (w: number, d: number, h = 0.012) => {
  const g = new THREE.BoxGeometry(w, h, d), q = 0.0025; g.setIndex([...Array.from(g.index!.array).slice(0, 18), ...Array.from(g.index!.array).slice(24)]); // no underside
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * q); p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * q * 1.2); }
  g.computeVertexNormals(); return g;
};
/** Rows from the back (function keys) to the front (space bar): widths in key units, "a" = accent cap. */
const ROWS: [number, boolean][][] = [
  [[1, true], [4.5, false], [4.5, false], [1, true]],
  [[1.5, false], [8, false], [1.5, false]],
  [[1.8, false], [6.8, false], [2.4, true]],
  [[2.4, false], [6, false], [2.6, false]],
  [[1.4, false], [1.4, false], [5.4, false], [1.4, false], [1.4, false]],
];
function keyboard(accent: ColorName) {
  const g = new THREE.Group(), w = 0.345, d = 0.128, u = (w - 0.022) / 11;
  put(g, slab(rrect(w, d, 0.014), 0.018, 0, 1), mat("charcoal", "satin"), { at: [0, 0.011, 0], rot: [-Math.PI / 2 + 0.05, 0, 0] });
  ROWS.forEach((row, r) => {
    let x = -(w - 0.022) / 2; const pitch = (d - 0.018) / 5, z = -d / 2 + 0.009 + pitch * (r + 0.5), y = 0.0252 + (2 - r) * 0.0012, sum = row.reduce((a, [n]) => a + n, 0), k = 11 / sum;
    for (const [n, a] of row) { const kw = n * u * k; put(g, keyGeo(kw - 0.0055, pitch - 0.0045), mat(a ? accent : "cream", "satin"), { at: [x + kw / 2, y, z], rot: [0.05, 0, 0], shadow: false }); x += kw; }
  });
  return g;
}

function screenMaterial(name: string) {
  const m = mat("screenOff", "satin").clone(); m.name = name; return m;
}
function monitor(accent: ColorName, name: string) {
  const g = new THREE.Group(), shell = mat(accent, "satin"), cream = mat("cream", "satin");
  const head = new THREE.Group(); head.position.set(0, 0.325, 0); head.rotation.x = -0.07; g.add(head);
  put(head, slab(rrect(0.62, 0.4, 0.036), 0.024, 0.01, 2, 1), shell, { at: [0, 0, -0.014] });
  put(head, slab(rrect(0.61, 0.39, 0.032), 0.01, 0, 2), cream, { at: [0, 0, 0] });
  // soft hump on the back where the arm meets the panel
  put(head, slab(rrect(0.3, 0.17, 0.05), 0.03, 0.02, 1, 1), shell, { at: [0, -0.02, -0.034] });
  const scr = put(head, new THREE.PlaneGeometry(0.584, 0.365), screenMaterial(name), { at: [0, 0, 0.0085], shadow: false, name }); scr.receiveShadow = false;
  // one bent plate as the foot, wide and flat in front, rising behind the panel
  put(g, strap([[0, 0.008, 0.075], [0, 0.008, -0.13], [0, 0.31, -0.036]], 0.17, 0.014, 0.045), shell);
  return { g, scr };
}

function mug(color: ColorName) {
  const g = new THREE.Group();
  put(g, lathe([[0, 0], [0.032, 0], [0.038, 0.006], [0.041, 0.085], [0.036, 0.085], [0.034, 0.05]], 12), mat(color, "satin"));
  put(g, torus(0.024, 0.0065, 4, 6, Math.PI), mat(color, "satin"), { at: [0.038, 0.044, 0], rot: [0, 0, -Math.PI / 2] });
  put(g, new THREE.CircleGeometry(0.0355, 10), mat("oak", "satin"), { at: [0, 0.068, 0], rot: FLAT, shadow: false });
  return g;
}
function cactus() {
  const g = new THREE.Group(), n = 7;
  put(g, lathe([[0.042, 0], [0.056, 0.06], [0.063, 0.062], [0.063, 0.08], [0.052, 0.08], [0.044, 0.066], [0, 0.066]], 12), mat("cream", "satin"));
  // ribbed round body
  const body = new THREE.SphereGeometry(0.056, n * 3, 7), p = body.attributes.position!;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.13 * Math.cos(a * n); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.22, p.getZ(i) * k); }
  body.computeVertexNormals();
  put(g, body, mat("leaf", "matte"), { at: [0, 0.126, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; put(g, sph(0.014, 6, 4), mat("blush", "satin"), { at: [Math.cos(a) * 0.012, 0.2, Math.sin(a) * 0.012], scale: [1, 0.8, 1] }); }
  return g;
}
function penCup() {
  const g = new THREE.Group();
  put(g, lathe([[0.034, 0], [0.038, 0.005], [0.038, 0.088], [0.032, 0.088], [0.032, 0.03]], 12), mat("blush", "satin"));
  for (const [x, z, rx, rz, c, h] of [[0.012, 0.005, 0.12, -0.2, "charcoal", 0.15], [-0.012, 0.008, 0.16, 0.18, "oak", 0.165], [0.002, -0.014, -0.14, 0.03, "cream", 0.155]] as const) put(g, cyl(0.0055, 0.0055, h, 5), mat(c, "satin"), { at: [x, h / 2 + 0.015, z], rot: [rx, 0, rz] });
  return g;
}
function notebook() {
  const g = new THREE.Group(), cover = mat("charcoal", "satin");
  put(g, slab(rrect(0.15, 0.205, 0.012), 0.006, 0, 1), cover, { at: [0, 0.003, 0], rot: FLAT });
  put(g, box(0.143, 0.018, 0.194), mat("cream", "satin"), { at: [-0.001, 0.013, 0] });
  put(g, slab(rrect(0.15, 0.205, 0.012), 0.006, 0, 1), cover, { at: [0, 0.024, 0], rot: FLAT });
  put(g, box(0.009, 0.0025, 0.2), mat("denim", "satin"), { at: [0.052, 0.028, 0], shadow: false });
  put(g, cyl(0.0055, 0.0055, 0.15, 5), mat("denim", "satin"), { at: [-0.012, 0.033, 0.01], rot: [Math.PI / 2, 0, 0.35] });
  return g;
}

export function buildComputerDesk(): Piece {
  const g = new THREE.Group();
  const oak = mat("oak", "satin"), cream = mat("cream", "satin"), dark = mat("charcoal", "satin");
  // top
  put(g, slab(topShape(), TH, 0.016, 5, 2), oak, { at: [0, TOP - TH / 2, 0], rot: FLAT });
  // end frames: two splayed legs tied by a rounded rail; a slim rail along the back carries the cable tray
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) put(g, post(TOP - TH, 0.034, 0.019, s * 0.05, f * 0.045, 10), oak, { at: [s * 1.235, 0, f * 0.255] });
    put(g, box(0.03, 0.055, 0.5), oak, { at: [s * 1.235, TOP - TH - 0.035, 0] });
  }
  put(g, box(2.44, 0.055, 0.026), oak, { at: [0, TOP - TH - 0.035, -0.255] });
  // drawer unit in the middle: rounded body, three soft fronts with a finger notch and knob
  const CZ = 0.012, cw = 0.43, cd = 0.56, y0 = 0.095, y1 = TOP - TH, ch = y1 - y0;
  put(g, slab(rrect(cw, ch, [0.012, 0.012, 0.05, 0.05]), cd, 0.014, 2, 1), cream, { at: [0, y0 + ch / 2, CZ] });
  for (const s of [-1, 1]) for (const f of [-1, 1]) put(g, post(y0 + 0.01, 0.024, 0.015, s * 0.014, f * 0.014, 8), oak, { at: [s * 0.155, 0, f * 0.22] });
  let y = y1 - 0.018;
  ([[0.118, 0.022], [0.15, 0.022], [0.186, 0.036]] as const).forEach(([h, r], i) => {
    put(g, slab(rrect(cw - 0.044, h, i === 2 ? [r * 0.6, r * 0.6, r, r] : r * 0.6), 0.024, 0.009, 1, 1), cream, { at: [0, y - h / 2, CZ + cd / 2 + 0.008] });
    put(g, dome, oak, { at: [0, y - h / 2 + 0.004, CZ + cd / 2 + 0.018], rot: [Math.PI / 2, 0, 0], scale: [0.045, 0.034, 0.045], shadow: false });
    y -= h + 0.012;
  });

  // two workstations
  const screens: THREE.Mesh[] = [];
  for (const [s, accent, name] of [[-1, "denim", "mv-screen-tuan"], [1, "blush", "mv-screen-shu"]] as const) {
    const st = new THREE.Group(); st.position.set(s * WS, TOP, 0); g.add(st);
    const m = monitor(accent, name); m.g.position.z = -0.17; st.add(m.g); screens.push(m.scr);
    put(st, slab(rrect(0.68, 0.29, 0.035), 0.008, 0, 2), mat(accent, "satin"), { at: [0.02, 0.004, 0.135], rot: FLAT });
    const kb = keyboard(accent); kb.position.set(-0.045, 0.008, 0.13); st.add(kb);
    // mouse: a smooth pebble
    put(st, dome, cream, { at: [0.245, 0.008, 0.14], scale: [0.06, 0.062, 0.1] });
    // cable: out of the arm, over the back edge, into the tray
    put(g, tube([[s * WS, TOP + 0.2, -0.262], [s * WS + 0.02, TOP + 0.07, -0.312], [s * WS + 0.03, TOP + 0.012, -0.352], [s * WS + 0.03, TOP - 0.07, -0.35], [s * WS + 0.02, TOP - 0.115, -0.318]], 0.0055, { seg: 9, radial: 4 }), dark, { shadow: false });
  }
  put(g, slab(rrect(1.86, 0.042, 0.02), 0.05, 0, 1), cream, { at: [0, TOP - 0.12, -0.312] });

  // belongings, two each side
  const mg = mug("denim"); mg.position.set(-1.13, TOP, -0.1); mg.rotation.y = -0.6; g.add(mg);
  const nb = notebook(); nb.position.set(-1.185, TOP, 0.12); nb.rotation.y = 0.16; g.add(nb);
  const ca = cactus(); ca.position.set(1.15, TOP, -0.17); g.add(ca);
  const pc = penCup(); pc.position.set(1.2, TOP, 0.05); g.add(pc);

  // shared lamp: opal dome on a bowed arm
  const glow = new THREE.MeshStandardMaterial({ color: C.glowWarm, emissive: C.glowWarm, emissiveIntensity: 0, roughness: 0.5 }); glow.name = "desk-lamp";
  put(g, disc(0.075, 0.022, 0.009, 16, 0.075, 1), dark, { at: [0, TOP + 0.011, -0.2] });
  put(g, tube([[0, TOP + 0.02, -0.225], [0, TOP + 0.2, -0.235], [0, TOP + 0.35, -0.2], [0, TOP + 0.42, -0.1], [0, TOP + 0.385, -0.015]], 0.0085, { seg: 14, radial: 5 }), dark);
  const shade = new THREE.Group(); shade.position.set(0, TOP + 0.318, 0.0); shade.rotation.x = -0.22; g.add(shade);
  put(shade, lathe([[0, -0.004], [0.094, -0.004], [0.1, 0.004], [0.094, 0.034], [0.07, 0.064], [0.036, 0.081], [0.0, 0.086]], 18), glow);
  put(shade, cyl(0.015, 0.026, 0.026, 10), dark, { at: [0, 0.086, 0] });

  mergeStatic(g);
  const p = piece("computerDesk", g, {
    label: "書桌電腦", footprint: [W, D], height: TOP + 0.53,
    anchors: ([["sit-tuan", -WS], ["sit-shu", WS]] as const).map(([name, x]) => ({ name, at: [x, 0.42, 0.56] as P3, facing: Math.PI, pose: "sit" as const, approach: [x, 1.3] as [number, number] })),
  }, (k) => { glow.emissiveIntensity = clamp01(k) * 0.8; });
  p.userData.screens = screens; p.userData.lampMaterial = glow; p.userData.lampAt = [0, TOP + 0.3, 0];
  return p;
}
