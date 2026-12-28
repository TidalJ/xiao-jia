/* 公司冰箱: rounded retro fridge with two doors, full of the team's lunches. */
import * as THREE from "three";
import { mat, put, cyl, lathe, piece, type ColorName, type Piece } from "./lod";
import { anchor, finish, mover, own, pad, rnd, sheet, tube, upright, css } from "./util";
import { apple, arc, ball, bottle, can, cup, lay, once, part, pear, skin, swing } from "./tallkit";

type P3 = [number, number, number];
const OPEN = 1.66, box = (w: number, h: number, d: number) => once(`bx${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));

/** Child's drawing: the two of them in the sun. */
function drawing(c: CanvasRenderingContext2D, W: number, H: number) {
  c.fillStyle = css("cream"); c.fillRect(0, 0, W, H); c.lineCap = c.lineJoin = "round";
  const line = (col: string, w: number, f: () => void) => { c.strokeStyle = col; c.lineWidth = W * w; c.beginPath(); f(); c.stroke(); };
  const blob = (col: string, x: number, y: number, rx: number, ry: number) => { c.fillStyle = col; c.beginPath(); c.ellipse(W * x, H * y, W * rx, W * ry, 0, 0, 7); c.fill(); };
  c.fillStyle = css("leaf"); c.beginPath(); c.moveTo(0, H); c.lineTo(0, H * 0.8); c.quadraticCurveTo(W * 0.3, H * 0.68, W * 0.55, H * 0.79); c.quadraticCurveTo(W * 0.8, H * 0.88, W, H * 0.76); c.lineTo(W, H); c.fill();
  blob(css("butter"), 0.83, 0.23, 0.085, 0.085);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; line(css("butter"), 0.022, () => { c.moveTo(W * 0.83 + Math.cos(a) * W * 0.115, H * 0.23 + Math.sin(a) * W * 0.115); c.lineTo(W * 0.83 + Math.cos(a) * W * 0.15, H * 0.23 + Math.sin(a) * W * 0.15); }); }
  // round friend and mouse friend, hand in hand
  blob(css("rose"), 0.29, 0.62, 0.13, 0.135); blob(css("denim"), 0.6, 0.66, 0.095, 0.105); blob(css("denim"), 0.525, 0.5, 0.05, 0.05); blob(css("denim"), 0.675, 0.5, 0.05, 0.05);
  line(css("charcoal"), 0.018, () => { c.moveTo(W * 0.41, H * 0.66); c.quadraticCurveTo(W * 0.46, H * 0.74, W * 0.51, H * 0.68); });
  for (const [x, y] of [[0.25, 0.59], [0.33, 0.59], [0.57, 0.63], [0.63, 0.63]] as const) blob(css("ink"), x, y, 0.013, 0.013);
  line(css("ink"), 0.013, () => { c.moveTo(W * 0.26, H * 0.66); c.quadraticCurveTo(W * 0.29, H * 0.71, W * 0.32, H * 0.66); }); line(css("ink"), 0.013, () => { c.moveTo(W * 0.575, H * 0.7); c.quadraticCurveTo(W * 0.6, H * 0.74, W * 0.625, H * 0.7); });
  for (const [x, w] of [[0.24, 0.02], [0.34, 0.02], [0.56, 0.018], [0.64, 0.018]] as const) line(css("ink"), w, () => { c.moveTo(W * x, H * 0.81); c.lineTo(W * x, H * 0.88); });
  line(css("sky"), 0.03, () => { c.moveTo(W * 0.08, H * 0.2); c.quadraticCurveTo(W * 0.14, H * 0.1, W * 0.2, H * 0.19); c.quadraticCurveTo(W * 0.27, H * 0.09, W * 0.33, H * 0.2); });
}
/** Square paper note whose lower edge curls up. */
const noteGeo = (s: number) => once(`note${s}`, () => { const g = new THREE.PlaneGeometry(s, s, 1, 4), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const v = Math.max(0, 0.5 - (p.getY(i) / s + 0.5)); p.setZ(i, v * v * s * 0.55); } g.computeVertexNormals(); return g; });
/** Round magnet, a little domed. */
const magnet = (p: THREE.Object3D, x: number, y: number, z: number, c: ColorName, r = 0.017) => put(p, lathe([[r, 0], [r * 0.92, 0.0095], [0.0001, 0.0145]], 9), mat(c, "satin"), { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });

/** Milk carton with a gable roof, a fin and a screw cap. */
function milk(p: THREE.Object3D, at: P3, turn: number) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = turn; p.add(g); const w = 0.058, h = 0.165, r = 0.062, f = 0.02;
  put(g, once("milkbox", () => lay(skin(w * 2, w * 2, [[0, 0], [0, h]], { r: 0.007, n: 1 }))), mat("porcelain", "satin"));
  put(g, once("milkband", () => lay(skin(w * 2 + 0.003, w * 2 + 0.003, [[0, 0], [0, 0.066]], { r: 0.008, n: 1 }))), mat("sky", "satin"), { at: [0, 0.03, 0] });
  // roof: two slopes, two folded-in gables, the fin on top
  const e = w - 0.001, y1 = r, v: number[] = [], tri = (...a: number[]) => v.push(...a);
  for (const s of [1, -1]) { tri(-s * e, 0, s * e, s * e, 0, s * e, s * e, y1, 0.003 * s); tri(-s * e, 0, s * e, s * e, y1, 0.003 * s, -s * e, y1, 0.003 * s); tri(s * e, 0, s * e, s * e, 0, -s * e, s * e * 0.62, y1 * 0.72, 0); }
  put(g, once("milkroof", () => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); q.computeVertexNormals(); return q; }), mat("sky", "satin"), { at: [0, h, 0] });
  put(g, box(w * 2 - 0.004, f, 0.008), mat("porcelain", "satin"), { at: [0, h + r + f / 2 - 0.004, 0] });
  put(g, cyl(0.016, 0.016, 0.014, 8), mat("rose", "satin"), { at: [0, h + r * 0.5 + 0.004, w * 0.5 + 0.004], rot: [0.8, 0, 0] });
}
/** Lunch box: body, overlapping lid, a strap and a name tag. */
function bento(p: THREE.Object3D, at: P3, body: ColorName, lid: ColorName, turn: number, strap?: ColorName, tag?: THREE.Material, cell = 0) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = turn; p.add(g); const w = 0.225, d = 0.165;
  put(g, pad(w, d, 0.06, 0.04, 0.014, { n: 2, edgeSeg: 1 }), mat(body, "satin"), { at: [0, 0.03, 0] });
  put(g, pad(w + 0.01, d + 0.01, 0.026, 0.044, 0.01, { n: 2, edgeSeg: 1 }), mat(lid, "satin"), { at: [0, 0.071, 0] });
  if (strap) put(g, once("strap", () => skin(0.0868, d + 0.016, [[0.006, 0], [0, 0.001], [0, 0.023], [0.006, 0.024]], { r: 0.016, n: 1 }).rotateY(Math.PI / 2)), mat(strap, "satin"), { at: [-w * 0.3 - 0.012, 0.0438, 0] });
  if (tag) { const q = once(`tagcell${cell}`, () => { const t = new THREE.PlaneGeometry(0.09, 0.045), uv = t.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) + cell) / 2); return t; }); put(g, q, tag, { at: [w * 0.12, 0.0855, 0.012], rot: [-Math.PI / 2, 0, 0], shadow: false }); put(g, q, tag, { at: [w * 0.12, 0.034, d / 2 + 0.0015], scale: [0.8, 0.8, 0.8], shadow: false }); }
}

export function buildOfficeFridge(body: ColorName = "sage", crown: ColorName = body): Piece {
  const g = new THREE.Group(), coat = mat(body, "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin");
  const liner = own("cream", "satin", { emissive: new THREE.Color(css("glowWarm")), emissiveIntensity: 0 }), lamp = own("glowWarm", "glow", { emissiveIntensity: 0 });

  /* ---- the case: one bent skin from the back over the sides to the front rim ---- */
  const y0 = 0.1, bodyH = 1.546 - y0, yc = y0 + bodyH / 2, front = 0.25, inH = bodyH - 0.104;
  put(g, skin(1, bodyH, [...arc([0.05, -0.355], [0, -0.305], "in", 3), [0, front - 0.008], [0.008, front, true], [0.056, front]], { r: [0.012, 0.012, 0.045, 0.045], n: 3, cap0: true }), coat, { at: [0, yc, 0] });
  put(g, skin(0.892, inH, [[0, front + 0.001], [0.016, front - 0.02], [0.016, -0.245], ...arc([0.016, -0.245], [0.066, -0.295], "z", 2).slice(1)], { r: 0.06, n: 3, cap1: true }), liner, { at: [0, yc, 0] });
  // crown: a soft bun of a cap in front of which the doors end, with a steel line under it
  put(g, lay(skin(1, 0.692, [[0, 0.001], [0, 0.036, false, 0.06], [0.007, 0.071, false, 0.07], [0.027, 0.108, false, 0.09], [0.06, 0.136, false, 0.11], [0.108, 0.153, false, 0.125], [0.18, 0.16, false, 0.13], [0.27, 0.161, false, 0.076]], { r: 0.055, n: 6, cap1: true })), mat(crown, "satin"), { at: [0, 1.559, -0.009] });
  put(g, lay(skin(1.01, 0.702, [[0.006, 0], [0, 0.005], [0, 0.011], [0.006, 0.016]], { r: 0.06, n: 4, cap0: true })), steel, { at: [0, 1.5445, -0.009] });
  put(g, upright(pad(0.15, 0.03, 0.012, 0.015, 0.005, { n: 2, edgeSeg: 1 })), steel, { at: [0, 1.592, 0.34] });
  // kick plate and feet
  put(g, box(0.88, 0.05, 0.5), dark, { at: [0, 0.086, -0.06] });
  for (const x of [-0.4, 0.4]) for (const z of [-0.27, 0.19]) put(g, lathe([[0.022, 0], [0.041, 0.1]], 12), steel, { at: [x, 0, z] });

  /* ---- inside: hidden as long as the doors are shut ---- */
  const inn = mover(g, "inside"), glass = mat("glass", "glass"), base = yc - inH / 2 + 0.016;
  put(inn, pad(0.5, 0.1, 0.016, 0.05, 0.007, { n: 1, edgeSeg: 1 }), lamp, { at: [0, yc + inH / 2 - 0.023, 0.06], shadow: false });
  const shelfY = [0.475, 0.815, 1.165] as const;
  for (const y of shelfY) { put(inn, box(0.852, 0.01, 0.39), glass, { at: [0, y - 0.005, -0.085], shadow: false }); put(inn, box(0.856, 0.02, 0.014), steel, { at: [0, y - 0.006, 0.115] }); }
  // bottom: two fruit bins
  for (const s of [-1, 1]) put(inn, once("bin", () => lay(skin(0.405, 0.38, [[0.014, 0], [0, 0.13], [0.007, 0.137], [0.014, 0.13], [0.022, 0.03]], { r: 0.05, n: 2, cap1: true }))), mat("sky", "satin"), { at: [s * 0.211, base + 0.001, -0.075] });
  const fr = base + 0.072;
  for (const [x, z, c, r] of [[-0.335, 0.03, "rose", 0.054], [-0.215, 0.04, "rose", 0.052], [-0.095, 0.03, "leaf", 0.053], [-0.27, -0.065, "rose", 0.054], [-0.15, -0.065, "butter", 0.052]] as [number, number, ColorName, number][]) apple(inn, [x, fr + (z < 0 ? 0.012 : 0), z], c, r, [rnd(x * 90) * 0.5 - 0.2, 0, rnd(z * 77) * 0.6 - 0.3]);
  pear(inn, [0.1, fr, 0.0], "leaf", 0.052, [0.1, 0, 0.2]); pear(inn, [0.21, fr - 0.01, 0.03], "butter", 0.053, [0.12, 0, -0.12]); pear(inn, [0.318, fr, 0.0], "leaf", 0.052, [0.05, 0, -0.32]);
  // lunch boxes with name tags
  const tags = sheet(inn, 0.09, 0.09, 256, (c, W, H) => { c.fillStyle = css("porcelain"); c.fillRect(0, 0, W, H); c.fillStyle = css("ink"); c.font = `600 ${H * 0.36}px "PingFang TC","Noto Sans TC","WenQuanYi Zen Hei",sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("小團", W / 2, H * 0.27); c.fillText("小鼠", W / 2, H * 0.77); }, false); tags.mesh.removeFromParent();
  const tagM = tags.mesh.material as THREE.Material, a = shelfY[0] + 0.001;
  bento(inn, [-0.28, a, 0.0], "denim", "denim", 0.05, undefined, tagM, 0); bento(mover(inn, "lunch"), [-0.275, a + 0.086, -0.003], "rose", "rose", -0.08, "cream", tagM, 1); // 小團's, on top: he takes it out
  bento(inn, [0.0, a, 0.005], "apricot", "cream", -0.06, "denim");
  salad(inn, [0.28, a, 0.0]);
  // middle: milk, tall bottles, jam
  const b = shelfY[1] + 0.001, green = own("pine", "gloss"), amber = own("apricot", "gloss");
  milk(inn, [-0.32, b, 0.0], 0.25);
  bottle(inn, [-0.125, b, 0.03], green, "butter", 0.26, 0.044, { label: "cream" }); bottle(inn, [-0.015, b, -0.03], green, "butter", 0.26, 0.044, { label: "cream" });
  bottle(inn, [0.125, b, 0.025], amber, "cream", 0.225, 0.047, { label: "butter", neck: 0.024, neckH: 0.03, shoulder: 0.055 });
  jar(inn, [0.29, b, 0.01]);
  // top: cans in a row, cake, yoghurt
  const t0 = shelfY[2] + 0.001;
  ([[-0.36, 0.05, "rose"], [-0.265, 0.05, "rose"], [-0.17, 0.05, "sky"], [-0.315, -0.045, "rose"], [-0.22, -0.045, "sky"]] as [number, number, ColorName][]).forEach(([x, z, c]) => can(inn, [x, t0, z], c, 0.128, 0.039, "cream"));
  cake(inn, [0.025, t0, 0.02]);
  ([[0.2, 0.055, "apricot"], [0.32, 0.055, "rose"], [0.265, -0.045, "butter"]] as [number, number, ColorName][]).forEach(([x, z, c]) => cup(inn, [x, t0, z], "cream", c, "steel", 0.085, 0.034, 0.045));

  /* ---- doors ---- */
  const dw = 0.494, dh = 1.536 - y0 - 0.004, T = 0.0385, dy = y0 + 0.004 + dh / 2, doors: THREE.Group[] = [], bins: THREE.Group[] = []; let wob!: THREE.Group;
  for (const s of [-1, 1]) {
    const d = mover(g, s < 0 ? "door-left" : "door-right", [s * 0.461, dy, 0.2965]); doors.push(d);
    const cx = -s * (dw / 2 - 0.036), F = T + 0.0135; // centre of the door, height of its belly
    put(d, skin(dw, dh, [[0.01, -T], [0, -T + 0.01], [0, T - 0.036], [0.0095, T - 0.0115], [0.034, T - 0.0005], [0.08, T + 0.0065, false, 0.07], [0.14, T + 0.0115, false, 0.08], [0.2, T + 0.0133, false, 0.046]], { r: 0.055, n: 4, cap0: true, cap1: true }), coat, { at: [cx, 0, 0] });
    // handle: a bowed steel bar on two round feet
    const hx = -s * 0.396, hy = 0.12;
    put(d, tube([[hx, hy - 0.19, T + 0.004], [hx, hy - 0.186, T + 0.034], [hx, hy - 0.13, T + 0.053], [hx, hy, T + 0.058], [hx, hy + 0.13, T + 0.053], [hx, hy + 0.186, T + 0.034], [hx, hy + 0.19, T + 0.004]], 0.0155, 13, 6), steel);
    for (const o of [-0.19, 0.19]) put(d, lathe([[0.027, 0], [0.025, 0.009], [0.014, 0.014]], 8), steel, { at: [hx, hy + o, T + 0.001], rot: [Math.PI / 2, 0, 0], shadow: false });
    if (s < 0) {
      sheet(d, 0.285, 0.21, 384, drawing, false, [cx - 0.025, 0.39, F + 0.0018], [0, 0, 0.04]); magnet(d, cx - 0.03, 0.482, F + 0.002, "rose", 0.02);
      magnet(d, cx + 0.05, 0.185, F, "butter", 0.02); magnet(d, cx - 0.02, 0.13, F, "denim", 0.02);
    } else {
      put(d, noteGeo(0.135), mat("butter"), { at: [cx + 0.005, 0.42, F + 0.001], rot: [0, 0, -0.07], shadow: false }); put(d, noteGeo(0.115), mat("rose"), { at: [cx + 0.085, 0.235, F + 0.0005], rot: [0, 0, 0.1], shadow: false });
      for (const [x, y, w] of [[-0.005, 0.432, 0.07], [-0.013, 0.412, 0.05]] as const) put(d, box(w, 0.006, 0.0012), dark, { at: [cx + x, y, F + 0.0018], rot: [0, 0, -0.07], shadow: false });
      magnet(d, cx + 0.008, 0.466, F + 0.002, "denim", 0.02); magnet(d, cx + 0.082, 0.274, F + 0.0015, "cream", 0.02);
    }
    // dark seal behind the gap: sits on the right door, which opens last and shuts first
    if (s > 0) put(d, box(0.032, dh - 0.02, 0.008), coat, { at: [-0.455, 0, -T - 0.0055], shadow: false });
    // inside of the door: liner with a raised lip, bins, bottles
    const n = mover(d, "bins", [cx, 0, -T]); bins.push(n);
    put(n, skin(0.372, dh - 0.14, [[0, -0.002], [0, 0.014], [0.008, 0.022], [0.024, 0.022], [0.036, 0.006]], { r: 0.05, n: 3, cap1: true }), liner, { rot: [0, Math.PI, 0] });
    const lv = [-0.5, -0.1, 0.29]; for (const y of lv) put(n, once("doorbin", () => lay(skin(0.33, 0.088, [[0.003, 0], [0, 0.055], [0.009, 0.055], [0.012, 0.012]], { r: 0.026, n: 2, cap1: true }))), mat("sky", "satin"), { at: [0, y, -0.052] });
    const Y = (i: number) => lv[i]! + 0.0135, z = -0.052;
    if (s < 0) {
      wob = mover(n, "wobble", [0.06, Y(0), z]); carafe(wob);
      bottle(n, [-0.07, Y(0), z], green, "butter", 0.27, 0.036, { label: "cream" });
      sauce(n, [0.1, Y(1), z], "rose", "cream", 0.18); sauce(n, [0.01, Y(1), z], "butter", "leaf", 0.165); bottle(n, [-0.09, Y(1), z], dark, "rose", 0.175, 0.033, { label: "cream" });
      for (let i = 0; i < 4; i++) put(n, once("egg", () => lathe([[0.014, 0], [0.028, 0.021], [0.022, 0.049], [0.0001, 0.067]], 8)), mat(i % 2 ? "sand" : "cream", "satin"), { at: [-0.108 + i * 0.072, Y(2) + 0.012, z] });
    } else {
      bottle(n, [-0.09, Y(0), z], amber, "cream", 0.24, 0.037, { label: "butter", neck: 0.018, neckH: 0.03, shoulder: 0.05 }); bottle(n, [0.09, Y(0), z], green, "butter", 0.27, 0.036, { label: "cream" });
      sauce(n, [-0.07, Y(1), z], "sky", "cream", 0.17); sauce(n, [0.05, Y(1), z], "rose", "cream", 0.18);
      can(n, [-0.08, Y(2), z], "sky", 0.118, 0.034, "cream"); cup(n, [0.05, Y(2), z], "cream", "rose", "steel", 0.082, 0.03, 0.037);
    }
  }
  finish(g);

  return piece("office-fridge", g, { label: "公司冰箱", footprint: [1.0, 0.72], height: 1.72, anchors: [anchor("use", "stand", [0, 0, 0.88], Math.PI, [0, 1.2])] }, (k) => {
    const l = swing(part(k, 0, 0.84)), r = swing(part(k, 0.16, 1)), open = k > 0.001, lit = part(k, 0.04, 0.5);
    const one = (g.userData as { one?: boolean }).one; // somebody pulls the left door only
    doors[0]!.rotation.y = -OPEN * (one ? swing(k) : l); doors[1]!.rotation.y = one ? 0 : OPEN * r;
    inn.visible = open; for (const n of bins) n.visible = open; // shut doors hide everything, so it need not be drawn
    liner.emissiveIntensity = 0.42 * lit; lamp.emissiveIntensity = 1.3 * lit;
    const u = part(k, 0.2, 1); wob.rotation.x = Math.sin(u * 30) * 0.1 * u * (1 - u) * 2.2; wob.rotation.z = Math.cos(u * 26) * 0.07 * u * (1 - u) * 2.2;
  });
}

