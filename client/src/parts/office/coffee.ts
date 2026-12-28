/* Espresso machine with a built-in grinder, for the pantry counter. Label: 茶水間咖啡機. */
import * as THREE from "three";
import { mat, put, cyl, sph, lathe, piece, type Piece } from "./lod";
import { anchor, css, ease, finish, mover, own, pad, rnd, rrect, sheet, slab, stream, tube, upright, weld } from "./util";
import { vapor } from "./vapor";

type P2 = [number, number];
const clamp = THREE.MathUtils.clamp;

/** One smooth skin through rounded-rectangle rings, bottom to top. rows: [y, front z, inset on all sides]. */
function hull(rows: [number, number, number][], w: number, zBack: number, corner: number, n = 4): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], M = 4 * (n + 1);
  for (const [y, zf, inset] of rows) {
    const hx = w / 2 - inset, z0 = zBack + inset, z1 = zf - inset, q = Math.max(0.004, corner - inset);
    ([[hx - q, z1 - q], [-hx + q, z1 - q], [-hx + q, z0 + q], [hx - q, z0 + q]] as P2[]).forEach(([cx, cz], i) => {
      for (let j = 0; j <= n; j++) { const a = (i + j / n) * (Math.PI / 2); pos.push(cx + Math.cos(a) * q, y, cz + Math.sin(a) * q); }
    });
  }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < M; i++) { const a = r * M + i, b = r * M + ((i + 1) % M), c = a + M, d = b + M; idx.push(a, c, b, b, c, d); }
  const cap = (r: number, up: boolean) => { const [y, zf] = rows[r]!, k = pos.length / 3; pos.push(0, y, (zBack + zf) / 2); for (let i = 0; i < M; i++) { const a = r * M + i, b = r * M + ((i + 1) % M); if (up) idx.push(k, b, a); else idx.push(k, a, b); } };
  cap(rows.length - 1, true); cap(0, false);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return weld(g);
}

/** Cup with a foot, a wall, a lip and an ear; base at y = 0. Height 0.082, lip radius 0.058. */
const CUP: P2[] = [[0, 0.004], [0.03, 0], [0.034, 0.008], [0.05, 0.028], [0.0585, 0.08], [0.0555, 0.083], [0.0525, 0.079], [0.05, 0.055], [0.043, 0.028], [0.026, 0.013], [0, 0.012]];
const INNER = (h: number) => (h < 0.028 ? 0.026 + ((h - 0.013) / 0.015) * 0.017 : h < 0.055 ? 0.043 + ((h - 0.028) / 0.027) * 0.007 : 0.05 + ((h - 0.055) / 0.024) * 0.0025);
function cup(parent: THREE.Object3D, m: THREE.Material, at: [number, number, number], turn: number, flip = false, shell = flip) {
  const c = new THREE.Group(); c.position.set(at[0], at[1] + (flip ? 0.083 : 0), at[2]); c.rotation.set(flip ? Math.PI : 0, turn, 0, "YXZ"); parent.add(c);
  put(c, shell ? lathe(CUP.slice(1, 6), 15) : lathe(CUP, 16), m); put(c, tube([[0.05, 0.066, 0], [0.08, 0.07, 0], [0.09, 0.05, 0], [0.074, 0.028, 0], [0.046, 0.026, 0]], 0.0068, shell ? 7 : 9, shell ? 4 : 5), m);
}