/** Salad: bowl with a wall, leaves, tomatoes, half an egg. */
function salad(p: THREE.Object3D, at: P3) {
  const g = new THREE.Group(); g.position.set(...at); p.add(g);
  put(g, lathe([[0.042, 0], [0.08, 0.03], [0.106, 0.078], [0.1, 0.079], [0.088, 0.055]], 14), mat("cream", "satin"));
  ([[0, 0.066, 0, 0.066, 1], [-0.045, 0.078, 0.024, 0.04, 0], [0.048, 0.08, 0.03, 0.04, 0], [0.01, 0.086, -0.045, 0.042, 0]] as const).forEach(([x, y, z, r, dk], i) => put(g, ball(r, 6, 4), mat(dk ? "leafDark" : "leaf", "satin"), { at: [x, y, z], scale: [1.15, 0.55, 1], rot: [rnd(i) * 0.8 - 0.4, i, rnd(i, 2) * 0.8 - 0.4] }));
  for (const [x, z] of [[-0.015, 0.06], [0.06, -0.015], [-0.05, -0.03]] as const) put(g, ball(0.021, 6, 4), mat("rose", "satin"), { at: [x, 0.1, z] });
  put(g, lathe([[0.024, 0], [0.025, 0.007], [0.0001, 0.009]], 9), mat("cream", "satin"), { at: [0.015, 0.108, 0.012], rot: [0.35, 0, -0.2], shadow: false }); put(g, ball(0.012, 6, 4), mat("butter", "satin"), { at: [0.0165, 0.116, 0.015], scale: [1, 0.5, 1], shadow: false });
}
/** Layer cake slice on a small plate, with a strawberry. */
function cake(p: THREE.Object3D, at: P3) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = -0.45; p.add(g);
  put(g, lathe([[0.05, 0], [0.09, 0.012], [0.055, 0.007], [0.0001, 0.007]], 14), mat("sky", "satin"));
  const wedge = (h: number, r: number) => once(`wedge${h},${r}`, () => { const s = new THREE.Shape(), a = 0.42; s.moveTo(0, -r * 0.52); s.lineTo(Math.sin(a) * r, Math.cos(a) * r - r * 0.52); s.quadraticCurveTo(0, r * 0.62, -Math.sin(a) * r, Math.cos(a) * r - r * 0.52); s.closePath(); const q = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 3 }); q.rotateX(-Math.PI / 2); return q; });
  let y = 0.0085; for (const [h, c, r] of [[0.026, "butter", 0.134], [0.01, "cream", 0.139], [0.024, "butter", 0.134], [0.016, "rose", 0.142]] as [number, ColorName, number][]) { put(g, wedge(h, r), mat(c, "satin"), { at: [0, y, 0], rot: [0, Math.PI, 0] }); y += h; }
  put(g, lathe([[0.011, 0], [0.019, 0.014], [0.013, 0.027], [0.0001, 0.036]], 8), mat("rose", "satin"), { at: [0, y - 0.001, -0.028] });
}
/** Jam jar with a cloth-like lid. */
function jar(p: THREE.Object3D, at: P3) {
  put(p, lathe([[0.058, 0], [0.065, 0.01], [0.065, 0.095], [0.05, 0.115]], 12), mat("rose", "satin"), { at }); put(p, cyl(0.0668, 0.0668, 0.05, 12, true), mat("cream", "satin"), { at: [at[0], at[1] + 0.05, at[2]], shadow: false });
  put(p, lathe([[0.06, 0.106], [0.058, 0.132], [0.05, 0.139], [0.0001, 0.14]], 12), mat("butter", "satin"), { at });
}
/** Squeezy sauce bottle with a cone nozzle. */
function sauce(p: THREE.Object3D, at: P3, c: ColorName, cap: ColorName, h: number) {
  const r = 0.034; put(p, lathe([[r, 0], [r, h * 0.52], [r * 0.66, h * 0.73]], 9), mat(c, "satin"), { at });
  put(p, lathe([[r * 0.7, h * 0.71], [r * 0.66, h * 0.79], [r * 0.3, h * 0.84], [r * 0.14, h]], 7), mat(cap, "satin"), { at });
}
/** Water carafe: clear glass, water inside, cork. */
function carafe(p: THREE.Object3D) {
  put(p, lathe([[0.036, 0], [0.039, 0.01], [0.038, 0.12], [0.02, 0.185], [0.02, 0.23], [0.026, 0.25]], 12), mat("glass", "glass"), { shadow: false });
  put(p, lathe([[0.0355, 0.007], [0.0345, 0.118], [0.029, 0.145], [0.0001, 0.145]], 12), mat("water", "satin")); put(p, lathe([[0.0165, 0.232], [0.0225, 0.268], [0.0001, 0.274]], 8), mat("oak", "satin"));
}