export function buildCoffeeMachine(): Piece {
  const g = new THREE.Group(), SH = -0.03; // everything sits a little back, so that the handle stays inside the footprint
  const body = mat("pine", "satin"), cream = mat("cream", "satin"), linen = mat("linen", "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin"), wood = mat("honey", "satin"), white = mat("porcelain", "gloss"), bean = mat("soil", "satin"), glass = mat("glass", "glass"), amber = own("honey", "glass", { opacity: 0.26 });
  const m = mover(g, "machine", [0, 0, SH]);
  const W = 0.6, ZB = -0.235, YT = 0.5, YU = 0.318, ZC = -0.02, ZL = 0.112, ZT = 0.06, tilt = Math.atan((ZL - ZT) / (YT - YU));
  const AX = { grind: -0.178, group: 0.02, wand: 0.212 }, GZ = 0.146;

  /* body: column and overhanging head in one skin, leaning front */
  const rows: [number, number, number][] = [[0.02, ZC, 0.01], [0.03, ZC, 0], [0.27, ZC, 0]], arc = (n: number, f: (a: number) => void) => { for (let i = 0; i <= n; i++) f((i / n) * (Math.PI / 2)); };
  arc(2, (a) => rows.push([YU - 0.03 + 0.03 * Math.sin(a), ZC + 0.03 * (1 - Math.cos(a)), 0]));
  arc(3, (a) => rows.push([YU + 0.026 * (1 - Math.cos(a)), ZL - 0.026 + 0.026 * Math.sin(a), 0]));
  const zf = (y: number) => ZL - (y - YU) * Math.tan(tilt), e = 0.042; rows.push([YU + 0.045, zf(YU + 0.045), 0], [YT - e - 0.02, zf(YT - e - 0.02), 0]);
  arc(3, (a) => { const y = YT - e + e * Math.sin(a); rows.push([y, zf(y), e * (1 - Math.cos(a))]); });
  put(m, hull(rows, W, ZB, 0.085), body);
  for (const x of [-0.22, 0.22]) for (const z of [-0.17, 0.17]) put(m, cyl(0.026, 0.022, 0.024, 9), dark, { at: [x, 0.012, z] });

  /* drip tray: a cream drawer with a steel grille over a dark well */
  put(m, pad(0.55, 0.29, 0.076, 0.075, 0.024, { n: 4 }), linen, { at: [0, 0.056, 0.1] });
  const ring = rrect(0.496, 0.206, 0.05); ring.holes.push(rrect(0.468, 0.178, 0.038)); const rim = slab(ring, 0.012, 0, 3); rim.rotateX(-Math.PI / 2);
  put(m, rim, steel, { at: [0, 0.098, 0.122] }); put(m, pad(0.476, 0.186, 0.004, 0.04, 0.001, { edgeSeg: 1, n: 3 }), dark, { at: [0, 0.095, 0.122], shadow: false });
  for (let i = 0; i < 7; i++) { const z = (i - 3) * 0.0235; put(m, new THREE.BoxGeometry(0.472 - (Math.abs(i - 3) === 3 ? 0.03 : 0), 0.006, 0.009), steel, { at: [0, 0.1005, 0.122 + z], shadow: false }); }

  /* front panel: grind knob over the grinder, gauge over the group, buttons over the wand */
  const face = new THREE.Group(), FY = 0.413; face.position.set(0, FY, zf(FY)); face.rotation.x = -tilt; m.add(face);
  put(face, upright(pad(0.52, 0.12, 0.016, 0.046, 0.006, { n: 5, edgeSeg: 2 })), cream, { at: [0, 0, 0.004] });
  const F = 0.012;
  put(face, cyl(0.04, 0.043, 0.01, 24), steel, { at: [AX.grind, 0, F + 0.004], rot: [Math.PI / 2, 0, 0] });
  const knob = mover(face, "knob", [AX.grind, 0, F + 0.009]);
  put(knob, lathe([[0.034, 0], [0.033, 0.016], [0.029, 0.022], [0, 0.023]], 18), wood, { rot: [Math.PI / 2, 0, 0] }); put(knob, new THREE.BoxGeometry(0.006, 0.02, 0.004), cream, { at: [0, 0.018, 0.0225], shadow: false });
  put(face, lathe([[0.056, 0], [0.056, 0.008], [0.051, 0.013], [0.0465, 0.008]], 24), steel, { at: [AX.group, 0, F - 0.002], rot: [Math.PI / 2, 0, 0] });
  sheet(face, 0.094, 0.094, 256, (c, w) => {
    const r = w / 2, a0 = Math.PI * 0.78, a1 = Math.PI * 2.22, at = (u: number) => a0 + (a1 - a0) * u; c.fillStyle = css("porcelain"); c.fillRect(0, 0, w, w); c.lineCap = "butt";
    const band = (u0: number, u1: number, col: string) => { c.strokeStyle = col; c.lineWidth = r * 0.17; c.beginPath(); c.arc(r, r, r * 0.7, at(u0), at(u1)); c.stroke(); };
    band(0, 0.56, css("sand")); band(0.58, 0.82, css("sage")); band(0.84, 1, css("rose"));
    c.strokeStyle = css("charcoal"); for (let i = 0; i <= 8; i++) { const a = at(i / 8), l = i % 2 ? 0.52 : 0.46; c.lineWidth = i % 2 ? 4 : 7; c.beginPath(); c.moveTo(r + Math.cos(a) * r * 0.58, r + Math.sin(a) * r * 0.58); c.lineTo(r + Math.cos(a) * r * l, r + Math.sin(a) * r * l); c.stroke(); }
    c.fillStyle = css("charcoal"); c.font = `600 ${r * 0.24}px system-ui,sans-serif`; c.textAlign = "center"; c.fillText("bar", r, r * 1.62);
  }, false, [AX.group, 0, F + 0.001], [0, 0, 0], 0.047);
  const needle = mover(face, "needle", [AX.group, 0, F + 0.004]);
  put(needle, new THREE.BoxGeometry(0.0055, 0.042, 0.003), mat("terracotta", "satin"), { at: [0, 0.013, 0], shadow: false }); put(needle, cyl(0.0085, 0.0085, 0.006, 12), dark, { rot: [Math.PI / 2, 0, 0], shadow: false });
  const lamp = own("apricot", "satin", { emissive: new THREE.Color(css("apricot")), emissiveIntensity: 0 });
  [0.128, 0.176, 0.224].forEach((x, i) => { put(face, cyl(0.0185, 0.0195, 0.008, 12), steel, { at: [x, 0, F + 0.002], rot: [Math.PI / 2, 0, 0], shadow: false }); put(face, lathe([[0.0145, 0], [0.0135, 0.0095], [0, 0.0125]], 14), i ? dark : lamp, { at: [x, 0, F + 0.002], rot: [Math.PI / 2, 0, 0], shadow: false }); });

  /* group head, portafilter with a turned wooden handle */
  const gx = AX.group; put(m, lathe([[0.05, 0.269], [0.057, 0.275], [0.057, 0.299], [0.051, 0.304], [0.051, 0.32], [0.043, 0.33], [0.036, 0.332]], 20), steel, { at: [gx, 0, GZ] });
  put(m, cyl(0.034, 0.04, 0.14, 14), steel, { at: [gx, 0.294, 0.055], rot: [Math.PI / 2, 0, 0] });
  put(m, lathe([[0.038, 0.33], [0.036, 0.335], [0, 0.3365]], 18), body, { at: [gx, 0, GZ] });
  put(m, lathe([[0, 0.231], [0.024, 0.232], [0.041, 0.243], [0.046, 0.25], [0.046, 0.27]], 18), steel, { at: [gx, 0, GZ] });
  put(m, lathe([[0.0455, 0.262], [0.0525, 0.2665], [0.0455, 0.271]], 18), dark, { at: [gx, 0, GZ], shadow: false });
  put(m, tube([[-0.024, 0.211, 0], [-0.022, 0.225, 0], [0, 0.238, 0], [0.022, 0.225, 0], [0.024, 0.211, 0]], 0.0085, 8, 5), steel, { at: [gx, 0, GZ] });
  const arm = new THREE.Group(); arm.position.set(gx, 0.257, GZ); arm.rotation.set(0.08, 0.92, 0, "YXZ"); m.add(arm);
  put(arm, cyl(0.0125, 0.0145, 0.05, 12), steel, { at: [0, 0, 0.066], rot: [Math.PI / 2, 0, 0] });
  put(arm, lathe([[0, 0], [0.0165, 0.001], [0.018, 0.008], [0.016, 0.03], [0.019, 0.07], [0.0235, 0.1], [0.021, 0.123], [0, 0.134]], 12), wood, { at: [0, 0, 0.086], rot: [Math.PI / 2, 0, 0] });

  /* grinder outlet with its fork, a tamper below */
  put(m, lathe([[0.012, 0.268], [0.017, 0.262], [0.026, 0.3], [0.036, 0.326]], 16), dark, { at: [AX.grind, 0, 0.07] });
  put(m, tube([[-0.034, 0.244, 0.118], [-0.04, 0.244, 0.07], [-0.03, 0.244, 0.03], [0, 0.244, 0.012], [0.03, 0.244, 0.03], [0.04, 0.244, 0.07], [0.034, 0.244, 0.118]], 0.0065, 14, 5), steel, { at: [AX.grind, 0, 0] });
  put(m, cyl(0.012, 0.012, 0.05, 8), steel, { at: [AX.grind, 0.244, -0.006], rot: [Math.PI / 2, 0, 0] });
  put(m, lathe([[0.034, 0.104], [0.035, 0.108], [0.035, 0.122], [0.03, 0.127], [0.011, 0.131], [0.011, 0.136]], 16), steel, { at: [AX.grind, 0, 0.135] });
  put(m, lathe([[0.012, 0.135], [0.013, 0.144], [0.022, 0.162], [0.026, 0.178], [0.021, 0.192], [0, 0.197]], 12), wood, { at: [AX.grind, 0, 0.135] });

  /* steam wand and its knob on the side */
  put(m, sph(0.021, 8, 6), steel, { at: [AX.wand, 0.314, 0.085] });
  put(m, tube([[AX.wand, 0.31, 0.085], [AX.wand + 0.006, 0.28, 0.11], [AX.wand + 0.02, 0.23, 0.138], [AX.wand + 0.03, 0.14, 0.15]], 0.0085, 10, 6), steel);
  put(m, tube([[AX.wand + 0.019, 0.236, 0.136], [AX.wand + 0.024, 0.205, 0.143], [AX.wand + 0.0275, 0.17, 0.148]], 0.0125, 4, 7), dark);
  put(m, cyl(0.02, 0.022, 0.018, 16), steel, { at: [W / 2 + 0.006, 0.41, -0.03], rot: [0, 0, -Math.PI / 2] });
  put(m, lathe([[0.012, 0], [0.028, 0.003], [0.031, 0.012], [0.027, 0.028], [0, 0.0295]], 14), wood, { at: [W / 2 + 0.015, 0.41, -0.03], rot: [0, 0, -Math.PI / 2] });

  /* cup warmer on top: steel plate, rail, two upturned cups, a stack */
  const TX = 0.1, TZ = -0.09, TW = 0.33, TD = 0.215;
  put(m, pad(TW, TD, 0.012, 0.05, 0.004, { edgeSeg: 1, n: 4 }), steel, { at: [TX, YT + 0.002, TZ] });
  const rail: [number, number, number][] = []; rrect(TW - 0.016, TD - 0.016, 0.045).getPoints(3).slice(0, -1).forEach((p) => rail.push([TX + p.x, YT + 0.042, TZ + p.y]));
  put(m, tube(rail, 0.0058, 26, 4, true), steel); for (const x of [-1, 1]) for (const z of [-1, 1]) put(m, cyl(0.005, 0.005, 0.044, 6), steel, { at: [TX + x * (TW / 2 - 0.05), YT + 0.02, TZ + z * (TD / 2 - 0.008)] });
  cup(m, white, [TX - 0.075, YT + 0.0085, TZ + 0.03], 2.5, true); cup(m, white, [TX + 0.055, YT + 0.0085, TZ + 0.035], 0.3, true);

  /* bean hopper */
  const hx = AX.grind, hz = -0.095;
  put(m, lathe([[0.084, YT - 0.004], [0.084, YT + 0.012], [0.074, YT + 0.018]], 22), dark, { at: [hx, 0, hz] });
  const beans = mover(m, "beans", [hx, YT + 0.012, hz]);
  put(beans, lathe([[0.064, 0], [0.074, 0.05], [0.08, 0.078], [0.05, 0.09], [0, 0.094]], 14), bean);
  const bg = sph(0.0185, 5, 3), one = (r: number, y: number, a: number, i: number) => put(beans, bg, i % 3 ? bean : mat("walnut", "satin"), { at: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [(rnd(i) - 0.5) * 2.4, Math.PI / 2 - a, 0], scale: [0.74, 1.08, 0.62], shadow: false });
  let bi = 0; for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) one(0.064 + r * 0.0065, 0.022 + r * 0.027, -0.5 + ((i + (r % 2) * 0.5) / 7) * Math.PI * 1.32, bi++);
  for (let i = 0; i < 4; i++) one(0.046, 0.088, 0.3 + i * 0.85, bi++);
  put(m, lathe([[0.076, YT + 0.016], [0.105, YT + 0.13]], 24), amber, { at: [hx, 0, hz], shadow: false });
  put(m, lathe([[0, YT + 0.126], [0.104, YT + 0.127], [0.11, YT + 0.132], [0.11, YT + 0.142], [0.1, YT + 0.15], [0, YT + 0.156]], 22), body, { at: [hx, 0, hz] });
  put(m, lathe([[0.012, YT + 0.153], [0.012, YT + 0.158], [0.02, YT + 0.166], [0.0175, YT + 0.177], [0, YT + 0.179]], 12), wood, { at: [hx, 0, hz] });

  /* the cup that is being filled; whoever takes it away hides it (mv-cup) */
  const CY = 0.104, tray = mover(m, "cup", [gx, CY, GZ]); cup(tray, white, [0, 0, 0], 2.75);
  const coffee = mover(tray, "coffee", [0, 0.014, 0]); put(coffee, lathe([[0.8, 0], [0, 0]], 20), mat("soil", "satin"), { shadow: false }); put(coffee, lathe([[0.98, 0.0007], [0.74, 0.0007]], 20), wood, { shadow: false });
  const glow = sheet(m, 0.4, 0.2, 128, (c, w, h) => { const q = c.createRadialGradient(w / 2, h * 0.2, 0, w / 2, h * 0.2, w * 0.5); q.addColorStop(0, css("glowWarm")); q.addColorStop(0.35, css("glowWarm") + "99"); q.addColorStop(1, css("glowWarm") + "00"); c.fillStyle = q; c.fillRect(0, 0, w, h); }, true, [gx, 0.195, ZC + 0.003]);
  const glowMat = glow.mesh.material as THREE.MeshBasicMaterial; glowMat.setValues({ transparent: true, depthWrite: false, opacity: 0 });

  /* beside it: milk jug and sugar jar */
  const jug = new THREE.Group(); jug.position.set(0.405, 0, 0.1); jug.rotation.y = -0.5; g.add(jug);
  const jg = lathe([[0.047, 0], [0.053, 0.007], [0.056, 0.03], [0.05, 0.062], [0.042, 0.088], [0.046, 0.118], [0.043, 0.118], [0.039, 0.082]], 18).clone(), jp = jg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < jp.count; i++) { const x = jp.getX(i), y = jp.getY(i), z = jp.getZ(i), u = clamp((y - 0.085) / 0.033, 0, 1), a = Math.atan2(z, x), w = Math.exp(-((a / 0.42) ** 2)) * u * u; jp.setXYZ(i, x + w * 0.024, y + w * 0.012, z * (1 - w * 0.35)); }
  jg.computeVertexNormals(); put(jug, jg, steel); put(jug, lathe([[0.0383, 0.084], [0, 0.084]], 16), cream, { shadow: false });
  put(jug, tube([[-0.041, 0.1, 0], [-0.068, 0.106, 0], [-0.086, 0.09, 0], [-0.084, 0.055, 0], [-0.068, 0.032, 0], [-0.052, 0.03, 0]], 0.007, 10, 5), steel);
  const jar = new THREE.Group(); jar.position.set(-0.4, 0, 0.075); g.add(jar);
  put(jar, lathe([[0, 0.003], [0.05, 0.002], [0.056, 0.01], [0.057, 0.088], [0.05, 0.104]], 20), glass, { shadow: true });
  for (let i = 0; i < 13; i++) { const l = Math.floor(i / 5), a = i * 1.257 + l * 0.6; put(jar, new THREE.BoxGeometry(0.026, 0.024, 0.026), (i * 7) % 5 < 2 ? mat("sand", "satin") : white, { at: [Math.cos(a) * 0.031, 0.02 + l * 0.026, Math.sin(a) * 0.031], rot: [rnd(i) * 0.4 - 0.2, a + rnd(i, 4), rnd(i, 2) * 0.4 - 0.2], shadow: false }); }
  put(jar, lathe([[0, 0.104], [0.052, 0.105], [0.056, 0.11], [0.055, 0.122], [0, 0.128]], 20), wood); put(jar, lathe([[0.009, 0.126], [0.009, 0.131], [0.015, 0.14], [0.011, 0.147], [0, 0.148]], 10), wood);

  [mat("butter", "gloss"), mat("sky", "gloss")].forEach((c, i) => cup(g, c, [-0.405, i * 0.047, -0.1], 2.2 + i * 0.6, false, i < 1));

  finish(g);
  // these animate plain meshes, so they come after the merge
  const streams = [-1, 1].map((s) => stream(m, gx + s * 0.024, 0.213, CY + 0.014, GZ, 0.0052, "walnut", 0.95));
  const cloud = vapor(m, [gx, CY + 0.085, GZ + 0.05], 5, 0.034, 0.26, 0, 0.03);

  let progress = 0, lastT = 0, level = 0, press = 0, sink = 0, puffs = 0;
  const out = piece("coffee-machine", g, { label: "茶水間咖啡機", footprint: [0.96, 0.56], height: 0.68, mount: "surface", anchors: [anchor("use", "stand", [0, -0.78, 0.62], Math.PI, [0, 0.95])] }, (k, t) => {
    const dt = clamp(t - lastT, 0, 0.1), on = k > 0.5, near = (a: number, b: number, s: number) => a + (b - a) * Math.min(1, dt * s); lastT = t;
    if (on) progress = Math.min(1, progress + dt / 4.5); else if (k < 0.05 && progress >= 1) progress = 0;
    const grinding = on && progress < 0.25, pouring = on && progress > 0.2 && progress < 1, shake = grinding ? Math.min(1, progress * 14, (0.25 - progress) * 14) : 0;
    m.position.x = Math.sin(t * 46) * 0.0022 * shake; m.rotation.z = Math.sin(t * 39) * 0.0012 * shake;
    sink = near(sink, progress > 0 ? ease(Math.min(1, progress / 0.25)) : 0, 6); beans.scale.y = 1 - sink * 0.16 + Math.sin(t * 60) * 0.008 * shake; beans.rotation.y = Math.sin(t * 53) * 0.012 * shake;
    knob.rotation.z = -ease(k) * 1.1 + Math.sin(t * 46) * 0.02 * shake;
    level = near(level, clamp((progress - 0.2) / 0.8, 0, 1), progress > 0 ? 12 : 3);
    const h = 0.014 + level * 0.05, r = INNER(h) - 0.0005; coffee.visible = level > 0.015; coffee.position.y = h; coffee.scale.set(r, 1, r);
    streams.forEach((s, i) => s.update(pouring ? clamp((progress - 0.2 - i * 0.012) * 14, 0, 1) : 0, t + i));
    press = near(press, pouring ? 0.7 + Math.sin(t * 5.3) * 0.012 : grinding ? 0.12 : 0, pouring ? 2.6 : 3.2); needle.rotation.z = (0.72 - press * 1.44) * Math.PI;
    lamp.emissiveIntensity = k * (progress < 1 ? 1 + Math.sin(t * 4) * 0.25 : 0.7); glowMat.opacity = k * 0.75;
    puffs = near(puffs, progress > 0.35 ? k : 0, 1.6); cloud.update(puffs, t);
  });
  out.userData.animate!(0, 0); return out;
}
